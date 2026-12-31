// Faces: pores, sweat, wet eyes, light glowing through skin, beards, and a slightly different
// head shape for every player. The six head models share one layout, so one set of measurements fits all:
// eyes at y 1.684, nose tip 1.645, lips 1.614, chin 1.575 (metres, standing at rest, +z forward).
import * as THREE from 'three';
import { DATA } from './rig.js';

const HAIR = { a: '#4a3222', b: '#8a6a40', c: '#0c0908', d: '#0f0c0b', e: '#0e0b0a', f: '#15100d' };
// amount of beard, how far it reaches (cheeks and jaw, moustache, chin), length in metres
export const BEARDS = {
  clean: [0, 0, 0, 0, 0], stubble: [0.34, 1, 1, 1, 0], short: [0.72, 1, 1, 1, 0.0015], full: [1, 1, 1, 1, 0.005],
  moustache: [0.95, 0.12, 1, 0.12, 0.001], goatee: [0.9, 0.1, 1, 1, 0.002],
};
const MIX = ['stubble', 'short', 'clean', 'stubble', 'full', 'short', 'goatee', 'stubble', 'clean', 'short', 'stubble'];
export const beardFor = (seed) => MIX[seed % MIX.length];

// The same player always gets the same face.
const rand = (seed, k) => { const s = Math.sin(seed * 127.1 + k * 311.7 + 4.2) * 43758.5453; return s - Math.floor(s); };
export function skinTone(seed) {
  const l = 0.84 + rand(seed, 1) * 0.26, warm = (rand(seed, 2) - 0.5) * 0.07;
  return [l * (1 + warm * 0.4), l, l * (1 - warm)];
}

// red: beard hairs; green: stubble; blue: pores
let detail;
function detailTexture() {
  if (detail) return detail;
  const N = 512, layers = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, N, N); return g; });
  const [hair, dots, pores] = layers, r = Math.random;
  const wrap = (x, y, m, f) => { for (const ox of [0, x < m ? N : x > N - m ? -N : 0]) for (const oy of [0, y < m ? N : y > N - m ? -N : 0]) { f(x + ox, y + oy); if (!ox && !oy) continue; } };
  for (let i = 0; i < 5200; i++) {
    const x = r() * N, y = r() * N, l = 22 + r() * 34, a = (r() - 0.5) * 0.9, v = 70 + r() * 185;
    hair.strokeStyle = `rgb(${v},${v},${v})`; hair.lineWidth = 1.3 + r() * 1.5;
    wrap(x, y, 60, (X, Y) => { hair.beginPath(); hair.moveTo(X, Y); hair.quadraticCurveTo(X + Math.sin(a) * l * 0.3, Y + l * 0.6, X + Math.sin(a) * l, Y + l); hair.stroke(); });
  }
  for (let i = 0; i < 3600; i++) { const x = r() * N, y = r() * N, v = 120 + r() * 135; dots.strokeStyle = `rgb(${v},${v},${v})`; dots.lineWidth = 1.6; wrap(x, y, 9, (X, Y) => { dots.beginPath(); dots.moveTo(X, Y); dots.lineTo(X + (r() - 0.5) * 3, Y + 4 + r() * 3); dots.stroke(); }); }
  pores.fillStyle = '#909090'; pores.fillRect(0, 0, N, N);
  for (let i = 0; i < 5200; i++) {
    const x = r() * N, y = r() * N, s = 2 + r() * 5, dark = r() < 0.6;
    wrap(x, y, 9, (X, Y) => { const q = pores.createRadialGradient(X, Y, 0, X, Y, s); q.addColorStop(0, dark ? 'rgba(20,20,20,.55)' : 'rgba(235,235,235,.35)'); q.addColorStop(1, 'rgba(128,128,128,0)'); pores.fillStyle = q; pores.fillRect(X - s, Y - s, s * 2, s * 2); });
  }
  const D = layers.map((g) => g.getImageData(0, 0, N, N)), out = D[0];
  for (let i = 0; i < out.data.length; i += 4) { out.data[i + 1] = D[1].data[i]; out.data[i + 2] = D[2].data[i]; }
  hair.putImageData(out, 0, 0);
  detail = new THREE.CanvasTexture(hair.canvas); detail.wrapS = detail.wrapT = THREE.RepeatWrapping; detail.anisotropy = 8;
  return detail;
}

export function skinMaterial({ look, seed = 0, beard }) {
  const m = new THREE.MeshStandardMaterial({ map: DATA.tex['head_' + look], normalMap: DATA.tex[`head_${look}_n`], normalScale: new THREE.Vector2(1.25, 1.25), roughness: 0.55 });
  const [amount, cheeks, lip, chin, long] = BEARDS[beard] || BEARDS[beardFor(seed)], R = (k) => rand(seed, k) * 2 - 1;
  const U = {
    uDetail: { value: detailTexture() }, uTone: { value: new THREE.Vector3(...skinTone(seed)) }, uHair: { value: new THREE.Color(HAIR[look]) },
    uBeard: { value: new THREE.Vector4(amount, cheeks, lip, chin) }, uLong: { value: long }, uShape: { value: new THREE.Vector4(R(3), R(4), R(5), R(6)) },
    uEye: { value: look === 'e' ? new THREE.Vector2(0.186, 0.287) : new THREE.Vector2(0.264, 0.072) },
  };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    const area = `
      // x: how much beard grows here
      float beardAt(vec3 r, vec4 b){
        float x = abs(r.x), front = smoothstep(.012, .042, r.z);
        float line = mix(1.606, 1.668, smoothstep(.02, .08, x));
        float jaw = smoothstep(line + .016, line - .02, r.y) * smoothstep(1.545, 1.582, r.y + r.z * .06) * front;
        float mid = smoothstep(.04, .024, x);
        float tache = smoothstep(.033, .021, x) * smoothstep(1.6165, 1.6235, r.y + x * .2) * smoothstep(1.6375, 1.6285, r.y + x * .32) * smoothstep(.09, .105, r.z) * smoothstep(-.001, .005, x + .003);
        float corner = smoothstep(.038, .033, x) * smoothstep(.026, .031, x) * smoothstep(1.59, 1.6, r.y) * smoothstep(1.622, 1.614, r.y) * .8;
        float mouth = smoothstep(.034, .025, x) * smoothstep(1.597, 1.604, r.y) * smoothstep(1.626, 1.619, r.y + x * .16);
        return clamp(max(max(jaw * mix(b.y, b.w, mid), corner * min(b.z, b.w)) * (1. - mouth), tache * b.z), 0., 1.);
      }`;
    s.vertexShader = `varying vec3 vRest; uniform vec4 uShape, uBeard; uniform float uLong;${area}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vRest = position;
      {
        float y = position.y, z = position.z, f = smoothstep(-.02, .05, z);
        transformed.x *= 1. + uShape.x * .06 * smoothstep(1.67, 1.605, y) * smoothstep(1.535, 1.575, y) * f;
        transformed.y += uShape.y * .005 * smoothstep(1.61, 1.575, y) * smoothstep(1.54, 1.565, y) * f;
        float n = exp(-(position.x * position.x + (y - 1.648) * (y - 1.648)) / .0005) * smoothstep(.1, .13, z);
        transformed.x *= 1. + uShape.z * .2 * n; transformed.z += uShape.z * .004 * n;
        vec2 q = vec2(abs(position.x) - .052, y - 1.645);
        transformed += normal * uShape.w * .0032 * exp(-dot(q, q) / .0006) * f;
        transformed += normal * uLong * beardAt(position, uBeard);
      }`);
    s.fragmentShader = `varying vec3 vRest; uniform sampler2D uDetail; uniform vec3 uTone, uHair; uniform vec4 uBeard; uniform vec2 uEye; float gEye, gBeard, gSkin, gPore, gShine;${area}\n` + s.fragmentShader
      .replace('#include <map_fragment>', `if (vRest.y > 1.706 + vRest.z * .4) discard;
        #include <map_fragment>
        if (vRest.y < 1.6 && max(diffuseColor.g, diffuseColor.b * 1.4) > diffuseColor.r) diffuseColor.rgb = texture2D(map, vec2(.5, .46)).rgb; // scraps of the original shirt
        vec3 r = vRest; float ax = abs(r.x);
        gEye = step(distance(vMapUv, uEye), .09);
        float inner = step(vMapUv.x, .2) * step(vMapUv.y, .4) * (1. - gEye);
        gSkin = 1. - max(gEye, inner);
        vec3 fine = texture2D(uDetail, vMapUv * 8.).rgb, hairs = texture2D(uDetail, vMapUv * vec2(4.6, 3.6)).rgb;
        float clump = texture2D(uDetail, vMapUv * 1.3).r;
        float near = 1. - smoothstep(.002, .006, fwidth(vMapUv.x)); // fade before it shimmers
        gPore = mix(.5, fine.b, near);
        vec3 c = diffuseColor.rgb;
        vec3 skin = mix(vec3(dot(c, vec3(.3, .6, .1))), c, .84) * uTone * (.8 + .4 * gPore) * (.93 + .16 * clump);
        // Blood close to the surface: nose, cheeks and ears
        float red = exp(-(ax * ax + (r.y - 1.645) * (r.y - 1.645)) / .0004) * step(.1, r.z) + .7 * exp(-((ax - .045) * (ax - .045) + (r.y - 1.642) * (r.y - 1.642)) / .0005) + smoothstep(.074, .084, ax) * .8;
        skin *= mix(vec3(1.), vec3(1.05, .93, .91), clamp(red, 0., 1.));
        gBeard = 0.;
        float grow = beardAt(r, uBeard) * gSkin;
        if (grow > .01 && uBeard.x > 0.) {
          float full = smoothstep(.5, .9, uBeard.x);
          float strand = clamp(hairs.r * 1.5 - .1, 0., 1.), dot1 = mix(.35, fine.g * 1.6, near);
          float cover = smoothstep(.3, .85, grow * (.55 + .4 * strand + .5 * clump)) * uBeard.x;
          gBeard = mix(grow * uBeard.x * (.45 + .8 * dot1 + .5 * strand * clump), cover * (.72 + .28 * strand), full);
          skin = mix(skin, mix(skin * vec3(.38, .4, .43), uHair * (.6 + 2.2 * strand * strand), mix(.45, .92, full)), clamp(gBeard, 0., .96));
        }
        // Shade: under the peak or helmet, in the eye sockets, below the jaw
        float shade = mix(1., .6, smoothstep(1.692, 1.738, r.y)) * mix(.72, 1., smoothstep(1.545, 1.59, r.y + r.z * .12));
        vec2 so = vec2(ax - .033, (r.y - 1.689) * 1.5);
        shade *= 1. - .3 * exp(-dot(so, so) / .00022) * step(.07, r.z);
        vec3 eye = c * vec3(.86, .84, .82) * mix(.4, 1., smoothstep(1.695, 1.686, r.y));
        diffuseColor.rgb = mix(c, skin, gSkin) * mix(shade, 1., gEye);
        diffuseColor.rgb = mix(diffuseColor.rgb, eye, gEye);
        // Sweat on the forehead, nose and cheekbones
        gShine = smoothstep(.055, .0, ax) * smoothstep(1.69, 1.71, r.y) + smoothstep(.014, .004, ax) * smoothstep(1.635, 1.65, r.y) + .8 * exp(-((ax - .05) * (ax - .05) + (r.y - 1.662) * (r.y - 1.662)) / .0003);
        gShine = clamp(gShine, 0., 1.) * (1. - gBeard) * gSkin;`)
      .replace('#include <roughnessmap_fragment>', `float lips = smoothstep(.027, .022, ax) * smoothstep(1.603, 1.607, r.y) * smoothstep(1.623, 1.619, r.y) * step(.1, r.z);
        float roughnessFactor = mix(.6, .36, max(gShine * (.55 + .45 * gPore), lips * .8)) + (gPore - .5) * .12;
        roughnessFactor = mix(mix(roughnessFactor, .82, clamp(gBeard, 0., 1.)), .07, gEye);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (gEye > .5) normal = nonPerturbedNormal;
        else {
          float hgt = gPore * .00022 * gSkin + gBeard * hairs.r * near * .0011;
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2));
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
        { // light scattered under the skin reddens the edge of the shadow
          float nl = dot(normal, directionalLights[0].direction);
          reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(.08, .02, .01) * smoothstep(-.4, .1, nl) * (1. - smoothstep(.1, .6, nl)) * gSkin * (1. - gBeard);
        }
        #endif`);
  };
  m.customProgramCacheKey = () => 'skin';
  return m;
}
