// Cloth folds for shirts and trousers. They are worked out in the shader from the player's pose:
// a twisting body pulls diagonal folds across the shirt, a raised arm draws them from the armpit,
// bent knees and elbows crease, and running makes the loose parts lag and flutter.
import * as THREE from 'three';

export const clothUniforms = () => ({
  uTorso: { value: new THREE.Vector4() },  // twist, forward bend, left arm raised, right arm raised
  uLimbs: { value: new THREE.Vector4() },  // bend of elbows (left, right) and knees (left, right), 0 to 1
  uHips: { value: new THREE.Vector4() },   // thighs raised (left, right), speed 0 to 1, time
  uDrag: { value: new THREE.Vector3() },   // where the air pushes the cloth, in the player's own space
  uFold: { value: Math.random() * 40 },    // every shirt creases differently
});

export const clothVertex = {
  head: 'uniform sampler2D uMask; uniform vec4 uHips; uniform vec3 uDrag; uniform float uFold;\n',
  body: `
    {
      vec3 km = textureLod(uMask, uv, 0.).rgb;
      float ax = abs(position.x), y = position.y, arm = step(.2, ax) * step(1., y);
      float hem = smoothstep(1.16, .9, y), cuff = smoothstep(.06, .17, dot(vec2(ax - .21, y - 1.428), vec2(.721, -.693)));
      float loose = km.r * mix(.35 + .65 * hem, cuff, arm);
      float calf = km.g * smoothstep(.62, .3, y) * smoothstep(.03, .12, y);
      float wave = sin(uHips.w * 17. + y * 21. + position.x * 13. + uFold);
      transformed += normal * (loose * (.007 + .005 * wave * uHips.z) + calf * (.004 + .004 * wave * uHips.z));
      transformed += uDrag * (loose * .03 + calf * .014) * (1. + .35 * wave);
    }`,
};

export const clothFragment = {
  head: `uniform vec4 uTorso, uLimbs, uHips; uniform float uFold; float vFold, gCloth;
    float ch(vec3 p){ p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float cn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
      return mix(mix(mix(ch(i), ch(i + vec3(1,0,0)), f.x), mix(ch(i + vec3(0,1,0)), ch(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(ch(i + vec3(0,0,1)), ch(i + vec3(1,0,1)), f.x), mix(ch(i + vec3(0,1,1)), ch(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float rdg(float x){ float s = .5 + .5 * sin(x); return s * s; }
    // Height of the cloth in metres above the smooth body.
    float folds(vec3 r, float shirt, float pants){
      float n = cn(r * 9. + uFold), n2 = cn(r * 23. + uFold * 1.7), ax = abs(r.x), L = step(0., r.x), h = 0.;
      float around = atan(r.x, r.z + .01);
      if (shirt > .01) {
        float along = dot(vec2(ax - .21, r.y - 1.428), vec2(.721, -.693)), across = dot(vec2(ax - .21, r.y - 1.428), vec2(.693, .721));
        float arm = smoothstep(.185, .215, ax) * step(1., r.y);
        float raise = mix(uTorso.w, uTorso.z, L), elbow = mix(uLimbs.y, uLimbs.x, L);
        // hanging from the chest, deeper towards the hem
        float drape = rdg(around * 7. + n * 7. + r.y * 5.) * smoothstep(1.34, .98, r.y) * (.35 + .9 * n2) * .0042;
        // gathering at the waist when the body bends
        float bend = min(1., abs(uTorso.y) * 1.3 + abs(uTorso.x) * .5);
        float waist = exp(-pow((r.y - 1.03) / .075, 2.)) * (.25 + bend);
        float gather = rdg(r.y * 125. + n * 9. + sin(around * 2. + uFold) * 2.) * waist * .0042;
        // spiralling with the twist of the shoulders
        float tw = clamp(uTorso.x * 1.6, -1., 1.);
        float spiral = rdg(r.y * 48. - around * 7. * sign(tw) + n * 5.) * abs(tw) * smoothstep(.95, 1.08, r.y) * smoothstep(1.42, 1.3, r.y) * .005;
        // radiating from the armpit
        vec2 pit = vec2(ax - .165, r.y - 1.335); float d = length(pit);
        float star = rdg(atan(pit.y, -pit.x) * 7. + n * 4. + d * 14.) * smoothstep(.012, .045, d) * smoothstep(.2, .06, d) * (.4 + .9 * raise) * .0042;
        float sleeve = (rdg(along * 105. + n * 7. + across * 24.) * (.3 + .7 * raise) + rdg(atan(across, r.z + .02) * 4. + n * 6.) * .5) * smoothstep(.0, .06, along) * .0034
          + rdg(along * 150. + n * 6.) * exp(-pow((along - .285) / .06, 2.)) * (.3 + elbow) * .004;
        h += shirt * (mix(drape + gather + spiral, sleeve, arm) + star * (1. - arm * .5));
      }
      if (pants > .01) {
        float knee = mix(uLimbs.w, uLimbs.z, L), thigh = mix(uHips.y, uHips.x, L), back = smoothstep(.04, -.05, r.z);
        float kn = exp(-pow((r.y - .5) / .085, 2.));
        h += pants * (
          rdg(r.y * 115. + n * 8. + (ax - .1) * 20.) * kn * (.18 + knee * (.45 + .8 * back)) * .0055
          + rdg(r.y * 130. + n * 9. + r.x * 25.) * smoothstep(.26, .11, r.y) * .0045
          + rdg(atan(ax - .02, .93 - r.y) * 9. + n * 5.) * smoothstep(.66, .84, r.y) * (.25 + thigh) * .005
          + rdg(atan(ax - .105, r.z) * 3. + n * 7. + r.y * 8.) * (.2 + .6 * n2) * .003);
      }
      return h;
    }\n`,
  // needs vRest, km, onArm and sleeve
  colour: `
    float shirtAmt = clamp(km.r + sleeve, 0., 1.);
    gCloth = clamp(shirtAmt + km.g, 0., 1.);
    float far = smoothstep(.006, .012, fwidth(vRest.y)); // too small on screen to see: skip the work
    vFold = gCloth > .01 && far < 1. ? mix(folds(vRest, shirtAmt, km.g), .003, far) : .003;
    diffuseColor.rgb *= mix(1., mix(.66, 1.1, smoothstep(.0, .0052, vFold)), gCloth); // valleys are darker
  `,
  normal: `
    if (gCloth > .01 && far < 1.) {
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
      float det = dot(px, r1), h = vFold * 1.25 * gCloth;
      normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
    }`,
  // Light catches the fibres at a glancing angle.
  sheen: `reflectedLight.indirectDiffuse += diffuseColor.rgb * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.) * .22 * gCloth;`,
};

const angle = (q) => 2 * Math.acos(Math.min(1, Math.abs(q.w)));
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _u = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// Read the pose just set on the bones and pass it to the cloth.
export function moveCloth(U, player, ix, dt) {
  const q = player.q, st = (player.cloth ||= { at: player.pos.clone(), drag: new THREE.Vector3(), t: 0 });
  const twist = (q[ix.Spine].y + q[ix.Spine1].y + q[ix.Spine2].y) * 2, bend = (q[ix.Spine].x + q[ix.Spine1].x + q[ix.Spine2].x) * 2 + (q[ix.Spine].z + q[ix.Spine1].z + q[ix.Spine2].z);
  // Arms rest at about 45 degrees below the horizontal.
  const raise = (s, sg) => { _u.set(sg * 0.72, -0.69, 0).applyQuaternion(q[ix[s + '_UpperArm']]).applyQuaternion(q[ix[s + '_Clavicle']]); return Math.min(1, Math.max(0, _u.y + 0.8) * 0.75 + Math.abs(_u.z) * 0.35); };
  U.uTorso.value.set(twist, bend, raise('L', 1), raise('R', -1));
  const b = (n, k) => Math.min(1, angle(q[ix[n]]) / k);
  U.uLimbs.value.set(b('L_Forearm', 1.7), b('R_Forearm', 1.7), b('L_Calf', 1.5), b('R_Calf', 1.5));
  _v.subVectors(player.pos, st.at); st.at.copy(player.pos);
  if (dt > 0 && dt < 0.2) {
    _v.divideScalar(dt); if (_v.lengthSq() > 144) _v.set(0, 0, 0); // moved to a new place, not running
    _v.applyAxisAngle(UP, -player.group.rotation.y);
    _d.copy(_v).multiplyScalar(-1 / 7).clampLength(0, 1.2);
    st.drag.lerp(_d, 1 - Math.exp(-7 * dt)); st.t += dt;
  }
  U.uDrag.value.copy(st.drag);
  U.uHips.value.set(b('L_Thigh', 1.4), b('R_Thigh', 1.4), Math.min(1, st.drag.length()), st.t);
}
