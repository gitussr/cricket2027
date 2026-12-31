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
function kit(t) {
  const ink = onColor(t.shirt);
  return `--shirt:${t.shirt};--trim:${t.trim};--on:${ink};--shade:${ink === '#ffffff' ? '#0003' : '#fff3'}`;
}
const icons = {
  overs: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM6 5q1 12 13 13M9 3q1 10 12 12',
  diff: 'M4 20v-5h3v5zM11 20V9h3v11zM18 20V4h3v16z',
  first: 'M4 18 14 8l2 2L6 20zM15 9l6-6M21 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  gfx: 'M2 4h20v13H2zM8 21h8m-4 0v-4',
  help: 'M3 6h18l1 12H2zM6 10h.5m3.5 0h.5m3.5 0h.5m3.5 0h.5M8 14h8',
  touch: 'M8 13V5a1.5 1.5 0 0 1 3 0v6l2-1 6 2v5l-3 4H9l-6-8q1-2 5 0Z',
  prev: 'm15 5-7 7 7 7', next: 'm9 5 7 7-7 7',
  pause: 'M8 5v14m8-14v14', cam: 'M2 6h13v12H2zm13 4 7-4v12l-7-4',
  cup: 'M6 3h12v4c0 6-3 9-6 9s-6-3-6-9zM6 5H2q0 6 6 7M18 5h4q0 6-6 7M12 16v5m-5 0h10',
  down: 'm5 9 7 7 7-7', close: 'm5 5 14 14M5 19 19 5',
  lock: 'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  check: 'm4 12 5 5L20 6',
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
    <div class="picker"><span>${label}</span>
      <button class="team-name" aria-haspopup="dialog"><strong aria-live="polite" aria-atomic="true"><span></span></strong>${icon('down')}</button>
      <div><button data-step="-1" aria-label="Previous team for ${label}">${icon('prev')}</button>
      <button class="eleven" aria-haspopup="dialog">XI</button>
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
  <dialog class="squad" aria-labelledby="squad-heading"></dialog>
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
  <div class="call" aria-hidden="true" hidden></div>
  <div class="feedback">
    <div class="timing" hidden><div><small>Early</small><b></b><small>Late</small></div><div class="bar"><i></i></div></div>
    <div class="meter" hidden><b class="keyboard">Press Space in the green</b><b class="mobile">Tap Bowl in the green</b><div class="bar"><div class="fill"></div><div class="needle"><i></i></div></div></div>
  </div>
  <div class="touch"><div class="pad"><i></i></div><div class="acts"><button data-k="ground">Shot</button><button data-k="loft">Loft</button><button data-k="run">Run</button></div></div>
  <div class="bug"></div>
</div>
<div class="cards" hidden></div>
<div class="commentary sr-only" role="status" aria-live="polite" aria-atomic="true"></div>`;

const menu = $('.menu'), hud = $('.hud'), cards = $('.cards'), bug = $('.bug');
const squad = $('.squad'), commentary = $('.commentary');
function openSquad(key, lineup, settings) {
  const team = TEAMS[settings[key]], test = settings.overs === 'test';
  const heading = key === 'you' ? 'Your team' : 'Opponent';
  const other = key === 'you' ? 'opp' : 'you';
  squad.dataset.side = key;
  squad.style.cssText = kit(team);
  squad.innerHTML = `<header><div><small>${lineup ? (test ? 'Test match' : settings.overs + ' overs') : 'Quick match'}</small>
    <h2 id="squad-heading">${lineup ? team.name + ' · Playing XI' : heading}</h2></div>
      <button class="close" aria-label="Close" aria-keyshortcuts="Escape">${icon('close')}</button></header>
    ${lineup ? `<ol class="roster">${(test ? team.test : team.white).map(p =>
      `<li><b aria-label="Shirt ${p.num}">${p.num}</b>${escapeText(p.name)}${p.role === 'w' ? '<small>WK</small>' : ''}</li>`).join('')}</ol>`
    : `<div class="kits">${TEAMS.map((t, i) => {
      const selected = settings[key] === i, taken = settings[other] === i;
      const notice = banNotice(t) || (taken ? other === 'you' ? 'Your team' : 'Opponent' : '');
      return `<button data-team="${i}" style="${kit(t)}" aria-pressed="${selected}" aria-disabled="${!!notice}">
        ${jersey('kit' + i)}${notice ? icon('lock') : selected ? icon('check') : ''}
        <strong>${t.name}</strong>${notice ? `<small>${notice}</small>` : ''}</button>`;
    }).join('')}</div>`}`;
  const focus = $('.kits [aria-pressed=true]', squad) || $('.close', squad);
  focus.autofocus = true;
  squad.showModal();
  squad.scrollTop = 0;
  focus.focus();
}
const title = mountLogo($('h1'));
if (import.meta.hot) import.meta.hot.dispose(() => title.dispose());
const dial = $('.map').getContext('2d');
const meter = $('.meter'), needle = $('.needle');
let lastScore, milestone, callTimer, scorePending;

// The controller mutates one innings in place, including its current pair.
function changes(inn) {
  const prev = lastScore?.inn === inn ? lastScore : null;
  const { bowler, striker, nonStriker, runs, wickets, balls } = inn;
  lastScore = { inn, runs, wickets, balls, bowler, haul: bowler.wickets,
    striker, nonStriker, personal: inn.bat[striker].runs };
  scorePending = prev && (prev.balls !== balls || prev.runs !== runs || prev.wickets !== wickets);
  milestone = null;
  if (!prev || balls - prev.balls > 1) return null;
  const p = inn.bat[prev.striker];
  const mark = [100, 50].find(n => prev.personal < n && p.runs >= n);
  if (mark) milestone = { label: mark === 100 ? 'Century' : 'Half-century', name: p.name,
    figure: mark, stat: `${p.runs} from ${p.balls} balls`, team: inn.batting };
  if (bowler === prev.bowler && prev.haul < 5 && bowler.wickets === 5)
    milestone = { label: 'Five wickets', name: bowler.name, figure: 5,
      stat: `5 for ${bowler.runs} in ${oversText(bowler.balls)} overs`, team: inn.bowling };
  return prev;
}
function roll(value, old) {
  return old == null || old === value ? value :
    `<em class="roll"><i aria-hidden="true">${old}</i><i>${value}</i></em>`;
}
hud.addEventListener('click', e => { if (e.detail) e.target.closest('button')?.blur(); }, true);
// input.js handles physical touches on pointerdown. Keyboard and assistive
// activation emit a click without a preceding pointer event.
$('.acts').addEventListener('click', e => {
  if (!e.detail) e.target.closest('button')?.dispatchEvent(new PointerEvent('pointerdown'));
});

function announceCall(big, line, mark) {
  const inn = lastScore?.inn;
  if (!inn || (!scorePending && !big && !mark)) return;
  const { balls, runs, wickets, batting } = inn;
  const overs = Math.floor(balls / 6), part = balls % 6;
  const outcome = /^lbw/i.test(big) ? 'Out, leg before wicket' : big || 'Dot ball';
  const detail = mark ? `${mark.label} for ${mark.name}, ${mark.stat}. ` : '';
  const score = `${batting.name} ${runs} for ${wickets} after ${overs} over${overs === 1 ? '' : 's'}` +
    (part ? ` and ${part} ball${part === 1 ? '' : 's'}` : '');
  commentary.textContent = `${outcome.replace(/!$/, '')}. ${detail}${line && !mark ? line + ' ' : ''}${score}.`;
  scorePending = false;
}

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
        $('.team-name', panel).setAttribute('aria-label', `Choose ${key === 'you' ? 'your team' : 'opponent'}, ${label}`);
        $('.eleven', panel).setAttribute('aria-label', `View ${team.name} playing eleven`);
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
      if (e.target === squad) { squad.close(); return; }
      const b = e.target.closest('button');
      if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
      sfx.click();
      if (b.matches('.team-name, .eleven')) {
        openSquad(b.closest('.you') ? 'you' : 'opp', b.matches('.eleven'), s);
        return;
      }
      if (b.matches('.close')) { squad.close(); return; }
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
      if (b.hasAttribute('data-team')) {
        s[squad.dataset.side] = Number(b.dataset.team);
        squad.close();
      } else if (o === 'ground') {
        const i = GROUNDS.findIndex(g => g.id === s.ground);
        s.ground = GROUNDS[(i + Number(step) + GROUNDS.length) % GROUNDS.length].id;
      } else if (step) {
        const key = b.closest('.you') ? 'you' : 'opp';
        const other = key === 'you' ? 'opp' : 'you';
        do s[key] = (s[key] + Number(step) + TEAMS.length) % TEAMS.length;
        while (s[key] === s[other] || TEAMS[s[key]].banned);
      } else {
        s[o] = o === 'overs' && v !== 'test' ? Number(v) : v;
      }
      this.save();
      refresh();
      onChange(o || 'team');
    };
    menu.onkeydown = e => {
      if (squad.open) {
        e.stopPropagation();
        const item = e.target.closest('[data-team]');
        if (!item) return;
        const columns = Number(getComputedStyle(item.parentElement).getPropertyValue('--columns'));
        const offset = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns }[e.key];
        if (offset) {
          e.preventDefault();
          const next = (Number(item.dataset.team) + offset + TEAMS.length) % TEAMS.length;
          $(`[data-team="${next}"]`, squad).focus();
        }
        return;
      }
      if (e.key === 'Escape' && !guide.hidden) {
        e.stopPropagation();
        $('.back').click();
        return;
      }
      const b = e.target.closest('[data-step], [data-o]');
      if (!b || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const step = e.key === 'ArrowLeft' ? -1 : 1;
      const row = [...b.parentElement.querySelectorAll(b.dataset.step ? '[data-step]' : 'button')];
      const next = b.dataset.step ? row[step === 1 ? 1 : 0] : row[(row.indexOf(b) + step + row.length) % row.length];
      next.click();
      next.focus();
    };
    onChange('team');
  },
  showHud() {
    show(hud);
    lastScore = milestone = null;
    commentary.textContent = '';
    this.hint('');
  },

  score(inn, userBats) {
    const prev = changes(inn);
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
      const incoming = prev && index !== prev.striker && index !== prev.nonStriker;
      const moved = striker && prev && prev.striker !== index;
      return `<div class="row ${striker ? 'strike' : ''}${incoming ? ' incoming' : moved ? ' moved' : ''}"><span>${escapeText(p.short || p.name)}${striker ? ' *' : ''}</span>
        <span><b>${roll(p.runs, prev?.striker === index ? prev.personal : null)}</b> (${p.balls})</span></div>`;
    }).join('');
    const left = Math.max(0, 6 - over.filter(x => x !== 'wd' && x !== 'nb').length);
    // Make room for wides and no-balls without stretching the score strip.
    const dots = over.slice(left - 8).map(x => `<i class="${x === 'W' ? 'wicket' : x === '6' || x === '4' ? 'rope' : ''}">${x === '0' ? '•' : x}</i>`).join('');
    hud.style.cssText = kit(batting) + `;--bowl:${bowling.shirt};--edge:${bowling.trim};--bowler-text:${onColor(bowling.shirt)}`;
    bug.innerHTML = `<div class="ticker${inn.status?.length > 40 ? ' long' : ''}"><div>${info}</div><div class="speed" ${this.kph ? '' : 'hidden'}>${this.kph} km/h</div></div>
      <div class="total"><span>${batting.id}</span><strong>${inn.declared ? total(inn) : `${roll(runs, prev?.runs)}/${roll(wickets, prev?.wickets)}`}</strong></div>
      <div class="overs"><b>${oversText(balls)}</b><span>${overs == null ? escapeText(inn.dayText || '') : `of ${overs} ov`}</span></div>
      <div class="bats">${pair}</div>
      <div class="bowling${prev && prev.bowler !== bowler ? ' changed' : ''}">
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
    clearTimeout(callTimer);
    const mark = milestone;
    milestone = null;
    announceCall(big, line, mark);
    call.hidden = !big && !mark;
    if (call.hidden) return;
    const feature = ['out', 'four', 'six'].includes(cls) || mark;
    const headline = cls === 'out' ? (/^lbw/i.test(big) ? 'LBW' : 'Out') : big.replace(/!$/, '');
    const team = cls === 'out' ? lastScore?.inn.bowling : lastScore?.inn.batting;
    call.className = `call ${cls}${feature ? ' feature' : ''}`;
    call.innerHTML = feature ? `<div class="signal"><strong>${escapeText(headline)}</strong>
      <b>${escapeText(team?.id ?? '')}</b></div>
      ${mark ? `<div class="landmark" style="${kit(mark.team)}"><b>${mark.figure}</b>
        <div><small>${mark.label} · ${mark.stat}</small>${escapeText(mark.name)}</div></div>` : ''}
      ${!mark || cls === 'out' ? `<span>${escapeText(line)}</span>` : ''}`
      : `<strong>${escapeText(big)}</strong><span>${escapeText(line)}</span>`;
    if (feature) callTimer = setTimeout(() => { call.hidden = true; }, cls === 'out' ? 2800 : 2100);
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
    if (meter.hidden !== (v === null)) meter.hidden = v === null;
    if (v === null) return;
    const position = clamp(v, 0, 1);
    needle.style.transform = `translateX(${position * 100}%)`;
    needle.previousElementSibling.style.transform = `scaleX(${position})`;
  },
  touchLabels(isBatting) {
    const labels = isBatting ? ['Shot', 'Loft', 'Run'] : ['Bowl', 'Next ball', 'Field'];
    root.querySelectorAll('.acts button').forEach((b, i) => b.textContent = labels[i]);
  },
  bowlPanel(o) {
    const panel = $('.bowlp');
    const active = panel.contains(document.activeElement) ? document.activeElement : null;
    panel.hidden = !o;
    if (!o) return;
    panel.innerHTML = `<h3>${escapeText(o.bowler)}</h3>
      <div class="ball-info"><span>${escapeText(o.info || 'Delivery')}</span><small>km/h</small></div>
      <div class="deliveries" role="group" aria-label="Delivery">
        ${o.list.map((d, i) => `<button class="delivery" data-i="${i}" aria-keyshortcuts="${i + 1}" aria-pressed="${i === o.sel}"><kbd>${i + 1}</kbd>${escapeText(d.name)} <b>${d.kph}</b><span class="sr-only">km/h</span></button>`).join('')}
      </div>
      <div class="tactics">
        <button class="field">${escapeText(o.field)} field <kbd>F</kbd>${icon('next')}</button>
        ${typeof o.onBowler === 'function' ? `<button class="field change-bowler">Change bowler <kbd>B</kbd>${icon('next')}</button>` : ''}
      </div>
      <p class="keyboard"><kbd>← ↑ ↓ →</kbd> Aim<br><kbd>Space</kbd> Run in, then release</p>`;
    if (active) {
      const selector = active.matches('.delivery') ? `[data-i="${active.dataset.i}"]`
        : active.matches('.change-bowler') ? '.change-bowler' : '.field';
      $(selector, panel)?.focus({ preventScroll: true });
    }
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
    const top = bat.filter(p => p.balls || p.runs).sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    const best = [...bowl].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs || b.balls - a.balls)[0];
    const winner = [inn.batting, inn.bowling].find(t => result.startsWith(t.name + ' win by '));
    const final = winner || /^Match (drawn|tied)$/.test(result);
    const line = winner ? result.slice(winner.name.length + 1) : result;
    cards.innerHTML = `<section class="card" role="dialog" aria-modal="true" aria-label="Scorecard" aria-describedby="card-summary" style="${kit(inn.batting)}">
      <div id="card-summary">
      ${result || note ? `<div class="verdict${winner ? ' victory' : ''}" style="${winner ? kit(winner) : ''}">
        ${winner ? icon('cup') : ''}
        <div><small>${final ? 'Match result' : 'Innings break'}</small>
        <h2>${winner ? `<b>${escapeText(winner.name)}</b> ` : ''}${escapeText(line)}</h2>
        ${note ? `<p>${escapeText(note)}</p>` : ''}</div></div>` : ''}
      <div class="summary">
      <header>
        <div><small>${escapeText(inn.title || (inn.target == null ? 'First innings' : 'Second innings'))}</small><h3>${escapeText(inn.batting.name)}</h3></div>
        <div><strong>${total(inn)}</strong><small>${oversText(inn.balls)} overs${day(inn)}</small></div>
      </header>
      ${top ? `<div><small>Top batter · ${inn.batting.id}</small>${escapeText(top.name)} <b>${top.runs}${top.how === 'not out' ? '*' : ''} (${top.balls})</b></div>` : ''}
      ${best ? `<div><small>Best bowler · ${inn.bowling.id}</small>${escapeText(best.name)} <b>${best.wickets}/${best.runs}</b></div>` : ''}
      </div></div>
      <div class="tables" tabindex="0" aria-label="Innings figures">
        <table><thead><tr><th>Batter</th><th>R</th><th>B</th><th>4s</th><th>6s</th><th>SR</th></tr></thead><tbody>
        ${bat.map(p => `<tr${p === top ? ' class="leader"' : ''}><td>${escapeText(p.name)}<small>${escapeText(p.how)}</small></td><td><b>${p.runs}</b></td><td>${p.balls}</td><td>${p.fours}</td><td>${p.sixes}</td><td>${p.balls ? (100 * p.runs / p.balls).toFixed(1) : '–'}</td></tr>`).join('')}
        </tbody><tfoot><tr><td colspan="6"><div><span>Extras <b>${inn.extras}</b></span><span>Run rate <b>${runRate(inn)}</b></span></div></td></tr></tfoot></table>
        <div class="attack" style="${kit(inn.bowling)}">
          <table><thead><tr><th>${inn.bowling.id} bowling</th><th>O</th><th>R</th><th>W</th><th>Econ</th></tr></thead>
          <tbody>${bowl.map(p => `<tr${p === best ? ' class="leader"' : ''}><td>${escapeText(p.name)}</td><td>${oversText(p.balls)}</td><td>${p.runs}</td><td><b>${p.wickets}</b></td><td>${runRate(p)}</td></tr>`).join('')}</tbody></table>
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
      <h2>${icon('pause')} Match paused</h2>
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
  const items = buttons.map((b, i) => {
    const label = b.group === 'sim' ? b.text.replace(/^Simulate /, '').replace(/^./, c => c.toUpperCase()) : b.text;
    const hint = pause ? '<kbd class="keyboard">Esc</kbd>' : '';
    return `<button data-i="${i}" class="${b.main ? 'go' : ''}">${escapeText(label)}${b.main ? hint + icon('next') : ''}</button>`;
  });
  if (!pause || !buttons.some(b => b.group)) return `<footer>${items.join('')}</footer>`;
  const group = predicate => items.filter((_, i) => predicate(buttons[i])).join('');
  const sim = group(b => !b.main && b.group === 'sim');
  const match = group(b => !b.main && b.group !== 'sim');
  return `<footer>${group(b => b.main)}
    ${sim ? `<div role="group" aria-label="Simulation"><h3>Simulate</h3>${sim}</div>` : ''}
    ${match ? `<div role="group" aria-label="Match"><h3>Match</h3>${match}</div>` : ''}</footer>`;
}
function bindActions(buttons) {
  cards.onkeydown = e => {
    if (e.key !== 'Tab') return;
    const stops = cards.querySelectorAll('[tabindex="0"],button');
    const first = stops[0], last = stops[stops.length - 1];
    if (e.target === (e.shiftKey ? first : last)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    }
  };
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

