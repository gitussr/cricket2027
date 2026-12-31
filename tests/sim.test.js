import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/sim.js';
import { Innings, Match, limitedResult, DAY, DAYS } from '../src/match.js';
import { TEAMS, DELIVERIES, pickSide, banNotice } from '../src/teams.js';
import { quickBall } from '../src/quick.js';

const [A, B] = [pickSide(TEAMS[0]), pickSide(TEAMS[1])];
const innings = (overs, target = null) => new Innings(A, B, { overs, target });
function play(match, diff, rng) {
  while (!match.result) {
    while (!match.inn.done) { if (match.shouldDeclare()) match.inn.declared = true; else quickBall(match, diff, rng); }
    match.advance(match.followOn);
  }
  return match;
}

test('delivery pitches where it was aimed', () => {
  for (const list of Object.values(DELIVERIES)) for (const b of list) {
    const d = S.makeDelivery(b, 0.2, 4, 0.6);
    const p = d.at(d.tBounce);
    assert.ok(Math.abs(p.x - 0.2) < 1e-6 && Math.abs(p.z - 4) < 1e-6 && p.y < 0.04);
  }
});
test('short balls bounce higher than full ones', () => {
  const b = DELIVERIES.fast[0];
  assert.ok(S.makeDelivery(b, 0, 0.5, 0.6).contact.y > S.makeDelivery(b, 0, 7, 0.6).contact.y + 0.4);
});
test('a well-timed lofted drive clears the rope, a mistimed one does not', () => {
  const d = S.makeDelivery(DELIVERIES.fast[0], 0, 6.4, 0.6);
  let six = 0, bad = 0;
  const rng = S.makeRng(1);
  for (let i = 0; i < 200; i++) {
    const r = S.playShot(d, 'straight', true, 0, S.DIFFICULTY.medium, rng);
    six += S.simulateBall(d.contact, r).six;
    const m = S.playShot(d, 'straight', true, 0.13, S.DIFFICULTY.medium, rng);
    if (m.hit) bad += S.simulateBall(d.contact, m).six;
  }
  assert.ok(six > 170, `sixes ${six}`);
  assert.equal(bad, 0);
});
test('swinging far too early misses', () => {
  const d = S.makeDelivery(DELIVERIES.fast[0], 0, 5, 0.6);
  assert.equal(S.playShot(d, 'straight', false, -0.5, S.DIFFICULTY.easy, Math.random).hit, false);
});
test('scorekeeping: strike, extras, overs and wickets', () => {
  const i = innings(1);
  i.record({ runs: 1 }); assert.equal(i.striker, 1);
  i.record({ runs: 0, extra: 'wd' }); assert.equal(i.balls, 1); assert.equal(i.runs, 2); assert.equal(i.bat[1].balls, 0);
  i.record({ runs: 0, wicket: 'bowled' }); assert.equal(i.striker, 2); assert.equal(i.bat[1].how.startsWith('b '), true);
  for (let k = 0; k < 4; k++) i.record({ runs: 0 });
  assert.ok(i.done);
});
test('chase ends when the target is reached', () => {
  const a = innings(1); a.record({ runs: 4 });
  const b = new Innings(B, A, { overs: 1, target: 5 }); b.record({ runs: 6, boundary: 6 });
  assert.ok(b.done); assert.match(limitedResult(a, b), /Australia win by 10 wickets, 5 balls left/);
});
test('every team has two full elevens that can bowl a full innings', () => {
  assert.equal(TEAMS.length, 12);
  for (const t of TEAMS) for (const isTest of [false, true]) {
    const s = pickSide(t, isTest);
    assert.equal(new Set(s.players).size, 11, t.name); assert.equal(new Set(s.nums).size, 11, `${t.name} numbers`);
    assert.equal(s.looks.length, 11, `${t.name} looks`); assert.ok(s.keeper >= 0); assert.ok(s.bowlers.length >= 5, t.name);
  }
});
test('nobody bowls two overs running or more than a fifth of a limited innings', () => {
  for (const key of [10, 20, 50]) for (const t of TEAMS) {
    const m = new Match(A, pickSide(t), key), i = m.inn; let last = -1;
    for (let o = 0; o < key; o++) {
      if (o % 3 === 0) i.changeBowler();
      assert.notEqual(i.bowlerIndex, last, `${t.name} ${key} over ${o}`); last = i.bowlerIndex;
      for (let b = 0; b < 6; b++) i.record({ runs: 0 });
      if (!i.done) i.newOver();
    }
    assert.ok(i.bowl.every((b) => b.balls <= i.quota * 6), `${t.name} ${key}: ${i.bowl.map((b) => b.balls / 6)}`);
  }
});
test('Test results: innings win, follow-on, chase, draw', () => {
  const T = () => new Match(pickSide(TEAMS[0], true), pickSide(TEAMS[1], true), 'test');
  const end = (m, runs) => { m.inn.runs = runs; m.inn.wickets = 10; };
  let m = T(); end(m, 500); m.advance(); end(m, 200); assert.ok(m.followOn); m.advance(true);
  assert.equal(m.inn.batting.id, 'AUS'); end(m, 150); m.advance(); assert.equal(m.result, 'India win by an innings and 150 runs');
  m = T(); end(m, 300); m.advance(); end(m, 250); assert.ok(!m.followOn); m.advance(); end(m, 200); m.advance();
  assert.equal(m.inn.target, 251); end(m, 250); m.advance(); assert.equal(m.result, 'Match tied');
  m = T(); end(m, 300); m.advance(); end(m, 250); m.advance(); end(m, 200); m.advance(); end(m, 200); m.advance(); assert.equal(m.result, 'India win by 50 runs');
  m = T(); end(m, 300); m.advance(); end(m, 320); m.advance(); end(m, 100); m.advance(); m.inn.wickets = 4; m.inn.runs = 81; m.advance(); assert.equal(m.result, 'Australia win by 6 wickets');
  m = T(); m.clock = DAY * DAYS - 1; m.record({ runs: 0 }); assert.ok(m.inn.done); m.advance(); assert.equal(m.result, 'Match drawn');
});
test('a saved match carries on exactly where it was', () => {
  const r1 = S.makeRng(3), m = new Match(pickSide(TEAMS[0], true), pickSide(TEAMS[8], true), 'test');
  for (let i = 0; i < 700 && !m.inn.done; i++) quickBall(m, S.DIFFICULTY.medium, r1);
  const c = Match.load(m.save(), (id, t) => pickSide(TEAMS.find((x) => x.id === id), t));
  assert.equal(c.save(), m.save());
  const a = play(m, S.DIFFICULTY.medium, S.makeRng(9)), b = play(c, S.DIFFICULTY.medium, S.makeRng(9));
  assert.equal(a.result, b.result); assert.equal(a.save(), b.save());
});
test('computer scoring is believable in every format', () => {
  const want = { 10: [7, 11, 8, 17], 20: [6.5, 10, 11, 24], 50: [4.5, 6.8, 22, 50], test: [2.6, 4.3, 42, 95] };
  for (const [key, [lo, hi, wlo, whi]] of Object.entries(want)) for (const diff of [S.DIFFICULTY.easy, S.DIFFICULTY.hard]) {
    const rng = S.makeRng(7); let r = 0, b = 0, w = 0;
    for (let n = 0; n < { 10: 30, 20: 16, 50: 7, test: 4 }[key]; n++) { const T = TEAMS[n % 8], U = TEAMS[(n + 3) % 8], t = key === 'test'; for (const i of play(new Match(pickSide(T, t), pickSide(U, t), key), diff, rng).innings) { r += i.runs; b += i.balls; w += i.wickets; } }
    const rpo = (r / b) * 6, bpw = b / w;
    console.log(key, diff.name, 'rpo', rpo.toFixed(2), 'balls/wicket', bpw.toFixed(1));
    assert.ok(rpo > lo && rpo < hi, `${key} rpo ${rpo}`); assert.ok(bpw > wlo && bpw < whi, `${key} balls per wicket ${bpw}`);
  }
});
test('Bangladesh are the weakest side', () => {
  const rng = S.makeRng(21), bd = TEAMS.find((t) => t.id === 'BAN'); let won = 0, n = 0;
  for (const t of TEAMS) if (t !== bd) for (let k = 0; k < 12; k++) { const p = [pickSide(bd), pickSide(t)]; if (k % 2) p.reverse(); won += play(new Match(...p, 10), S.DIFFICULTY.medium, rng).result.startsWith('Bangladesh'); n++; }
  console.log('Bangladesh won', won, 'of', n);
  assert.ok(won / n < 0.33);
  assert.ok(TEAMS.every((t) => t === bd || t.rating > bd.rating));
});
test('Pakistan and Bangladesh are banned for now, nobody else', () => {
  assert.deepEqual(TEAMS.filter((t) => t.banned).map((t) => banNotice(t)).sort(), ['ICC banned Bangladesh', 'ICC banned Pakistan']);
  assert.equal(banNotice(TEAMS[0]), '');
});
