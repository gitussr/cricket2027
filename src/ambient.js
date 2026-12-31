// Dull surfaces (grass, cloth, concrete) do not need mirror-like reflections. They get the light of the
// sky from two measured values, from above and from below, instead of several texture reads per pixel.
import * as THREE from 'three';

const AMB = { uAmbUp: { value: new THREE.Vector3() }, uAmbDown: { value: new THREE.Vector3() } };

export function dullShader(s) {
  Object.assign(s.uniforms, AMB);
  s.fragmentShader = 'uniform vec3 uAmbUp, uAmbDown;\n' + s.fragmentShader.replace('#include <lights_fragment_maps>',
    'irradiance += mix(uAmbDown, uAmbUp, inverseTransformDirection(geometryNormal, viewMatrix).y * .5 + .5);');
}
export function dull(mat) { mat.onBeforeCompile = dullShader; mat.customProgramCacheKey = () => 'dull'; return mat; }

let probe;
export function measureAmbient(renderer, environment, intensity) {
  if (!probe) {
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 4);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, side: THREE.DoubleSide }));
    scene.add(plane);
    probe = { scene, cam, rt: new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType }), px: new Float32Array(4) };
  }
  const { scene, cam, rt, px } = probe, old = renderer.getRenderTarget();
  scene.environment = environment; scene.environmentIntensity = intensity;
  for (const [u, y] of [[AMB.uAmbUp, 2], [AMB.uAmbDown, -2]]) {
    cam.position.set(0, y, 0); cam.up.set(0, 0, 1); cam.lookAt(0, 0, 0);
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px);
    u.value.set(px[0], px[1], px[2]).multiplyScalar(Math.PI);
  }
  renderer.setRenderTarget(old);
}
