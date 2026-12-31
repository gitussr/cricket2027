import '@fontsource/saira-extra-condensed/500.css';
import '@fontsource/saira-extra-condensed/600.css';
import '@fontsource/saira-extra-condensed/700.css';
import '@fontsource/saira-extra-condensed/800.css';
import '@fontsource-variable/saira';
import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Stadium } from './stadium.js';
import { Game } from './game.js';
import { ui } from './ui.js';
import { loadPlayers } from './rig.js';
import { spinFavicon } from './favicon.js';
import { openSplash } from './splash.js';

let film = null;
const splash = openSplash({ film: (o) => film.play(o) });

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
const stadium = new Stadium(scene);
const game = new Game(scene, camera, stadium);

const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 2 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(stadium.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.6, 0.92));
// Finish the picture like a broadcast camera: a gentle contrast curve, slightly calmer colour, darker corners.
// Added to the output pass itself, which is cheaper than a pass of its own.
const output = new OutputPass(), shader = output.material.fragmentShader, end = shader.lastIndexOf('}');
output.material.fragmentShader = `${shader.slice(0, end)}
  vec3 c = clamp(gl_FragColor.rgb, 0., 1.);
  c = mix(c, c * c * (3. - 2. * c), .32);
  c = mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, .9);
  vec2 q = vUv - .5;
  gl_FragColor.rgb = c * (1. - dot(q, q) * .34);
}`;
composer.addPass(output);

let high = true, scale = 1; // scale drops on slow machines to keep the game smooth
function resize() {
  high = ui.settings.gfx === 'high';
  const pr = Math.min(devicePixelRatio, high ? 2 : 1) * scale;
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  stadium.sun.shadow.mapSize.setScalar(high ? 2048 : 1024);
  stadium.sun.shadow.map?.dispose(); stadium.sun.shadow.map = null;
}
addEventListener('resize', resize);
game.onGraphics = resize;
game.renderer = stadium.renderer = renderer;
resize();
Promise.all([loadPlayers(), ...['700 84px', '800 50px'].map((f) => document.fonts.load(`${f} "Saira Extra Condensed"`))]).then(() => { game.toMenu(); film = game.prepareFilm(() => composer.render()); return splash.ready(); }).then(() => { if (game.film) game.endFilm(); spinFavicon(() => !game.paused && ['runup', 'flight', 'live'].includes(game.phase)); }).catch((e) => {
  console.error(e);
  splash.fail();
  const d = document.createElement('p');
  d.textContent = 'The players could not be loaded. Check your connection and refresh the page.';
  d.style.cssText = 'position:fixed;inset:auto 0 40%;text-align:center;font-size:20px;color:#fff';
  document.body.append(d);
});

let last = performance.now(), slow = 0, frames = 0;
renderer.setAnimationLoop((now) => {
  const gap = now - last, dt = Math.min(0.05, gap / 1000);
  last = now;
  // Every 90 frames, lower the resolution a step if the average is under about 40 fps.
  if (gap < 200) { slow += gap; if (++frames === 90) { if (slow / 90 > 25 && scale > 0.65) { scale -= 0.12; resize(); } slow = frames = 0; } }
  game.update(dt);
  high ? composer.render() : renderer.render(scene, camera);
});
if (import.meta.env.DEV) Object.assign(window, { __game: game, __ui: ui, __gl: renderer, __composer: composer });
