// Pure cricket physics and fielding maths. No rendering, so it can be tested in Node.
// Metres and seconds. The pitch runs along z: bowler's stumps at -10.06, batter's at +10.06.
// Every batter is right-handed, so +x is the off side.
export const G = 9.81;
export const STUMPS_Z = 10.06;
export const CONTACT_Z = 8.9;
export const BOUNDARY = 66;
export const DT = 1 / 60;
export const SWING_LEAD = 0.14; // time from key press to bat meeting ball
export const RUN_TIME = 2.45;

export const DIFFICULTY = {
  easy: { name: 'Club', pace: 0.5, window: 1.4, aiSigma: 0.43, catching: 0.76 },
  medium: { name: 'Domestic', pace: 0.6, window: 1.1, aiSigma: 0.36, catching: 0.8 },
  hard: { name: 'International', pace: 0.72, window: 0.9, aiSigma: 0.3, catching: 0.9 },
};

export const gauss = (r) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- the delivery ----------
export function makeDelivery(ball, px, pz, pace) {
  const x0 = 0.45, y0 = 2.12, z0 = -8.7;
  const v = (ball.kph / 3.6) * pace * (ball.kph < 100 ? 1.18 : 1);
  const T1 = (pz - z0) / v;
  const ax = ball.swing;
  const vx = (px - x0 - 0.5 * ax * T1 * T1) / T1;
  const vy = (0.036 - y0 + 0.5 * G * T1 * T1) / T1;
  const v2 = v * 0.9;
  const T2 = (STUMPS_Z - pz) / v2;
  // Shorter balls rise higher by the time they reach the batter.
  const shortness = clamp((STUMPS_Z - pz) / 10, 0, 1.1);
  const height = 0.1 + shortness * 1.3 + (ball.kick || 0);
  const vy2 = (height - 0.036 + 0.5 * G * T2 * T2) / T2;
  const vx2 = (vx + ax * T1) * 0.85 + ball.turn;
  const at = (t, out = {}) => {
    if (t < T1) {
      out.x = x0 + vx * t + 0.5 * ax * t * t;
      out.y = y0 + vy * t - 0.5 * G * t * t;
      out.z = z0 + v * t;
    } else {
      const u = t - T1;
      out.x = px + vx2 * u;
      out.y = Math.max(0.036, 0.036 + vy2 * u - 0.5 * G * u * u);
      out.z = pz + v2 * u;
    }
    return out;
  };
  const timeAt = (z) => (z < pz ? (z - z0) / v : T1 + (z - pz) / v2);
  const tContact = timeAt(CONTACT_Z);
  return { ball, px, pz, at, timeAt, tContact, tBounce: T1, contact: at(tContact), kph: ball.kph };
}

export const hitsStumps = (d) => {
  const p = d.at(d.timeAt(STUMPS_Z));
  return Math.abs(p.x) < 0.155 && p.y < 0.76;
};
// A ball that would have hit the stumps strikes the pads about half the time.
// It cannot be out if it pitched outside leg stump.
export const isLbw = (d, rng) => d.px > -0.15 && d.contact.y < 0.75 && rng() < 0.62;
export const isWide = (d) => Math.abs(d.contact.x) > 0.95 || d.contact.y > 2.05;

// ---------- the shot ----------
// Angles: 0 = straight back past the bowler, + = off side, - = leg side, in degrees.
export const SHOTS = {
  straight: { angle: 0, name: 'Straight drive', kind: 'drive' },
  cover: { angle: 48, name: 'Cover drive', kind: 'drive' },
  cut: { angle: 88, name: 'Cut', kind: 'cut' },
  late: { angle: 142, name: 'Late cut', kind: 'cut' },
  on: { angle: -42, name: 'On drive', kind: 'drive' },
  pull: { angle: -88, name: 'Pull', kind: 'pull' },
  glance: { angle: -138, name: 'Leg glance', kind: 'glance' },
  block: { angle: 0, name: 'Defensive', kind: 'block' },
};
export function shotFromInput(x, y) {
  if (y < 0) return x > 0 ? 'late' : x < 0 ? 'glance' : 'block';
  if (y > 0) return x > 0 ? 'cover' : x < 0 ? 'on' : 'straight';
  return x > 0 ? 'cut' : x < 0 ? 'pull' : 'straight';
}

export const missWindow = (diff) => 0.17 * diff.window;

export function fit(shot, d) {
  const a = Math.abs(shot.angle);
  const x = d.contact.x, h = d.contact.y;
  const full = d.pz > 5.2, short = h > 0.95;
  let f;
  if (a < 60) f = full ? 1 : short ? 0.62 : 0.88;
  else if (a < 115) f = short ? 1 : full ? 0.68 : 0.86;
  else f = 0.88;
  if (shot.angle < -20 && x > 0.32) f -= 0.28;
  if (shot.angle > 20 && x < -0.12) f -= 0.3;
  return f;
}

// dt < 0 means the bat came through early.
export function playShot(d, shotId, loft, dt, diff, rng) {
  const shot = SHOTS[shotId];
  const W = missWindow(diff);
  const off = dt / W;
  const ae = Math.abs(off);
  const label = ae < 0.24 ? 'Perfect' : ae < 0.55 ? (dt < 0 ? 'A touch early' : 'A touch late') : dt < 0 ? 'Too early' : 'Too late';
  if (ae > 1 || Math.abs(d.contact.x) > 1.25 || d.contact.y > 2.1) return { hit: false, label, off };

  const block = shot.kind === 'block';
  const f = fit(shot, d);
  const timing = 1 - Math.pow(ae, 1.5);
  const q = clamp(timing * f * (0.86 + 0.16 * rng()), 0, 1);

  if (!block && ae > 0.6 && rng() < 0.4 * (ae - 0.35) + (1 - f) * 0.28) {
    // Inside edges can hit the stumps; outside edges fly behind.
    if (dt < 0 && rng() < 0.3) return { hit: false, label: 'Chopped on', off, playedOn: true };
    const side = dt > 0 ? 1 : -1;
    const angle = side * (148 + rng() * 26);
    return { hit: true, edge: true, label: 'Edged', off, q: 0.15, angle, ...velocity(angle, 13 + rng() * 9, 2 + rng() * 17) };
  }
  if (block) {
    const angle = gauss(rng) * 28;
    return { hit: true, label, off, q, angle, ...velocity(angle, 2.5 + rng() * 3, -6) };
  }
  const angle = shot.angle + off * 26 + gauss(rng) * 4;
  const behind = Math.abs(shot.angle) > 115;
  let speed = (loft ? 13 + 21.5 * q : 10 + 25 * q) * (behind ? 0.8 : 1);
  // Perfect timing to a ball that suits the shot always has the legs.
  if (loft && !behind && ae < 0.24 && f > 0.8) speed = Math.max(speed, 34.5);
  const elev = loft ? 27 + rng() * 9 + (1 - q) * 20 : -3 + rng() * 6 + (1 - q) * 7 * rng();
  return { hit: true, label, off, q, angle, loft, ...velocity(angle, speed, elev) };
}
function velocity(angleDeg, speed, elevDeg) {
  const a = (angleDeg * Math.PI) / 180, e = (elevDeg * Math.PI) / 180;
  return { speed, vx: Math.sin(a) * Math.cos(e) * speed, vy: Math.sin(e) * speed, vz: -Math.cos(a) * Math.cos(e) * speed };
}

// ---------- ball flight after contact ----------
export function simulateBall(p, v) {
  let { x, z } = p, y = Math.max(0.08, p.y);
  let { vx, vy, vz } = v;
  let bounced = false, crossed = -1, six = false;
  const frames = [];
  for (let i = 0; i < 60 * 11; i++) {
    frames.push({ x, y, z, bounced });
    const s = Math.hypot(vx, vy, vz);
    if (y > 0.05 || vy > 0.5) {
      const k = 0.0042 * s * DT;
      vx -= vx * k; vy -= vy * k + G * DT; vz -= vz * k;
    } else {
      const h = Math.hypot(vx, vz), nh = Math.max(0, h - 3.6 * DT);
      if (h < 0.05) break;
      vx *= nh / h; vz *= nh / h; vy = 0; bounced = true;
    }
    x += vx * DT; y += vy * DT; z += vz * DT;
    if (y < 0.036) {
      y = 0.036; bounced = true;
      if (vy < -0.9) { vy *= -0.42; vx *= 0.86; vz *= 0.86; } else vy = 0;
    }
    if (crossed < 0 && Math.hypot(x, z) > BOUNDARY) { crossed = i; six = !bounced; }
    if (crossed >= 0 && i > crossed + 70) break;
  }
  return { frames, crossed, six };
}

// ---------- fielding ----------
const at = (name, deg, r) => ({ name, x: Math.sin((deg * Math.PI) / 180) * r, z: -Math.cos((deg * Math.PI) / 180) * r });
export const FIELDS = {
  Attacking: [{ name: 'Slip', x: 2.1, z: 18 }, { name: 'Gully', x: 6, z: 16 }, at('Point', 84, 27), at('Cover', 50, 29), at('Mid-off', 16, 31), at('Mid-on', -16, 31), at('Midwicket', -52, 28), at('Square leg', -92, 27), at('Fine leg', -150, 55)],
  Balanced: [{ name: 'Slip', x: 2.1, z: 18 }, at('Point', 84, 29), at('Cover', 46, 30), at('Mid-off', 14, 33), at('Long-on', -20, 59), at('Midwicket', -50, 30), at('Deep square leg', -92, 58), at('Fine leg', -146, 48), at('Deep cover', 64, 59)],
  Defensive: [at('Third man', 148, 56), at('Deep point', 94, 59), at('Deep cover', 55, 60), at('Long-off', 17, 60), at('Long-on', -17, 60), at('Deep midwicket', -55, 60), at('Deep square leg', -95, 59), at('Fine leg', -146, 50), at('Extra cover', 35, 28)],
};
export function fieldFor(name, spin) {
  return [
    { name: 'Keeper', x: 0.35, z: spin ? 12.2 : 18.6, keeper: true },
    { name: 'Bowler', x: 0.9, z: -7.4, bowler: true },
    ...FIELDS[name].map((f) => ({ ...f })),
  ];
}

export const FIELD_SPEED = 6.6;
const DIVE = 1.0; // extra reach at full stretch

// Work out who gets to the ball, when, and whether it is caught.
export function planFielding(sim, fielders, diff, rng) {
  const end = sim.crossed >= 0 ? sim.crossed : sim.frames.length - 1;
  const chances = [], misses = [];
  fielders.forEach((f, k) => {
    const reach = f.keeper ? 1.35 : 1.1, react = f.keeper ? 0.18 : 0.34, speed = f.keeper || f.bowler ? 5 : FIELD_SPEED;
    let stand = -1, dive = -1;
    for (let i = 4; i <= end && stand < 0; i++) {
      const b = sim.frames[i];
      if (b.y > 2.5) continue;
      const gap = Math.hypot(f.x - b.x, f.z - b.z) - reach - Math.max(0, i * DT - react) * speed;
      if (gap <= 0) stand = i;
      else if (dive < 0 && gap <= DIVE && i > 14 && b.y < 1.3) dive = i;
    }
    // Only go to ground when staying up would not do.
    const down = dive >= 0 && (stand < 0 || stand - dive > 45);
    if (down) chances.push({ k, i: dive, dive: true });
    if (stand >= 0 && !down) chances.push({ k, i: stand });
  });
  chances.sort((a, b) => a.i - b.i);
  for (const { k, i, dive } of chances) {
    const f = fielders[k], b = sim.frames[i], t = i * DT;
    const run = Math.hypot(f.x - b.x, f.z - b.z);
    const stretch = dive ? 1 : clamp(run / (Math.max(0, t - 0.3) * FIELD_SPEED + 1), 0, 1);
    const miss = () => misses.push({ k, i, t, x: b.x, z: b.z, dive });
    if (!b.bounced) {
      let p = diff.catching * (1 - 0.35 * stretch) * (dive ? 0.6 : 1);
      if (t < 0.55) p *= f.keeper || f.name === 'Slip' || f.name === 'Gully' ? 0.8 : 0.35;
      if (rng() < p) return { fielder: k, i, t, caught: true, dive, x: b.x, z: b.z, tBack: t + 1, misses };
      if (t < 0.9 || dive) { miss(); continue; } // burst through the hands
      return ground(k, i, t + 1.1, b, { dropped: true, misses });
    }
    if (dive && rng() < 0.55) { miss(); continue; }
    if (t < 1.1 && !f.keeper && rng() < 0.36 + 0.3 * stretch) { miss(); continue; } // beaten in the infield
    return ground(k, i, t, b, { dive, misses });
  }
  if (sim.crossed >= 0) return { boundary: sim.six ? 6 : 4, i: sim.crossed, t: sim.crossed * DT, chaser: nearest(fielders, sim.frames[sim.crossed]), misses };
  const b = sim.frames[end], k = nearest(fielders, b);
  const run = Math.hypot(fielders[k].x - b.x, fielders[k].z - b.z) / FIELD_SPEED + 0.34;
  return ground(k, end, Math.max(end * DT, run), b, { misses });
}
function ground(fielder, i, t, b, extra) {
  const toBat = Math.hypot(b.x, b.z - STUMPS_Z), toBowl = Math.hypot(b.x, b.z + STUMPS_Z);
  const target = toBat < toBowl ? 1 : -1;
  const dist = Math.min(toBat, toBowl);
  const tThrow = t + (extra.dive ? 1.0 : 0.5);
  return { fielder, i, t, x: b.x, z: b.z, target, tThrow, tBack: tThrow + dist / 26, ...extra };
}
export function nearest(fielders, b) {
  let best = 0, d = 1e9;
  fielders.forEach((f, k) => {
    const e = Math.hypot(f.x - b.x, f.z - b.z);
    if (!f.keeper && e < d) { d = e; best = k; }
  });
  return best;
}
export const safeRuns = (plan, margin = 0.2) => (plan.boundary || plan.caught ? 0 : clamp(Math.floor((plan.tBack - margin) / RUN_TIME), 0, 3));

// ---------- computer players ----------
export function aiDelivery(options, pace, diff, rng) {
  const ball = options[Math.floor(rng() * options.length)];
  const r = rng();
  const spin = pace === 'spin';
  let pz = spin ? 5 + rng() * 2.4 : r < 0.18 ? 8 + rng() * 0.7 : r < 0.42 ? 0.2 + rng() * 1.8 : 3.2 + rng() * 3.2;
  // A good share of balls are pitched up at the stumps.
  const atStumps = rng() < 0.4;
  if (atStumps) pz = spin ? 5.4 + rng() * 1.8 : 4.2 + rng() * 2.6;
  const line = atStumps ? (rng() - 0.5) * 0.24 : rng() < 0.015 ? (rng() < 0.6 ? 1 : -0.9) : (rng() - 0.35) * 0.62;
  // Aim so that the ball ends up on the chosen line after it moves off the pitch.
  const probe = makeDelivery(ball, 0, pz, diff.pace);
  const px = clamp(line - probe.contact.x, -1.35, 1.35);
  return { ball, px, pz };
}

// care: 0 = twenty-over hitting, 1 = Test match patience
export function aiShot(d, skill, aggression, diff, rng, quality = 0.7, care = 0) {
  const { x, y } = d.contact;
  if (isWide(d) && rng() < 0.85) return { leave: true };
  const pick = (...a) => a[Math.floor(rng() * a.length)];
  const attack = rng() < (0.35 + aggression * 0.5) * (1 - 0.6 * care);
  if (!attack && x > 0.34 && rng() < 0.55 * care) return { leave: true };
  let id;
  if (!attack && rng() < 0.4 + 0.46 * care) id = 'block';
  else if (y > 0.95) id = x > 0.25 ? pick('cut', 'late', 'cut') : pick('pull', 'pull', 'glance');
  else if (x > 0.25) id = pick('cover', 'cover', 'cut', 'straight');
  else if (x < -0.1) id = pick('on', 'glance', 'pull');
  else id = pick('straight', 'on', 'cover');
  const loft = id !== 'block' && attack && rng() < (0.12 + aggression * 0.5) * (1 - 0.8 * care);
  const sigma = missWindow(diff) * Math.max(diff.aiSigma, 0.42 * care) * (1.45 - 0.6 * skill) * (0.72 + 0.6 * quality) * (loft ? 1.12 : 1) * (id === 'block' ? 0.85 : 1) * (1 - 0.1 * care);
  return { id, loft, dt: gauss(rng) * sigma };
}
