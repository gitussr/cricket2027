// Draws the scene, adds the glow round bright lights and finishes the colours.
// One multisampled picture, four small glow pictures and one final pass; much lighter than a general effects chain.
import * as THREE from 'three';

const quadVertex = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const target = (samples = 0) => {
  const t = new THREE.WebGLRenderTarget(1, 1, { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat, samples, depthBuffer: samples > 0, generateMipmaps: false });
  t.texture.internalFormat = 'R11F_G11F_B10F'; // half the memory traffic of 16-bit colour
  return t;
};
const pass = (uniforms, fragmentShader, extra) => new THREE.ShaderMaterial({ uniforms: { tMap: { value: null }, uPx: { value: new THREE.Vector2() }, ...uniforms }, vertexShader: quadVertex, fragmentShader: `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx;\n${fragmentShader}`, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
const LEVELS = 4;

export class Post {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, strength: 0.28, glow: true, ratio: 1, w: 1, h: 1 });
    this.main = target(2);
    this.small = Array.from({ length: LEVELS }, () => target());
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false;
    this.flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const four = (f) => `(${[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => f(`vUv + vec2(${x}., ${y}.) * uPx`)).join(' + ')}) * .25`;
    // Weighting by brightness stops single hot pixels from flickering.
    this.bright = pass({}, `vec3 hot(vec2 p){ vec3 c = min(texture2D(tMap, p).rgb, 8.); float l = max(c.r, max(c.g, c.b)); return c * smoothstep(.9, 1.15, l) / (1. + l * .25); }
      void main(){ gl_FragColor = vec4(${four((p) => `hot(${p})`)}, 1.); }`);
    this.down = pass({}, `void main(){ gl_FragColor = vec4(${four((p) => `texture2D(tMap, ${p}).rgb`)}, 1.); }`);
    this.up = pass({}, `void main(){ gl_FragColor = vec4(${four((p) => `texture2D(tMap, ${p}).rgb`)}, 1.); }`, { blending: THREE.AdditiveBlending });
    // A gentle contrast curve, slightly calmer colour and darker corners, like a broadcast camera.
    this.final = pass({ tGlow: { value: null }, uGlow: { value: 0 } }, `uniform sampler2D tGlow; uniform float uGlow;
      void main(){
        gl_FragColor = vec4(texture2D(tMap, vUv).rgb + (uGlow > 0. ? texture2D(tGlow, vUv).rgb * uGlow : vec3(0.)), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 c = clamp(gl_FragColor.rgb, 0., 1.);
        c = mix(c, c * c * (3. - 2. * c), .32);
        c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, .9);
        vec2 q = vUv - .5;
        gl_FragColor.rgb = c * (1. - dot(q, q) * .34);
      }`, { toneMapped: true });
  }
  setPixelRatio(r) { this.ratio = r; this.setSize(this.w, this.h); }
  setSize(w, h) {
    this.w = w; this.h = h;
    const W = Math.max(1, Math.floor(w * this.ratio)), H = Math.max(1, Math.floor(h * this.ratio));
    this.main.setSize(W, H);
    this.small.forEach((t, i) => t.setSize(Math.max(1, W >> (i + 2)), Math.max(1, H >> (i + 2))));
  }
  draw(material, from, to, spread = 1) {
    material.uniforms.tMap.value = from.texture; material.uniforms.uPx.value.set(spread / from.width, spread / from.height);
    this.quad.material = material; this.renderer.setRenderTarget(to); this.renderer.render(this.quad, this.flat);
  }
  render() {
    const r = this.renderer, clear = r.autoClear;
    r.setRenderTarget(this.main); r.render(this.scene, this.camera);
    r.autoClear = false;
    const s = this.small, on = this.glow && this.strength > 0;
    if (on) {
      this.draw(this.bright, this.main, s[0]);
      for (let i = 1; i < LEVELS; i++) this.draw(this.down, s[i - 1], s[i]);
      for (let i = LEVELS - 1; i > 0; i--) this.draw(this.up, s[i], s[i - 1]);
    }
    this.final.uniforms.tGlow.value = s[0].texture; this.final.uniforms.uGlow.value = on ? this.strength : 0;
    this.draw(this.final, this.main, null);
    r.autoClear = clear;
  }
}
