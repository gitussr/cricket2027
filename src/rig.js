// Loads the player meshes, skeleton and motion capture (Microsoft Rocketbox, MIT licence)
// and builds the team-kit material.
import * as THREE from 'three';
import { dullShader } from './ambient.js';
import { clothUniforms, clothVertex, clothFragment } from './cloth.js';

export const DATA = { ready: false, parts: {}, clips: {}, tex: {}, heads: {} };

// Tint that matches the arms to each face.
const SKIN = { a: [0.98, 0.86, 0.8], b: [1, 1, 1], c: [0.2, 0.135, 0.1], d: [0.72, 0.56, 0.37], e: [0.56, 0.4, 0.26], f: [0.78, 0.6, 0.5] };

export async function loadPlayers(base = import.meta.env.BASE_URL + 'players/') {
  const [head, bin] = await Promise.all([fetch(base + 'player.json').then((r) => r.json()), fetch(base + 'player.bin').then((r) => r.arrayBuffer())]);
  DATA.bones = head.bones;
  DATA.ix = Object.fromEntries(head.bones.map((b, i) => [b.n, i]));
  DATA.core = head.core;
  const T = { position: [Float32Array, 3], normal: [Int8Array, 3, true], uv: [Float32Array, 2], skinIndex: [Uint8Array, 4], skinWeight: [Uint8Array, 4, true] };
  for (const [k, p] of Object.entries(head.parts)) {
    const g = new THREE.BufferGeometry();
    for (const [a, [C, n, norm]] of Object.entries(T)) g.setAttribute(a, new THREE.BufferAttribute(new C(bin, ...p[a]), n, !!norm));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, ...p.index), 1));
    DATA.parts[k] = g;
  }
  for (const [k, c] of Object.entries(head.clips)) DATA.clips[k] = { ...c, q: new Int16Array(bin, ...c.q), root: new Float32Array(bin, ...c.root) };
  const L = new THREE.TextureLoader();
  const load = async (n, srgb) => { const t = await L.loadAsync(base + n + '.webp'); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; DATA.tex[n] = t; };
  await Promise.all([load('body', true), load('body_n'), load('mask'), ...[...'abcdef'].flatMap((h) => [load('head_' + h, true), load(`head_${h}_n`)])]);
  // Shirt sponsor, in light and dark lettering. The game still runs if it is missing.
  await Promise.all(['howdy', 'howdy-ink'].map(async (n) => { try { const t = await L.loadAsync(`${import.meta.env.BASE_URL}sponsor/${n}.webp`); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; DATA.tex[n] = t; } catch { console.warn('Sponsor image did not load:', n); } }));
  for (const h of 'abcdef') DATA.heads[h] = new THREE.MeshStandardMaterial({ map: DATA.tex['head_' + h], normalMap: DATA.tex[`head_${h}_n`], roughness: 0.62 });
  // Everyone wears a hat or helmet, so hide the hair that would poke through it.
  DATA.hair = Object.fromEntries(Object.entries(DATA.heads).map(([k, m]) => [k, m.clone()])); // spectators keep theirs
  for (const m of Object.values(DATA.heads)) {
    m.onBeforeCompile = (s) => {
      s.vertexShader = 'varying vec3 vRest;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = 'varying vec3 vRest;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if (vRest.y > 1.706 + vRest.z * .4) discard;\n#include <map_fragment>\nif (vRest.y < 1.6 && diffuseColor.g > diffuseColor.r) discard; // scraps of the original shirt');
    };
    m.customProgramCacheKey = () => 'head';
  }
  DATA.gear = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  DATA.gear.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float rough; varying float vRough;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRough = rough;');
    s.fragmentShader = 'varying float vRough;\n' + s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRough;');
  };
  DATA.ready = true;
}

// Name and number for the back, team name for the chest.
function printTexture(name, num, team, ink) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 768;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 768);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '700 84px "Saira Extra Condensed", sans-serif'; g.fillText(name.toUpperCase(), 256, 62, 480);
  g.font = '800 400px "Saira Extra Condensed", sans-serif'; g.fillText(num, 256, 318);
  g.font = 'italic 800 150px "Saira Extra Condensed", sans-serif'; g.fillText(team.toUpperCase(), 256, 650, 400);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8;
  return t;
}

// Sleeve tattoos, an original design: left half of the image is the right arm, the other half the left.
// Across = round the arm (mirrored), top to bottom = shoulder to wrist.
let tattooTex;
function tattooTexture() {
  if (tattooTex) return tattooTex;
  const W = 256, H = 1024, c = document.createElement('canvas'); c.width = W * 2; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W * 2, H);
  const flower = (x, y, r, n) => {
    for (const [k, s] of [[1, 1], [0.62, 0]]) for (let i = 0; i < n; i++) {
      g.save(); g.translate(x, y); g.rotate(((i + (s ? 0 : 0.5)) / n) * Math.PI * 2);
      g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(r * 0.5 * k, -r * 0.35 * k, r * 0.36 * k, -r * 0.8 * k, 0, -r * k); g.bezierCurveTo(-r * 0.36 * k, -r * 0.8 * k, -r * 0.5 * k, -r * 0.35 * k, 0, 0);
      g.fillStyle = s ? '#8a8a8a' : '#e8e8e8'; g.fill(); g.strokeStyle = '#000'; g.lineWidth = 5; g.stroke(); g.restore();
    }
    g.fillStyle = '#000'; g.beginPath(); g.arc(x, y, r * 0.16, 0, 7); g.fill();
  };
  const waves = (x, y0, y1) => { g.lineWidth = 7; for (let y = y0; y < y1; y += 26) for (let i = -1; i < 5; i++) for (const r of [28, 15]) { g.strokeStyle = '#9a9a9a'; g.beginPath(); g.arc(x + i * 62 + ((y / 26) % 2) * 31, y, r, Math.PI, 0); g.stroke(); } };
  const band = (x, y, h) => { g.fillStyle = '#dcdcdc'; g.fillRect(x, y, W, h); g.fillStyle = '#000'; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(x + i * 32, y + h - 6); g.lineTo(x + i * 32 + 16, y + 6); g.lineTo(x + i * 32 + 32, y + h - 6); g.fill(); } };
  g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip();
  waves(0, 300, 960); flower(70, 400, 120, 8); flower(205, 590, 125, 9); flower(60, 770, 115, 8); flower(200, 900, 80, 7); band(0, 948, 34); g.restore();
  g.save(); g.beginPath(); g.rect(W, 0, W, H); g.clip();
  flower(W + 128, 390, 105, 10); band(W, 505, 40);
  // Eye motif with rays on the forearm
  g.strokeStyle = '#d0d0d0'; g.lineWidth = 7;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; g.beginPath(); g.moveTo(W + 128 + Math.cos(a) * 78, 740 + Math.sin(a) * 78); g.lineTo(W + 128 + Math.cos(a) * (i % 2 ? 100 : 120), 740 + Math.sin(a) * (i % 2 ? 100 : 120)); g.stroke(); }
  g.beginPath(); g.moveTo(W + 58, 740); g.quadraticCurveTo(W + 128, 660, W + 198, 740); g.quadraticCurveTo(W + 128, 820, W + 58, 740); g.stroke();
  g.fillStyle = '#e8e8e8'; g.beginPath(); g.arc(W + 128, 740, 26, 0, 7); g.fill(); g.restore();
  tattooTex = new THREE.CanvasTexture(c); tattooTex.anisotropy = 8;
  return tattooTex;
}

export function kitMaterial({ shirt, trim, pants, look, name = '', num = '', team = '', style = 0, long = 0, tattoo = false, sponsor = '', tone = [1, 1, 1] }) {
  const m = new THREE.MeshStandardMaterial({ map: DATA.tex.body, normalMap: DATA.tex.body_n, normalScale: new THREE.Vector2(1.1, 1.1), roughness: 0.8 });
  const C = new THREE.Color(shirt), lum = C.r * 0.3 + C.g * 0.6 + C.b * 0.1;
  const ink = new THREE.Color(lum > 0.35 ? '#10142a' : '#ffffff');
  const logo = sponsor ? DATA.tex[lum > 0.35 ? sponsor + '-ink' : sponsor] : null;
  const U = {
    uLogo: { value: logo || null }, uHasLogo: { value: logo ? 1 : 0 },
    uMask: { value: DATA.tex.mask }, uPrint: { value: name || team ? printTexture(name, num, team) : null },
    uShirt: { value: C }, uTrim: { value: new THREE.Color(trim) }, uPants: { value: new THREE.Color(pants) }, uInk: { value: ink },
    uSkin: { value: new THREE.Vector3(...SKIN[look].map((v, i) => v * tone[i])) }, uStyle: { value: style }, uLong: { value: long }, uTattoo: { value: tattoo ? 1 : 0 }, uTattooMap: { value: tattoo ? tattooTexture() : null }, uHasPrint: { value: name || team ? 1 : 0 },
  };
  Object.assign(U, clothUniforms());
  m.userData.print = U.uPrint.value; m.userData.cloth = U;
  m.onBeforeCompile = (s) => {
    dullShader(s);
    Object.assign(s.uniforms, U);
    s.vertexShader = 'varying vec3 vRest; varying vec3 vRestN;\n' + clothVertex.head + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vRestN = normal;' + clothVertex.body);
    s.fragmentShader = `varying vec3 vRest; varying vec3 vRestN; uniform sampler2D uMask, uPrint, uTattooMap, uLogo; uniform float uHasLogo; uniform float uTattoo; uniform vec3 uShirt, uTrim, uPants, uInk, uSkin; uniform float uStyle, uLong, uHasPrint; float vCloth;
      ${clothFragment.head}
      float band(float x, float a, float b){ float w = fwidth(x) + 1e-5; return smoothstep(a - w, a + w, x) * (1. - smoothstep(b - w, b + w, x)); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 km = texture2D(uMask, vMapUv).rgb;
        float ax = abs(vRest.x), ry = vRest.y;
        float along = dot(vec2(ax - .21, ry - 1.428), vec2(.721, -.693)); // distance down the arm
        float onArm = step(.2, ax) * step(1.0, ry);
        float cloth = diffuseColor.r / .76 * (1. - .1 * smoothstep(.0, .5, sin(vRest.x * 2600.) * sin(ry * 2600.)) * (1. - smoothstep(.2, .9, fwidth(ry * 2600.))));
        vec3 sh = uShirt;
        float front = smoothstep(-.2, .0, vRestN.z); // patterns keep clear of the name and number on the back
        if (uStyle < .5) { sh = mix(sh, uTrim, band(ry + vRest.x * .55, 1.19, 1.225) * (1. - onArm) * front); sh = mix(sh, uShirt * .62, band(ry + vRest.x * .55, .5, 1.19) * (1. - onArm) * .55 * front); }
        else if (uStyle < 1.5) { sh = mix(sh, uTrim, smoothstep(1.375, 1.38, ry + ax * .12 - (1. - front) * .055) * (1. - onArm)); sh = mix(sh, uTrim, onArm * step(along, .02)); }
        else if (uStyle < 2.5) { float w = sin(ry * 95. + sin(vRest.x * 30.) * 1.2); sh = mix(sh, uShirt * .7, smoothstep(.2, .5, w) * smoothstep(1.32, 1.05, ry) * (1. - onArm)); }
        else { sh = mix(sh, uTrim, band(abs(vRest.x) , .098, .112) * step(ry, 1.44) * (1. - onArm)); }
        // Stitching round the cuffs; whites have a buttoned front
        sh *= 1. - .3 * band(along, .147, .1495) * onArm;
        if (uStyle > 8. && vRestN.z > .1 && ry > 1.33) { sh *= 1. - .22 * (band(ax, .0125, .0145) + band(ry, 1.335, 1.338) * step(ax, .0145)); vec2 bt = vec2(vRest.x, mod(ry - 1.352, .045) - .0225); sh = mix(sh, vec3(.45), smoothstep(.0055, .0042, length(bt))); }
        float side = step(.105, ax) * (1. - onArm) * smoothstep(.052, .046, abs(vRest.z + .005)) * step(ry, 1.33);
        sh = mix(sh, uTrim, side);
        sh = mix(sh, uTrim, band(along, .155, .178) * onArm);
        sh = mix(sh, uTrim, step(ax, .11) * smoothstep(1.482, 1.486, ry));
        // Sampled outside the branch so mip levels stay continuous at the edges.
        vec2 qb = vec2((.135 - vRest.x) / .27, (ry - 1.075) / .335), qf = vec2((vRest.x + .115) / .23, (ry - 1.235) / .105);
        float pb = texture2D(uPrint, vec2(qb.x, .3 + qb.y * .7)).r, pf = texture2D(uPrint, vec2(qf.x, qf.y * .3)).r;
        // Sponsor across the chest, above the team name
        vec2 ql = vec2((vRest.x + .1) / .2, (ry - 1.338) / .068);
        vec4 lg = texture2D(uLogo, ql);
        if (uHasLogo > .5 && vRestN.z > .1 && ql.x > .005 && ql.x < .995 && ql.y > .01 && ql.y < .99) sh = mix(sh, lg.rgb, lg.a);
        if (uHasPrint > .5 && onArm < .5) {
          if (vRestN.z < -.1) { if (qb.x > .01 && qb.x < .99 && qb.y > .02 && qb.y < .99) sh = mix(sh, uInk, pb); }
          else if (vRestN.z > .1) { if (qf.x > .01 && qf.x < .99 && qf.y > .02 && qf.y < .92) sh = mix(sh, uInk, pf); }
        }
        vec3 pa = mix(uPants, uTrim, band(vRest.z + .012, -.014, .014) * step(.135, ax));
        vec3 sk = diffuseColor.rgb * uSkin;
        if (uTattoo > .5) {
          // Angle round the arm, measured from its centre line; the forearm drifts forward in the rest pose.
          float across = dot(vec2(ax - .21, ry - 1.428), vec2(.693, .721));
          float zc = max(0., along - .28) * .32;
          float turn = clamp(abs(atan(across, vRest.z - zc)) / 3.14159, .01, .99);
          float ink = texture2D(uTattooMap, vec2((turn + step(0., vRest.x)) * .5, 1. - clamp(along / .53, 0., 1.))).r;
          sk = mix(sk, sk * vec3(.16, .2, .24), ink * onArm * step(along, .53) * .88);
        }
        float sleeve = uLong * onArm * step(along, .5) * km.b;
        sk = mix(sk, mix(uShirt * .85, uTrim, band(along, .475, .5)), sleeve);
        vec3 shoe = mix(vec3(.82), uTrim, smoothstep(.03, .02, abs(ry - .075)) * step(vRest.z, .02) * .9) * (.55 + .45 * smoothstep(.0, .5, diffuseColor.r)) * smoothstep(-.01, .02, ry);
        diffuseColor.rgb = shoe * max(0., 1. - km.r - km.g - km.b) + km.r * sh * cloth + km.g * pa * cloth + km.b * sk;
        vCloth = clamp(km.r + km.g + sleeve, 0., 1.);${clothFragment.colour}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + clothFragment.normal)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + clothFragment.sheen)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.58, .86, vCloth);');
  };
  m.customProgramCacheKey = () => 'kit';
  return m;
}
