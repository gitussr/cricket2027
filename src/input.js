// Keyboard and touch, reduced to a direction and a few actions.
import { ui } from './ui.js';

const held = new Set();
const dir = { x: 0, y: 0 };
const touch = { x: 0, y: 0 };
const DIR = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
const ACT = { Space: 'ground', KeyX: 'loft', KeyL: 'loft', KeyR: 'run', KeyF: 'field', KeyB: 'bowler', KeyC: 'cam', KeyM: 'mute', Escape: 'pause', KeyP: 'pause', Digit1: 'd0', Digit2: 'd1', Digit3: 'd2', Digit4: 'd3' };

export const input = {
  onAction: () => {},
  playing: () => false,
  get dir() {
    dir.x = (held.has('r') ? 1 : 0) - (held.has('l') ? 1 : 0) || touch.x;
    dir.y = (held.has('u') ? 1 : 0) - (held.has('d') ? 1 : 0) || touch.y;
    return dir;
  },
};
addEventListener('keydown', (e) => {
  if (!input.playing() && e.code !== 'Escape') return;
  if (DIR[e.code]) { held.add(DIR[e.code]); e.preventDefault(); return; }
  const a = ACT[e.code];
  if (a) { e.preventDefault(); if (!e.repeat) input.onAction(a); }
});
addEventListener('keyup', (e) => { if (DIR[e.code]) held.delete(DIR[e.code]); });
addEventListener('blur', () => held.clear());

const pad = ui.root.querySelector('.pad'), knob = pad.firstElementChild;
const move = (e) => {
  const r = pad.getBoundingClientRect();
  let x = (e.clientX - r.left) / r.width * 2 - 1, y = 1 - (e.clientY - r.top) / r.height * 2;
  const l = Math.max(1, Math.hypot(x, y)); x /= l; y /= l;
  knob.style.transform = `translate(${x * 45}px, ${-y * 45}px)`;
  touch.x = Math.abs(x) > 0.38 ? Math.sign(x) : 0; touch.y = Math.abs(y) > 0.38 ? Math.sign(y) : 0;
};
const end = () => { touch.x = touch.y = 0; knob.style.transform = ''; };
pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture(e.pointerId); move(e); });
pad.addEventListener('pointermove', (e) => { if (pad.hasPointerCapture(e.pointerId)) move(e); });
pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
ui.root.querySelectorAll('.acts button').forEach((b) => b.addEventListener('pointerdown', () => input.onAction(b.dataset.k)));
ui.root.querySelector('.tools').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { b.blur(); input.onAction(b.dataset.t); } });
