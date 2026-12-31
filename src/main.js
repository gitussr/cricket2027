import '@fontsource/saira-extra-condensed/500.css';
import '@fontsource/saira-extra-condensed/600.css';
import '@fontsource/saira-extra-condensed/700.css';
import '@fontsource/saira-extra-condensed/800.css';
import '@fontsource-variable/saira';
import './style.css';
import * as THREE from 'three';
import { Post } from './post.js';
import { Stadium } from './stadium.js';
import { Game } from './game.js';
import { ui } from './ui.js';
import { loadPlayers } from './rig.js';
import { spinFavicon } from './favicon.js';
import { openSplash } from './splash.js';

let film = null;
const splash = openSplash({ film: (o) => film.play(o) });

const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 900);
const stadium = new Stadium(scene);
const game = new Game(scene, camera, stadium);

const composer = stadium.bloom = new Post(renderer, scene, camera);

let high = true, scale = 1, best = 1; // scale: sharpness, lowered on slow machines to keep the game smooth
function resize() {
  high = ui.settings.gfx === 'high';
  const pr = Math.min(devicePixelRatio, high ? 2 : 1) * scale * (high ? 1 : 0.8);
  renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false);
  composer.setPixelRatio(pr); composer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  composer.glow = high;
  const size = high ? 2048 : 1024, shadow = stadium.sun.shadow;
  if (shadow.mapSize.x !== size) { shadow.mapSize.setScalar(size); shadow.map?.dispose(); shadow.map = null; }
}
addEventListener('resize', resize);
game.onGraphics = () => { scale = best = 1; resize(); };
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

let last = performance.now(), slow = 0, frames = 0, steady = 0;
// Every 45 frames: under about 50 a second, soften the picture a little; when there has been
// room to spare for a while, sharpen it again, but not beyond a level that was too slow before.
function pace(gap) {
  if (gap > 200 || document.hidden || document.getElementById('splash')) return; // loading is not play
  slow += gap;
  if (++frames < 45) return;
  const ms = slow / frames; slow = frames = 0;
  if (ms > 20.5 && scale > 0.6) { best = Math.max(0.6, scale - 0.07); scale = Math.max(0.6, scale - (ms > 28 ? 0.14 : 0.07)); steady = 0; resize(); }
  else if (ms < 17.6 && scale < 1) {
    if (++steady > 60) best = Math.min(1, best + 0.07); // smooth for 45 seconds: the slow spell may have been something else
    if (steady > 5 && scale < best) { scale = Math.min(best, scale + 0.07); steady = 0; resize(); }
  }
}
renderer.setAnimationLoop((now) => {
  const gap = now - last, dt = Math.min(0.05, gap / 1000);
  last = now;
  pace(gap);
  game.update(dt);
  composer.render();
});
if (import.meta.env.DEV) Object.assign(window, { __game: game, __ui: ui, __gl: renderer, __composer: composer });
