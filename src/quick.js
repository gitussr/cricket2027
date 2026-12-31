// Plays balls without showing them, using the same physics as the visible game.
import * as S from './sim.js';
import { DELIVERIES, batSkill } from './teams.js';
import { NEW_BALL } from './match.js';

// Difficulty adjusted for how good the two sides are.
export function matchUp(diff, bat, bowl) {
  const b = 0.6 + 0.4 * bat.rating, f = 0.6 + 0.4 * bowl.rating;
  return { ...diff, window: diff.window * b, aiSigma: (diff.aiSigma * (0.55 + 0.45 * f)) / b, catching: diff.catching * f };
}

// The ball swings when new, and turns more as a Test pitch wears.
export function condition(ball, match) {
  const i = match.inn;
  const age = (match.isTest ? (i.balls % NEW_BALL) / 6 : i.balls / 6 * (50 / (i.overs || 50)) );
  const swing = age < 14 ? 1.2 : age < 40 ? 0.85 : 0.6;
  const turn = match.isTest ? 0.8 + match.day * 0.12 : 1;
  const skill = 0.6 + 0.4 * i.bowling.rating;
  return { ...ball, swing: ball.swing * swing * skill, turn: ball.turn * turn * skill, kph: Math.round(ball.kph * (0.96 + 0.04 * i.bowling.rating)) };
}

// 0 = shut up shop, 1 = swing at everything.
export function aggression(match) {
  const i = match.inn;
  if (match.isTest) {
    const left = match.ballsLeft / 6;
    if (i.target !== null) { const need = (i.target - i.runs) / Math.max(1, left); return need > 6 ? 0.02 : S.clamp(need * 0.13, 0.08, 0.6); }
    const me = match.sides.indexOf(i.batting), lead = match.total(me) - match.total(1 - me);
    return match.innings.length === 3 && lead > 180 ? 0.45 : 0.16;
  }
  const left = Math.max(1, i.maxBalls - i.balls), gone = 1 - left / i.maxBalls;
  const par = { 10: 9.5, 20: 8.2, 50: 5.6 }[i.overs] ?? 8;
  const rr = i.target !== null ? ((i.target - i.runs) / left) * 6 : par;
  const wickets = i.wickets / 10 - gone; // positive when wickets are going too fast
  const base = i.overs >= 50 ? 0.32 : i.overs >= 20 ? 0.45 : 0.5;
  return S.clamp(base + (rr - par) * 0.055 + gone * gone * 0.35 - Math.max(0, wickets) * 0.5, 0.08, 0.95);
}

export function quickBall(match, diff, rng = Math.random) {
  const inn = match.inn, style = inn.bowler.style, d2 = matchUp(diff, inn.batting, inn.bowling);
  const a = S.aiDelivery(DELIVERIES[style].map((b) => condition(b, match)), style, d2, rng);
  const d = S.makeDelivery(a.ball, a.px, a.pz, d2.pace);
  const c = S.aiShot(d, batSkill(inn.striker, inn.batting.rating), aggression(match), d2, rng, 0.7, match.format.care);
  const e = { runs: 0 };
  const r = c.leave ? { hit: false } : S.playShot(d, c.id, c.loft, c.dt, d2, rng);
  if (r.hit) {
    const field = match.isTest ? (inn.wickets > 6 || inn.balls % NEW_BALL < 120 ? 'Attacking' : 'Balanced') : 'Balanced';
    const list = S.fieldFor(field, style === 'spin');
    const p = S.planFielding(S.simulateBall(d.contact, r), list, d2, rng);
    if (p.caught) {
      e.wicket = 'caught';
      const pool = inn.bowling.players.filter((_, i) => i !== inn.bowler.i && i !== inn.bowling.keeper);
      e.by = p.fielder === 0 ? inn.bowling.players[inn.bowling.keeper] : p.fielder === 1 ? inn.bowler.name : pool[p.fielder - 2];
    } else { e.boundary = p.boundary; e.runs = p.boundary || S.safeRuns(p); if (!p.boundary && e.runs && rng() < 0.0025) { e.wicket = 'run out'; e.runs--; } }
    if (e.runs) e.angle = r.angle;
  } else if (r.playedOn || S.hitsStumps(d)) e.wicket = !r.playedOn && S.isLbw(d, rng) ? 'lbw' : 'bowled';
  else if (S.isWide(d)) e.extra = 'wd';
  const out = match.record(e);
  if (out.overDone && !inn.done) inn.newOver();
  return { ...out, e };
}
