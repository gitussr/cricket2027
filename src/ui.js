import { TEAMS, banNotice } from './teams.js';
import { GROUNDS, groundById } from './grounds.js';
import { BOUNDARY, clamp } from './sim.js';
import { oversText } from './match.js';
import { sfx } from './audio.js';
import { mountLogo } from './logo3d.js';

const root = document.getElementById('ui');
const $ = (selector, parent = root) => parent.querySelector(selector);
const escapeText = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function onColor(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const c = parseInt(pair, 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return 1.05 / (luminance + 0.05) >= 4.5 ? '#ffffff' : '#000000';
}
const kit = t => `--shirt:${t.shirt};--trim:${t.trim};--on:${onColor(t.shirt)}`;
const icons = {
  overs: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 5q1 12 13 13M9 3q1 10 12 12',
  diff: 'M4 20v-5h3v5zM11 20V9h3v11zM18 20V4h3v16z',
  first: 'M4 18 14 8l2 2L6 20zM15 9l6-6M21 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  gfx: 'M2 4h20v13H2zM8 21h8m-4 0v-4',
  help: 'M3 6h18l1 12H2zM6 10h.5m3.5 0h.5m3.5 0h.5m3.5 0h.5M8 14h8',
  touch: 'M8 13V5a1.5 1.5 0 0 1 3 0v6l2-1 6 2v5l-3 4H9l-6-8q1-2 5 0Z',
  prev: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7',
  pause: 'M8 5v14m8-14v14', cam: 'M2 6h13v12H2zm13 4 7-4v12l-7-4',
};
const icon = name => `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'pause' ? 4 : 2}" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`;

const logo = `<h1 aria-label="Cricket 2027">
  <svg aria-hidden="true" viewBox="0 0 112 80" fill="none">
    <path fill="#ef3642" d="M0 40 53 30 50 43zM19 56l35-9 4 9zM28 24l36-12-9 12z"/>
    <circle cx="72" cy="40" r="37" fill="#ef3642"/>
    <path d="M37 51Q75 55 94 10M42 62Q89 63 102 19" stroke="#fff" stroke-width="2.4" stroke-dasharray="3 2"/>
    <path d="M39 57Q82 58 98 14" stroke="#fff" stroke-width="3"/>
  </svg><span>Cricket <b>2027</b></span></h1>`;

// The jersey is drawn from the two kit colours, including the collar and cuffs.
function jersey(key) {
  return `<svg class="jersey" aria-hidden="true" viewBox="0 0 140 144">
    <defs>
      <linearGradient id="fold-${key}">
        <stop stop-color="#000" stop-opacity=".4"/><stop offset=".18" stop-color="#fff" stop-opacity=".18"/>
        <stop offset=".25" stop-color="#000" stop-opacity=".26"/><stop offset=".43" stop-color="#fff" stop-opacity=".09"/>
        <stop offset=".64" stop-opacity=".04"/><stop offset=".75" stop-opacity=".26"/>
        <stop offset=".86" stop-color="#fff" stop-opacity=".1"/><stop offset="1" stop-opacity=".38"/>
      </linearGradient>
      <path id="top-${key}" d="M50 7Q70 14 90 7L120 19Q127 23 138 62L112 72 106 55 110 139Q70 146 30 139L34 55 28 72 2 62Q13 23 20 19Z"/>
    </defs>
    <use href="#top-${key}" fill="var(--shirt)"/>
    <path d="M4 56l26 10-2 6L2 62zM136 56l-26 10 2 6 26-10zM18 22 51 9v6L12 30zm104 0L89 9v6l39 15z" fill="var(--trim)"/>
    <path fill="#000" opacity=".15" d="M34 55 24 23l16 33-3 65zM106 55l10-32-16 33 3 65zM33 86l74-21v10L33 97zm0 15 74-21v4l-74 21z"/>
    <path d="M44 45h12m-12 4h9" stroke="var(--trim)" stroke-width="2"/>
    <path fill="var(--trim)" d="m85 43 6-2 6 2v7l-6 4-6-4z"/>
    <path d="M48 7Q70 0 92 7L70 32z" fill="#10182a"/>
    <path d="M50 4q20 28 40 0l5 6-8 15-6-5-11 14-11-14-6 5-8-15z" fill="var(--trim)"/>
    <path d="M53 9 70 28 87 9q-17 10-34 0" fill="#10182a"/>
    <use href="#top-${key}" fill="url(#fold-${key})"/>
  </svg>`;
}

const options = [
  ['overs', 'Format', [[10, '10 overs'], [20, '20 overs'], [50, '50 overs'], ['test', 'Test']]],
  ['diff', 'Difficulty', [['easy', 'Club'], ['medium', 'Domestic'], ['hard', 'International']]],
  ['first', 'Start by', [['bat', 'Batting'], ['bowl', 'Bowling']]],
  ['gfx', 'Graphics', [['high', 'High'], ['low', 'Fast']]],
];
function side(key, label) {
  return `<div class="side ${key}" role="group" aria-label="${label}">
    ${jersey(key)}
    <div class="picker"><span>${label}</span><strong aria-live="polite" aria-atomic="true"><span></span></strong>
      <div><button data-step="-1" aria-label="Previous team for ${label}">${icon('prev')}</button>
      <button data-step="1" aria-label="Next team for ${label}">${icon('next')}</button></div>
    </div></div>`;
}
const optionRows = options.map(([key, label, choices]) => `
  <div class="option"><span>${icon(key)}${label}</span><div class="choices" role="group" aria-label="${label}">
  ${choices.map(([v, text]) => `<button data-o="${key}" data-v="${v}">${text}</button>`).join('')}</div></div>`).join('');

root.innerHTML = `
<section class="menu" aria-label="Match setup" hidden>
  <div class="setup">${logo}
    <div class="match-settings">
      <div class="heading"><h2>Quick match</h2><button class="help">${icon('help')}${icon('touch')}How to play</button></div>
      <div class="sides">${side('you', 'Your team')}${side('opp', 'Opponent')}<span class="vs">vs</span></div>
      <div class="options">${optionRows}
        <div class="option ground" role="group" aria-label="Ground">
          <span>Ground</span>
          <button data-o="ground" data-step="-1" aria-label="Previous ground">${icon('prev')}</button>
          <strong aria-live="polite"></strong>
          <button data-o="ground" data-step="1" aria-label="Next ground">${icon('next')}</button>
        </div>
      </div>
      <button class="go play">Play match<small></small>${icon('next')}</button>
      <button class="resume" hidden>Resume match<small></small>${icon('next')}</button>
    </div>
    <div class="guide" hidden>
      <h2>How to play</h2>
      <div class="keyboard">
        <h3>Batting</h3><p>Use the arrow keys to aim. Press <kbd>Space</kbd> for a ground shot or <kbd>X</kbd> to loft. Press <kbd>R</kbd> for an extra run.</p>
        <h3>Bowling</h3><p>Press <kbd>B</kbd> to change bowler at the start of an over. Choose a delivery with <kbd>1</kbd> to <kbd>4</kbd>. Change the field with <kbd>F</kbd> and aim with the arrows. Press <kbd>Space</kbd> to run in, then again in the green to release.</p>
        <p><kbd>P</kbd> Pause &nbsp; <kbd>C</kbd> Camera &nbsp; <kbd>M</kbd> Sound</p>
      </div>
      <div class="mobile">
        <h3>Batting</h3><p>Drag the pad to aim. Tap Shot to keep it on the ground or Loft to hit it in the air. Tap Run for an extra run.</p>
        <h3>Bowling</h3><p>Tap Change bowler at the start of an over. Pick a delivery and use Field to change the field. Aim with the pad. Tap Bowl to run in, then again in the green to release.</p>
      </div>
      <p>Pause the match to simulate overs or skip to the end of a session.</p>
      <h3>Test matches</h3><p>A Test lasts five days of 90 overs each. Each team has two innings. You can declare an innings early or ask the other team to bat again if the follow-on is available. The game saves automatically after every over.</p>
      <button class="go back">${icon('prev')}Back to match setup</button>
    </div>
  </div>
</section>
<div class="hud" hidden>
  <div class="rail">
    <div class="tools">
      <button data-t="pause" title="Pause (P)">${icon('pause')}Pause</button>
      <button data-t="cam" title="Camera (C)">${icon('cam')}Camera</button>
      <button data-t="mute" title="Toggle sound (M)">Sound on</button>
    </div>
    <div class="bowlp" hidden></div>
    <div class="hint" hidden></div>
  </div>
  <canvas class="map" width="420" height="494" aria-label="Field positions and shot direction"></canvas>
  <div class="call" role="status" aria-live="polite" hidden><strong></strong><span></span></div>
  <div class="feedback">
    <div class="timing" hidden><div><small>Early</small><b></b><small>Late</small></div><div class="bar"><i></i></div></div>
    <div class="meter" hidden><b class="keyboard">Press Space in the green</b><b class="mobile">Tap Bowl in the green</b><div class="bar"><div class="fill"></div><i></i></div></div>
  </div>
  <div class="touch"><div class="pad"><i></i></div><div class="acts"><button data-k="ground">Shot</button><button data-k="loft">Loft</button><button data-k="run">Run</button></div></div>
  <div class="bug"></div>
</div>
<div class="cards" hidden></div>`;

const menu = $('.menu'), hud = $('.hud'), cards = $('.cards'), bug = $('.bug');
const title = mountLogo($('h1'));
if (import.meta.hot) import.meta.hot.dispose(() => title.dispose());
const dial = $('.map').getContext('2d');
const meter = $('.meter'), needle = $('.meter i');
hud.addEventListener('click', e => e.target.closest('button')?.blur(), true);

function show(screen) {
  for (const el of [menu, hud, cards]) el.hidden = el !== screen;
  title.setVisible(screen === menu);
}
function readSettings() {
  const settings = { you: 0, opp: 1, overs: 10, diff: 'easy', first: 'bat', gfx: 'high', ground: 'mumbai' };
  try {
    const saved = JSON.parse(localStorage.getItem('cricket2027'));
    if (GROUNDS.some(g => g.id === saved?.ground)) settings.ground = saved.ground;
    if (Number.isInteger(saved?.you) && Number.isInteger(saved?.opp) &&
        TEAMS[saved.you] && TEAMS[saved.opp] && saved.you !== saved.opp) {
      settings.you = saved.you;
      settings.opp = saved.opp;
    }
    for (const [key, , choices] of options) {
      if (choices.some(([value]) => saved?.[key] === value)) settings[key] = saved[key];
    }
  } catch { /* Storage can be disabled. */ }
  return settings;
}

export const ui = {
  root,
  settings: readSettings(),
  save() {
    try { localStorage.setItem('cricket2027', JSON.stringify(this.settings)); }
    catch { /* Keep the current choices in memory. */ }
  },
  menu(onPlay, onChange, saved = null) {
    show(menu);
    const resume = $('.resume');
    const play = $('.play');
    resume.hidden = !saved;
    $('small', resume).textContent = saved?.text ?? '';
    const s = this.settings;
    const guide = $('.guide');
    const help = open => {
      guide.hidden = !open;
      $('.match-settings').hidden = open;
      $('.setup').scrollTop = 0;
    };
    help(false);
    function refresh() {
      for (const key of ['you', 'opp']) {
        const team = TEAMS[s[key]], panel = $('.' + key, menu);
        panel.style.cssText = kit(team);
        const notice = banNotice(team);
        panel.classList.toggle('banned', !!notice);
        const name = $('strong span', panel);
        const label = notice || team.name;
        if (name.textContent !== label) name.textContent = label;
      }
      const you = TEAMS[s.you].banned, opp = TEAMS[s.opp].banned;
      play.disabled = !!(you || opp);
      $('small', play).textContent = you && opp ? 'Change both teams'
        : you ? 'Change your team' : opp ? 'Change opponent' : '';
      const ground = groundById(s.ground);
      const name = $('.ground strong');
      if (name.textContent !== ground.name) name.textContent = ground.name;
      for (const b of menu.querySelectorAll('[data-v]')) {
        const active = String(s[b.dataset.o]) === b.dataset.v;
        b.setAttribute('aria-pressed', active);
        b.tabIndex = active ? 0 : -1;
      }
    }
    refresh();
    menu.onclick = e => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      sfx.click();
      if (b.matches('.play, .resume')) {
        menu.hidden = true;
        title.setVisible(false);
        if (b === resume) saved.go();
        else onPlay();
        return;
      }
      if (b.matches('.help, .back')) {
        help(guide.hidden);
        $(guide.hidden ? '.help' : '.back').focus({ preventScroll: true });
        return;
      }
      const { step, o, v } = b.dataset;
      if (o === 'ground') {
        const i = GROUNDS.findIndex(g => g.id === s.ground);
        s.ground = GROUNDS[(i + Number(step) + GROUNDS.length) % GROUNDS.length].id;
      } else if (step) {
        const key = b.closest('.you') ? 'you' : 'opp';
        const other = key === 'you' ? 'opp' : 'you';
        do s[key] = (s[key] + Number(step) + TEAMS.length) % TEAMS.length;
        while (s[key] === s[other]);
      } else {
        s[o] = o === 'overs' && v !== 'test' ? Number(v) : v;
      }
      this.save();
      refresh();
      onChange(o || 'team');
    };
    menu.onkeydown = e => {
      if (e.key === 'Escape' && !guide.hidden) {
        e.stopPropagation();
        $('.back').click();
        return;
      }
      const b = e.target.closest('[data-step], [data-o]');
      if (!b || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const step = e.key === 'ArrowLeft' ? -1 : 1;
      const row = [...b.parentElement.querySelectorAll('button')];
      const next = b.dataset.step ? row[step === 1 ? 1 : 0] : row[(row.indexOf(b) + step + row.length) % row.length];
      next.click();
      next.focus();
    };
    onChange('team');
  },
  showHud() {
    show(hud);
    this.hint('');
  },

  score(inn, userBats) {
    const { batting, bowling, bowler, balls, runs, wickets, overs, target, over } = inn;
    const remaining = inn.maxBalls - balls;
    const chase = target != null && target > runs && remaining > 0 && wickets < 10;
    const info = inn.status ? escapeText(inn.status) : chase
      ? `${userBats ? 'You' : escapeText(batting.name)} need <b>${target - runs}</b>` +
        (overs == null ? '' : ` from <b>${remaining}</b> ball${remaining === 1 ? '' : 's'}`)
      : `${target == null ? 'Run rate' : 'Target'} <b>${target ?? runRate(inn)}</b>`;
    const pair = [inn.striker, inn.nonStriker].sort((a, b) => a - b).map(index => {
      const p = inn.bat[index];
      const striker = index === inn.striker && p.how === 'not out';
      return `<div class="row ${striker ? 'strike' : ''}"><span>${escapeText(p.short || p.name)}${striker ? ' *' : ''}</span>
        <span><b>${p.runs}</b> (${p.balls})</span></div>`;
    }).join('');
    const left = Math.max(0, 6 - over.filter(x => x !== 'wd' && x !== 'nb').length);
    // Make room for wides and no-balls without stretching the score strip.
    const dots = over.slice(left - 8).map(x => `<i class="${x === 'W' ? 'wicket' : x === '6' || x === '4' ? 'rope' : ''}">${x === '0' ? '•' : x}</i>`).join('');
    hud.style.cssText = kit(batting) + `;--bowl:${bowling.shirt};--edge:${bowling.trim};--bowler-text:${onColor(bowling.shirt)}`;
    bug.innerHTML = `<div class="ticker${inn.status?.length > 40 ? ' long' : ''}"><div>${info}</div><div class="speed" ${this.kph ? '' : 'hidden'}>${this.kph} km/h</div></div>
      <div class="total"><span>${batting.id}</span><strong>${total(inn)}</strong></div>
      <div class="overs"><b>${oversText(balls)}</b><span>${overs == null ? escapeText(inn.dayText || '') : `of ${overs} ov`}</span></div>
      <div class="bats">${pair}</div>
      <div class="bowling">
        <div class="row"><span><b class="bowling-id">${bowling.id}</b>${escapeText(bowler.short || bowler.name)}</span><span><b>${bowler.wickets}–${bowler.runs}</b> (${oversText(bowler.balls)})</span></div>
        <div class="balls" aria-label="This over">${dots}${'<i></i>'.repeat(left)}</div>
      </div>`;
  },
  kph: 0,
  speed(k) {
    this.kph = k;
    const speed = $('.speed');
    if (speed) {
      speed.hidden = !k;
      speed.textContent = `${k} km/h`;
    }
  },
  call(big, line = '', cls = '') {
    const call = $('.call');
    call.hidden = !big;
    call.className = `call ${cls}`;
    $('strong', call).textContent = big;
    $('span', call).textContent = big ? line : '';
  },
  hint(html) {
    const hint = $('.hint');
    hint.innerHTML = html;
    hint.hidden = !html;
  },
  timing(label, off) {
    const timing = $('.timing');
    timing.hidden = label === null;
    if (label === null) return;
    $('b', timing).textContent = label;
    $('i', timing).style.left = `${50 + 50 * clamp(off, -1, 1)}%`;
  },
  meter(v) {
    meter.hidden = v === null;
    if (v === null) return;
    const position = `${clamp(v, 0, 1) * 100}%`;
    needle.style.left = position;
    needle.previousElementSibling.style.width = position;
  },
  touchLabels(isBatting) {
    const labels = isBatting ? ['Shot', 'Loft', 'Run'] : ['Bowl', 'Next ball', 'Field'];
    root.querySelectorAll('.acts button').forEach((b, i) => b.textContent = labels[i]);
  },
  bowlPanel(o) {
    const panel = $('.bowlp');
    panel.hidden = !o;
    if (!o) return;
    panel.innerHTML = `<h3>${escapeText(o.bowler)}<small>km/h</small></h3>
      ${o.info ? `<div class="ball-info">${escapeText(o.info)}</div>` : ''}
      ${o.list.map((d, i) => `<button class="delivery" data-i="${i}" aria-pressed="${i === o.sel}"><kbd>${i + 1}</kbd>${d.name}<b>${d.kph}</b></button>`).join('')}
      <button class="field">${o.field} field <kbd>F</kbd>${icon('next')}</button>
      ${typeof o.onBowler === 'function' ? `<button class="field change-bowler">Change bowler <kbd>B</kbd>${icon('next')}</button>` : ''}
      <p class="keyboard">Aim with the arrows. Press <kbd>Space</kbd> to run in and again to release.</p>`;
    panel.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      sfx.click();
      if (b.matches('.change-bowler')) o.onBowler();
      else if (b.dataset.i === undefined) o.onField();
      else o.onPick(+b.dataset.i);
    };
  },

  // No DOM reads or writes here. Both the field and its caption use the same canvas.
  map(fielders, ball, aimDegrees, label) {
    const g = dial, k = 193 / BOUNDARY;
    g.setTransform(1, 0, 0, 1, 210, 210);
    g.clearRect(-210, -210, 420, 494);
    ground(g);
    if (aimDegrees !== null) {
      const angle = aimDegrees * Math.PI / 180 - Math.PI / 2;
      g.fillStyle = '#ffefac99';
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 192, angle - 0.23, angle + 0.23);
      g.closePath();
      g.fill();
      g.strokeStyle = '#fff2bd';
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(193 * Math.cos(angle), 193 * Math.sin(angle));
      g.stroke();
    }
    g.lineWidth = 3;
    g.strokeStyle = '#081527';
    for (const f of fielders) {
      disc(g, f.x * k, f.z * k, 9, '#ffffff');
      g.stroke();
    }
    if (ball) {
      disc(g, ball.x * k, ball.z * k, 12, '#e1283b');
      g.strokeStyle = '#ffffff';
      g.lineWidth = 4;
      g.stroke();
    }
    if (label) {
      g.fillStyle = '#091426';
      g.fillRect(-202, 214, 404, 68);
      g.font = '600 52px "Saira Extra Condensed", sans-serif';
      g.textAlign = 'center';
      g.fillStyle = '#fff';
      g.fillText(label, 0, 266, 380);
    }
  },

  card(inn, { result = '', note = '', buttons }) {
    show(cards);
    const bat = inn.bat.filter(p => p.how);
    const bowl = inn.bowl.filter(p => p.balls || p.runs || p.wickets);
    const count = key => bat.reduce((total, p) => total + p[key], 0);
    cards.innerHTML = `<section class="card" role="dialog" aria-modal="true" aria-label="Scorecard" style="${kit(inn.batting)}">
      <header>
        <div><span>${escapeText(inn.title || (inn.target == null ? 'First innings' : 'Second innings'))}</span><h2>${escapeText(inn.batting.name)}</h2></div>
        <div><strong>${total(inn)}</strong><span>${oversText(inn.balls)} overs${day(inn)}</span></div>
      </header>
      ${result || note ? `<div class="result">${escapeText(result)}${note ? `<small>${escapeText(note)}</small>` : ''}</div>` : ''}
      <div class="tables" tabindex="0" aria-label="Innings figures">
        <table><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>
        ${bat.map(p => `<tr><td>${escapeText(p.name)}<small>${escapeText(p.how)}</small></td><td><b>${p.runs}</b></td><td>${p.balls}</td><td>${p.fours}</td><td>${p.sixes}</td><td>${p.balls ? (100 * p.runs / p.balls).toFixed(1) : '–'}</td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="6"><div><span>Extras <b>${inn.extras}</b></span><span>Run rate <b>${runRate(inn)}</b></span></div></td></tr></tfoot></table>
        <div class="attack" style="${kit(inn.bowling)}">
          <table><thead><tr><th>${inn.bowling.id} bowling</th><th>O</th><th>R</th><th>W</th><th>Econ</th></tr></thead>
          <tbody>${bowl.map(p => `<tr><td>${escapeText(p.name)}</td><td>${oversText(p.balls)}</td><td>${p.runs}</td><td><b>${p.wickets}</b></td><td>${runRate(p)}</td></tr>`).join('')}</tbody></table>
          <div class="wheel"><canvas width="420" height="420" aria-label="Wagon wheel of scoring shots"></canvas>
          <div><h3>Wagon wheel</h3><p>Fours <b>${count('fours')}</b></p><p>Sixes <b>${count('sixes')}</b></p><p>Other runs</p></div></div>
        </div>
      </div>
      ${actions(buttons)}</section>`;
    const g = $('canvas', cards).getContext('2d');
    g.translate(210, 210);
    ground(g);
    for (const shot of inn.shots) {
      const a = shot.angle * Math.PI / 180;
      const r = shot.boundary ? 192 : Math.min(178, 55 + shot.runs * 39);
      g.strokeStyle = shot.boundary === 6 ? '#ffce59' : shot.boundary === 4 ? '#ffffff' : '#92c7d5';
      g.lineWidth = shot.boundary ? 6 : 3;
      g.beginPath();
      g.moveTo(0, 26);
      g.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
      g.stroke();
    }
    bindActions(buttons);
  },
  pause(buttons, inn) {
    // The controller also resumes with Escape by setting .cards.hidden directly.
    cards.hidden = false;
    cards.innerHTML = `<section class="pause" role="dialog" aria-modal="true" aria-label="Paused" style="${kit(inn.batting)}">
      <h2>Match paused</h2>
      <div><b>${inn.batting.id} &nbsp;${total(inn)}</b>${oversText(inn.balls)}${inn.overs == null ? ' overs' + day(inn) : ` of ${inn.overs} overs`}</div>
      ${actions(buttons, true)}</section>`;
    bindActions(buttons);
  },
};

function runRate({ balls, runs }) {
  return balls ? (runs * 6 / balls).toFixed(2) : '–';
}
function total(inn) {
  return `${inn.runs}/${inn.wickets}${inn.declared ? '<small> dec</small>' : ''}`;
}
function day(inn) {
  return inn.overs == null && inn.dayText ? ' · ' + escapeText(inn.dayText) : '';
}
function actions(buttons, pause = false) {
  const items = buttons.map((b, i) => `<button data-i="${i}" class="${b.main ? 'go' : ''}">${escapeText(b.text)}${b.main ? icon('next') : ''}</button>`);
  if (!pause || !buttons.some(b => b.group)) return `<footer>${items.join('')}</footer>`;
  const group = predicate => items.filter((_, i) => predicate(buttons[i])).join('');
  const sim = group(b => !b.main && b.group === 'sim');
  const match = group(b => !b.main && b.group !== 'sim');
  return `<footer>${group(b => b.main)}
    ${sim ? `<div role="group" aria-label="Simulation">${sim}</div>` : ''}
    ${match ? `<div role="group" aria-label="Match">${match}</div>` : ''}</footer>`;
}
function bindActions(buttons) {
  cards.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    b.blur();
    sfx.click();
    cards.hidden = true;
    cards.replaceChildren();
    buttons[Number(b.dataset.i)].go();
  };
  ($('.go', cards) || $('button', cards))?.focus();
}

function disc(g, x, y, radius, fill) {
  g.beginPath();
  g.arc(x, y, radius, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
}
function ground(g) {
  disc(g, 0, 0, 207, '#091426');
  disc(g, 0, 0, 193, '#16493e');
  g.strokeStyle = '#e0ece3';
  g.lineWidth = 4;
  g.stroke();
  g.beginPath();
  g.roundRect(-80, -110, 160, 220, 80);
  g.fillStyle = '#235c49';
  g.fill();
  g.lineWidth = 2;
  g.setLineDash([6, 6]);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#dfc999';
  g.fillRect(-8, -34, 16, 68);
}

