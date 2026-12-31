// A skinned cricketer. Running, idling and celebrating come from motion capture;
// batting, bowling, catching and throwing are keyed poses solved with inverse kinematics.
// Local space: +z is the way the chest faces, +x is the player's left.
import * as THREE from 'three';
import { DATA, kitMaterial } from './rig.js';
import { skinMaterial, skinTone } from './skin.js';
import { moveCloth } from './cloth.js';
import { gearGeometry, makeBat } from './gear.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Qt = () => new THREE.Quaternion();
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const { sin, cos, PI } = Math;

// Quaternion for a frame whose -y runs along dir and whose x is the hinge.
const _q = Qt(), _e = new THREE.Euler();
const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4();
function frame(dir, hinge, out) {
  _y.copy(dir).normalize().negate();
  _x.copy(hinge).addScaledVector(_y, -hinge.dot(_y)).normalize();
  _z.crossVectors(_x, _y);
  return out.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}

let S; // static skeleton facts, filled on first use
function statics() {
  const { bones, ix } = DATA, r = (n) => V(...bones[ix[n]].r);
  S = { ix, n: bones.length, par: bones.map((b) => b.p), rest: bones.map((b) => V(...b.r)), off: [], side: {} };
  bones.forEach((b, i) => S.off.push(b.p < 0 ? V() : S.rest[i].clone().sub(S.rest[b.p])));
  for (const s of ['L', 'R']) {
    const u = r(s + '_Forearm').sub(r(s + '_UpperArm')), f = r(s + '_Hand').sub(r(s + '_Forearm'));
    const h = V().crossVectors(u, f).normalize();
    const t = r(s + '_Calf').sub(r(s + '_Thigh')), c = r(s + '_Foot').sub(r(s + '_Calf'));
    const dir = r(s + '_Finger2').sub(r(s + '_Hand')).normalize(), K = r(s + '_Finger1').sub(r(s + '_Finger4')).normalize();
    const inv = (d, hh) => frame(d, hh, Qt()).invert();
    S.side[s] = {
      l1: u.length(), l2: f.length(), u0: inv(u, h), f0: inv(f, h), t1: t.length(), t2: c.length(), t0: inv(t, V(1, 0, 0)), c0: inv(c, V(1, 0, 0)),
      dir, K, h0: inv(dir, K), curl: K.clone().multiplyScalar(s === 'L' ? -1 : 1), thumb: V(0, 0, 0).crossVectors(r(s + '_Finger01').sub(r(s + '_Finger0')), K).normalize().multiplyScalar(s === 'L' ? -1 : 1),
      ids: ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'].map((n) => ix[`${s}_${n}`]),
      fing: [0, 1, 2, 3, 4].map((k) => [ix[`${s}_Finger${k}`], ix[`${s}_Finger${k}1`], ix[`${s}_Finger${k}2`]]),
    };
  }
}

const REST = { hipY: 0.93, hipX: 0, hipZ: 0, lean: 0, twist: 0, side: 0, hipTurn: 0, headYaw: 0, headPitch: 0, footYaw: 0, yawL: 0, yawR: 0, grip: 0.3, hL: [0.27, 0.86, 0.06], hR: [-0.27, 0.86, 0.06], fL: [0.12, 0.07, 0], fR: [-0.12, 0.07, 0], G: [0, 0.85, 0.3], B: [0, -1, 0], N: [1, 0, 0] };
const KEYS = Object.keys(REST);
const LOOKS = 'abcdef';

export class Player {
  constructor({ shirt, trim, pants, cap = trim, hard = shirt, role = 'fielder', seed = 0, look, name = '', num = '', team = '', style = 0, tattoo = false, sponsor = '', beard }) {
    if (!S) statics();
    this.group = new THREE.Group();
    this.role = role;
    this.group.userData.player = true;
    this.phase = seed * 1.7;
    look ||= LOOKS[seed % LOOKS.length];
    this.bones = DATA.bones.map((b, i) => { const o = new THREE.Bone(); o.position.copy(b.p < 0 ? S.rest[i] : S.off[i]); return o; });
    this.bones.forEach((o, i) => (S.par[i] < 0 ? this.group : this.bones[S.par[i]]).add(o));
    const skel = new THREE.Skeleton(this.bones, S.rest.map((r) => new THREE.Matrix4().makeTranslation(-r.x, -r.y, -r.z)));
    const I = new THREE.Matrix4(), add = (g, m) => {
      const o = new THREE.SkinnedMesh(g, m); o.bind(skel, I); o.castShadow = o.receiveShadow = true;
      o.boundingSphere = new THREE.Sphere(V(0, 1, 0), 1.8); this.group.add(o); return o;
    };
    this.kit = kitMaterial({ tone: role === 'fan' ? undefined : skinTone(seed + num * 7), shirt, trim, pants: pants || shirt, look, name, num, team, style, tattoo, sponsor, long: role === 'umpire' || tattoo ? 0 : seed % 3 === 1 ? 1 : 0 });
    add(DATA.parts.body, this.kit);
    // Spectators are photographed small, so they keep the plain material.
    if (role !== 'fan') this.skin = skinMaterial({ look, seed: seed + num * 7, beard });
    add(DATA.parts['head_' + look], this.skin || (look !== 'e' ? DATA.hair : DATA.heads)[look]);
    const gear = gearGeometry(role === 'fan' && look === 'e' ? 'capfan' : role, DATA.bones, S.ix, hard, trim, cap);
    if (gear) add(gear, DATA.gear);
    if (role === 'batter') { this.bat = makeBat(trim, hard); this.group.add(this.bat); }

    this.p = {}; for (const k of KEYS) this.p[k] = Array.isArray(REST[k]) ? V(...REST[k]) : REST[k];
    this.q = Array.from({ length: S.n }, Qt);   // local rotations about to be shown
    this.old = Array.from({ length: S.n }, Qt); // pose being faded out
    this.R = Array.from({ length: S.n }, Qt);   // rotations in player space
    this.W = Array.from({ length: S.n }, () => V());
    this.root = V(0, S.rest[0].y, 0); this.oldRoot = this.root.clone();
    this.fade = 0; this.fadeLen = 0.16; this.src = '';
    this.idle(0);
    this.commit(1);
  }
  dispose() { this.kit.userData.print?.dispose(); this.kit.dispose(); this.skin?.dispose(); }

  get pos() { return this.group.position; }
  // face() turns the body quickly but not instantly; turn() sets the direction at once.
  face(x, z) { this.yaw = Math.atan2(x - this.pos.x, z - this.pos.z); }
  turn(y) { this.group.rotation.y = y; this.yaw = null; }
  handPos(out, s = 'R') { this.group.updateWorldMatrix(true, true); return this.bones[S.ix[s + '_Finger21']].getWorldPosition(out); }

  // ---------- requests: the last one before commit() wins ----------
  set(o, rate = 14) { this.req = { o: { ...REST, ...o }, rate }; }
  clip(name, t) { this.req = { clip: name, t }; }

  commit(dt) {
    const r = this.req; if (!r) return;
    let spin = 0;
    if (this.yaw != null) {
      const d = Math.atan2(sin(this.yaw - this.group.rotation.y), cos(this.yaw - this.group.rotation.y));
      const k = 1 - Math.exp(-15 * dt); this.group.rotation.y += d * k; spin = d;
    }
    this.free = !!r.o?.free;
    // Runners lean forward with speed and into their turns.
    const f = 1 - Math.exp(-10 * dt), run = r.clip === 'run' ? 0.17 : r.clip === 'jog' ? 0.07 : 0;
    this.tilt = (this.tilt || 0) + (run - (this.tilt || 0)) * f;
    this.bank = (this.bank || 0) + ((run ? clamp(spin, -1, 1) * -0.3 : 0) - (this.bank || 0)) * f;
    const src = r.clip ? (r.clip === 'run' || r.clip === 'jog' || r.clip === 'walk' ? 'move' : r.clip) : 'pose';
    if (src !== this.src) {
      this.old.forEach((q, i) => q.copy(this.q[i])); this.oldRoot.copy(this.root);
      this.fade = this.src ? this.fadeLen : 0;
      if (src === 'pose') this.snap = true;
      this.src = src;
    }
    if (r.clip) this.playClip(r.clip, r.t); else {
      const k = this.snap || r.rate === Infinity ? 1 : 1 - Math.exp(-r.rate * dt), p = this.p;
      for (const n of KEYS) { const v = r.o[n]; if (Array.isArray(v)) { p[n].x += (v[0] - p[n].x) * k; p[n].y += (v[1] - p[n].y) * k; p[n].z += (v[2] - p[n].z) * k; } else p[n] += (v - p[n]) * k; }
      this.snap = false;
      this.solve();
    }
    if (r.clip && (this.tilt > 0.01 || Math.abs(this.bank) > 0.01)) this.q[0].premultiply(_q.setFromEuler(_e.set(this.tilt, 0, this.bank, 'YXZ')));
    if (this.fade > 0) {
      this.fade -= dt;
      const a = ease(1 - this.fade / this.fadeLen);
      if (a < 1) { this.q.forEach((q, i) => q.slerpQuaternions(this.old[i], q.clone(), a)); this.root.lerpVectors(this.oldRoot, this.root.clone(), a); }
    }
    this.bones[0].position.copy(this.root);
    this.bones.forEach((b, i) => b.quaternion.copy(this.q[i]));
    if (this.bat) this.placeBat(r);
    moveCloth(this.kit.userData.cloth, this, S.ix, dt);
  }

  playClip(name, t) {
    const c = DATA.clips[name], loop = c.dist > 0, core = DATA.core, m = core.length;
    let f = t * c.fps; f = loop ? ((f % c.n) + c.n) % c.n : Math.abs(((f + c.n) % (2 * c.n - 2)) - c.n + 1); // others play there and back
    const i = Math.min(c.n - 1, Math.floor(f)), j = loop ? (i + 1) % c.n : Math.min(c.n - 1, i + 1), u = f - i;
    const a = Qt(), b = Qt();
    this.q.forEach((q) => q.identity());
    for (let k = 0; k < m; k++) {
      a.fromArray(c.q, (i * m + k) * 4); b.fromArray(c.q, (j * m + k) * 4);
      this.q[core[k]].slerpQuaternions(a.normalize(), b.normalize(), u);
    }
    this.root.set(0, c.root[i * 3 + 1] + (c.root[j * 3 + 1] - c.root[i * 3 + 1]) * u, loop ? 0 : c.root[i * 3 + 2]);
    const g = this.bat ? 1 : this.role === 'keeper' ? 0.05 : 0.3; this.curl(g, g);
  }

  curl(l, r) {
    for (const [s, a] of [['L', l], ['R', r]]) {
      const d = S.side[s];
      d.fing.forEach((f, k) => f.forEach((id, j) => this.q[id].setFromAxisAngle(k ? d.curl : d.thumb, a * (k ? [1.15, 1.35, 0.9][j] : [0.1, 0.45, 0.5][j]))));
    }
  }

  world(i) { const p = S.par[i]; this.W[i].copy(S.off[i]).applyQuaternion(this.R[p]).add(this.W[p]); return this.W[i]; }

  // Turn the pose parameters into bone rotations.
  solve() {
    const p = this.p, R = this.R, W = this.W, ix = S.ix, E = new THREE.Euler();
    const torso = Qt().setFromEuler(E.set(p.lean, p.twist, p.side, 'YXZ'));
    const pel = R[0].setFromEuler(E.set(p.lean * 0.3, p.twist * 0.45 + p.hipTurn, p.side * 0.3, 'YXZ'));
    this.root.set(p.hipX, p.hipY * 0.963, p.hipZ);
    W[0].copy(this.root);
    [['Spine', 0.3], ['Spine1', 0.68], ['Spine2', 1]].forEach(([n, a]) => { R[ix[n]].slerpQuaternions(pel, torso, a); this.world(ix[n]); });
    const head = R[ix.Head].setFromEuler(E.set(p.headPitch - p.lean * 0.7, p.headYaw - p.twist * 0.6, -p.side * 0.6, 'YXZ')).premultiply(torso);
    R[ix.Neck].slerpQuaternions(torso, head, 0.45); this.world(ix.Neck); this.world(ix.Head);

    const D = V(), Pp = V(), El = V(), h = V(), a = V(), b = V(), hand = V(), dir = V(), N = V();
    for (const s of ['L', 'R']) {
      const d = S.side[s], sg = s === 'L' ? 1 : -1, [cl, ua, fa, ha, th, ca, fo, to] = d.ids;
      const bat = !!this.bat && !this.free;
      // Shoulder girdle follows a raised or reaching hand
      this.world(cl);
      const target = bat ? hand.copy(p.B).normalize().multiplyScalar(s === 'L' ? 0 : 0.115).add(p.G) : hand.copy(s === 'L' ? p.hL : p.hR);
      a.copy(target).sub(W[cl]).applyQuaternion(Qt().copy(torso).invert());
      const up = clamp(a.y / 0.5, -0.2, 1) * 0.42, fw = clamp(a.z / 0.5, -0.4, 1) * 0.3;
      R[cl].copy(torso).multiply(Qt().setFromEuler(E.set(0, -sg * fw, sg * up, 'YXZ')));
      this.world(ua);
      let reach = d.l2 + 0.075;
      if (bat) {
        // Wrap the hand round the handle: knuckles in line with it, fingers across it.
        const B = b.copy(p.B).normalize();
        dir.copy(target).sub(W[ua]); dir.addScaledVector(B, -dir.dot(B)).normalize();
        N.crossVectors(dir, B).multiplyScalar(sg);
        R[ha].copy(frame(dir, B, Qt())).multiply(d.h0);
        target.addScaledVector(dir, -0.082).addScaledVector(N, -0.026);
        reach = d.l2;
      }
      D.subVectors(target, W[ua]);
      const len = clamp(D.length(), 0.14, d.l1 + reach - 0.004); D.normalize();
      const x = (d.l1 * d.l1 - reach * reach + len * len) / (2 * len), y = Math.sqrt(Math.max(0, d.l1 * d.l1 - x * x));
      Pp.set(sg * 0.55, -0.75, -0.55); if (bat) Pp.set(sg * 0.9, -0.55, s === 'L' ? 0.1 : -0.35);
      Pp.applyQuaternion(torso); Pp.addScaledVector(D, -Pp.dot(D)).normalize();
      El.copy(D).multiplyScalar(x).addScaledVector(Pp, y);
      h.crossVectors(Pp, D);
      R[ua].copy(frame(El, h, Qt())).multiply(d.u0);
      a.copy(D).multiplyScalar(len).sub(El);
      R[fa].copy(frame(a, h, Qt())).multiply(d.f0);
      if (!bat) R[ha].copy(R[fa]);

      // Leg
      this.world(th);
      const ft = s === 'L' ? p.fL : p.fR, yaw = p.footYaw + (s === 'L' ? p.yawL : p.yawR);
      D.set(ft.x, ft.y + 0.034, ft.z).sub(W[th]);
      const ll = clamp(D.length(), 0.2, d.t1 + d.t2 - 0.003); D.normalize();
      const lx = (d.t1 * d.t1 - d.t2 * d.t2 + ll * ll) / (2 * ll), ly = Math.sqrt(Math.max(0, d.t1 * d.t1 - lx * lx));
      const ky = yaw * 0.7 + p.twist * 0.15 + sg * 0.14;
      Pp.set(sin(ky), 0.1, cos(ky)); Pp.addScaledVector(D, -Pp.dot(D)).normalize();
      El.copy(D).multiplyScalar(lx).addScaledVector(Pp, ly);
      h.crossVectors(Pp, D);
      R[th].copy(frame(El, h, Qt())).multiply(d.t0);
      a.copy(D).multiplyScalar(ll).sub(El);
      R[ca].copy(frame(a, h, Qt())).multiply(d.c0);
      const lift = clamp((ft.y - 0.07) / 0.3), pitch = ft.z < W[th].z ? lift * 1.1 : -lift * 0.35;
      R[fo].setFromEuler(E.set(pitch, yaw, 0, 'YXZ')); R[to].copy(R[fo]);
    }
    this.q.forEach((q) => q.identity());
    const inv = Qt();
    for (const i of [...DATA.core, S.side.L.ids[7], S.side.R.ids[7]]) { const par = S.par[i]; if (par < 0) this.q[i].copy(R[i]); else this.q[i].copy(inv.copy(R[par]).invert()).multiply(R[i]); }
    this.curl(this.bat && !this.free ? 1 : p.grip, this.bat ? 1 : p.grip);
  }

  placeBat(r) {
    const bat = this.bat;
    if (r.clip || this.free || this.fade > 0) {
      // Carried in the right hand
      this.bones[0].updateWorldMatrix(true, true);
      const hb = this.bones[S.ix.R_Hand], q = hb.getWorldQuaternion(Qt()).premultiply(this.group.getWorldQuaternion(Qt()).invert());
      const d = S.side.R, K = d.K.clone().applyQuaternion(q), dir = d.dir.clone().applyQuaternion(q);
      const at = this.group.worldToLocal(hb.getWorldPosition(V())).addScaledVector(dir, 0.082);
      const B = r.clip || this.free ? K.multiplyScalar(0.55).add(V(-0.12, -0.35, 0.75)).normalize() : this.p.B.clone().normalize();
      at.addScaledVector(B, -0.06);
      this.setBat(at, B, V(1, 0, 0));
    } else this.setBat(this.p.G, this.p.B, this.p.N);
  }
  setBat(G, B, N) {
    const y = B.clone().normalize().negate(), z = N.clone().addScaledVector(y, -N.dot(y)).normalize(), x = V().crossVectors(y, z);
    this.bat.position.copy(G); this.bat.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  }

  // ---------- motion capture ----------
  idle(t) { this.clip(Math.floor(this.phase) % 3 === 2 ? 'idle2' : 'idle', t + this.phase * 3); }
  run(ph, effort = 1) { // ph advances 2.1 for every metre covered
    const n = effort > 0.78 ? 'run' : effort > 0.5 ? 'jog' : 'walk', c = DATA.clips[n];
    this.clip(n, (ph / 2.1 / c.dist) * (c.n / c.fps));
  }
  celebrate(t) { this.clip(this.bat ? 'cheer' : ['cheer', 'cheer2', 'clap'][Math.floor(this.phase) % 3], t + this.phase); }

  // ---------- keyed poses ----------
  // hop: 0..1 lift of the little jump fielders take as the ball is hit
  ready(t, hop = 0) {
    const b = sin(t * 3 + this.phase) * 0.012 + hop * 0.12;
    this.set({ hipY: 0.74 + b, hipZ: -0.16, lean: 0.72, hL: [0.2, 0.62 + b, 0.26], hR: [-0.2, 0.62 + b, 0.26], fL: [0.25, 0.07 + hop * 0.1, 0], fR: [-0.25, 0.07 + hop * 0.1, 0], yawL: 0.25, yawR: -0.25, headPitch: -0.25, grip: 0.35 });
  }
  crouch(t) {
    const b = sin(t * 2 + this.phase) * 0.008;
    this.set({ hipY: 0.42 + b, hipZ: -0.2, lean: 0.62, hL: [0.09, 0.46, 0.4], hR: [-0.09, 0.46, 0.4], fL: [0.22, 0.09, 0.02], fR: [-0.22, 0.09, 0.02], yawL: 0.4, yawR: -0.4, headPitch: -0.45, grip: 0.12 });
  }
  bowl(u) { this.set(keyed(BOWL, u), Infinity); }
  catchAt(high) {
    this.set(high
      ? { hipY: 0.9, lean: -0.1, hL: [0.09, 1.86, 0.3], hR: [-0.09, 1.86, 0.3], fL: [0.17, 0.07, 0.12], fR: [-0.17, 0.07, -0.12], headPitch: -0.5, grip: 0.15 }
      : { hipY: 0.8, hipZ: -0.08, lean: 0.4, hL: [0.09, 1.02, 0.42], hR: [-0.09, 1.02, 0.42], fL: [0.22, 0.07, 0.1], fR: [-0.22, 0.07, -0.1], yawL: 0.2, yawR: -0.2, headPitch: 0.25, grip: 0.15 }, 18);
  }
  // u: 0 = push off, 1 = full stretch on the ground, 2 = back on one knee
  dive(u) { this.set({ ...keyed(DIVE, clamp(u, 0, 2)), free: true }, 45); }
  scoop() { this.set({ hipY: 0.5, hipZ: -0.16, lean: 1.05, hL: [0.08, 0.16, 0.42], hR: [-0.08, 0.14, 0.42], fL: [0.2, 0.07, 0.26], fR: [-0.18, 0.12, -0.36], yawL: 0.2, headPitch: 0, grip: 0.3 }, 18); }
  throwBall(u) { this.set(keyed(THROW, clamp(u)), 40); }
  signal(kind, t) {
    const o = { grip: 0.2 };
    if (kind === 'out') Object.assign(o, { hR: [-0.2, 2.0, 0.14], grip: 0.6 });
    if (kind === 'six') Object.assign(o, { hL: [0.24, 2.05, 0.05], hR: [-0.24, 2.05, 0.05] });
    if (kind === 'four') o.hR = [-0.2 + sin(t * 7) * 0.3, 1.3, 0.45];
    if (kind === 'wide') Object.assign(o, { hL: [0.82, 1.42, 0.05], hR: [-0.82, 1.42, 0.05] });
    if (kind === 'nb') o.hR = [-0.82, 1.42, 0.05];
    this.set(o, 9);
  }

  // Batting. In local space the bowler is at +x and the off side at +z.
  stance(t, lift = 0) {
    const tap = Math.max(0, sin(t * 5)) * 0.03 * (1 - lift), l = ease(lift);
    this.set({
      hipY: 0.85, hipZ: -0.1, lean: 0.42 - l * 0.08, twist: 0.12 - l * 0.22, headYaw: 1.15, headPitch: 0.12,
      fL: [0.21, 0.07, 0.02], fR: [-0.21, 0.07, 0], yawL: 0.25,
      G: [0.03 - l * 0.24, 0.8 + l * 0.27 + tap, 0.3 - l * 0.02], B: [-0.3 - l * 0.45, -0.95 + l * 1.75, 0.02], N: [1, 0, 0.1],
    }, 20);
  }
  // u: 0 = backlift, 1 = contact, 2 = follow-through. ball = contact point in local space.
  swing(kind, u, ball, loft) {
    const K = SWINGS[kind], a = ease(Math.min(1, u)), b = ease(u - 1);
    const hitB = V(...K.B).normalize(), G = V(), B = V();
    const cG = ball.clone().addScaledVector(hitB, -0.56);
    cG.set(clamp(cG.x, -0.3, 0.42), clamp(cG.y, 0.64, 1.4), clamp(cG.z, 0.18, 0.55));
    const endG = V(...K.endG), endB = V(...K.endB);
    if (loft && kind === 'drive') { endG.y += 0.1; endB.set(-0.55, 0.55, -0.6); }
    endB.normalize();
    if (u <= 1) {
      G.lerpVectors(V(-0.21, 1.07, 0.28), cG, a);
      B.lerpVectors(V(-0.75, 0.8, 0.02).normalize(), hitB, a).addScaledVector(V(...K.via), sin(a * PI) * 0.8).normalize();
    } else {
      G.lerpVectors(cG, endG, b);
      B.lerpVectors(hitB, endB, b).addScaledVector(V(...K.via2), sin(b * PI) * 0.8).normalize();
    }
    const st = a * K.stride;
    this.set({
      hipY: 0.85 - a * K.dip, hipX: st * 0.4, hipZ: -0.1 + a * 0.05, lean: 0.34 + a * 0.12 - b * 0.28, twist: -0.1 + a * (0.2 + K.turn * 0.4) + b * K.turn, headYaw: 1.15 - b * 0.4, headPitch: 0.12 + a * 0.1 - b * 0.15,
      fL: [0.21 + st, 0.07 + sin(a * PI) * 0.06, 0.02 + a * K.across], fR: [-0.21, 0.07 + b * 0.06, 0], yawL: 0.25 + a * 0.55, yawR: b * 0.5,
      G: G.toArray(), B: B.toArray(), N: K.N,
    }, 60);
  }
}

const SWINGS = {
  drive: { B: [-0.12, -1, 0.06], N: [1, 0, 0.1], via: [-0.5, -0.6, 0], endG: [0.3, 1.4, 0.18], endB: [0.35, 0.95, -0.25], via2: [0.9, -0.2, 0.1], stride: 0.36, across: 0.16, dip: 0.09, turn: 0.55 },
  pull: { B: [0.25, -0.22, 0.95], N: [1, 0, -0.2], via: [-0.6, 0, 0.5], endG: [0.12, 1.38, 0.16], endB: [-0.35, 0.3, -0.9], via2: [1, 0.1, 0], stride: -0.05, across: -0.12, dip: 0.03, turn: 0.95 },
  cut: { B: [-0.1, -0.2, 0.95], N: [0.6, 0.3, 1], via: [-0.5, 0.2, 0.3], endG: [0.32, 1.25, 0.32], endB: [0.75, 0.5, 0.5], via2: [0.4, -0.1, 0.6], stride: -0.08, across: 0.2, dip: 0.06, turn: 0.2 },
  glance: { B: [0.05, -1, 0.1], N: [0.6, 0, -0.8], via: [-0.5, -0.6, 0], endG: [0.12, 1.05, 0.3], endB: [0.1, -0.7, -0.6], via2: [0, -0.2, 0], stride: 0.08, across: 0.02, dip: 0.02, turn: 0.4 },
  block: { B: [-0.28, -0.95, 0.06], N: [1, -0.2, 0], via: [-0.4, -0.6, 0], endG: [0.16, 0.86, 0.36], endB: [-0.3, -0.95, 0.05], via2: [0, 0, 0], stride: 0.32, across: 0.14, dip: 0.1, turn: 0.05 },
};

// Right-arm action: gather, back foot, front foot, release at 0, follow-through.
const BOWL = [
  [-1, { hipY: 1.02, hipZ: 0.02, lean: -0.05, twist: -0.75, headYaw: 0.5, hL: [0.1, 1.62, 0.36], hR: [-0.08, 1.3, 0.3], fL: [0.1, 0.42, 0.22], fR: [-0.08, 0.24, -0.2] }],
  [-0.62, { hipY: 0.92, hipZ: -0.05, lean: -0.2, twist: -1.15, headYaw: 0.75, hL: [0.16, 2.02, 0.32], hR: [-0.16, 0.92, 0.06], fL: [0.1, 0.38, 0.42], fR: [-0.05, 0.07, -0.18], yawR: -1.1 }],
  [-0.28, { hipY: 0.84, hipZ: 0, lean: -0.14, twist: -0.95, side: -0.08, headYaw: 0.75, hL: [0.24, 1.6, 0.52], hR: [-0.2, 1.2, -0.6], fL: [0.06, 0.07, 0.62], fR: [-0.08, 0.1, -0.4], yawR: -0.9 }],
  [-0.12, { hipY: 0.87, hipZ: 0.05, lean: 0, twist: -0.6, side: -0.16, headYaw: 0.45, hL: [0.3, 1.25, 0.25], hR: [-0.2, 1.84, -0.4], fL: [0.06, 0.07, 0.48], fR: [-0.1, 0.14, -0.5], yawR: -0.7 }],
  [0, { hipY: 0.9, hipZ: 0.08, lean: 0.16, twist: -0.15, side: -0.22, headYaw: 0.1, hL: [0.3, 1.05, -0.05], hR: [-0.1, 2.08, 0.14], fL: [0.06, 0.07, 0.36], fR: [-0.12, 0.2, -0.52], yawR: -0.4 }],
  [0.2, { hipY: 0.88, hipZ: 0.1, lean: 0.5, twist: 0.35, side: -0.18, hL: [0.34, 1.1, -0.35], hR: [-0.02, 1.45, 0.66], fL: [0.06, 0.07, 0.12], fR: [-0.12, 0.34, -0.42] }],
  [0.45, { hipY: 0.84, hipZ: 0.05, lean: 0.85, twist: 0.75, side: -0.08, hL: [0.36, 1.15, -0.5], hR: [0.22, 0.78, 0.42], fL: [0.08, 0.08, -0.12], fR: [-0.12, 0.36, 0.02], headPitch: -0.2 }],
  [0.75, { hipY: 0.84, lean: 0.65, twist: 0.6, hL: [0.34, 1.1, -0.2], hR: [0.26, 0.74, 0.12], fL: [0.09, 0.24, -0.4], fR: [-0.1, 0.09, 0.36], headPitch: -0.3 }],
  [1, { hipY: 0.88, lean: 0.4, twist: 0.1, hL: [0.27, 1.0, 0.2], hR: [-0.2, 0.95, 0.1], fL: [0.1, 0.2, 0.12], fR: [-0.1, 0.07, -0.1], headPitch: -0.2 }],
].map(([t, o]) => [t, { ...REST, grip: 0.45, ...o }]);

const THROW = [
  [0, { hipY: 0.86, lean: -0.05, twist: -1.0, headYaw: 0.8, hR: [-0.42, 1.2, -0.35], hL: [0.3, 1.4, 0.5], fL: [0.1, 0.2, 0.3], fR: [-0.12, 0.07, -0.25], yawR: -1 }],
  [0.4, { hipY: 0.84, hipZ: 0.05, lean: -0.08, twist: -0.85, headYaw: 0.7, hR: [-0.42, 1.72, -0.25], hL: [0.3, 1.35, 0.45], fL: [0.1, 0.07, 0.48], fR: [-0.12, 0.07, -0.35], yawR: -0.9 }],
  [0.65, { hipY: 0.86, hipZ: 0.12, lean: 0.2, twist: 0, hR: [-0.25, 1.92, 0.3], hL: [0.35, 1.1, 0.05], fL: [0.1, 0.07, 0.42], fR: [-0.12, 0.13, -0.42] }],
  [1, { hipY: 0.84, hipZ: 0.14, lean: 0.55, twist: 0.6, hR: [0.12, 0.95, 0.5], hL: [0.35, 1.05, -0.3], fL: [0.1, 0.07, 0.3], fR: [-0.12, 0.25, -0.3] }],
].map(([t, o]) => [t, { ...REST, grip: 0.45, ...o }]);

const DIVE = [
  [0, { hipY: 0.72, hipZ: 0.05, lean: 0.75, hL: [0.16, 0.9, 0.75], hR: [-0.16, 0.9, 0.75], fL: [0.14, 0.07, 0.12], fR: [-0.14, 0.16, -0.5] }],
  [0.5, { hipY: 0.66, hipZ: 0.32, lean: 1.3, hL: [0.1, 0.78, 1.45], hR: [-0.1, 0.78, 1.45], fL: [0.13, 0.5, -0.45], fR: [-0.13, 0.4, -0.55], headPitch: -0.5 }],
  [1, { hipY: 0.2, hipZ: 0.45, lean: 1.5, hL: [0.08, 0.12, 1.6], hR: [-0.08, 0.12, 1.6], fL: [0.16, 0.22, -0.4], fR: [-0.13, 0.14, -0.42], headPitch: -0.7 }],
  [1.4, { hipY: 0.18, hipZ: 0.48, lean: 1.45, hL: [0.1, 0.12, 1.5], hR: [-0.1, 0.14, 1.5], fL: [0.17, 0.14, -0.38], fR: [-0.13, 0.12, -0.38], headPitch: -0.6 }],
  [2, { hipY: 0.5, hipZ: 0.5, lean: 0.45, hL: [0.24, 0.7, 0.85], hR: [-0.2, 0.75, 0.75], fL: [0.13, 0.07, 0.85], fR: [-0.13, 0.12, 0.05], headPitch: -0.2 }],
].map(([t, o]) => [t, { ...REST, grip: 0.3, ...o }]);

// Catmull-Rom through a list of timed poses.
function keyed(K, u) {
  let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++;
  const k0 = K[Math.max(0, i - 1)], k1 = K[i], k2 = K[i + 1], k3 = K[Math.min(K.length - 1, i + 2)], h = k2[0] - k1[0], t = clamp((u - k1[0]) / h);
  const t2 = t * t, t3 = t2 * t, o = {};
  const f = (a, b, c, d) => { const m1 = k2[0] === k0[0] ? 0 : ((c - a) / (k2[0] - k0[0])) * h, m2 = k3[0] === k1[0] ? 0 : ((d - b) / (k3[0] - k1[0])) * h; return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (3 * t2 - 2 * t3) * c + (t3 - t2) * m2; };
  for (const n of KEYS) { const [a, b, c, d] = [k0, k1, k2, k3].map((k) => k[1][n]); o[n] = Array.isArray(b) ? b.map((_, j) => f(a[j], b[j], c[j], d[j])) : f(a, b, c, d); }
  return o;
}
