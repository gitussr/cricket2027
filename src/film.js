// The opening shot: a ball drops onto the pitch and is hit straight into the lens.
// The splash screen (splash.js) decides when it starts and what covers it at the end.
import * as THREE from 'three';
import { Player } from './player.js';
import { TEAMS, pickSide } from './teams.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (v) => Math.min(1, Math.max(0, v)), ease = (v) => { v = clamp(v); return v * v * (3 - 2 * v); };
const BOUNCE = 0.85, HIT = 1.7, LENS = 2.6; // seconds
const START = V(0.35, 8.5, -1.5), PITCHED = V(0.05, 0.05, 4.6), CONTACT = V(0.02, 0.8, 8.72);

function leatherBall(R) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(R, 40, 28), new THREE.MeshPhysicalMaterial({ color: '#b3121f', emissive: '#3a0207', roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.25 })));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(R, R * 0.045, 8, 72), new THREE.MeshStandardMaterial({ color: '#7c0c16', roughness: 0.7 })));
  const n = 76, s = new THREE.InstancedMesh(new THREE.CapsuleGeometry(R * 0.022, R * 0.075, 2, 5), new THREE.MeshStandardMaterial({ color: '#fff0d6', emissive: '#4a4234', roughness: 0.8 }), n * 2);
  const o = new THREE.Object3D();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / n) * Math.PI * 2, side = i < n ? 1 : -1;
    o.position.set(Math.cos(a) * R, Math.sin(a) * R, side * R * 0.1); o.rotation.set(side * 0.35, 0, a, 'ZXY'); o.updateMatrix(); s.setMatrixAt(i, o.matrix);
  }
  g.add(s);
  g.children.forEach((m) => { m.castShadow = true; });
  return g;
}

export class Film {
  constructor(scene, camera, stadium, you, opp) {
    Object.assign(this, { camera, stadium, t: 0, on: false });
    this.root = new THREE.Group(); scene.add(this.root);
    const ok = (i, not) => (TEAMS[i].banned || i === not ? TEAMS.findIndex((t, k) => !t.banned && k !== not) : i);
    const a = ok(you, -1), bat = pickSide(TEAMS[a]), field = pickSide(TEAMS[ok(opp, a)]);
    const make = (t, i, role) => {
      const p = new Player({ name: t.back[i], num: t.nums[i], look: t.looks[i], seed: i, tattoo: t.tattoo[i], team: t.name, sponsor: t.sponsor, hard: t.shirt, ...t.kit, pants: t.kit.shirt, role });
      this.root.add(p.group); return p;
    };
    this.batter = make(bat, Math.max(0, bat.tattoo.indexOf(true)), 'batter');
    this.batter.pos.set(-0.55, 0, 8.95); this.batter.turn(Math.PI / 2);
    this.others = [[field.keeper, 'keeper', -0.7, 18], [field.keeper ? 0 : 1, 'fielder', 1.4, 19], [field.keeper > 1 ? 2 : 3, 'fielder', 3.1, 18.4]].map(([i, role, x, z]) => { const p = make(field, i, role); p.pos.set(x, 0, z); p.turn(Math.PI); return p; });
    this.ball = leatherBall(0.05); this.root.add(this.ball);
    // Dust off the pitch and off the bat
    const n = 70, P = new Float32Array(n * 3).fill(-9);
    this.bits = Array.from({ length: n }, (_, i) => { const a = Math.random() * 6.28, s = 0.3 + Math.random() * 1.1; return { hit: i >= 40, v: i < 40 ? V(Math.cos(a) * s * 0.7, 0.5 + Math.random() * 1.5, Math.sin(a) * s * 0.7) : V(Math.cos(a) * s, Math.sin(a) * s, -Math.random() * 1.4) }; });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'), q = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    q.addColorStop(0, 'rgba(255,236,200,.9)'); q.addColorStop(1, 'rgba(255,226,180,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32);
    this.dust = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.055, transparent: true, depthWrite: false }));
    this.dust.frustumCulled = false; this.root.add(this.dust);
    this.place(0, 1); this.root.visible = false;
  }
  start(onHit) { this.on = true; this.t = 0; this.onHit = onHit; this.root.visible = true; }
  update(dt) {
    this.t += Math.min(dt, 0.034); // a slow frame must not skip the shot
    this.place(this.t, dt);
    if (this.t >= LENS && this.onHit) { const f = this.onHit; this.onHit = null; f(); }
  }
  place(t, dt) {
    const b = this.ball, cam = this.camera, narrow = cam.aspect < 1;
    // Camera: tracks in low beside the ball, then settles in front of the batter.
    const k = ease(t / 1.6), eye = V(1.5 - 1.25 * k, 0.32 + 0.62 * k, 1.4 + (narrow ? 2.8 : 4.35) * k);
    const shake = t > HIT ? Math.exp(-(t - HIT) * 9) * 0.02 : 0;
    eye.x += Math.sin(t * 90) * shake; eye.y += Math.cos(t * 77) * shake;
    if (t < BOUNCE) { const u = clamp(t / BOUNCE); b.position.lerpVectors(START, PITCHED, u); b.position.y = START.y + (PITCHED.y - START.y) * u * u; }
    else if (t < HIT) { const u = (t - BOUNCE) / (HIT - BOUNCE); b.position.lerpVectors(PITCHED, CONTACT, u); b.position.y += Math.sin(u * Math.PI * 0.62) * 0.42 - Math.sin(Math.PI * 0.62) * 0.42 * u; }
    else { const u = clamp((t - HIT) / (LENS - HIT)), e = u * u * (0.25 + 0.75 * u); b.position.lerpVectors(CONTACT, eye, Math.min(0.975, e)); b.position.y += Math.sin(e * Math.PI) * 0.12; }
    b.rotation.set(-t * (t < BOUNCE ? 9 : 5), t > HIT ? 1.1 : 0.7, 0.35);
    const s = this.batter, start = HIT - 0.42, local = V(0.23, CONTACT.y, CONTACT.x + 0.55);
    t < start ? s.stance(t, ease((t - 0.3) / 0.7)) : s.swing('drive', t < HIT ? (t - start) / (HIT - start) : 1 + (t - HIT) / 0.85, local, true);
    s.commit(dt);
    for (const p of this.others) { p.ready(t + p.pos.x, 0); p.commit(dt); }
    const P = this.dust.geometry.attributes.position;
    this.bits.forEach((d, i) => { const at = d.hit ? HIT : BOUNCE, o = d.hit ? CONTACT : PITCHED, u = t - at; u < 0 || u > 1.1 ? P.setXYZ(i, 0, -9, 0) : P.setXYZ(i, o.x + d.v.x * u, Math.max(0.02, o.y + d.v.y * u - 2 * u * u), o.z + d.v.z * u); });
    P.needsUpdate = true;
    const look = V(0, 0.9 + 0.25 * Math.sin(clamp(t / 1.2) * Math.PI), 9);
    if (t < BOUNCE) look.lerp(b.position, 0.45 * (1 - t / BOUNCE));
    cam.position.copy(eye); cam.lookAt(look);
    cam.fov = (narrow ? 50 : 35) - 4 * ease((t - 1) / 0.8); cam.updateProjectionMatrix();
    this.focus = { x: 0, z: 8 };
  }
  dispose() {
    this.on = false; this.onHit = null;
    this.root.removeFromParent();
    for (const p of [this.batter, ...this.others]) p.dispose();
    for (const m of [...this.ball.children, this.dust]) { m.geometry.dispose(); m.material.map?.dispose(); m.material.dispose(); }
  }
}
