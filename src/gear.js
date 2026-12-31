// Cricket kit modelled in code: helmets, pads, gloves, hats and the bat.
// Everything is built in the players' rest pose and tied to one bone, so it moves with the skeleton.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

// Build a surface from a function of (u, v), both 0..1.
function sheet(nu, nv, f) {
  const P = [], I = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(...f(i / nu, j / nv));
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setIndex(I);
  g.computeVertexNormals();
  return g;
}
const tube = (pts, r, seg = 20) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, 6);
function capsuleBetween(a, b, r, sx = 1) {
  const d = b.clone().sub(a), l = d.length();
  const g = new THREE.CapsuleGeometry(r, l, 3, 8).scale(sx, 1, 1);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

// Collects pieces, each with a colour and a bone, into one skinned geometry.
class Kit {
  constructor(boneIndex) { this.ix = boneIndex; this.list = []; }
  add(g, bone, color, rough = 0.6) {
    g = g.index ? g : g.clone();
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]);
    const n = g.attributes.position.count, c = new THREE.Color(color);
    const col = new Float32Array(n * 3), si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4), ro = new Float32Array(n);
    for (let i = 0; i < n; i++) { col.set([c.r, c.g, c.b], i * 3); si[i * 4] = this.ix[bone]; sw[i * 4] = 255; ro[i] = rough; }
    g.deleteAttribute('uv');
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
    g.setAttribute('rough', new THREE.BufferAttribute(ro, 1));
    this.list.push(g);
  }
  build() { return mergeGeometries(this.list); }
}

// A round badge that follows the curve of a cap or helmet: a disc wrapped on the ellipsoid, `t` down from the crown.
const badgeOn = (c, [rx, ry, rz], t, size) => sheet(28, 4, (u, v) => {
  const b = u * Math.PI * 2, x = Math.sin(b) * v * size, y = Math.cos(b) * v * size, p = t - y / ry, a = x / (rx * Math.sin(t)), k = 1.022 - 0.012 * v ** 6;
  return [c.x + Math.sin(a) * Math.sin(p) * rx * k, c.y + Math.cos(p) * ry * k, c.z + Math.cos(a) * Math.sin(p) * rz * k];
});

const HC = V(0, 1.722, 0.022); // middle of the skull

function helmet(k, color, trim) {
  // Shell: lower edge sits above the brows in front and covers ears and nape behind.
  k.add(sheet(40, 14, (u, v) => {
    const a = u * Math.PI * 2, front = Math.cos(a), t = v * (1.62 + (front > 0 ? -0.2 * front ** 0.6 : 0.5 * Math.abs(front) ** 0.8) + 0.42 * Math.abs(Math.sin(a)) ** 3);
    const r = 1 + 0.035 * Math.max(0, 1 - Math.abs(Math.sin(a) * Math.sin(t)) * 6);
    return [HC.x + Math.sin(a) * Math.sin(t) * 0.112 * r, HC.y + Math.cos(t) * 0.127 * r, HC.z + front * Math.sin(t) * 0.137 * r];
  }), 'Head', color, 0.28);
  // Peak, top and underside
  for (const s of [0, -0.006]) {
    const g = sheet(20, 5, (u, v) => { const a = (u - 0.5) * 2.1; v *= Math.sqrt(1 - Math.abs(u * 2 - 1) ** 5); return [HC.x + Math.sin(a) * (0.108 + v * 0.012), HC.y + 0.024 - v * 0.012 - Math.abs(a) ** 2 * 0.012 + s, HC.z + Math.cos(a) * (0.13 + v * 0.062)]; });
    k.add(g, 'Head', color, 0.35);
  }
  // Steel grille
  const bar = (y, z, w) => tube([-1, -0.72, -0.35, 0, 0.35, 0.72, 1].map((s) => V(HC.x + s * w, y + Math.abs(s) ** 3 * 0.02, HC.z + 0.028 + Math.sqrt(1 - Math.min(1, s * s) * 0.97) * z)), 0.0032);
  [[1.688, 0.148, 0.112], [1.662, 0.152, 0.112], [1.634, 0.15, 0.108], [1.606, 0.142, 0.1]].forEach(([y, z, w]) => k.add(bar(y, z, w), 'Head', '#c9ced2', 0.25));
  for (const x of [-0.045, 0.045]) k.add(tube([V(x, 1.69, HC.z + 0.168), V(x, 1.65, HC.z + 0.174), V(x, 1.604, HC.z + 0.158)], 0.003, 8), 'Head', '#c9ced2', 0.25);
  // Badge
  k.add(badgeOn(HC, [0.112 * 1.035, 0.127 * 1.035, 0.137 * 1.035], 1.02, 0.019), 'Head', trim, 0.4);
  k.add(tube([V(0.095, 1.67, 0.03), V(0.07, 1.6, 0.07), V(0, 1.578, 0.1), V(-0.07, 1.6, 0.07), V(-0.095, 1.67, 0.03)], 0.005), 'Head', '#22252c', 0.8);
}

function pads(k, color, trim, keeper) {
  for (const s of [1, -1]) {
    const B = s > 0 ? 'L_Calf' : 'R_Calf', x0 = 0.112 * s;
    const top = keeper ? 0.56 : 0.665, bot = 0.09;
    // Main face with upright canes
    k.add(sheet(56, 34, (u, v) => {
      const a = (u - 0.5) * 3.7, y = bot + v * (top - bot);
      const knee = Math.exp(-(((y - 0.49) / 0.075) ** 2));
      const flare = v < 0.12 ? (0.12 - v) * 0.12 : 0;
      const cane = y < 0.4 || y > 0.585 ? Math.abs(Math.cos(a * 3.4)) ** 0.7 * 0.011 : 0;
      const roll = y >= 0.4 && y <= 0.585 ? Math.abs(Math.sin(((y - 0.4) / 0.185) * Math.PI * 3)) ** 0.6 * 0.016 : 0;
      const edge = Math.min(1, (1 - Math.abs(u - 0.5) * 2) * 9) * Math.min(1, v * 14) * Math.min(1, (1 - v) * 14);
      const r = 0.066 + v * 0.021 + knee * 0.008 + flare + (0.02 + cane + roll) * edge;
      const taper = v > 0.86 ? 1 - ((v - 0.86) / 0.14) ** 2 * 0.3 : 1;
      return [x0 + Math.sin(a * taper) * r * 0.98, y, 0.004 + (y > 0.45 ? (y - 0.45) * 0.1 : 0) + Math.cos(a * taper) * r * 1.08];
    }), B, color, 0.62);
    for (const y of [0.2, 0.33, 0.6].slice(0, keeper ? 2 : 3)) k.add(tube(Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return V(x0 + Math.sin(a) * (0.064 + y * 0.03), y, Math.cos(a) * (0.066 + y * 0.03) - 0.008); }), 0.0075, 30), B, trim, 0.8);
  }
}

function battingGloves(k, bones, trim) {
  for (const s of ['L', 'R']) {
    const p = (n) => V(...bones[k.ix[`${s}_${n}`]].r);
    const wrist = p('Hand'), mid = p('Finger2'), idx = p('Finger1'), pink = p('Finger4');
    const dir = mid.clone().sub(wrist).normalize(), K = idx.clone().sub(pink).normalize();
    const N = V().crossVectors(dir, K).multiplyScalar(s === 'L' ? 1 : -1).normalize();
    const back = (v, d) => v.clone().addScaledVector(N, -d);
    const elbow = p('Forearm'), fd = wrist.clone().sub(elbow).normalize();
    k.add(capsuleBetween(wrist.clone().addScaledVector(fd, -0.075), wrist.clone().addScaledVector(fd, -0.005), 0.047), `${s}_Forearm`, '#f1f2ee', 0.75);
    k.add(capsuleBetween(wrist.clone().addScaledVector(fd, -0.05), wrist.clone().addScaledVector(fd, -0.035), 0.052), `${s}_Forearm`, trim, 0.7);
    for (const t of [-0.026, -0.009, 0.009, 0.026]) k.add(capsuleBetween(back(wrist.clone().addScaledVector(dir, 0.02).addScaledVector(K, t), 0.018), back(mid.clone().addScaledVector(dir, -0.012).addScaledVector(K, t), 0.018), 0.0135), `${s}_Hand`, '#f1f2ee', 0.75);
    for (let f = 1; f < 5; f++) {
      const a = p(`Finger${f}`), b = p(`Finger${f}1`), c = p(`Finger${f}2`), e = c.clone().add(c.clone().sub(b).multiplyScalar(0.8));
      k.add(capsuleBetween(back(a, 0.006), back(b, 0.006), 0.0145), `${s}_Finger${f}`, '#f1f2ee', 0.75);
      k.add(capsuleBetween(back(b, 0.005), back(c, 0.005), 0.0138), `${s}_Finger${f}1`, f % 2 ? trim : '#f1f2ee', 0.75);
      k.add(capsuleBetween(back(c, 0.004), back(e, 0.004), 0.0125), `${s}_Finger${f}2`, '#f1f2ee', 0.75);
    }
    k.add(capsuleBetween(p('Finger0'), p('Finger01'), 0.0165), `${s}_Finger0`, '#f1f2ee', 0.75);
    k.add(capsuleBetween(p('Finger01'), p('Finger02'), 0.0155), `${s}_Finger01`, trim, 0.75);
  }
}

function keeperGloves(k, bones, color, trim) {
  for (const s of ['L', 'R']) {
    const p = (n) => V(...bones[k.ix[`${s}_${n}`]].r);
    const wrist = p('Hand'), mid = p('Finger2'), dir = mid.clone().sub(wrist).normalize(), K = p('Finger1').sub(p('Finger4')).normalize();
    const fd = wrist.clone().sub(p('Forearm')).normalize();
    k.add(capsuleBetween(wrist.clone().addScaledVector(fd, -0.1), wrist, 0.055), `${s}_Forearm`, color, 0.7);
    k.add(capsuleBetween(wrist.clone().addScaledVector(fd, -0.1), wrist.clone().addScaledVector(fd, -0.09), 0.06), `${s}_Forearm`, trim, 0.7);
    for (const t of [-0.042, -0.015, 0.015, 0.042]) k.add(capsuleBetween(wrist.clone().addScaledVector(dir, 0.02).addScaledVector(K, t * 0.8), mid.clone().addScaledVector(dir, 0.085 - Math.abs(t) * 0.5).addScaledVector(K, t * 1.15), 0.0215), `${s}_Hand`, Math.abs(t) > 0.03 ? trim : color, 0.7);
    k.add(capsuleBetween(p('Finger0'), p('Finger02').addScaledVector(K, 0.03), 0.022), `${s}_Finger0`, color, 0.7);
  }
}

function sunHat(k) {
  const pts = [[0, 0.118], [0.05, 0.116], [0.09, 0.1], [0.107, 0.06], [0.114, 0.012], [0.15, 0.002], [0.19, -0.012], [0.192, -0.017], [0.15, -0.005], [0.11, 0.002]].map(([x, y]) => new THREE.Vector2(x, y));
  k.add(new THREE.LatheGeometry(pts, 36).scale(0.98, 1, 1.12).rotateX(0.08).translate(0, 1.722, 0.016), 'Head', '#f2eee2', 0.85);
  k.add(new THREE.CylinderGeometry(0.113, 0.116, 0.028, 36, 1, true).scale(0.985, 1, 1.125).rotateX(0.08).translate(0, 1.748, 0.018), 'Head', '#23283c', 0.8);
}

function cap(k, color, badge) {
  const C = V(0, 1.7, 0.012), rx = 0.099, ry = 0.107, rz = 0.123;
  const edge = (a) => { // angle from the crown at which the dome meets the sweatband line, higher in front
    let t = 1.5; for (let i = 0; i < 8; i++) t = Math.acos(clampUnit((Math.cos(a) * Math.sin(t) * rz * 0.38 - 0.004 - 0.02 * Math.max(0, -Math.cos(a))) / ry));
    return t;
  };
  k.add(sheet(48, 12, (u, v) => {
    const a = u * Math.PI * 2, t = v * edge(a), seam = 1 - 0.012 * Math.exp(-((Math.sin(a * 3) / 0.09) ** 2)) * Math.min(1, v * 4);
    return [C.x + Math.sin(a) * Math.sin(t) * rx * seam, C.y + Math.cos(t) * ry * seam, C.z + Math.cos(a) * Math.sin(t) * rz * seam];
  }), 'Head', color, 0.85);
  k.add(new THREE.SphereGeometry(0.007, 10, 6).scale(1, 0.6, 1).translate(0, C.y + ry, C.z), 'Head', color, 0.85);
  // Curved peak, top and underside
  for (const s of [0, -0.004]) k.add(sheet(22, 6, (u, v) => {
    const a = (u - 0.5) * 2.3, t = edge(a), out = (v *= Math.sqrt(1 - Math.abs(u * 2 - 1) ** 2.6)) * 0.07; // a crescent, meeting the cap at both temples
    return [C.x + Math.sin(a) * (Math.sin(t) * rx - 0.002 + out * 0.35), C.y + Math.cos(t) * ry + 0.004 - v * 0.014 - Math.sin(a) ** 2 * 0.016 * v + s, C.z + Math.cos(a) * (Math.sin(t) * rz - 0.002) + out];
  }), 'Head', color, 0.8);
  k.add(badgeOn(C, [rx, ry, rz], 0.86, 0.017), 'Head', badge, 0.6);
}
const clampUnit = (v) => Math.min(1, Math.max(-1, v));

// Collar: closes the gap between shirt and neck. Points follow the shirt's neckline.
const NECK = [[0, 1.476, 0.066], [0.019, 1.478, 0.066], [0.036, 1.483, 0.061], [0.054, 1.489, 0.049], [0.069, 1.499, 0.032], [0.08, 1.514, 0.012], [0.081, 1.529, -0.013], [0.071, 1.538, -0.03], [0.048, 1.544, -0.048], [0.028, 1.549, -0.061], [0, 1.548, -0.062]];
const LOOP = [...NECK, ...NECK.slice(1, -1).reverse().map(([x, y, z]) => [-x, y, z])];
function collar(k, color) {
  const prof = [[1.05, -0.012], [1.07, 0.002], [1.0, 0.015], [0.93, 0.017], [0.84, 0.004], [0.42, -0.03], [0, -0.034]];
  k.add(sheet(LOOP.length, prof.length - 1, (u, v) => {
    const [x, y, z] = LOOP[Math.round(u * LOOP.length) % LOOP.length], [s, h] = prof[Math.round(v * (prof.length - 1))];
    return [x * s, y + h, -0.004 + (z + 0.004) * s];
  }), 'Spine2', color, 0.85);
}

const cache = new Map();
export function gearGeometry(role, bones, ix, shirt, trim, capColor = trim) {
  const key = [role, shirt, trim, capColor].join();
  if (cache.has(key)) return cache.get(key);
  const k = new Kit(ix);
  if (role === 'batter') { helmet(k, shirt, trim); pads(k, '#f4f4f0', trim, false); battingGloves(k, bones, trim); }
  if (role === 'keeper') { pads(k, '#f4f4f0', trim, true); keeperGloves(k, bones, shirt, trim); }
  if (role === 'umpire') sunHat(k);
  if (role === 'fielder' || role === 'keeper' || role === 'capfan') cap(k, capColor, capColor === shirt ? trim : shirt);
  collar(k, trim);
  const g = k.list.length ? k.build() : null;
  cache.set(key, g);
  return g;
}

// ---------- bat: handle top at y = +0.1, toe at y = -0.76, face towards +z ----------
const TOP = -0.2, LEN = 0.56, HALF = 0.054;
// Cross-section of an English willow blade at v (0 = shoulder, 1 = toe):
// slightly rounded face, thick square edges, and a back that hollows out from a high spine.
function bladeGeometry() {
  const F = 10, B = 18, rows = 64, P = [], UV = [], I = [], n = F + 1 + (B + 1);
  const smooth = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  for (let j = 0; j <= rows; j++) {
    const v = j / rows, y = TOP - v * LEN;
    const sh = Math.min(1, v / 0.085), toe = Math.max(0, (v - 0.955) / 0.045);
    const w = HALF * (0.36 + 0.64 * Math.sqrt(sh * (2 - sh))) * (1 - toe * toe * 0.16);
    const swell = smooth(0.02, 0.62, v) * (1 - 0.62 * smooth(0.74, 1, v));
    const edge = 0.012 + swell * 0.021, spine = 0.022 + swell * 0.034;
    const bow = 0.016 * (v - 0.42) ** 2 * 4 - 0.003; // the blade curves gently towards the bowler at the toe
    const zf = (x) => bow + 0.008 + 0.0028 * (1 - (x / w) ** 2) - 0.004 * Math.max(0, Math.abs(x / w) - 0.93) / 0.07;
    for (let i = 0; i <= F; i++) { const s = -1 + (2 * i) / F, x = Math.sign(s) * Math.abs(s) ** 0.8 * w; P.push(x, y, zf(x)); UV.push((0.5 + x / (HALF * 2.04)) * 0.5, 1 - v); }
    for (let i = 0; i <= B; i++) {
      const s = 1 - (2 * i) / B, x = Math.sign(s) * Math.abs(s) ** 0.8 * w, q = 1 - Math.abs(x / w);
      const z = bow + 0.008 - edge - (spine - edge) * q ** 1.7 + 0.003 * Math.max(0, 0.06 - q) / 0.06;
      P.push(x, y, z); UV.push(0.5 + (0.5 - x / (HALF * 2.04)) * 0.5, 1 - v);
    }
  }
  const at = (j, i) => j * n + i;
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
    if (i === F || i === n - 1) continue; // edges are built separately so they stay crisp
    I.push(at(j, i), at(j + 1, i), at(j, i + 1), at(j, i + 1), at(j + 1, i), at(j + 1, i + 1));
  }
  // Edges and the two ends, with their own vertices
  const quad = (a, b, c, d, uv) => { const o = P.length / 3; for (const k of [a, b, c, d]) P.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); for (const k of uv) UV.push(...k); I.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); };
  for (let j = 0; j < rows; j++) for (const [f, b, u] of [[F, F + 1, 0.47], [n - 1, 0, 0.03]]) {
    const v0 = 1 - j / rows, v1 = 1 - (j + 1) / rows;
    quad(at(j, f), at(j + 1, f), at(j, b), at(j + 1, b), [[u, v0], [u, v1], [u + 0.02, v0], [u + 0.02, v1]]);
  }
  for (const [j, flip] of [[0, 1], [rows, 0]]) {
    const o = P.length / 3; let cx = 0, cz = 0;
    for (let i = 0; i < n; i++) { const k = at(j, i); P.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); UV.push(0.49, j ? 0.004 : 0.99); cz += P[k * 3 + 2] / n; }
    P.push(cx, P[at(j, 0) * 3 + 1], cz); UV.push(0.49, j ? 0.004 : 0.99);
    for (let i = 0; i < n; i++) { const a = o + i, b = o + ((i + 1) % n); flip ? I.push(o + n, a, b) : I.push(o + n, b, a); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
  g.setIndex(I); g.computeVertexNormals();
  return g;
}

// One image for colour and one for height; left half is the face, right half the back.
function bladeTextures(trim, main) {
  const W = 1024, H = 2048, make = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const [cc, g] = make(), [bc, b] = make();
  const rnd = ((s) => () => (s = (s * 16807) % 2147483647) / 2147483647)(27);
  // Bleached willow with fine straight grain
  const base = g.createLinearGradient(0, 0, 0, H); base.addColorStop(0, '#e9d3a6'); base.addColorStop(0.5, '#f0dcb4'); base.addColorStop(1, '#e6cd9c');
  g.fillStyle = base; g.fillRect(0, 0, W, H); b.fillStyle = '#808080'; b.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { const x = rnd() * W, y = rnd() * H, l = 60 + rnd() * 260; g.strokeStyle = rnd() < 0.5 ? 'rgba(150,104,52,.055)' : 'rgba(255,246,220,.09)'; g.lineWidth = 0.6 + rnd() * 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5) * 3, y + l); g.stroke(); }
  for (const half of [0, 512]) for (let i = 0; i < 11; i++) {
    const x = half + 26 + i * 46 + (rnd() - 0.5) * 10, k = (rnd() - 0.5) * 10;
    for (const [c, a] of [[g, 'rgba(140,88,38,.42)'], [b, 'rgba(90,90,90,.5)']]) { c.strokeStyle = a; c.lineWidth = 1.6 + rnd() * 1.2; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + k, H * 0.35, x - k, H * 0.7, x + k * 0.4, H); c.stroke(); }
  }
  // Handle splice on both sides
  for (const x of [256, 768]) { g.fillStyle = 'rgba(196,150,88,.75)'; g.strokeStyle = 'rgba(92,56,22,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 74, 0); g.lineTo(x, 400); g.lineTo(x + 74, 0); g.fill(); g.stroke(); }

  // Stickers. Drawn in a frame where x runs down the blade; sy corrects for the texture's stretch.
  const sticker = (cx, y0, y1, draw) => {
    for (const c of [g, b]) { c.save(); c.translate(cx, y0); c.rotate(Math.PI / 2); }
    draw(y1 - y0); g.restore(); b.restore();
  };
  const slab = (pts, fill) => { for (const [c, f] of [[g, fill], [b, '#c4c4c4']]) { c.fillStyle = f; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); } };
  const word = (t, x, size, fill, squash = 1.28) => { for (const [c, f] of [[g, fill], [b, '#e6e6e6']]) { c.save(); c.translate(x, 0); c.scale(1, squash); c.font = `italic 800 ${size}px "Saira Extra Condensed", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = f; c.fillText(t, 0, size * 0.05); c.restore(); } };
  const dark = '#11141d', foil = (l) => { const q = g.createLinearGradient(0, -230, 0, 230); q.addColorStop(0, '#fff'); q.addColorStop(0.35, trim); q.addColorStop(0.62, trim); q.addColorStop(1, '#fff'); return q; };
  sticker(256, 170, 1010, (l) => {
    slab([[0, -236], [l - 130, -236], [l, 236], [130, 236]], dark);
    slab([[14, -236], [l - 330, -236], [l - 410, -160], [40, -160]], main);
    slab([[l - 300, -236], [l - 130, -236], [l - 108, -160], [l - 380, -160]], trim);
    slab([[112, 178], [l - 260, 178], [l - 290, 236], [130, 236]], trim);
    word('CRICKET 27', l / 2 + 4, 186, '#ffffff', 1.12);
  });
  sticker(256, 1840, 1975, (l) => { slab([[0, -236], [l, -236], [l, 236], [0, 236]], dark); slab([[0, -236], [16, -236], [16, 236], [0, 236]], trim); word('PLAYER EDITION', l / 2 + 8, 62, '#ffffff', 1.0); });
  sticker(768, 430, 1420, (l) => {
    slab([[0, -120], [l - 80, -120], [l, 0], [l - 80, 120], [0, 120], [70, 0]], dark);
    slab([[l - 250, -120], [l - 170, -120], [l - 90, 0], [l - 170, 120], [l - 250, 120], [l - 170, 0]], trim);
    slab([[l - 360, -120], [l - 290, -120], [l - 210, 0], [l - 290, 120], [l - 360, 120], [l - 280, 0]], main);
    word('CRICKET 27', 385, 140, foil(l), 1.1);
  });
  // Ball marks in the middle, and a rubber toe guard
  for (let i = 0; i < 16; i++) { g.fillStyle = `rgba(150,34,30,${0.05 + rnd() * 0.09})`; g.beginPath(); g.ellipse(150 + rnd() * 212, 1180 + rnd() * 520, 20 + rnd() * 26, 13 + rnd() * 18, rnd(), 0, 7); g.fill(); }
  g.fillStyle = '#17181c'; g.fillRect(0, H - 26, W, 26);
  const map = new THREE.CanvasTexture(cc); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(bc); bump.anisotropy = 4;
  return { map, bump };
}
function gripTexture(trim, main) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 512; const g = c.getContext('2d');
  g.fillStyle = trim; g.fillRect(0, 0, 128, 512);
  for (let y = -64; y < 576; y += 32) for (const [o, w, f] of [[0, 9, '#ffffff'], [14, 5, main]]) { g.strokeStyle = f; g.lineWidth = w; g.beginPath(); g.moveTo(0, y + o); g.lineTo(64, y + o + 22); g.lineTo(128, y + o); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

let bladeShape;
export function makeBat(trim, main) {
  const key = 'bat' + trim + main;
  if (!cache.has(key)) {
    bladeShape ||= bladeGeometry();
    const { map, bump } = bladeTextures(trim, main), grip = gripTexture(trim, main);
    const prof = [[0, 0.104], [0.012, 0.104], [0.0195, 0.1], [0.0205, 0.094], [0.0185, 0.089]];
    for (let i = 0; i <= 70; i++) prof.push([0.0162 + (i % 2) * 0.0011 + (i > 62 ? (i - 62) * 0.0004 : 0), 0.086 - (i / 70) * 0.262]);
    prof.push([0.0168, -0.18], [0.0185, -0.2], [0.019, -0.225]);
    cache.set(key, {
      wood: new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 1.4, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.28 }),
      handle: new THREE.LatheGeometry(prof.map(([x, y]) => new THREE.Vector2(x, y)).reverse(), 20).scale(1, 1, 1.12),
      grip: new THREE.MeshStandardMaterial({ map: grip, roughness: 0.78 }),
    });
  }
  const o = cache.get(key), bat = new THREE.Group();
  const a = new THREE.Mesh(bladeShape, o.wood), b = new THREE.Mesh(o.handle, o.grip);
  a.castShadow = b.castShadow = true;
  bat.add(a, b);
  return bat;
}
