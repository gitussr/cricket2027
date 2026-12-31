// The ground: turf, pitch, stands, crowd, surroundings, floodlights. Venues are described in grounds.js.
import * as THREE from 'three';
import { BOUNDARY, STUMPS_Z } from './sim.js';
import { Crowd } from './crowd.js';
import { PATTERNS, groundById } from './grounds.js';
import { dull, dullShader, measureAmbient } from './ambient.js';

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function speckle(g, w, h, n, colors, s = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * s, 1 + Math.random() * s);
  }
}

// Photographs (see public/ground/CREDITS.md). `sun`: where the sun sits across the picture; `haze`: its colour at the horizon.
const SKIES = {
  day1: { sun: 0.595, haze: '#9fa5b4' }, day2: { sun: 0.6, haze: '#acb1ab' },
  dusk1: { sun: 0.628, haze: '#978d90' }, dusk2: { sun: 0.613, haze: '#99a3a4' }, dusk3: { sun: 0.589, haze: '#a38e9c' },
};
const photo = (name, srgb = true) => {
  const t = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}ground/${name}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
// Lay fine photographic detail over a flat ground material: colour (relative to mid grey) and bumps, at several sizes so it never looks tiled.
const DETAIL = {};
function groundDetail(mat, name, { size, tint, bump, shade = ['1.', '1.', '1.'] }) {
  const U = DETAIL[name] ||= { uDet: { value: photo(name) }, uDetN: { value: photo(name + '_n', false) } };
  mat.onBeforeCompile = (s) => {
    dullShader(s);
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec2 vG;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position.xz;');
    s.fragmentShader = 'varying vec2 vG; uniform sampler2D uDet, uDetN;\n' + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 g1 = vG / ${size.toFixed(2)}, g2 = mat2(.8, .6, -.6, .8) * vG / ${(size * 3.7).toFixed(2)}, g3 = mat2(.6, -.8, .8, .6) * vG / ${(size * 17).toFixed(2)};
        vec2 gx = dFdx(vG), gy = dFdy(vG); float foot = max(length(gx), length(gy)) / ${size.toFixed(2)}; // finest layer only where it can be seen
        vec3 dt = (foot < .03 ? textureGrad(uDet, g1, gx / ${size.toFixed(2)}, gy / ${size.toFixed(2)}).rgb / .2158 : vec3(1.)) * mix(vec3(1.), texture2D(uDet, g2).rgb / .2158, .6) * mix(vec3(1.), texture2D(uDet, g3).rgb / .2158, .45);
        diffuseColor.rgb *= mix(vec3(1.), dt, ${tint.toFixed(2)}) * vec3(${shade.join(', ')});`)
      .replace('#include <normal_fragment_maps>', !bump ? '' : `if (foot < .03) {
        vec2 bn = (textureGrad(uDetN, g1, gx / ${size.toFixed(2)}, gy / ${size.toFixed(2)}).xy * 2. - 1.) * smoothstep(.03, .02, foot) + (textureGrad(uDetN, g2, gx / ${(size * 3.7).toFixed(2)}, gy / ${(size * 3.7).toFixed(2)}).xy * 2. - 1.) * .6 * smoothstep(.03, .015, foot);
        normal = normalize((viewMatrix * vec4(normalize(vec3(bn.x * ${bump.toFixed(2)}, 1., -bn.y * ${bump.toFixed(2)})), 0.)).xyz);
        }`);
  };
  mat.customProgramCacheKey = () => `${name} ${size} ${bump}`;
  return mat;
}

export class Stadium {
  constructor(scene) {
    this.scene = scene;
    this.excite = 0;
    this.uniforms = { uTime: { value: 0 }, uExcite: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } };
    this.sky(); this.turf(); this.boards(); this.lights();
    this.stumps = [this.wicket(STUMPS_Z), this.wicket(-STUMPS_Z)];
    this.bits = [];
  }

  sky() {
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(420, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uDay: (this.day = { value: 0 }), uSky: (this.skyMap = { value: null }), uShot: (this.skyShot = { value: new THREE.Vector4() }), uDusk: (this.dusk = { value: ['#f26b33', '#803354', '#141a45'].map((c) => new THREE.Color(c)) }) },
        vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec3 p; uniform float uDay; uniform vec3 uDusk[3]; uniform sampler2D uSky; uniform vec4 uShot; // sun in picture, sun direction, brightness, tint
          float h(vec2 q){ return fract(sin(dot(q,vec2(12.9,78.2)))*43758.5); }
          float n(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
          void main(){
            if (uShot.z > 0.) { // the photograph covers the sky down to just below the horizon
              vec3 d = normalize(p);
              vec3 k = texture2D(uSky, vec2(uShot.x + (atan(d.z, d.x) - uShot.y) / 6.28318, 1. - acos(clamp(d.y, -.08, 1.)) / 3.14159 / .53125)).rgb;
              k = mix(k, k * uDusk[1] / max(.05, dot(uDusk[1], vec3(.3, .6, .1))), uShot.w);
              gl_FragColor = vec4(k * uShot.z, 1.);
              #include <colorspace_fragment>
              return;
            }
            float y = max(p.y,0.);
            vec3 c = mix(uDusk[0], uDusk[1], smoothstep(.04,.24,y));
            c = mix(c, uDusk[2], smoothstep(.18,.55,y));
            c = mix(c, uDusk[2]*.35, smoothstep(.5,1.,y));
            float sun = smoothstep(-.3,1.,dot(normalize(p.xz+1e-4), normalize(vec2(-.4,-1.))));
            c *= .45 + .7*sun*(1.-y) + .3*y;
            vec2 q = p.xz/(y+.18)*2.2;
            float cl = smoothstep(.52,.85, n(q)*.6+n(q*2.3)*.3+n(q*5.)*.15);
            c = mix(c, mix(uDusk[0],vec3(1.,.6,.5),.4)*(.35+.6*sun), cl*.55*smoothstep(.06,.25,y)*(1.-smoothstep(.4,.9,y)));
            vec3 d = mix(vec3(.62,.78,.92), vec3(.13,.34,.72), smoothstep(0.,.6,y));
            d = mix(d, vec3(1.), smoothstep(.5,.8, n(q*.8)*.6+n(q*1.9)*.28+n(q*4.5)*.14)*.85*smoothstep(.03,.2,y));
            c = mix(c, d, uDay);
            gl_FragColor = vec4(c,1.);
            #include <colorspace_fragment>
          }`,
      }),
    );
    s.renderOrder = 10;
    this.scene.add(s);
    this.scene.fog = new THREE.Fog('#3a2338', 150, 760);
  }

  turf() {
    this.grass = canvasTex(2048, 2048, () => {});
    const turf = new THREE.Mesh(new THREE.CircleGeometry(75, 96).rotateX(-Math.PI / 2), groundDetail(new THREE.MeshStandardMaterial({ map: this.grass, roughness: 0.92 }), 'lawn', { size: 0.95, tint: 0.8, bump: 0.55, shade: ['.84', '.68', '.5'] }));
    turf.receiveShadow = true; turf.renderOrder = 5; // big surfaces last, so nothing hidden behind players is drawn
    this.scene.add(turf);

    const ptex = canvasTex(512, 2048, (g, w, h) => {
      g.fillStyle = '#c9ad7a'; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 30000, ['rgba(120,90,50,.2)', 'rgba(245,225,175,.22)', 'rgba(110,120,60,.16)'], 3);
      for (const y of [0.24, 0.3, 0.7, 0.76]) { const q = g.createRadialGradient(w / 2, y * h, 5, w / 2, y * h, 130); q.addColorStop(0, 'rgba(110,75,40,.28)'); q.addColorStop(1, 'rgba(110,75,40,0)'); g.fillStyle = q; g.fillRect(0, y * h - 140, w, 280); }
      const X = (x) => w / 2 + (x / 3.05) * w, Y = (z) => h / 2 + (z / 22.6) * h;
      g.fillStyle = 'rgba(255,255,255,.93)';
      for (const s of [-1, 1]) {
        g.fillRect(X(-1.32), Y(s * 10.06) - 4, X(1.32) - X(-1.32), 7);
        g.fillRect(0, Y(s * 8.84) - 4, w, 8);
        for (const x of [-1.32, 1.32]) g.fillRect(X(x) - 4, Math.min(Y(s * 8.84), Y(s * 11.3)), 8, Math.abs(Y(8.84) - Y(11.3)));
      }
    });
    const pitch = this.pitch = new THREE.Mesh(new THREE.PlaneGeometry(3.05, 22.6).rotateX(-Math.PI / 2), groundDetail(new THREE.MeshStandardMaterial({ map: ptex, roughness: 0.95 }), 'clay', { size: 1.7, tint: 0.55, bump: 0.6, shade: ['.86', '.84', '.8'] }));
    pitch.position.y = 0.012; pitch.receiveShadow = true; pitch.renderOrder = 4;
    this.scene.add(pitch);

    const rope = new THREE.Mesh(new THREE.TorusGeometry(BOUNDARY, 0.14, 8, 180).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#f3efe2', emissive: '#4a4740' }));
    rope.position.y = 0.12;
    this.scene.add(rope);
  }

  // Mow the outfield in the ground's own pattern.
  mow({ pattern, grass, contrast }) {
    const c = this.grass.image, g = c.getContext('2d'), w = c.width, mid = w / 2, R = w / 150; // 150 m across
    const f = PATTERNS[pattern], base = new THREE.Color(grass).getRGB({}, THREE.SRGBColorSpace);
    const d = g.createImageData(w, w), p = d.data;
    for (let j = 0, i = 0; j < w; j++) for (let k = 0; k < w; k++, i += 4) {
      const x = (k - mid) / R, z = (j - mid) / R;
      if (x * x + z * z > 5700) continue;
      const patch = Math.sin(x * 0.21 + Math.sin(z * 0.13) * 2) * Math.sin(z * 0.17 + 1) * 0.025; // uneven growth
      const v = f(x, z) * contrast, n = 1 + v + patch + (Math.random() - 0.5) * 0.06;
      p[i] = 255 * base.r * (n + v * 0.35); p[i + 1] = 255 * base.g * n; p[i + 2] = 255 * base.b * (n - v * 0.2); p[i + 3] = 255;
    }
    g.putImageData(d, 0, 0);
    g.fillStyle = 'rgba(190,190,110,.16)'; g.fillRect(mid - 13 * R, mid - 15 * R, 26 * R, 30 * R); // worn square
    g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.setLineDash([9, 13]);
    const r = 27.4 * R; // inner circle
    g.beginPath(); g.arc(mid, mid + 10 * R, r, 0, Math.PI); g.lineTo(mid - r, mid - 10 * R); g.arc(mid, mid - 10 * R, r, Math.PI, 0); g.closePath(); g.stroke();
    this.grass.needsUpdate = true;
  }

  // Move to another venue.
  setGround(id) {
    const v = groundById(id);
    if (this.venue === v) return;
    this.venue = v;
    this.mow(v);
    this.pitch.material.color.set(v.pitch);
    this.dusk.value = v.dusk.slice(0, 3).map((c) => new THREE.Color(c));
    if (this.built) { this.scene.remove(this.built); this.built.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose?.(); o.dispose?.(); }); }
    this.built = new THREE.Group();
    this.scene.add(this.built);
    this.stands(v); this.surroundings(v);
    this.built.traverse((o) => { o.renderOrder = 6; });
    this.crowd?.dispose(); this.crowd = null;
    const day = this.isDay ?? false;
    this.isDay = null; this.setDay(day);
  }

  wicket(z) {
    const g = new THREE.Group();
    const m = new THREE.MeshStandardMaterial({ color: '#f5e9c8', emissive: '#000', roughness: 0.5 });
    const parts = [];
    for (const x of [-0.105, 0, 0.105]) {
      const s = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.71, 10), m);
      s.position.set(x, 0.355, 0); s.castShadow = true; g.add(s); parts.push(s);
    }
    for (const x of [-0.053, 0.053]) {
      const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.012, 0.09, 3, 6).rotateZ(Math.PI / 2), m);
      b.position.set(x, 0.722, 0); g.add(b); parts.push(b);
    }
    g.position.z = z;
    this.scene.add(g);
    parts.forEach((p) => (p.userData.home = p.position.clone()));
    return { g, m, parts, v: null };
  }
  breakWicket(end, dir = 1, force = 1) {
    const w = this.stumps[end];
    w.m.emissive.set('#ff3b1f');
    w.v = w.parts.map((p, i) => ({
      x: (Math.random() - 0.5) * 2 * force, y: (i > 2 ? 3 : 0.8) * (0.6 + Math.random() * 0.6) * force, z: dir * (1.2 + Math.random() * 2) * force,
      rx: dir * (3 + Math.random() * 5) * force, rz: (Math.random() - 0.5) * 6,
    }));
  }
  resetWickets() {
    for (const w of this.stumps) { w.v = null; w.m.emissive.set('#000'); for (const p of w.parts) { p.position.copy(p.userData.home); p.rotation.set(0, 0, 0); } }
  }

  stands({ tiers: decks, open, roof, stand, roofColor, grass }) {
    const inner = 73, TAU = Math.PI * 2;
    const tiers = [{ r: inner, y: 1.6, rows: 13, rise: 0.62, run: 0.95 }, { r: inner + 14.5, y: 12.4, rows: 12, rise: 0.82, run: 0.95 }, { r: inner + 27, y: 25.4, rows: 9, rise: 0.95, run: 0.95 }].slice(0, decks);
    const concrete = dull(new THREE.MeshStandardMaterial({ color: stand, roughness: 0.95, side: THREE.DoubleSide }));
    const top = tiers[decks - 1], back = top.r + top.rows * top.run, high = top.y + top.rows * top.rise;
    const add = (pts, mat, from = 0, len = 1) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), Math.ceil(120 * len), from * TAU, len * TAU), mat); this.built.add(m); return m; };
    // Seating runs from the end of the grass bank round to its start.
    const from = open ? open[1] : 0, len = open ? 1 - (open[1] - open[0]) : 1;
    const seats = [];
    for (const t of tiers) {
      const pts = [[t.r, t.y - 1.6]];
      for (let i = 0; i < t.rows; i++) { const r = t.r + i * t.run, y = t.y + i * t.rise; pts.push([r, y], [r + t.run, y]); seats.push({ r: r + 0.5, y }); }
      add(pts, concrete, from, len);
    }
    // Back wall
    add([[back, high + 1.4], [back + 0.5, high + 1.4], [back + 0.5, 0]], concrete, from, len);
    const light = new THREE.MeshBasicMaterial({ color: '#ffe2b0' });
    if (roof !== 'none') {
      const m = dull(new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.8, side: THREE.DoubleSide }));
      m.emissive.set(roofColor).multiplyScalar(0.12);
      // A main stand covers a third of the seating, behind the bowler as the batter sees it.
      const [a, l] = roof === 'ring' ? [from, len] : [0.66, 0.3];
      const y = high + 5.4, front = back - (decks > 1 ? 12 : 9);
      add([[front, y], [back + 2, y - 2.6], [back + 2, high]], m, a, l);
      add([[front - 0.15, y + 0.25], [front - 0.15, y - 0.2]], light, a, l);
      if (roof === 'stand') for (let i = 0; i <= 12; i++) {
        const p = (a + (l * i) / 12) * TAU, post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 7, 8), m);
        post.position.set(Math.sin(p) * (back + 0.2), high + 1.2, Math.cos(p) * (back + 0.2)); this.built.add(post);
      }
    }
    // Where each spectator stands. Lathe angles start at +z; crowd angles at +x.
    const inBank = (a) => { const t = (((0.25 - a / TAU) % 1) + 1) % 1; return open && t > open[0] - 0.004 && t < open[1] + 0.004; };
    const spots = [];
    for (const s of seats) {
      const per = Math.floor((s.r * TAU) / 0.92);
      for (let k = 0; k < per; k++) { const a = (k / per) * TAU; if (inBank(a) || Math.abs(((a * 16) / TAU) % 1 - 0.5) > 0.475) continue; if (Math.random() < 0.88) spots.push([a, s.r, s.y]); }
    }
    if (open) {
      add([[inner - 1, 0], [inner + 2, 0.5], [inner + 17, 6.6], [inner + 21, 6.8], [inner + 40, 0]], groundDetail(new THREE.MeshStandardMaterial({ color: grass, roughness: 1, side: THREE.DoubleSide }), 'lawn', { size: 1.6, tint: 0.9, bump: 0, shade: ['.72', '.58', '.42'] }), open[0], open[1] - open[0]);
      // Groups of people sitting out on the grass
      for (let i = 0; i < 1500 * (open[1] - open[0]) * 2; i++) {
        const u = Math.random(), t = open[0] + 0.012 + (open[1] - open[0] - 0.024) * ((Math.floor(Math.random() * 34) + Math.random() * 0.75) / 34);
        spots.push([(0.25 - t) * TAU, inner + 3 + u * 14, 0.9 + u * 5.7]);
      }
    }
    this.spots = spots;
  }

  // What can be seen beyond the stands.
  surroundings({ around, grass }) {
    const TAU = Math.PI * 2, rnd = Math.random, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color();
    const scatter = (geo, mat, n, place) => {
      const mesh = new THREE.InstancedMesh(geo, mat, n);
      for (let i = 0; i < n; i++) { const o = place(i); q.setFromAxisAngle(up, o.turn ?? rnd() * TAU); mesh.setMatrixAt(i, m4.compose(v.set(Math.cos(o.a) * o.r, o.y || 0, Math.sin(o.a) * o.r), q, sc.set(...o.s))); if (o.c) mesh.setColorAt(i, col.set(o.c)); }
      this.built.add(mesh);
    };
    const land = new THREE.Mesh(new THREE.RingGeometry(74, 415, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: around === 'city' ? '#4b4d52' : new THREE.Color(grass).multiplyScalar(0.6), roughness: 1 }));
    land.position.y = -0.4; this.built.add(land);
    const ridge = (r, height, color) => {
      // Rows climb from the foot to the crest, folded into gullies on the way up.
      const n = 260, rows = 6, P = [], I = [];
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU, h = height(a);
        for (let k = 0; k <= rows; k++) {
          const u = k / rows, fold = (Math.sin(a * 46 + u * 2) + Math.sin(a * 83 - u * 3)) * 7 * Math.sin(u * Math.PI) ** 0.7, q = r + 46 * u ** 0.7 + fold;
          P.push(Math.cos(a) * q, -2 + (h + 2) * u ** 1.25, Math.sin(a) * q);
          if (i < n && k < rows) { const o = i * (rows + 1) + k; I.push(o, o + 1, o + rows + 1, o + rows + 1, o + 1, o + rows + 2); }
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      this.built.add(new THREE.Mesh(g, groundDetail(new THREE.MeshStandardMaterial({ color, roughness: 1, side: THREE.DoubleSide }), 'lawn', { size: 9, tint: 1, bump: 0 })));
    };
    if (around === 'city') {
      const win = canvasTex(128, 512, (g) => { g.fillStyle = '#6b7080'; g.fillRect(0, 0, 128, 512); for (let y = 6; y < 512; y += 9) for (let x = 4; x < 124; x += 8) { g.fillStyle = rnd() < 0.16 ? '#ffd9a0' : rnd() < 0.5 ? '#343b4d' : '#2a3040'; g.fillRect(x, y, 5, 5); } });
      scatter(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ map: win, emissive: '#ffffff', emissiveMap: win, emissiveIntensity: 0.12, roughness: 0.6 }), 170, (i) => { const r = 235 + rnd() * 110, a = (i / 170) * TAU + rnd() * 0.05; return { a, r, turn: -a + (rnd() - 0.5) * 0.5, s: [14 + rnd() * 16, 34 + rnd() ** 3 * 78, 14 + rnd() * 16], c: ['#ffffff', '#d8c7b6', '#b9c6d8', '#c9b8b0'][i % 4] }; });
    }
    if (around === 'mountain') ridge(290, (a) => {
      const d = Math.abs(((a + Math.PI * 1.62) % TAU) - Math.PI); // a flat-topped mountain on one side
      const table = 92 * Math.min(1, Math.max(0, (0.62 - d) / 0.1));
      return Math.max(table + Math.sin(a * 57) * 1.6, 14 + 12 * Math.abs(Math.sin(a * 4.3)) + 40 * Math.exp(-(((d - 0.85) / 0.09) ** 2))) + Math.sin(a * 91) * 1.4;
    }, '#5d6259');
    if (around === 'hills') { ridge(230, (a) => 30 + 15 * Math.sin(a * 3 + 1) + 9 * Math.sin(a * 7) + 2 * Math.sin(a * 31), '#3f6a3c'); ridge(300, (a) => 56 + 20 * Math.sin(a * 2 + 2) + 9 * Math.sin(a * 9) + 2 * Math.sin(a * 41), '#4a6a5c'); }
    if (around === 'trees' || around === 'hills' || around === 'mountain') {
      // Painted cut-outs facing the ground: thousands of leaf dabs, lit from above.
      for (let kind = 0; kind < 4; kind++) {
        const hue = [104, 96, 112, 88][kind];
        const map = canvasTex(512, 512, (g) => {
          g.fillStyle = '#3d3126'; g.fillRect(244, 330, 24, 182);
          const blobs = Array.from({ length: 15 }, (_, i) => { const a = (i / 15) * TAU, k = i % 3 ? 1 : 0.4; return [256 + Math.cos(a) * 122 * k * (0.8 + rnd() * 0.3), 235 + Math.sin(a) * 118 * k * (0.8 + rnd() * 0.3), 66 + rnd() * 40]; }).sort((a, b) => b[1] - a[1]);
          for (const [bx, by, br] of blobs) for (let i = 0; i < 900; i++) {
            const a = rnd() * TAU, d = Math.sqrt(rnd()) * br * (0.9 + rnd() * 0.18), x = bx + Math.cos(a) * d, y = by + Math.sin(a) * d * 0.88;
            const lit = 0.5 - (y - by) / br * 0.4 - (x - bx) / br * 0.12 - (y - 235) / 900;
            g.fillStyle = `hsl(${hue + rnd() * 14 - 7} ${34 + rnd() * 14}% ${Math.max(7, 9 + lit * 25 + rnd() * 7)}%)`;
            g.beginPath(); g.ellipse(x, y, 2 + rnd() * 3.4, 1.4 + rnd() * 2, rnd() * 3, 0, 7); g.fill();
          }
        });
        const flat = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), N = flat.attributes.normal;
        for (let i = 0; i < 4; i++) N.setXYZ(i, 0, 1, 0);
        scatter(flat, new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.12 }), around === 'trees' ? 95 : 48, () => { const h = 13 + rnd() * 9, a = rnd() * TAU; return { a, r: 118 + rnd() * 50, y: -1, turn: -a - Math.PI / 2, s: [h * (0.85 + rnd() * 0.35) * (rnd() < 0.5 ? -1 : 1), h, 1], c: ['#ffffff', '#e6ecd8', '#d5dfcf'][Math.floor(rnd() * 3)] }; });
      }
    }
    if (around === 'palms') {
      const n = 120, trees = Array.from({ length: n }, () => ({ a: rnd() * TAU, r: 116 + rnd() * 40, h: 0.8 + rnd() * 0.6, turn: rnd() * TAU }));
      const P = [], I = [];
      for (let k = 0; k < 13; k++) { // drooping fronds
        const a = (k / 13) * TAU, cx = Math.cos(a), cz = Math.sin(a), lift = k % 2 ? 1.6 : 0.7;
        for (let i = 0; i <= 6; i++) { const u = i / 6, r = u * 6.5, y = 21 + lift * Math.sin(u * 3) * 1.3 - u * u * 3.4, w = 0.85 * Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI) + 0.05; const o = P.length / 3; P.push(cx * r - cz * w, y - 0.35, cz * r + cx * w, cx * r, y, cz * r, cx * r + cz * w, y - 0.35, cz * r - cx * w); if (i) I.push(o - 3, o, o - 2, o - 2, o, o + 1, o - 2, o + 1, o - 1, o - 1, o + 1, o + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      const at = (i) => ({ a: trees[i].a, r: trees[i].r, turn: trees[i].turn, s: [1, trees[i].h, 1] });
      scatter(g, new THREE.MeshStandardMaterial({ color: '#3f7a34', roughness: 0.9, side: THREE.DoubleSide }), n, at);
      scatter(new THREE.CylinderGeometry(0.28, 0.5, 21, 7).translate(0, 10.5, 0), new THREE.MeshStandardMaterial({ color: '#7a6650', roughness: 1 }), n, at);
    }
  }

  boards() {
    // LED boards. The texture covers a third of the ring at the same scale both ways, so lettering keeps its shape.
    const R = 70.5, tall = 1.5, w = 8192;
    this.board = canvasTex(w, Math.round((w * tall) / ((R * Math.PI * 2) / 3)), () => {});
    this.board.wrapS = THREE.RepeatWrapping; this.board.repeat.x = 3;
    const led = new THREE.Mesh(new THREE.CylinderGeometry(R, R, tall, 120, 1, true), new THREE.MeshBasicMaterial({ map: this.board, color: '#dcdcde', side: THREE.BackSide }));
    led.position.y = tall / 2 + 0.03;
    this.scene.add(led);
    this.match = '';
    this.drawBoards('');
    const load = (n) => new THREE.ImageLoader().loadAsync(`${import.meta.env.BASE_URL}sponsor/${n}.webp`);
    Promise.all([load('howdy')]).then(([logo]) => { this.paintTurf(logo); }, (e) => console.warn('Sponsor images did not load', e));
  }
  // Sponsors slide round the boundary, with the match title now and then.
  drawBoards(match) {
    this.match = match;
    const c = this.board.image, g = c.getContext('2d'), H = c.height, navy = '#0d1630';
    const own = ['CRICKET 2027', 1, navy, '#ffffff'], turbo = ['TURBOBREAK', 1, '#c8102e', '#ffffff'], howdy = ['HOWDY-APP.STREAM', 1.2, '#ffcb0f', '#14110a'];
    const list = [own, turbo, own, howdy, own, turbo, match ? [match.toUpperCase(), 1.15, '#ece8dc', navy] : own];
    const W = c.width / list.reduce((n, p) => n + p[1], 0) / 2;
    g.save(); g.setTransform(-1, 0, 0, 1, c.width, 0); // seen from inside the ring
    g.textBaseline = 'middle'; g.textAlign = 'center';
    let x = 0;
    for (const p of [...list, ...list]) {
      const [text, share, back, ink] = p, wide = share * W;
      g.fillStyle = back; g.fillRect(x, 0, wide + 1, H);
      g.save(); g.translate(x + wide / 2, H * 0.54); g.scale(1.42, 1);
      g.font = `italic 800 ${Math.round(H * 0.8)}px "Saira Extra Condensed", sans-serif`;
      g.fillStyle = ink; g.fillText(text, 0, 0, (wide * 0.86) / 1.42); g.restore();
      x += wide;
    }
    g.restore();
    this.board.needsUpdate = true;
  }
  // One painted logo behind each set of stumps, so only one is ever in view during play.
  paintTurf(img) {
    const map = canvasTex(2048, 720, (g, w, h) => {
      const k = Math.min(w / img.width, h / img.height) * 0.98, iw = img.width * k, ih = img.height * k;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
      this.wear(g, w, h);
    });
    const url = canvasTex(1536, 256, (g, w, h) => {
      g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '800 230px "Saira Extra Condensed", sans-serif'; g.fillText('HOWDY-APP.STREAM', w / 2, h * 0.54, w * 0.97);
      this.wear(g, w, h);
    });
    const paint = (map) => new THREE.MeshStandardMaterial({ map, color: '#b9bab2', transparent: true, opacity: 0.88, roughness: 1, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -2 });
    const m = paint(map), address = paint(url);
    // The web address goes under the logo behind the keeper.
    for (const [m2, z, turn, w, deep] of [[m, -27, 0, 12, 9], [m, 27, Math.PI, 12, 9], [address, 20.9, Math.PI, 9.5, 2.6]]) {
      // Stretched away from the camera, as on television, so it reads properly from a low angle.
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, deep).rotateX(-Math.PI / 2), m2);
      p.position.set(0, 0.014, z); p.rotation.y = turn; p.receiveShadow = true;
      this.scene.add(p);
    }
  }
  // Sharpen enlarged edges, then let some grass show through the paint.
  wear(g, w, h) {
    const d = g.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const a = Math.min(1, Math.max(0, (p[i + 3] / 255 - 0.36) / 0.28)), y = (i / 4 / w) | 0;
      p[i + 3] = 255 * a * (0.8 + Math.random() * 0.2 - ((y >> 4) & 1) * 0.05);
    }
    g.putImageData(d, 0, 0);
  }
  // Called once the player models have loaded.
  dressCrowd(renderer, a, b) {
    this.crowd ||= new Crowd(this.scene, this.spots, this.uniforms);
    this.crowd.dress(renderer, a, b);
  }

  lights() {
    this.hemi = new THREE.HemisphereLight('#9fa8e8', '#3c5a2c', 0.8);
    this.scene.add(this.hemi);
    this.glows = [];
    const sun = (this.sun = new THREE.DirectionalLight('#fff1d8', 2.7));
    sun.position.set(38, 60, 28);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 10, far: 160 });
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    this.scene.add(sun, sun.target);
    const rim = this.rim = new THREE.DirectionalLight('#ff9a6a', 0.9);
    rim.position.set(-40, 18, -70);
    this.scene.add(rim);

    const glow = canvasTex(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(255,250,235,.9)'); q.addColorStop(0.25, 'rgba(255,240,210,.28)'); q.addColorStop(1, 'rgba(255,230,190,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
    const steel = new THREE.MeshStandardMaterial({ color: '#77788a', roughness: 0.6 });
    const lampMat = new THREE.MeshBasicMaterial({ color: '#fffaf0' });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.78, r = 108, g = new THREE.Group();
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.4, 50, 8), steel); mast.position.y = 25; g.add(mast);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(12, 7.5, 0.6), steel); panel.position.y = 53; g.add(panel);
      const lamps = new THREE.InstancedMesh(new THREE.CircleGeometry(0.72, 12), lampMat, 24);
      const m = new THREE.Matrix4();
      for (let k = 0; k < 24; k++) lamps.setMatrixAt(k, m.makeTranslation(-4.8 + (k % 6) * 1.92, 50.4 + Math.floor(k / 6) * 1.75, 0.35));
      g.add(lamps);
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      s.scale.set(42, 42, 1); s.position.set(0, 53, 1); g.add(s); this.glows.push(s);
      g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      g.rotation.y = Math.atan2(-Math.cos(a), -Math.sin(a));
      this.scene.add(g);
    }
  }

  // Tests are played in daylight, everything else under lights. Also refreshes the
  // reflections that helmets, bats and shoes pick up from the sky.
  setDay(on) {
    if (this.isDay === on) return;
    this.isDay = on;
    this.day.value = on ? 1 : 0;
    this.scene.fog.color.set(on ? '#a9c0d2' : this.venue?.dusk[3] ?? '#3a2338');
    this.photoSky(on);
    this.sun.color.set(on ? '#fff6e4' : '#fff1d8'); this.sun.intensity = on ? 3.7 : 3.1;
    this.uniforms.uLight.value.set(on ? '#fff8ea' : '#e6e4f2');
    this.hemi.color.set(on ? '#cfe2ff' : '#9fa8e8'); this.hemi.intensity = on ? 0.55 : 0.6;
    this.rim.color.set(on ? '#dfeaff' : '#ff9a6a'); this.rim.intensity = on ? 0.35 : 0.9;
    for (const g of this.glows) g.visible = !on;
    if (this.bloom) this.bloom.strength = on ? 0.09 : 0.28; // white clothing glares in sunlight otherwise
    this.reflect(on);
  }
  // Put the photographed sky up once it has loaded, turned so that its sun agrees with the light on the field.
  photoSky(on) {
    if (!this.venue) return;
    const name = this.venue.sky[on ? 0 : 1], { sun, haze } = SKIES[name];
    this.skies ||= {};
    const show = () => {
      if (this.skyName !== name) return;
      const gain = on ? 1.35 : 0.5;
      this.skyMap.value = this.skies[name];
      this.skyShot.value.set(sun, on ? Math.atan2(28, 38) : Math.atan2(-70, -40), gain, on ? 0 : 0.2);
      this.scene.fog.color.set(haze).multiplyScalar(on ? 1.2 : 0.42);
      this.reflect(on);
    };
    this.skyName = name;
    if (this.skies[name]?.image) return show();
    this.skyShot.value.z = 0;
    new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}ground/sky-${name}.webp`, (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
      this.skies[name] = t; show();
    }, undefined, () => console.warn('Sky photograph did not load; using the painted sky'));
  }
  reflect(on) {
    if (!this.renderer) return;
    this.pmrem ||= new THREE.PMREMGenerator(this.renderer);
    const hidden = this.scene.children.filter((o) => o.visible && o.userData.player);
    hidden.forEach((o) => { o.visible = false; });
    this.scene.environment = null;
    const env = this.pmrem.fromScene(this.scene, 0.02, 1, 500, { size: 128, position: new THREE.Vector3(0, 3, 0) });
    hidden.forEach((o) => { o.visible = true; });
    this.env?.dispose(); this.env = env;
    this.scene.environment = env.texture;
    this.scene.environmentIntensity = on ? 0.5 : 0.7;
    measureAmbient(this.renderer, env.texture, this.scene.environmentIntensity);
  }

  update(dt, focus) {
    this.excite = Math.max(0, this.excite - dt * 0.28);
    this.uniforms.uTime.value += dt;
    this.uniforms.uExcite.value = Math.min(1, this.excite);
    this.board.offset.x += dt * 0.012;
    // Keep the shadow map centred on the action.
    const x = Math.round(focus.x), z = Math.round(focus.z);
    this.sun.position.set(38 + x, 60, 28 + z);
    this.sun.target.position.set(x, 0, z);
    for (const w of this.stumps) if (w.v) w.parts.forEach((p, i) => {
      const v = w.v[i];
      if (p.position.y <= 0.03 && v.y < 0) return;
      v.y -= 9.8 * dt;
      p.position.x += v.x * dt; p.position.y = Math.max(0.025, p.position.y + v.y * dt); p.position.z += v.z * dt;
      p.rotation.x += v.rx * dt; p.rotation.z += v.rz * dt;
      if (p.position.y <= 0.03 && i < 3) { p.rotation.x = Math.PI / 2 * Math.sign(v.rx); v.y = -1; }
    });
  }
}
