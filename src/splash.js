import { stageTitle } from './splash-title.js';

const clamp = n => Math.max(0, Math.min(1, n));
const mix = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
const radians = degrees => degrees * Math.PI / 180;

// Cubic segments around the bubble, in the master artwork's coordinates.
// The last column locates the same landmark on the sphere, including the tail.
const outline = [
  [70, 62, 99, 55, 121, 55, 270],
  [162, 54, 177, 80, 181, 115, 358],
  [188, 157, 178, 172, 151, 181, 415],
  [124, 189, 80, 193, 56, 196, 474],
  [40, 205, 27, 222, 21, 216, 489],
  [17, 212, 27, 194, 27, 184, 503],
  [7, 175, 0, 148, 0, 116, 543],
  [0, 95, 19, 75, 48, 68, 595],
];

function silhouette(g, t) {
  g.beginPath();
  let a = radians(235);
  g.moveTo(mix(-44, 90 * Math.cos(a), t), mix(-57, 90 * Math.sin(a), t));
  for (const [x, y, u, v, endX, endY, angle] of outline) {
    const b = radians(angle), handle = 120 * Math.tan((b - a) / 4);
    const right = 90 * Math.cos(b), bottom = 90 * Math.sin(b);
    g.bezierCurveTo(
      mix(x - 92, 90 * Math.cos(a) - handle * Math.sin(a), t),
      mix(y - 125, 90 * Math.sin(a) + handle * Math.cos(a), t),
      mix(u - 92, right + handle * Math.sin(b), t),
      mix(v - 125, bottom - handle * Math.cos(b), t),
      mix(endX - 92, right, t), mix(endY - 125, bottom, t)
    );
    a = b;
  }
  g.closePath();
}

function leather(g, grain, t) {
  const gradient = g.createRadialGradient(-34, -45, 0, -9, -13, 108);
  for (const [at, color] of [[0, '#ff6661'], [.32, '#ea2130'], [.62, '#ba091c'],
    [.83, '#750316'], [.95, '#48081a'], [1, '#df4050']]) gradient.addColorStop(at, color);
  g.save();
  g.clip();
  g.fillStyle = gradient;
  g.fillRect(-110, -110, 220, 220);
  // Let the red roll over the yellow from the shadow side. Mixing two flat
  // fills would lose both the yellow and the leather shading in mid-turn.
  const edge = 180 - 360 * t;
  const gold = g.createLinearGradient(edge - 60, 20, edge + 60, -20);
  gold.addColorStop(0, '#ffcb0f');
  gold.addColorStop(.36, '#ffaf09f7');
  gold.addColorStop(.72, '#ff55127a');
  gold.addColorStop(1, '#ff220000');
  g.fillStyle = gold;
  g.fillRect(-110, -110, 220, 220);
  g.globalAlpha = Math.min(1, t * 1.8);
  // A grazing rim and a soft box reflected in the polished leather.
  const rim = g.createRadialGradient(0, 0, 76, 0, 0, 91);
  rim.addColorStop(0, '#ffb8a400');
  rim.addColorStop(.83, '#ff957b46');
  rim.addColorStop(1, '#ffb9a5b0');
  g.fillStyle = rim;
  g.fillRect(-100, -100, 200, 200);
  g.save();
  g.translate(-36, -51);
  g.rotate(-.53);
  g.scale(1, .5);
  const glint = g.createRadialGradient(0, 0, 0, 0, 0, 35);
  glint.addColorStop(0, '#fffbe5c0');
  glint.addColorStop(.45, '#ffebe47a');
  glint.addColorStop(1, '#fff4ee00');
  g.fillStyle = glint;
  g.fillRect(-36, -36, 72, 72);
  g.restore();
  g.globalAlpha = .12 * t;
  g.fillStyle = grain;
  g.fillRect(-100, -100, 200, 200);
  g.restore();
}

// Stretch the actual smile's cubic into the visible half of a tilted great
// circle. Each stitch follows that same curve as it wraps away from the lens.
function seam(g, t) {
  function point(u, offset) {
    const v = 1 - u, angle = Math.PI * u;
    const x = -30 * v ** 3 - 15 * 3 * v * v * u + 30 * 3 * v * u * u + 38 * u ** 3;
    const y = 5 * v ** 3 + 31 * 3 * v * v * u + 27 * 3 * v * u * u - 5 * u ** 3;
    return [mix(x, -89.7 * Math.cos(angle), t), mix(y, 36 * Math.sin(angle), t) + offset];
  }
  g.lineCap = 'round';
  function row(offset, width, color) {
    g.beginPath();
    for (let i = 0; i <= 80; i++) g.lineTo(...point(i / 80, offset));
    g.strokeStyle = color;
    g.lineWidth = width;
    g.stroke();
  }
  row(0, mix(12.6, 8, t), '#05120a');
  g.globalAlpha = t;
  row(0, 8, '#640619');
  row(-1, 4.6, '#b21123');
  row(-2, 1.3, '#fa6559');
  g.globalAlpha = clamp((t - .25) / .55);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 38; i++) {
      const u = (i + .5) / 38;
      const h = Math.sin(Math.PI * u);
      const [x, y] = point(u, side * 8.6 * t);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(36 * Math.cos(Math.PI * u), 90 * h) - side * .27);
      g.scale(.45 + .55 * h, 1);
      g.beginPath();
      g.moveTo(-1.85, 0);
      g.lineTo(1.85, 0);
      for (const [w, color] of [[5, '#430817b5'], [3.2, '#d39b78'], [1.9, '#fff1d7']]) {
        g.lineWidth = w;
        g.strokeStyle = color;
        g.stroke();
        g.translate(0, -.5);
      }
      g.restore();
    }
  }
}

// Bake once. A stepped transform moves across the 6 x 5 sheet even when
// stadium shaders block JS. The last frame has a separately spinning seam.
function paintFrames(sheet, thread) {
  const size = Math.round(Math.min(480, Math.max(256, innerHeight * .42 * devicePixelRatio)));
  sheet.width = size * 6;
  sheet.height = size * 5;
  thread.width = thread.height = size;
  const g = sheet.getContext('2d'), s = thread.getContext('2d');
  const texture = document.createElement('canvas');
  texture.width = texture.height = 224;
  const ctx = texture.getContext('2d'), pixels = ctx.createImageData(224, 224);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const l = Math.random() * 230;
    pixels.data.set([l, l, l, 145], i);
  }
  ctx.putImageData(pixels, 0, 0);
  const grain = g.createPattern(texture, 'repeat');
  texture.width = texture.height = 0;
  const frames = [];
  for (let i = 0; i < 30; i++) {
    const col = i % 6, row = Math.floor(i / 6), progress = i / 29;
    const t = ease(progress), angle = radians(146 * ease(progress ** 1.54));
    g.save();
    g.translate(size * (col + .5), size * (row + .5));
    g.scale(size / 224, size / 224);
    g.rotate(angle);
    silhouette(g, t);
    g.rotate(-angle);
    leather(g, grain, ease(clamp((progress - .07) * 1.22)));
    const target = i === 29 ? s : g;
    if (target === s) {
      s.translate(size / 2, size / 2);
      s.scale(size / 224, size / 224);
    }
    target.rotate(angle);
    seam(target, t);
    g.restore();
    frames.push({ transform: `translate(${-col * 100 / 6}%, ${-row * 20}%)`, easing: 'steps(1, end)' });
  }
  return frames;
}

export function openSplash({ film } = {}) {
  const card = document.getElementById('splash');
  const menu = document.getElementById('ui');
  const find = name => card.querySelector('.splash-' + name);
  const field = find('field'), brand = find('brand'), bubble = find('bubble');
  const orb = find('orb'), reel = find('reel'), thread = find('seam');
  const sheet = reel.querySelector('canvas'), logo = brand.querySelector('img');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const events = new AbortController(), held = new Set(), cues = [];
  let loaded = false, done = false, skipped = false, waiting = false;
  let preview, frames, shot, watchdog, restoreTitle, resolve;
  const gone = new Promise(finish => { resolve = finish; });
  menu.inert = true;

  // All four clips share the exact same source, scale and resting origin.
  for (let i = 0; i < 4; i++) bubble.append(logo.cloneNode());
  function missing() {
    bubble.hidden = logo.hidden = true;
    brand.classList.add('no-mark');
  }
  logo.addEventListener('error', missing, { signal: events.signal });
  if (logo.complete && !logo.naturalWidth) missing();

  function animate(el, keys, duration, delay = 0, easing = 'linear', fill = 'both') {
    const animation = el.animate(keys, { duration, delay, easing, fill });
    cues.push(animation);
    return animation;
  }

  function stop() {
    clearTimeout(watchdog);
    const current = shot;
    shot = null;
    current?.stop();
  }

  function reset() {
    for (const cue of cues.splice(0)) {
      cue.onfinish = null;
      cue.cancel();
    }
    restoreTitle?.();
    restoreTitle = null;
    stop();
    waiting = false;
    field.hidden = false;
    brand.style.opacity = bubble.style.opacity = '';
  }

  function finish(failed = false) {
    if (done) return;
    done = true;
    events.abort();
    reset();
    sheet.width = sheet.height = thread.width = thread.height = 0;
    card.remove();
    menu.inert = false;
    if (import.meta.env.DEV) delete window.__splash;
    if (failed || !held.size) releaseKeys();
    if (!failed) menu.querySelector('.menu .play')?.focus({ preventScroll: true });
    resolve();
  }

  function title(freeze = false) {
    if (done || restoreTitle) return;
    clearTimeout(watchdog);
    field.hidden = freeze || !reduced;
    animate(find('cinema'), { opacity: [0, 0] }, 1);
    restoreTitle = stageTitle(card, menu, {
      animate, stop, finish: () => finish(), reduced: reduced && !freeze, freeze,
    });
  }

  function startFilm() {
    // The hole expands from the point where the ball disappeared.
    field.hidden = true;
    const view = document.getElementById('view');
    if (view) animate(view, {
      clipPath: ['circle(0% at 50% 100%)', 'circle(145% at 50% 100%)'],
    }, 350, 0, 'cubic-bezier(.35,0,.3,1)', 'none');
    animate(find('cinema'), { opacity: [0, 1] }, 160);
    const onHit = () => {
      if (!done && !preview && !skipped) title();
    };
    watchdog = setTimeout(onHit, 6000);
    try { shot = film({ onHit }); } catch { onHit(); }
  }

  function drop() {
    waiting = false;
    animate(find('ring'), { opacity: [0, 0] }, 1);
    const spin = animate(thread, { rotate: ['0deg', '205deg'] }, 430, 0, 'ease-in');
    spin.effect.composite = 'add';
    animate(find('drop'), [
      { transform: 'translateY(0)', easing: 'ease-out' },
      { transform: 'translateY(-3vh)', offset: .21, easing: 'cubic-bezier(.52,0,.81,.55)' },
      { transform: 'translateY(calc(50vh + 170 * var(--unit)))' },
    ], 430).onfinish = startFilm;
  }

  // Queue the idle rotation on the compositor with the intro. A long task
  // can delay the finish callback without leaving a motionless ball.
  function idle(delay) {
    if (preview || reduced) {
      animate(find('ring'), { opacity: [1, 1] }, 1);
      return;
    }
    animate(find('ring'), { opacity: [0, 1] }, 180, delay + 50);
    for (const [el, speed] of [[thread, 4600], [find('ring'), 1650]]) {
      const spin = animate(el, { rotate: ['0deg', el === thread ? '360deg' : '-360deg'] }, speed, delay);
      spin.effect.updateTiming({ iterations: Infinity });
    }
  }

  function advance() {
    if (!loaded || done) return;
    if (skipped) return finish();
    if (preview) {
      if (preview === 'title') title(true);
    } else if (waiting) {
      if (reduced) title();
      else drop();
    }
  }

  function intro(still) {
    bubble.style.opacity = brand.style.opacity = '1';
    if (reduced && !still) {
      animate(brand, { opacity: [1, 1] }, 1550).onfinish = () => {
        waiting = true;
        advance();
      };
      return;
    }
    frames ??= paintFrames(sheet, thread);
    const out = 'cubic-bezier(.16,.83,.25,1)';
    const home = 'var(--home)', hero = 'var(--hero)';
    animate(orb, [
      { transform: 'translate(0,-80%) scale(.26)', opacity: 0, easing: 'ease-out' },
      { transform: 'translate(0,-104%) scale(1.07)', opacity: 1, offset: .27, easing: 'ease-in' },
      { transform: 'translate(0,3%) scale(1.13,.88)', offset: .52, easing: 'ease-out' },
      { transform: 'translate(-43%,-47%) scale(.98,1.03)', offset: .74, easing: 'ease-in-out' },
      { transform: home },
    ], 730);
    const sparks = Array.from(bubble.children).slice(1);
    sparks.forEach((spark, i) => animate(spark, [
      { transform: 'scale(.1)', opacity: 0 },
      { transform: 'scale(1.23)', opacity: 1, offset: .62 },
      { transform: 'none', opacity: 1 },
    ], 245, 380 + 42 * i, out));
    animate(logo, [
      { transform: 'translateX(-34%) scaleX(.55)', opacity: 0 },
      { transform: 'none', opacity: 1 },
    ], 450, 535, out);
    const address = brand.querySelector('span'), credit = brand.querySelector('small');
    for (const [el, delay] of [[address, 820], [credit, 1050]]) {
      animate(el, { transform: ['translateY(50%)', 'none'], opacity: [0, 1] }, 340, delay, out);
    }
    for (const [el, delay] of [[credit, 1850], [address, 1910], [find('word'), 1960]]) {
      animate(el, { transform: ['none', 'translateX(16%)'], opacity: [1, 0] }, 280, delay, 'ease-in', 'forwards');
    }
    for (const spark of sparks) animate(spark, { opacity: [1, 0] }, 130, 2050, 'linear', 'forwards');
    animate(orb, [
      { transform: home },
      { transform: 'translate(-44%, 0) scale(1.12)', offset: .48 },
      { transform: hero },
    ], 810, 2090, 'cubic-bezier(.35,0,.18,1)', 'forwards');
    animate(bubble, { opacity: [1, 0] }, 60, 2100);
    animate(reel, { opacity: [0, 1] }, 45, 2085);
    animate(sheet, frames, 795, 2110);
    const end = animate(thread, { opacity: [0, 1] }, 1, 2904);
    if (still) {
      const time = { logo: 1600, morph: 2500, ball: 2910 }[still];
      for (const cue of cues) {
        cue.pause();
        cue.currentTime = time;
      }
      if (still === 'ball') idle(0);
    } else {
      idle(2905);
      end.onfinish = () => {
        waiting = true;
        advance();
      };
    }
  }

  function skip(event) {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (done || skipped) return;
    skipped = true;
    preview = null;
    if (loaded) return finish();
    reset();
    intro('ball');
  }

  // Keep consuming the initiating key until release, including autorepeats
  // after focus moves to PLAY MATCH.
  function onKey(event) {
    if (!['Enter', ' ', 'Escape'].includes(event.key)) return;
    if (done && !held.has(event.key)) return;
    if (event.type === 'keydown') held.add(event.key);
    else held.delete(event.key);
    skip(event);
    if (done && !held.size) releaseKeys();
  }
  function releaseKeys() {
    held.clear();
    removeEventListener('keydown', onKey, true);
    removeEventListener('keyup', onKey, true);
    removeEventListener('blur', onBlur);
  }
  function onBlur() {
    held.clear();
    if (done) releaseKeys();
  }
  addEventListener('keydown', onKey, true);
  addEventListener('keyup', onKey, true);
  addEventListener('blur', onBlur);
  addEventListener('click', skip, { capture: true, signal: events.signal });

  if (import.meta.env.DEV) {
    window.__splash = {
      seek(name) {
        if (!['logo', 'morph', 'ball', 'title'].includes(name) || done) return;
        reset();
        preview = name;
        skipped = false;
        if (name === 'title' && loaded) return title(true);
        intro(name === 'title' ? 'logo' : name);
      },
    };
  }

  intro();
  return {
    ready() { loaded = true; advance(); return gone; },
    fail() { finish(true); },
  };
}
