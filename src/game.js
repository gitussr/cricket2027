// Match flow: ties the physics (sim.js), scoring (match.js), 3D players and UI together.
import * as THREE from 'three';
import * as S from './sim.js';
import { TEAMS, DELIVERIES, batSkill, pickSide } from './teams.js';
import { Match, SESSION, NEW_BALL } from './match.js';
import { Film } from './film.js';
import { matchUp, condition, aggression, quickBall } from './quick.js';
import { Player } from './player.js';
import { initAudio, setMuted, sfx } from './audio.js';
import { input } from './input.js';
import { ui } from './ui.js';

const V3 = THREE.Vector3;
const rng = Math.random;
const SAVE = 'cricket2027-match';
const RUNUP = 1.75;
const BAT_POS = { x: -0.55, z: 8.95 };
const NON_POS = { x: -1.7, z: -9.2 };
const pick = (a) => a[Math.floor(rng() * a.length)];

const LINES = {
  0: ['No run.', 'Straight to the fielder.', 'Good fielding, nothing there.'],
  1: ['They jog through for one.', 'Worked away for a single.', 'One added to the total.'],
  2: ['Good running, two taken.', 'Into the gap, and they come back for two.'],
  3: ['Three! Excellent running.', 'They push hard and get three.'],
  4: ['Races away to the rope.', 'No need to run for that one.', 'Beats the field. Four more.'],
  6: ['That is a long way back!', 'Clean as you like, into the crowd.', 'Launched into the stands!'],
  miss: ['Beaten!', 'Past the bat.', 'Swing and a miss.'],
  leave: ['Left alone.', 'Watches it go by.'],
  dropped: ['Put down! A life for the batter.', 'It has gone to ground. Big chance missed.'],
};

export class Game {
  constructor(scene, camera, stadium) {
    Object.assign(this, { scene, camera, stadium, phase: 'menu', time: 0, t: 0, paused: false, camMode: 0, muted: false, field: 'Balanced', fielders: [], sel: 0 });
    this.look = new V3(0, 6, 0);
    this.camLook = new V3(0, 6, 0);
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.052, 20, 14), new THREE.MeshStandardMaterial({ color: '#fdfaf0', emissive: '#8d8778', roughness: 0.4 }));
    this.ball.castShadow = true;
    scene.add(this.ball);
    // A short trail keeps the ball easy to follow.
    this.trailN = 16;
    this.trail = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.034, 1, 8, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: '#fff6dc', transparent: true, opacity: 0.26, depthWrite: false }), this.trailN);
    this.trail.frustumCulled = false;
    this.trailPts = [];
    scene.add(this.trail);
    this.marker = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.23, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff4a36', transparent: true, opacity: 0.95, depthWrite: false }));
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.06, 20).rotateX(-Math.PI / 2), ring.material);
    this.marker.add(ring, dot);
    this.marker.position.y = 0.03;
    scene.add(this.marker);
    this.marker.visible = false;

    input.playing = () => this.phase !== 'menu' && this.phase !== 'card' && !this.paused;
    input.onAction = (a) => this.action(a);
    document.addEventListener('visibilitychange', () => { if (document.hidden && input.playing()) this.togglePause(); });
  }

  // ---------- set-up ----------
  toMenu() {
    this.phase = 'menu'; this.paused = false;
    this.clearPlayers(); this.stadium.setGround(ui.settings.ground); this.stadium.setDay(false);
    this.marker.visible = false; this.ball.visible = false; this.trail.visible = false;
    ui.menu(() => this.start(), (what) => {
      if (what === 'gfx') this.onGraphics?.();
      if (what === 'ground') this.stadium.setGround(ui.settings.ground);
      if (what === 'team' || what === 'ground') {
        const a = TEAMS[ui.settings.you], b = TEAMS[ui.settings.opp];
        this.stadium.dressCrowd(this.renderer, a, b);
        this.stadium.drawBoards(`${a.name} v ${b.name}`);
      }
    }, this.saved());
  }
  start() {
    if (TEAMS[ui.settings.you].banned || TEAMS[ui.settings.opp].banned) return this.toMenu();
    initAudio();
    const s = ui.settings, isTest = s.overs === 'test';
    const you = pickSide(TEAMS[s.you], isTest), opp = pickSide(TEAMS[s.opp], isTest);
    this.you = you;
    this.base = S.DIFFICULTY[s.diff];
    this.ground = s.ground;
    this.match = new Match(...(s.first === 'bat' ? [you, opp] : [opp, you]), s.overs);
    this.openInnings();
  }
  // ---------- saved matches ----------
  store() {
    if (!this.match || this.match.result) return;
    try { localStorage.setItem(SAVE, JSON.stringify({ match: this.match.save(), you: this.you.id, ground: this.ground, diff: ui.settings.diff })); } catch { /* Storage can be full or disabled. */ }
  }
  saved() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE));
      if (!d) return null;
      const match = Match.load(d.match, (id, t) => pickSide(TEAMS.find((x) => x.id === id), t));
      const [a, b] = match.sides;
      if (match.sides.some((x) => TEAMS.find((t) => t.id === x.id).banned)) return null; // kept until the ban is lifted
      return { text: `${a.name} v ${b.name}, ${match.format.name}${match.isTest ? `, day ${match.day}` : ''}`, go: () => {
        initAudio();
        this.ground = d.ground; this.match = match; this.you = match.sides.find((x) => x.id === d.you) || a;
        this.base = S.DIFFICULTY[d.diff] || S.DIFFICULTY.medium;
        // Saved between the last ball of an innings and the next one.
        if (match.inn.done) { this.openInnings(); this.endInnings(); } else this.openInnings(true);
      } };
    } catch { this.forget(); return null; }
  }
  forget() { try { localStorage.removeItem(SAVE); } catch { /* Nothing to clear. */ } }

  openInnings(resumed) {
    const m = this.match, inn = (this.inn = m.inn), n = m.innings.length;
    this.userBats = inn.batting === this.you;
    this.diff = matchUp(this.base, inn.batting, inn.bowling);
    this.camMode = 0;
    this.userField ??= 'Balanced';
    this.over = false; // an over is complete but the next has not been set up
    const [home, away] = m.sides.map((x) => TEAMS.find((t) => t.id === x.id));
    this.stadium.setGround(this.ground);
    this.stadium.setDay(m.isTest);
    this.stadium.dressCrowd(this.renderer, home, away);
    this.stadium.drawBoards(`${home.name} v ${away.name}`);
    this.ball.material.color.set(m.isTest ? '#8f1420' : '#fdfaf0');
    this.ball.material.emissive.set(m.isTest ? '#2a0306' : '#8d8778');
    this.trail.material.color.set(m.isTest ? '#ff9d8a' : '#fff6dc');
    this.buildPlayers(inn.batting, inn.bowling);
    ui.showHud(); ui.kph = 0;
    ui.touchLabels(this.userBats);
    const length = m.isTest ? 'Test match' : `${inn.overs} overs`;
    this.announce(inn.batting.name, resumed ? `${inn.runs}/${inn.wickets}. Play resumes.` : inn.target ? `Chasing ${inn.target}${m.isTest ? '' : ` from ${inn.overs} overs`}` : n === 1 ? `Batting first, ${length}` : inn.title);
  }
  // Show a banner over a wide shot, then carry on with the next ball.
  announce(big, line) {
    this.resetBall();
    ui.hint('');
    ui.score(this.inn, this.userBats);
    ui.call(big, line);
    this.setPhase('intro');
  }
  clearPlayers() {
    for (const p of this.all || []) { this.scene.remove(p.group); p.dispose(); }
    this.all = []; this.fielders = []; this.striker = this.non = null;
  }
  buildPlayers(bat, bowl) {
    this.clearPlayers();
    const add = (o) => { const p = new Player(o); this.scene.add(p.group); this.all.push(p); return p; };
    const look = (t, i) => ({ name: t.back[i], num: t.nums[i], look: t.looks[i], seed: i, tattoo: t.tattoo[i], team: t.name, sponsor: t.sponsor, hard: t.shirt, ...t.kit, pants: t.kit.shirt });
    this.fielders = S.fieldFor(this.field, false).map((f, i) => { const n = this.playerIndex(i); return { ...f, n, home: { x: f.x, z: f.z }, p: add({ ...look(bowl, n), role: f.keeper ? 'keeper' : 'fielder' }) }; });
    const pairs = {};
    this.batter = (i) => pairs[i] ||= add({ ...look(bat, i), role: 'batter' });
    this.takeGuard();
    this.umpire = add({ shirt: '#d5dde8', trim: '#2b3350', pants: '#191c2a', role: 'umpire', look: 'f', seed: 3, style: 9 });
    this.umpire.pos.set(-0.25, 0, -12.6);
  }
  // Put the right people at the crease and hand the ball to the current bowler.
  takeGuard() {
    const a = this.inn;
    for (const p of [this.striker, this.non]) if (p) p.group.visible = false;
    this.striker = this.batter(a.striker); this.non = this.batter(a.nonStriker);
    this.striker.group.visible = this.non.group.visible = true;
    const b = this.fielders[1], f = this.fielders.find((x) => x.n === a.bowler.i);
    if (f && f !== b) { [b.p, f.p] = [f.p, b.p]; [b.n, f.n] = [f.n, b.n]; }
  }
  // Which squad member stands in fielding slot k (0 keeper, 1 bowler).
  playerIndex(k) {
    const { bowling, bowler } = this.inn;
    if (k < 2) return k ? bowler.i : bowling.keeper;
    return bowling.players.map((_, i) => i).filter((i) => i !== bowling.keeper && i !== bowler.i)[k - 2];
  }
  setField(name) {
    this.field = name;
    S.fieldFor(name, this.inn.bowler.style === 'spin').forEach((f, i) => Object.assign(this.fielders[i], { name: f.name, home: { x: f.x, z: f.z } }));
  }

  setPhase(p) { this.phase = p; this.t = 0; }

  resetBall() {
    this.takeGuard();
    this.stadium.resetWickets();
    this.setField(this.userBats ? pick(this.match.isTest ? ['Attacking', 'Attacking', 'Balanced'] : ['Attacking', 'Balanced', 'Balanced', 'Defensive']) : this.userField);
    for (const f of this.fielders) { f.x = f.home.x; f.z = f.home.z; f.p.pos.set(f.x, 0, f.z); f.p.turn(Math.atan2(-f.x, 8 - f.z)); f.ph = 0; f.act = null; }
    this.striker.pos.set(BAT_POS.x, 0, BAT_POS.z); this.striker.turn(Math.PI / 2);
    this.non.pos.set(NON_POS.x, 0, NON_POS.z); this.non.turn(0.1);
    this.umpire.turn(0);
    this.sig = null;
    this.swing = null; this.shot = null; this.plan = null; this.d = null; this.release = null;
    this.ai = null; this.outcome = null; this.scored = false; this.timingHidden = false;
    this.run = { done: 0, u: 0, on: false, want: false, out: false };
    this.trailPts.length = 0; this.trail.visible = false; this.ball.visible = true;
    this.marker.visible = false;
    ui.timing(null, 0); ui.meter(null); ui.bowlPanel(null);
  }

  nextBall() {
    this.resetBall();
    ui.call('');
    ui.score(this.inn, this.userBats);
    const list = this.deliveries();
    if (this.userBats) {
      ui.hint('<div><kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> aim</div><div><kbd>Space</kbd> ground shot</div><div><kbd>X</kbd> lofted shot</div><div><kbd>R</kbd> extra run</div>');
      this.next = S.aiDelivery(list, this.inn.bowler.style, this.diff, rng);
      this.setPhase('ready');
    } else {
      ui.hint('');
      this.sel = Math.min(this.sel, list.length - 1);
      this.aim = { x: 0.12, z: this.inn.bowler.style === 'spin' ? 5.8 : 4.6 };
      this.panel();
      this.setPhase('aim');
    }
  }
  // What the current bowler can bowl, given the age of the ball and the pitch.
  deliveries() { return DELIVERIES[this.inn.bowler.style].map((b) => condition(b, this.match)); }
  changeBowler() {
    if (this.userBats || this.phase !== 'aim' || !this.inn.changeBowler()) return;
    this.nextBall();
  }
  panel() {
    const list = this.deliveries();
    ui.bowlPanel({ bowler: this.inn.bowler.name, list, sel: this.sel, field: this.field, onPick: (i) => { this.sel = i; this.panel(); }, onField: () => this.cycleField(),
      onBowler: this.inn.over.length ? null : () => this.changeBowler(),
      info: this.match.isTest ? `Ball ${Math.floor((this.inn.balls % NEW_BALL) / 6)} overs old` : '' });
  }
  cycleField() {
    if (this.userBats || this.phase !== 'aim') return;
    const k = Object.keys(S.FIELDS);
    this.setField(k[(k.indexOf(this.field) + 1) % k.length]);
    this.userField = this.field;
    this.panel();
  }

  // ---------- controls ----------
  action(a) {
    if (a === 'pause') return this.togglePause();
    if (a === 'mute') { this.muted = !this.muted; setMuted(this.muted); const b = ui.root.querySelector('.tools [data-t=mute]'); if (b) b.textContent = this.muted ? 'Sound off' : 'Sound on'; return; }
    if (!input.playing()) return;
    if (a === 'cam') { this.camMode = (this.camMode + 1) % 3; return; }
    if (this.phase === 'result' && this.t > 0.7 && (a === 'ground' || a === 'loft')) { this.t = 99; return; }
    if (this.phase === 'intro' && a === 'ground') { this.t = 99; return; }
    if (this.userBats) {
      if ((a === 'ground' || a === 'loft') && !this.swing && (this.phase === 'flight' || (this.phase === 'runup' && this.t > RUNUP - 0.15))) {
        const { x, y } = input.dir;
        const now = this.phase === 'flight' ? this.t : this.t - RUNUP;
        this.startSwing(S.shotFromInput(x, y), a === 'loft', now + S.SWING_LEAD - this.d.tContact, now);
      }
      if (a === 'run' && this.phase === 'live' && !this.run.on && !this.plan.boundary && !this.plan.caught) this.run.want = true;
    } else {
      if (this.phase === 'aim') {
        const n = DELIVERIES[this.inn.bowler.style].length;
        if (/^d\d$/.test(a)) { this.sel = Math.min(n - 1, +a[1]); this.panel(); }
        if (a === 'loft') { this.sel = (this.sel + 1) % n; this.panel(); }
        if (a === 'field' || a === 'run') this.cycleField();
        if (a === 'bowler') this.changeBowler();
        if (a === 'ground') { ui.bowlPanel(null); this.setPhase('runup'); }
      } else if (this.phase === 'runup' && a === 'ground' && this.release === null && this.t > 0.25) this.release = this.t / RUNUP;
    }
  }
  startSwing(id, loft, dt, start) { this.swing = { id, loft, dt, start, kind: S.SHOTS[id].kind }; }
  togglePause() {
    if (this.phase === 'menu' || this.phase === 'card') return;
    if (this.paused) { ui.root.querySelector('.cards').hidden = true; this.paused = false; return; }
    this.paused = true;
    const m = this.match, inn = this.inn, sim = (text, stop) => ({ text, group: 'sim', go: () => this.simulate(text, stop) });
    const start = inn.balls, over = Math.floor(start / 6), seg = Math.floor(m.clock / SESSION);
    ui.pause([
      { text: 'Resume', main: true, go: () => { this.paused = false; } },
      sim('Simulate this over', () => Math.floor(inn.balls / 6) > over),
      sim('Simulate 10 overs', () => Math.floor(inn.balls / 6) >= over + 10),
      ...(m.isTest ? [sim('Simulate to next break', () => Math.floor(m.clock / SESSION) > seg)] : []),
      sim('Simulate innings', () => false),
      ...(m.isTest && this.userBats && inn.target === null ? [{ text: 'Declare innings', group: 'match', go: () => { this.paused = false; this.closeOver(); inn.declared = true; this.endInnings(); } }] : []),
      { text: 'Save and quit', group: 'match', go: () => { this.closeOver(); this.store(); this.toMenu(); } },
      { text: 'Restart match', group: 'match', go: () => { this.paused = false; this.forget(); this.restart(); } },
    ], inn);
  }
  // Same teams and format as the current match, not whatever the menu now says.
  restart() {
    const [a, b] = this.match.sides;
    this.match = new Match(a, b, this.match.key);
    this.openInnings();
  }
  closeOver() { if (this.over && !this.inn.done) this.inn.newOver(); this.over = false; }
  simulate(what, stop) {
    this.paused = false;
    this.closeOver();
    const m = this.match, inn = this.inn, before = inn.balls;
    for (let i = 0; i < 6000 && !inn.done && !stop(); i++) {
      if (!this.userBats && m.shouldDeclare()) { inn.declared = true; break; }
      quickBall(m, this.base, rng);
    }
    this.store();
    this.wicketFell = false; this.liveT = undefined; this.held = null; this.stopBall = null;
    if (inn.done) { this.resetBall(); return this.endInnings(); }
    const n = Math.floor((inn.balls - before) / 6);
    this.announce(`${inn.batting.id} ${inn.runs}/${inn.wickets}`, n ? `${n} over${n > 1 ? 's' : ''} later` : 'End of the over');
  }

  // ---------- ball release and contact ----------
  makeUserDelivery() {
    const ball = this.deliveries()[this.sel];
    const r = this.release ?? 1;
    this.noBall = r > 0.94 && this.release !== null;
    const err = r < 0.78 ? 0.78 - r : r > 0.9 ? r - 0.9 : 0;
    this.quality = this.release === null ? 0.1 : S.clamp(1 - err * 3.2, 0.1, 1);
    const wild = (1 - this.quality) * 0.55;
    const px = S.clamp(this.aim.x + S.gauss(rng) * wild * 0.6, -1.4, 1.4);
    const pz = S.clamp(this.aim.z + S.gauss(rng) * wild * 3, -1, 9.2);
    return S.makeDelivery({ ...ball, turn: ball.turn * (0.5 + this.quality * 0.6), swing: ball.swing * (0.5 + this.quality * 0.6) }, px, pz, this.diff.pace);
  }
  releaseBall() {
    if (!this.userBats) {
      this.d = this.makeUserDelivery();
      this.ai = S.aiShot(this.d, batSkill(this.inn.striker, this.inn.batting.rating), aggression(this.match), this.diff, rng, this.quality, this.match.format.care);
      ui.meter(null);
      const q = this.quality;
      ui.hint(`<div>${this.noBall ? 'Overstepped: no-ball' : this.release === null ? 'No release: loose ball' : q > 0.97 ? 'Perfect release' : q > 0.7 ? 'Good release' : 'Off target'}</div>`);
    }
    ui.speed(Math.round(this.d.kph + (rng() - 0.5) * 6));
    this.setPhase('flight');
    this.bounced = false; this.resolved = false;
    this.trail.visible = true;
  }

  resolveContact() {
    this.resolved = true;
    const sw = this.swing, d = this.d;
    const pads = !this.noBall && S.hitsStumps(d) && S.isLbw(d, rng);
    if (!sw) { this.lbw = pads; this.miss = d.contact.y < 2.1 && !S.isWide(d) ? 'leave' : 'miss'; return; }
    const r = S.playShot(d, sw.id, sw.loft, sw.dt, this.diff, rng);
    if (this.userBats) ui.timing(r.label, r.off);
    if (!r.hit) { this.miss = 'miss'; this.lbw = pads && !r.playedOn; this.playedOn = r.playedOn; if (r.playedOn) sfx.edge(); return; }
    this.shot = r;
    r.edge ? sfx.edge() : sfx.bat(r.q);
    this.sim = S.simulateBall(d.contact, r);
    const list = this.fielders.map((f) => ({ name: f.name, keeper: f.keeper, bowler: f.bowler, x: f.p.pos.x, z: f.p.pos.z }));
    this.plan = S.planFielding(this.sim, list, this.diff, rng);
    this.plan.start = list;
    // No-balls cannot be caught.
    if (this.plan.caught && this.noBall) { const b = this.sim.frames[this.plan.i]; this.plan = { fielder: this.plan.fielder, i: this.plan.i, t: this.plan.t, x: b.x, z: b.z, target: 1, tThrow: this.plan.t + 0.6, tBack: this.plan.t + 0.6 + Math.hypot(b.x, b.z - 10) / 25, start: list }; }
    this.aiRuns = S.safeRuns(this.plan);
    if (this.plan.boundary === 6) sfx.cheer(0.5);
    ui.hint(this.userBats && !this.plan.boundary ? '<div><kbd>R</kbd> push for an extra run</div>' : '');
    this.setPhase('live');
  }

  // ---------- result ----------
  finish(e, big, line, cls = '', level = 0.1) {
    if (this.scored) return;
    this.scored = true;
    if (this.noBall && !e.extra) { e.extra = 'nb'; if (e.wicket && e.wicket !== 'run out') { delete e.wicket; big = 'No-ball'; line = 'Saved by the no-ball.'; cls = ''; } else line = `No-ball. ${line}`; }
    this.noBall = false;
    if (this.shot && e.runs) e.angle = this.shot.angle;
    const who = this.inn.bat[this.inn.striker];
    const before = who.runs;
    this.outcome = this.match.record(e);
    this.over = this.outcome.overDone;
    if (!e.wicket && before < 50 && who.runs >= 50) line = `Fifty for ${who.name}, from ${who.balls} balls!`;
    if (!e.wicket && before < 100 && who.runs >= 100) line = `A hundred for ${who.name}, from ${who.balls} balls!`;
    if (e.wicket) line = `${who.name} ${who.how}, ${who.runs} from ${who.balls}`;
    ui.score(this.inn, this.userBats);
    ui.call(big, line, cls);
    ui.hint('');
    sfx.cheer(level);
    this.stadium.excite = Math.max(this.stadium.excite, level * 1.3);
    this.sig = e.wicket ? 'out' : e.extra === 'nb' ? 'nb' : e.extra === 'wd' ? 'wide' : e.boundary === 6 ? 'six' : e.boundary === 4 ? 'four' : null;
    this.wicketFell = !!e.wicket;
    this.cutStumps = e.wicket === 'bowled';
    this.wait = e.wicket ? 4.4 : e.boundary ? 3.4 : 1.15;
    this.endPhaseT = this.t;
    this.prevPhase = this.phase;
    this.setPhase('result');
  }
  afterBall() {
    const inn = this.inn, m = this.match;
    if (inn.done) { this.over = false; return this.endInnings(); }
    const stop = this.outcome.interval;
    if (this.over) {
      this.closeOver();
      this.store();
      if (!this.userBats && m.shouldDeclare()) {
        inn.declared = true;
        ui.call('Declared', `${inn.batting.name} close on ${inn.runs}/${inn.wickets}.`);
        return this.endInnings();
      }
    }
    if (stop) return this.announce(stop, `${inn.batting.name} ${inn.runs}/${inn.wickets}. ${inn.status}`);
    this.nextBall();
  }
  endInnings() {
    this.setPhase('card');
    ui.call(''); ui.timing(null, 0); ui.hint(''); ui.bowlPanel(null);
    this.marker.visible = false;
    const m = this.match, inn = this.inn;
    const proceed = (enforce) => { m.advance(enforce); m.result ? this.finishMatch() : (this.openInnings(), this.store()); };
    this.store();
    if (m.followOn && inn.bowling === this.you) {
      const lead = m.innings[0].runs - inn.runs;
      return ui.card(inn, { result: `You lead by ${lead}`, note: 'You can make them bat again straight away.', buttons: [
        { text: 'Bat again', go: () => proceed(false) }, { text: 'Enforce the follow-on', main: true, go: () => proceed(true) },
      ] });
    }
    const enforce = m.followOn;
    m.advance(enforce);
    if (m.result) return this.finishMatch();
    this.store();
    const next = m.inn, me = m.sides.indexOf(next.batting), lead = m.total(me) - m.total(1 - me);
    const result = next.target ? `${next.batting.name} need ${next.target} to win${m.isTest ? '' : ` from ${next.overs} overs`}`
      : enforce ? `${next.batting.name} must follow on, ${-lead} behind`
      : m.innings.length === 2 ? `${inn.batting.name} ${inn.declared ? 'declare on' : 'all out for'} ${inn.runs}` : `${next.batting.name} ${lead >= 0 ? `lead by ${lead}` : `trail by ${-lead}`}`;
    ui.card(inn, { result, note: m.isTest ? `Day ${m.day}, ${Math.ceil(m.ballsLeft / 6)} overs left in the match` : '', buttons: [{ text: `Start ${next.batting.name}'s innings`, main: true, go: () => this.openInnings() }] });
  }
  finishMatch() { this.forget(); this.showResult(this.inn); }
  showResult(show) {
    const m = this.match, k = m.isTest ? { First: '1st', Second: '2nd', Third: '3rd', Fourth: '4th' } : null;
    this.stadium.excite = 1; sfx.cheer(1);
    ui.card(show, { result: m.result, buttons: [
      ...m.innings.filter((i) => i !== show).map((i) => ({ text: k ? `${i.batting.id} ${k[i.title.split(' ')[0]]}` : `${i.batting.name} card`, go: () => this.showResult(i) })),
      { text: 'Menu', go: () => this.toMenu() },
      { text: 'Play again', main: true, go: () => this.restart() },
    ] });
  }

  // ---------- per frame ----------
  // The opening shot. Drawn once in advance so that it starts without a stutter.
  prepareFilm(render) {
    const s = ui.settings, film = (this.film = new Film(this.scene, this.camera, this.stadium, s.you, s.opp));
    film.root.visible = true; film.place(1.5, 1); render();
    film.root.visible = false; this.lastPh = '';
    return { play: ({ onHit }) => { film.start(onHit); return { stop: () => this.endFilm() }; } };
  }
  endFilm() { this.film?.dispose(); this.film = null; this.lastPh = ''; }
  update(real) {
    if (this.film?.on) { this.film.update(real); return this.stadium.update(real, this.film.focus); }
    const paused = this.paused;
    let dt = paused ? 0 : real;
    // Brief slow motion when a wicket falls.
    if (this.phase === 'result' && this.wicketFell && this.t < 0.45) dt *= 0.35;
    this.time += dt; this.t += dt;
    if (!paused) this[`on_${this.phase}`]?.(dt);
    if (this.phase !== 'menu' && !paused) { this.animate(dt); this.drawMap(); }
    this.moveCamera(paused ? 0 : real);
    this.stadium.update(paused ? 0 : real, this.phase === 'menu' ? { x: 0, z: 0 } : { x: this.camLook.x, z: this.camLook.z });
  }

  on_intro() { if (this.t > 2.6) this.nextBall(); }
  on_ready() {
    if (this.t > 0.9) {
      const n = this.next;
      this.d = S.makeDelivery(n.ball, n.px, n.pz, this.diff.pace);
      this.marker.position.set(n.px, 0.03, n.pz); this.marker.visible = true;
      this.setPhase('runup');
    }
  }
  on_aim(dt) {
    const { x, y } = input.dir;
    // The bowling camera looks down +z, so screen right is -x.
    this.aim.x = S.clamp(this.aim.x - x * dt * 1.5, -1.35, 1.35);
    this.aim.z = S.clamp(this.aim.z + y * dt * 5, -0.5, 9.2);
    this.marker.visible = true; this.marker.position.set(this.aim.x, 0.03, this.aim.z);
  }
  on_runup() {
    if (!this.userBats) ui.meter(this.release ?? this.t / RUNUP);
    if (this.t >= RUNUP) { const over = this.t - RUNUP; this.releaseBall(); this.t = over; }
  }
  on_flight() {
    const d = this.d, t = this.t;
    if (!this.bounced && t > d.tBounce) { this.bounced = true; sfx.bounce(); }
    if (this.ai && !this.ai.leave && !this.swing && t >= Math.max(0, d.tContact - S.SWING_LEAD + this.ai.dt)) this.startSwing(this.ai.id, this.ai.loft, this.ai.dt, t);
    if (!this.resolved && t >= d.tContact) {
      // A swing started late still counts if the ball has not gone past yet.
      if (this.ai && !this.ai.leave && !this.swing) this.startSwing(this.ai.id, this.ai.loft, this.ai.dt, t);
      this.resolveContact();
      if (this.phase === 'live') return;
    }
    if (this.lbw && t >= d.tContact + 0.04) {
      this.lbw = false; sfx.glove();
      this.stopBall = { ...d.at(d.tContact + 0.04), y: 0.05 };
      return this.finish({ runs: 0, wicket: 'lbw' }, 'LBW!', '', 'out', 0.9);
    }
    if (this.resolved) {
      const tS = d.timeAt(S.STUMPS_Z);
      if (t >= tS && !this.checked) {
        this.checked = true;
        if (this.playedOn || S.hitsStumps(d)) {
          sfx.stumps(); this.stadium.breakWicket(0, 1, 1);
          this.checked = false; const on = this.playedOn; this.playedOn = false;
          this.stopBall = { ...d.at(tS + 0.12), y: 0.05 };
          return this.finish({ runs: 0, wicket: 'bowled' }, 'Bowled!', on ? 'Chopped on.' : '', 'out', 0.9);
        }
      }
      const k = this.fielders[0], tk = d.timeAt(k.home.z - 0.5);
      if (t >= tk) {
        this.checked = false; sfx.glove();
        this.held = this.fielders[0];
        if (S.isWide(d)) this.finish({ runs: 0, extra: 'wd' }, 'Wide', 'One extra.', '', 0.1);
        else this.finish({ runs: 0 }, '', pick(LINES[this.miss]), '', this.miss === 'miss' ? 0.22 : 0.05);
      }
    }
  }
  on_live(dt) {
    const p = this.plan, t = this.t, r = this.run;
    if (t > 1.1 && !this.timingHidden) { this.timingHidden = true; ui.timing(null, 0); }
    if (p.boundary) {
      if (t >= p.t) {
        const six = p.boundary === 6;
        this.liveT = t;
        this.finish({ runs: p.boundary, boundary: p.boundary }, six ? 'Six!' : 'Four!', pick(LINES[p.boundary]), six ? 'six' : 'four', six ? 1 : 0.7);
      }
      return;
    }
    if (p.caught) {
      if (t >= p.t) { sfx.glove(); this.liveT = t; this.finish({ runs: 0, wicket: 'caught', by: this.fieldName(p.fielder) }, 'Caught!', '', 'out', 0.95); }
      return;
    }
    if (p.dropped && !this.dropSaid && t > this.plan.i * S.DT) { this.dropSaid = true; ui.call('Dropped!', pick(LINES.dropped)); sfx.cheer(0.45); }
    // Safe runs are taken for you; R asks for one more.
    if (!r.on) {
      const auto = r.done < this.aiRuns && t + S.RUN_TIME + 0.12 < p.tBack;
      if ((auto || r.want) && t > 0.25 && r.done < 3 && t < p.tBack) { r.on = true; r.u = 0; r.want = false; }
    } else {
      r.u += dt / S.RUN_TIME;
      if (r.u >= 1) { r.on = false; r.u = 0; r.done++; }
    }
    if (t >= p.tBack) {
      this.liveT = t; this.dropSaid = false;
      const end = p.target > 0 ? 0 : 1;
      if (r.on) {
        sfx.stumps(); this.stadium.breakWicket(end, p.target > 0 ? 1 : -1, 0.8);
        return this.finish({ runs: r.done, wicket: 'run out' }, 'Run out!', '', 'out', 0.95);
      }
      sfx.glove();
      this.finish({ runs: r.done }, r.done ? `${r.done} run${r.done > 1 ? 's' : ''}` : '', p.dropped ? pick(LINES.dropped) : pick(LINES[r.done]), '', r.done * 0.08);
    }
  }
  on_result(dt) {
    if (this.liveT !== undefined && this.t < 90) this.liveT += this.wicketFell && this.t < 0.45 ? 0 : dt;
    if (this.t > this.wait) { this.liveT = undefined; this.held = null; this.stopBall = null; this.checked = false; this.dropSaid = false; this.wicketFell = false; this.afterBall(); }
  }
  fieldName(k) {
    return this.inn.bowling.players[this.fielders[k].n];
  }

  // ---------- animation ----------
  runTo(f, x, z, speed, dt) {
    const p = f.p, dx = x - p.pos.x, dz = z - p.pos.z, l = Math.hypot(dx, dz);
    if (l < 0.08) return true;
    const s = Math.min(l, speed * dt);
    p.pos.x += (dx / l) * s; p.pos.z += (dz / l) * s;
    p.face(x, z);
    f.ph = (f.ph || 0) + s * 2.1;
    p.run(f.ph, Math.min(1, speed / 5));
    return l - s < 0.08;
  }
  animate(dt) {
    const T = this.time, ph = this.phase, live = ph === 'live' || (ph === 'result' && this.prevPhase === 'live');
    const lt = ph === 'live' ? this.t : this.liveT ?? 0;
    const b = this.ball.position;

    // Bowler
    const bow = this.fielders[1], spin = this.inn.bowler.style === 'spin';
    const back = spin ? 6 : 15, x0 = 0.62;
    if (ph === 'intro' || ph === 'ready' || ph === 'aim') { bow.p.pos.set(x0, 0, -9.2 - back); bow.p.turn(0); bow.p.idle(T); }
    if (ph === 'runup' || ph === 'flight') {
      const rel = ph === 'runup' ? this.t - RUNUP : this.t;
      // Sprint in, then brake through the delivery stride.
      const zr = -9.2, z = rel < -0.42 ? zr - 1.45 + ((rel + 0.42) / (RUNUP - 0.42)) * (back - 1.45) : rel < 0 ? zr + rel * 3.45 : zr + 2.4 * (1 - Math.exp(-rel * 1.45));
      bow.p.pos.set(x0, 0, z); bow.p.turn(0);
      if (rel < -0.42) bow.p.run(z * 2.1, spin ? 0.6 : 1);
      else if (rel < 0.6) bow.p.bowl(rel < 0 ? rel / 0.42 : rel / 0.6);
      else bow.p.ready(T);
    }

    // Ball
    const inHand = ph === 'intro' || ph === 'ready' || ph === 'aim' || ph === 'runup';
    if (inHand) bow.p.handPos(b);
    else if (ph === 'flight') this.d.at(this.t, b);
    else if (live) this.liveBall(lt, b);
    else if (this.stopBall) b.lerp(this.stopBall, 0.2);
    else if (this.held) this.held.p.handPos(b);

    // Batters
    const st = this.striker, non = this.non;
    if (live && !this.plan.boundary && !this.plan.caught && lt > 0.45 && (this.run.on || this.run.done > 0)) this.moveRunners();
    else {
      const sw = this.swing;
      if (sw && (ph === 'flight' || ph === 'live' || (ph === 'result' && this.t < 0.9))) {
        const since = ph === 'flight' ? this.t - sw.start : live ? S.SWING_LEAD + lt : 99;
        const u = Math.min(2, since < S.SWING_LEAD ? since / S.SWING_LEAD : 1 + (since - S.SWING_LEAD) / 0.3);
        const c = this.d.contact;
        st.swing(sw.kind, u, new V3(-(c.z - BAT_POS.z), c.y, c.x - BAT_POS.x), sw.loft);
      } else if (ph === 'result' && this.shot && !this.wicketFell && this.plan?.boundary && this.t > 0.9) this.plan.boundary === 6 ? st.celebrate(T) : st.idle(T);
      else if (!sw || ph !== 'result') st.stance(T, ph === 'runup' ? S.clamp((this.t - RUNUP + 0.35) / 0.35, 0, 1) : ph === 'flight' ? 1 : 0);
      if (live && this.plan.caught && !this.wicketFell) non.idle(T);
      else if (ph === 'flight') { non.pos.z = NON_POS.z + Math.min(1.5, this.t * 1.8); non.run(this.t * 5, 0.4); } else non.idle(T);
    }

    // Fielders
    const chase = live ? this.plan.fielder ?? this.plan.chaser : -1;
    this.fielders.forEach((f, k) => {
      if (k === 1 && !live) return;
      const p = f.p;
      if (ph === 'result' && this.wicketFell && this.t > 0.35) {
        if (Math.hypot(p.pos.x, p.pos.z - 4) > 5 && Math.hypot(p.pos.x, p.pos.z) < 36) this.runTo(f, bow.p.pos.x * 0.3 + (k % 4) * 0.8, (k % 3) - 2, 5.8, dt);
        else p.celebrate(T + k);
        return;
      }
      if (live && k === chase) return this.moveChaser(f, k, lt, dt);
      if (live && (k === 0 || k === 1) && !this.plan.boundary) {
        // Keeper and bowler cover the stumps for the throw.
        const end = k === 0 ? 1 : -1;
        if (this.runTo(f, 0.5, end * (S.STUMPS_Z + 0.55), 5, dt)) { p.face(b.x, b.z); lt > this.plan.tBack - 0.35 && this.plan.target === end ? p.catchAt(false) : p.ready(T); }
        return;
      }
      const miss = live && this.plan.misses?.find((m) => m.k === k);
      if (miss) return this.moveMiss(f, miss, lt, dt);
      if (live) {
        // Everyone else moves across to back up.
        const x = f.home.x + (b.x - f.home.x) * 0.16, z = f.home.z + (b.z - f.home.z) * 0.16;
        if (lt < 0.35) { p.face(b.x, b.z); p.ready(T); }
        else if (lt > 3.2 || k === 2 || this.runTo(f, x, z, 3.4, dt)) { p.face(b.x, b.z); p.ready(T); }
        return;
      }
      if (k === 0) {
        p.pos.set(f.home.x, 0, f.home.z); p.face(0, 0);
        if (ph === 'flight' && this.t > this.d.tContact - 0.1) {
          const at = this.d.at(this.d.timeAt(f.home.z - 0.5));
          const wide = S.clamp(at.x, -2.6, 2.6) - f.home.x, near = Math.abs(wide) < 1.3;
          p.pos.x += (near ? wide : wide - Math.sign(wide) * 1.4) * S.clamp((this.t - this.d.tContact + 0.1) * 4, 0, 1);
          if (near) p.catchAt(at.y > 1.5);
          else { p.face(p.pos.x + wide, p.pos.z - 0.4); p.dive(S.clamp(1 - (this.d.timeAt(f.home.z - 0.5) - this.t) / 0.34, 0, 1)); }
        } else if (ph === 'result' && this.held === f) p.catchAt(false); else p.crouch(T);
        return;
      }
      if (ph === 'aim' && Math.hypot(f.home.x - p.pos.x, f.home.z - p.pos.z) > 0.1) { this.runTo(f, f.home.x, f.home.z, 14, dt); return; }
      p.face(0, 9);
      // Walk in with the bowler, then a small hop as the ball reaches the bat.
      if (ph === 'runup' && Math.hypot(f.home.x, f.home.z - 9) > 14) {
        const u = this.t / RUNUP, l = Math.hypot(f.home.x, f.home.z - 9), s = u * 1.6;
        p.pos.set(f.home.x - (f.home.x / l) * s, 0, f.home.z - ((f.home.z - 9) / l) * s);
        u < 0.85 ? p.run((s + k) * 2.1, 0.3) : p.ready(T);
      } else if (ph === 'runup' || ph === 'flight') p.ready(T, ph === 'flight' ? Math.max(0, 1 - Math.abs(this.t - this.d.tContact + 0.06) / 0.13) : 0);
      else p.idle(T);
    });

    this.umpire.group.position.x = -0.25;
    ph === 'result' && this.sig && this.t > 0.3 ? this.umpire.signal(this.sig, T) : this.umpire.idle(T);

    for (const p of this.all) if (p.group.visible) p.commit(dt);
    this.updateTrail(ph === 'flight' || ph === 'live');
    if (this.marker.visible) {
      const s = 1 + Math.sin(T * 6) * 0.06; this.marker.scale.set(s, 1, this.userBats ? s : s * 2.2);
      if (ph === 'flight' && this.t > this.d.tBounce + 0.1) this.marker.visible = false;
    }
  }
  // Where the ball is t seconds after contact, including the throw back.
  liveBall(t, out) {
    const p = this.plan, F = this.sim.frames;
    if (!p.boundary && t >= p.i * S.DT) {
      const f = this.fielders[p.fielder].p;
      if (!p.caught && t > p.tThrow) {
        const u = Math.min(1, (t - p.tThrow) / (p.tBack - p.tThrow)), tz = p.target * S.STUMPS_Z, d = Math.hypot(p.x, p.z - tz);
        return out.set(p.x + (0.15 - p.x) * u, 1.6 - u * 0.9 + Math.sin(u * Math.PI) * d * 0.07, p.z + (tz - p.z) * u);
      }
      if (p.dropped && t < p.t) { const u = Math.min(1, (t - p.i * S.DT) / 0.4); return out.set(p.x + u * 0.5, Math.max(0.04, 1.4 * (1 - u * u)), p.z + u * 0.4); }
      if (t >= p.t) return f.handPos(out);
    }
    const x = Math.max(0, t / S.DT), i = Math.min(F.length - 1, Math.floor(x)), n = F[Math.min(F.length - 1, i + 1)], a = F[i], k = i === F.length - 1 ? 0 : x - i;
    return out.set(a.x + (n.x - a.x) * k, a.y + (n.y - a.y) * k, a.z + (n.z - a.z) * k);
  }
  moveChaser(f, k, t, dt) {
    const p = this.plan, me = f.p, b = this.ball.position, s = p.start[k];
    if (p.boundary) {
      const e = this.sim.frames[p.i], l = Math.hypot(e.x, e.z), g = 63.5 / l;
      if (t < 0.4) { me.face(b.x, b.z); me.ready(this.time); } else if (this.runTo(f, e.x * g, e.z * g, S.FIELD_SPEED, dt)) { me.face(b.x, b.z); me.idle(this.time); }
      return;
    }
    const tGet = p.i * S.DT, high = this.sim.frames[p.i].y > 1.35;
    if (t < p.t) {
      // Stand just outside the ball so that it arrives in the hands.
      const dx = p.x - s.x, dz = p.z - s.z, l = Math.hypot(dx, dz) || 1, stop = Math.max(0, l - (p.dive ? 1.55 : 0.45));
      const r = Math.min(0.3, tGet * 0.3), v = S.clamp((t - r) / Math.max(0.05, Math.max(tGet, p.t * 0.9) - r - 0.05), 0, 1);
      const u = v < 0.24 ? (v * v) / (0.48 * 0.88) : (v - 0.12) / 0.88; // accelerate, then hold top speed
      if (p.dive && tGet - t < 0.34) {
        me.pos.set(s.x + (dx / l) * stop * u, 0, s.z + (dz / l) * stop * u);
        me.face(p.x, p.z); me.dive(1 - (tGet - t) / 0.34); return;
      }
      const nx = s.x + (dx / l) * stop * u, nz = s.z + (dz / l) * stop * u;
      const moved = Math.hypot(nx - me.pos.x, nz - me.pos.z);
      me.pos.set(nx, 0, nz);
      if (u > 0 && u < 1 && moved > 0.012) { f.ph = (f.ph || 0) + moved * 2.1; me.face(p.x, p.z); me.run(f.ph, S.clamp(moved / dt / 5, 0.3, 1)); if (tGet - t < 0.22) p.caught ? me.catchAt(high) : me.scoop(); }
      else { me.face(b.x, b.z); tGet - t < 0.35 ? (this.sim.frames[p.i].y > 0.6 ? me.catchAt(high) : me.scoop()) : me.ready(this.time); }
    } else if (p.dive) {
      if (p.caught) me.dive(Math.min(1.9, 1 + (t - p.t) * 1.1));
      else if (t < p.tThrow - 0.25) me.dive(1 + ((t - p.t) / (p.tThrow - 0.25 - p.t)));
      else if (t < p.tThrow + 0.35) { me.face(0, p.target * 10); me.throwBall((t - p.tThrow + 0.25) / 0.4); } else me.idle(this.time);
    } else if (p.caught) me.catchAt(high);
    else if (t < p.t + 0.22) me.scoop();
    else if (t < p.tThrow + 0.35) { me.face(0, p.target * 10); me.throwBall((t - p.t - 0.22) / 0.4); }
    else me.idle(this.time);
  }
  // A fielder who goes for the ball and does not stop it.
  moveMiss(f, m, t, dt) {
    const me = f.p, s = this.plan.start[m.k], b = this.ball.position, dx = m.x - s.x, dz = m.z - s.z, l = Math.hypot(dx, dz) || 1;
    const stop = Math.max(0, l - (m.dive ? 1.5 : 0.6)), r = Math.min(0.3, m.t * 0.3);
    if (t < m.t) {
      const u = S.clamp((t - r) / Math.max(0.05, m.t - r), 0, 1), nx = s.x + (dx / l) * stop * u, nz = s.z + (dz / l) * stop * u;
      const moved = Math.hypot(nx - me.pos.x, nz - me.pos.z);
      me.pos.set(nx, 0, nz); me.face(m.x, m.z);
      f.ph = (f.ph || 0) + moved * 2.1;
      if (m.dive && m.t - t < 0.34) me.dive(1 - (m.t - t) / 0.34);
      else if (m.t - t < 0.22) me.scoop();
      else moved > 0.012 ? me.run(f.ph, S.clamp(moved / dt / 5, 0.3, 1)) : me.ready(this.time);
    } else if (t < m.t + (m.dive ? 1.1 : 0.3)) m.dive ? me.dive(1 + (t - m.t) / 1.1) : me.scoop();
    else { me.face(b.x, b.z); me.idle(this.time); }
  }
  moveRunners() {
    const r = this.run, A = -8.6, B = 8.6;
    const flip = r.done % 2 === 1;
    const u = r.on ? r.u : 0;
    const from = flip ? A : B, to = flip ? B : A;
    const z1 = from + (to - from) * u, z2 = to + (from - to) * u;
    this.striker.pos.set(-1.35, 0, z1); this.non.pos.set(-2.3, 0, z2);
    const d = Math.sign(to - from);
    this.striker.turn(d > 0 ? 0 : Math.PI);
    this.non.turn(d > 0 ? Math.PI : 0);
    // Full-length dive for the crease when the throw is close.
    const tight = r.on && u > 0.87 && Math.abs(this.plan.tBack - this.t) < 0.45 && this.phase === 'live';
    if (tight) { const end = this.plan.target > 0; const a = (to > 0) === end ? this.striker : this.non, c = a === this.striker ? this.non : this.striker; a.dive((u - 0.87) / 0.13); c.run(u * 36); }
    else if (r.on) { this.striker.run(u * 36); this.non.run(u * 36 + 1); } else { this.striker.idle(this.time); this.non.idle(this.time); }
  }
  updateTrail(on) {
    const pts = this.trailPts, m = new THREE.Matrix4();
    if (on) { pts.unshift(this.ball.position.clone()); pts.length = Math.min(pts.length, this.trailN); } else pts.pop();
    for (let i = 0; i < this.trailN; i++) {
      // One tapering segment from each recorded point to the next
      const p = pts[i + 1], n = pts[i];
      if (p && n) {
        const d = n.clone().sub(p), l = d.length() || 1e-4, s = 1 - i / this.trailN;
        m.compose(p, new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.divideScalar(l)), new V3(s, l, s));
      } else m.makeScale(0, 0, 0);
      this.trail.setMatrixAt(i, m);
    }
    this.trail.instanceMatrix.needsUpdate = true;
  }

  drawMap() {
    const pre = ['ready', 'runup', 'flight'].includes(this.phase) && this.userBats;
    let aim = null, label = '';
    if (pre && !this.swing) { const { x, y } = input.dir, s = S.SHOTS[S.shotFromInput(x, y)]; label = s.name; aim = s.kind === 'block' ? null : s.angle; }
    else if (this.swing) { const s = S.SHOTS[this.swing.id]; label = s.name; aim = s.kind === 'block' ? null : s.angle; }
    else if (!this.userBats) label = `${this.field} field`;
    ui.map(this.fielders.map((f) => f.p.pos), this.phase === 'live' || this.phase === 'result' ? this.ball.position : null, aim, label);
  }

  // ---------- cameras ----------
  moveCamera(dt) {
    const cam = this.camera, ph = this.phase, want = new V3(), look = new V3();
    let fov = 40, k = 4;
    const narrow = cam.aspect < 1 ? 1.35 : 1;
    if (ph === 'menu' || ph === 'card') {
      const a = this.menuA = (this.menuA ?? 0.6) + dt * 0.035;
      want.set(Math.sin(a) * 52, 15 + Math.sin(a * 0.7) * 4, Math.cos(a) * 52); look.set(-Math.cos(a) * -14, 9, Math.sin(a) * -14);
      fov = 52; k = 1.6;
    } else if (ph === 'intro') {
      const a = -0.5 + this.t * 0.22; want.set(Math.sin(a) * 30, 7 + this.t, Math.cos(a) * 30); look.set(0, 3, 0); fov = 46; k = 3;
    } else if (ph === 'live' || (ph === 'result' && this.prevPhase === 'live')) {
      const b = this.ball.position, r = Math.hypot(b.x, b.z);
      if (this.plan.caught && ph === 'result') { const f = this.fielders[this.plan.fielder].p.pos, l = Math.hypot(f.x, f.z) || 1; want.set(f.x - (f.x / l) * 9, 2.6, f.z - (f.z / l) * 9); look.set(f.x, 1.3, f.z); fov = 36; k = 3; }
      else {
        const s = S.clamp(r / 60, 0, 1);
        want.set(b.x * 0.42, 5 + s * 7, b.z * 0.42 + 15 * (1 - s * 0.55)); look.set(b.x, Math.max(0.6, b.y * 0.5), b.z); fov = 42 - s * 8; k = 3.4;
        if (this.camMode === 2) { want.set(24, 26, 40); fov = 30; }
      }
    } else if (this.camMode === 2) { want.set(13, 9, 24); look.set(0, 0.5, 1); fov = 34; }
    else if (this.userBats === (this.camMode === 0)) {
      cam.aspect < 1 ? (want.set(0.1, 2.9, 17.4), look.set(-0.25, -0.3, -3)) : (want.set(0.55, 2.55, 15.4), look.set(0, 0.75, -3)); fov = 40;
      if (ph === 'result') { look.set(0, 0.7, 8); k = 2; }
    } else {
      want.set(-0.3, 8.2, -33); look.set(0, 0.2, 1.5); fov = 20; k = 5;
    }
    // Bowled: cut to a low camera on the broken stumps.
    const cut = ph === 'result' && this.wicketFell && this.cutStumps;
    if (cut) { want.set(2.3, 1.3, 4.6); look.set(0, 0.75, 9.8); fov = 38; }
    // Close-ups: the batter after a boundary, the bowler after a wicket.
    let hero = null;
    if (ph === 'result' && this.shot && this.plan?.boundary && !this.wicketFell && this.t > 1.35) hero = this.striker;
    if (ph === 'result' && this.wicketFell && this.t > 1.9) hero = this.fielders[1].p;
    if (hero) {
      const a = hero.group.rotation.y + (hero === this.striker ? 0.55 : 0.3), d = 3.1 - (this.t - 1.35) * 0.18;
      want.set(hero.pos.x + Math.sin(a) * d, 1.35, hero.pos.z + Math.cos(a) * d); look.set(hero.pos.x, 1.3, hero.pos.z); fov = 36; k = 14;
    }
    const cutNow = !!hero !== !!this.wasHero; this.wasHero = !!hero;
    if (ph === 'live' && this.t < 0.1) k = 1.5;
    const jump = cutNow || (this.lastPh !== ph && (cut || ph === 'menu' || ph === 'intro' || ph === 'aim' || ph === 'ready')) || !dt;
    if (dt || !this.lastPh) {
      const a = jump ? 1 : 1 - Math.exp(-k * dt);
      cam.position.lerp(want, a); this.camLook.lerp(look, jump ? 1 : 1 - Math.exp(-k * 1.6 * dt));
      cam.fov += (Math.min(75, fov * narrow) - cam.fov) * a;
      cam.lookAt(this.camLook); cam.updateProjectionMatrix();
    }
    this.lastPh = ph;
  }
}
