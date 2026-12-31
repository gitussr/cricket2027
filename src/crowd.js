// Spectators. The real player models are photographed into a small atlas in the two teams'
// colours, then drawn as thousands of cut-outs that clap, wave and jump in the shader.
import * as THREE from 'three';
import { Player } from './player.js';

const COLS = 12, ROWS = 4, CW = 96, CH = 192;
const LOOKS = 'aebcedfabecd';

export class Crowd {
  constructor(scene, spots, uniforms) {
    this.rt = new THREE.WebGLRenderTarget(COLS * CW, ROWS * CH, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    const geo = new THREE.PlaneGeometry(1.1, 2.2).translate(0, 1.08, 0);
    const col = new Float32Array(spots.length * 3);
    spots.forEach((_, i) => { col[i * 3] = Math.floor(Math.random() * COLS); col[i * 3 + 1] = Math.random(); col[i * 3 + 2] = 0.45 + Math.random() ** 0.7 * 0.6; });
    geo.setAttribute('aFan', new THREE.InstancedBufferAttribute(col, 3));
    const mat = new THREE.MeshBasicMaterial({ map: this.rt.texture, side: THREE.DoubleSide, alphaTest: 0.4 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = 'attribute vec3 aFan; uniform float uTime, uExcite; varying float vShade;\n' + s.vertexShader
        .replace('#include <uv_vertex>', `#include <uv_vertex>
          float ph = aFan.y, up = step(ph * .85 + .05, uExcite);
          float beat = step(0., sin(uTime * (5. + 4. * ph) + ph * 40.));
          float pose = up > .5 ? 2. + beat : (fract(ph * 7.3 + floor(uTime * .13 + ph * 9.) * .37) < .16 ? beat : 0.);
          vMapUv = vec2((aFan.x + uv.x) / ${COLS}., (${ROWS - 1}. - pose + uv.y) / ${ROWS}.); vShade = aFan.z;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          transformed.y += up * abs(sin(uTime * (4. + 3. * ph) + ph * 6.28)) * .28 * uExcite;
          transformed.x *= fract(ph * 13.7) > .5 ? 1. : -1.;`);
      s.fragmentShader = 'varying float vShade; uniform vec3 uLight;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec4 px = texture2D(map, vMapUv);
          vec3 cl = px.rgb / max(px.a, .05);
          cl = mix(vec3(dot(cl, vec3(.3, .6, .1))), cl, .5 + .4 * fract(vShade * 37.)); // everyday clothes are duller than team kit
          diffuseColor = vec4(cl * vShade * uLight * mix(.35, 1.4, smoothstep(.05, .8, fract(vMapUv.y * 4.))), px.a); // legs in the shade of the row in front`);
    };
    this.mesh = new THREE.InstancedMesh(geo, mat, spots.length);
    const m = new THREE.Matrix4(), s = new THREE.Matrix4();
    spots.forEach(([a, r, y], i) => {
      const k = 0.93 + Math.random() * 0.12;
      m.makeRotationY(-a - Math.PI / 2 + (Math.random() - 0.5) * 0.3).multiply(s.makeScale(k, k, k)).setPosition(Math.cos(a) * r, y, Math.sin(a) * r);
      this.mesh.setMatrixAt(i, m);
    });
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
    scene.add(this.mesh);
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); this.rt.dispose(); }

  dress(renderer, a, b) {
    const key = a.id + b.id; if (key === this.key) return; this.key = key;
    const shirts = [a.shirt, a.shirt, b.shirt, a.shirt, '#e9e6dc', a.shirt, b.shirt, '#33405e', a.shirt, b.shirt, a.trim, '#a54a3a'];
    const trims = [a.trim, a.trim, b.trim, a.trim, '#8f9aa8', a.trim, b.trim, '#cfd6e2', a.trim, b.trim, a.shirt, '#f0d9b0'];
    const scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#c9ccf0', '#5a5048', 1.7));
    const sun = new THREE.DirectionalLight('#ffe9cc', 1.6); sun.position.set(2, 4, 4); scene.add(sun);
    const cam = new THREE.OrthographicCamera(-0.55, 0.55, 2.18, -0.02, 0.1, 20); cam.position.z = 6;
    const old = { rt: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear, shadow: renderer.shadowMap.enabled, tone: renderer.toneMapping };
    renderer.setRenderTarget(this.rt); renderer.setClearColor(0x000000, 0); renderer.clear(); renderer.autoClear = false; renderer.shadowMap.enabled = false; renderer.toneMapping = THREE.NoToneMapping;
    const poses = [['idle', 1], ['clap', 1.4], ['cheer', 2], ['cheer2', 2.6]];
    for (let c = 0; c < COLS; c++) {
      const p = new Player({ shirt: shirts[c], trim: trims[c], pants: ['#2b3040', '#4b4438', '#22242c'][c % 3], role: 'fan', look: LOOKS[c], seed: c, style: [0, 9, 1, 3, 9, 2][c % 6] });
      scene.add(p.group); p.group.rotation.y = ((c * 0.37) % 0.6) - 0.3;
      poses.forEach(([clip, t], r) => {
        p.src = ''; p.fade = 0; p.clip(clip, t + c * 0.31); p.commit(1);
        this.rt.viewport.set(c * CW, (ROWS - 1 - r) * CH, CW, CH); this.rt.scissor.copy(this.rt.viewport); this.rt.scissorTest = true;
        renderer.setRenderTarget(this.rt); renderer.render(scene, cam);
      });
      scene.remove(p.group); p.dispose();
    }
    this.rt.scissorTest = false; this.rt.viewport.set(0, 0, COLS * CW, ROWS * CH);
    renderer.setRenderTarget(old.rt); renderer.setClearColor(old.color, old.alpha); renderer.autoClear = old.auto; renderer.shadowMap.enabled = old.shadow; renderer.toneMapping = old.tone;
  }
}
