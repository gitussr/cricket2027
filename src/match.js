// Scorekeeping: innings, overs, batters, bowlers, targets, and the shape of each match format.
import { surname } from './teams.js';

export const oversText = (balls) => `${Math.floor(balls / 6)}.${balls % 6}`;

// care: how much the computer values its wicket, 0 to 1.
export const FORMATS = {
  10: { id: 't10', name: '10 overs', overs: 10, care: 0 },
  20: { id: 't20', name: 'T20', overs: 20, care: 0.12 },
  50: { id: 'odi', name: '50 overs', overs: 50, care: 0.55 },
  test: { id: 'test', name: 'Test', overs: null, care: 1 },
};
export const DAY = 90 * 6, SESSION = 30 * 6, DAYS = 5, NEW_BALL = 80 * 6;
const TURNAROUND = 12; // balls lost at a change of innings in a Test
const ORD = ['First', 'Second', 'Third', 'Fourth'];
const plural = (n, s) => `${n} ${s}${n === 1 ? '' : 's'}`;

export class Innings {
  constructor(batting, bowling, { overs = null, target = null, title = '' } = {}) {
    Object.assign(this, { batting, bowling, overs, target, title, runs: 0, wickets: 0, balls: 0, extras: 0, next: 2, striker: 0, nonStriker: 1, over: [], shots: [], declared: false, closed: false, status: '', dayText: '' });
    this.bat = batting.players.map((name, i) => ({ i, name, short: batting.short[i], runs: 0, balls: 0, fours: 0, sixes: 0, how: i < 2 ? 'not out' : '' }));
    this.bowl = bowling.bowlers.map(({ i, style }) => ({ i, name: bowling.players[i], short: bowling.short[i], style, balls: 0, runs: 0, wickets: 0, maidens: 0, spell: 0, rest: 9 }));
    this.last = -1; this.overRuns = 0;
    this.bowlerIndex = this.pickBowler();
  }
  get bowler() { return this.bowl[this.bowlerIndex]; }
  get maxBalls() { return this.overs ? this.overs * 6 : Infinity; }
  get quota() { return this.overs ? Math.ceil(this.overs / 5) : Infinity; }
  get done() { return this.closed || this.declared || this.wickets >= 10 || this.balls >= this.maxBalls || (this.target !== null && this.runs >= this.target); }

  // e: { runs, boundary, wicket: 'bowled'|'lbw'|'caught'|'run out', by, extra: 'wd'|'nb', angle }
  record(e) {
    const s = this.bat[this.striker], b = this.bowler;
    const legal = !e.extra;
    const penalty = legal ? 0 : 1;
    this.runs += e.runs + penalty;
    this.extras += penalty;
    b.runs += e.runs + penalty;
    this.overRuns += e.runs + penalty;
    if (e.extra !== 'wd') { s.balls++; s.runs += e.runs; }
    if (e.boundary === 4) s.fours++;
    if (e.boundary === 6) s.sixes++;
    if (e.angle !== undefined && e.runs) this.shots.push({ angle: Math.round(e.angle), runs: e.runs, boundary: e.boundary });
    if (legal) { this.balls++; b.balls++; }
    this.over.push(e.wicket ? 'W' : e.extra ? e.extra : String(e.runs));
    if (e.runs % 2) this.swap();
    if (e.wicket) {
      this.wickets++;
      if (e.wicket !== 'run out') b.wickets++;
      const out = this.bat[this.striker], bn = surname(b.name);
      out.how = e.wicket === 'caught' ? (e.by === b.name ? `c & b ${bn}` : `c ${surname(e.by)} b ${bn}`) : e.wicket === 'bowled' ? `b ${bn}` : e.wicket === 'lbw' ? `lbw b ${bn}` : 'run out';
      if (this.next < 11 && this.wickets < 10) {
        this.striker = this.next++;
        this.bat[this.striker].how = 'not out';
      }
    }
    return { overDone: legal && this.balls % 6 === 0 };
  }
  swap() { [this.striker, this.nonStriker] = [this.nonStriker, this.striker]; }
  newOver() {
    const b = this.bowler;
    if (!this.overRuns) b.maidens++;
    this.over = []; this.overRuns = 0;
    this.swap();
    this.bowl.forEach((x) => { if (x === b) { x.spell++; x.rest = 0; } else if (++x.rest > 6) x.spell = 0; });
    this.last = this.bowlerIndex;
    this.bowlerIndex = this.pickBowler();
  }
  // Can bowler k bowl this over without leaving an impossible run-in?
  allowed(k) {
    if (k === this.last || this.bowl[k].balls >= this.quota * 6) return false;
    if (!this.overs) return true;
    const left = this.overs - Math.floor(this.balls / 6) - 1;
    const rem = (j) => this.quota - Math.ceil(this.bowl[j].balls / 6) - (j === k ? 1 : 0);
    return this.bowl.reduce((n, _, j) => n + Math.min(rem(j), j === k ? Math.floor(left / 2) : Math.ceil(left / 2)), 0) >= left;
  }
  pickBowler() {
    const age = this.overs ? this.balls / this.maxBalls : (this.balls % NEW_BALL) / NEW_BALL;
    let best = -1, top = -1e9;
    this.bowl.forEach((b, k) => {
      if (!this.allowed(k)) return;
      const early = age < 0.2, late = this.overs && age > 0.78;
      let s = b.style === 'fast' ? (early || late ? 3 : 1) : b.style === 'medium' ? 1.1 : early ? -1 : late ? 0.4 : 1.7;
      s -= b.spell * (b.style === 'spin' ? 0.16 : 0.42);
      s += Math.min(b.rest, 6) * 0.08 + b.wickets * 0.12 + k * 0.04; // specialists are lower in the order
      if (s > top) { top = s; best = k; }
    });
    return best >= 0 ? best : (this.last + 1) % this.bowl.length;
  }
  // Next allowed choice, for the captain on the field.
  changeBowler() {
    if (this.over.length) return false;
    for (let n = 1; n < this.bowl.length; n++) { const k = (this.bowlerIndex + n) % this.bowl.length; if (this.allowed(k)) { this.bowlerIndex = k; return true; } }
    return false;
  }
}

export class Match {
  // first and second are sides from pickSide(); first bats first.
  constructor(first, second, key) {
    this.key = String(key);
    this.sides = [first, second];
    this.innings = []; this.clock = 0; this.result = '';
    this.begin(0);
  }
  get format() { return FORMATS[this.key]; }
  get isTest() { return this.format.id === 'test'; }
  get inn() { return this.innings.at(-1); }
  get day() { return Math.min(DAYS, Math.floor(this.clock / DAY) + 1); }
  get session() { return Math.floor((this.clock % DAY) / SESSION); }
  get ballsLeft() { return DAYS * DAY - this.clock; }
  total(side) { return this.innings.reduce((n, i) => n + (i.batting === this.sides[side] ? i.runs : 0), 0); }
  begin(side, target = null) {
    const n = this.innings.length;
    this.innings.push(new Innings(this.sides[side], this.sides[1 - side], { overs: this.format.overs, target, title: `${ORD[n]} innings` }));
    this.describe();
  }
  record(e) {
    const breakBefore = Math.floor(this.clock / SESSION);
    const out = this.inn.record(e);
    if (this.isTest && !e.extra) {
      this.clock++;
      if (this.ballsLeft <= 0) this.inn.closed = true;
      if (Math.floor(this.clock / SESSION) > breakBefore) out.interval = this.clock % DAY === 0 ? `Stumps, day ${this.clock / DAY}` : this.clock % DAY === SESSION ? 'Lunch' : 'Tea';
    }
    this.describe();
    return out;
  }
  describe() {
    if (!this.isTest) return;
    const i = this.inn, a = this.sides.indexOf(i.batting), lead = this.total(a) - this.total(1 - a);
    i.dayText = `Day ${this.day}`;
    const when = ['Morning', 'Afternoon', 'Evening'][this.session];
    i.status = i.target !== null ? `${i.batting.name} need ${Math.max(0, i.target - i.runs)} more, ${Math.ceil(this.ballsLeft / 6)} overs left`
      : this.innings.length === 1 ? `${when} session` : `${when}. ${i.batting.name} ${lead > 0 ? `lead by ${lead}` : lead < 0 ? `trail by ${-lead}` : 'are level'}`;
  }
  // Lead of the side that has just bowled out the other, when it may enforce the follow-on.
  get followOn() { return this.isTest && this.innings.length === 2 && this.innings[1].done && this.ballsLeft > 0 && this.innings[0].runs - this.innings[1].runs >= 200; }

  // Call when an innings is done. Starts the next one, or sets this.result.
  advance(enforceFollowOn = false) {
    const n = this.innings.length, last = this.inn, bat = this.sides.indexOf(last.batting), fld = 1 - bat;
    if (!this.isTest) {
      if (n === 1) this.begin(1, last.runs + 1);
      else this.result = limitedResult(this.innings[0], last);
      return;
    }
    if (last.target !== null && last.runs >= last.target) { this.result = `${last.batting.name} win by ${plural(10 - last.wickets, 'wicket')}`; return; }
    if (n === 4 && last.wickets >= 10) {
      const d = last.target - 1 - last.runs;
      this.result = d === 0 ? 'Match tied' : `${last.bowling.name} win by ${plural(d, 'run')}`;
      return;
    }
    if (n === 3 && last.wickets >= 10 && this.total(fld) > this.total(bat)) { this.result = `${last.bowling.name} win by an innings and ${plural(this.total(fld) - this.total(bat), 'run')}`; return; }
    this.clock += TURNAROUND;
    if (n === 4 || this.ballsLeft <= 0) { this.clock = Math.min(this.clock, DAYS * DAY); this.result = 'Match drawn'; return; }
    if (n === 1) this.begin(1);
    else if (n === 2) this.begin(enforceFollowOn ? 1 : 0);
    else this.begin(fld, this.total(bat) - this.total(fld) + 1);
  }

  // Would a sensible captain declare now?
  shouldDeclare() {
    const i = this.inn, n = this.innings.length;
    if (!this.isTest || i.target !== null || i.over.length) return false;
    const me = this.sides.indexOf(i.batting), lead = this.total(me) - this.total(1 - me), left = this.ballsLeft / 6;
    if (n === 1) return i.runs > 575 || (this.day >= 3 && i.runs > 380);
    if (n === 2) return lead > 260;
    return lead > 420 || (lead > 220 && lead > left * 3.3 && left > 40);
  }

  save() {
    return JSON.stringify({ v: 1, key: this.key, clock: this.clock, result: this.result, sides: this.sides.map((s) => s.id),
      innings: this.innings.map(({ batting, bowling, ...rest }) => ({ ...rest, side: this.sides.indexOf(batting) })) });
  }
  // sideOf(id, isTest) returns a side for a team id.
  static load(text, sideOf) {
    const d = JSON.parse(text);
    if (d.v !== 1 || !FORMATS[d.key]) throw new Error('Unknown save');
    const m = Object.create(Match.prototype);
    Object.assign(m, { key: d.key, clock: d.clock, result: d.result, sides: d.sides.map((id) => sideOf(id, d.key === 'test')) });
    m.innings = d.innings.map(({ side, ...rest }) => Object.assign(Object.create(Innings.prototype), rest, { batting: m.sides[side], bowling: m.sides[1 - side] }));
    return m;
  }
}

export function limitedResult(first, second) {
  if (second.runs >= second.target) {
    const left = second.maxBalls - second.balls;
    return `${second.batting.name} win by ${plural(10 - second.wickets, 'wicket')}${left ? `, ${plural(left, 'ball')} left` : ''}`;
  }
  const d = first.runs - second.runs;
  return d === 0 ? 'Match tied' : `${first.batting.name} win by ${plural(d, 'run')}`;
}
