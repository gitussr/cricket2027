import '@fontsource/saira-extra-condensed/500.css';
import '@fontsource/saira-extra-condensed/600.css';
import '@fontsource/saira-extra-condensed/700.css';
import '@fontsource/saira-extra-condensed/800.css';
import '@fontsource-variable/saira';
import './style.css';
import { ui } from './ui.js';
import { TEAMS } from './teams.js';
import { groundById } from './grounds.js';
import { input } from './input.js';
import { fieldFor, makeRng, SHOTS, shotFromInput } from './sim.js';

// /ui-preview.html?state=menu|fresh|bat|test|bowl|call|card|result|break|pause[&size=390x844]
// Keep settings changes in this tab, separate from the user's match.
ui.save = () => {};
// ?state=menu&banned shows both locked panels alongside Resume.
if (new URLSearchParams(location.search).has('banned')) {
  const locked = TEAMS.filter(team => team.banned);
  if (locked.length >= 2) {
    ui.settings.you = TEAMS.indexOf(locked[0]);
    ui.settings.opp = TEAMS.indexOf(locked[1]);
  }
}
const canvas = document.getElementById('view');
let state, field = 'Balanced', selected = 1, camera = 0;
let previous = 'test', muted = false, bowler = 0;

const bangladesh = {
  id: 'BAN', name: 'Bangladesh', shirt: '#007455', trim: '#ee3147',
  players: ['Tanzid Hasan', 'Litton Das', 'Mominul Haque', 'Shakib Al Hasan', 'Mushfiqur Rahim',
    'Mehidy Hasan Miraz', 'Nahid Rana', 'Taskin Ahmed', 'Najmul Hossain Shanto', 'Mahmudullah Riyad', 'Hasan Mahmud'],
};
const sriLanka = {
  id: 'SL', name: 'Sri Lanka', shirt: '#18379a', trim: '#ffca43',
  players: ['Pathum Nissanka', 'Kusal Mendis', 'Angelo Mathews', 'Dinesh Chandimal', 'Charith Asalanka',
    'Kamindu Mendis', 'Dhananjaya de Silva', 'Matheesha Pathirana', 'Lahiru Kumara', 'Wanindu Hasaranga', 'Asitha Fernando'],
};
const deliveries = [
  { name: 'Outswinger', kph: 139 }, { name: 'Inswinger', kph: 137 },
  { name: 'Bouncer', kph: 143 }, { name: 'Yorker', kph: 144 },
];
function player(name) {
  const parts = name.split(' ');
  const last = parts.pop();
  return { name, short: parts.map(s => s[0] + '. ').join('') + last };
}
function sample(test, reverse = false) {
  const [batting, bowling] = reverse ? [sriLanka, bangladesh] : [bangladesh, sriLanka];
  const random = makeRng(407);
  const scores = test ? [38, 63, 14, 55, 0, 40, 17, 16, 208, 164, 0] : [13, 8, 4, 0, 5, 10, 1, 6, 47, 26, 0];
  const bat = batting.players.map((name, i) => ({
    ...player(name), runs: scores[i], balls: (test ? [80, 86, 32, 85, 4, 66, 32, 24, 289, 236, 0] : [8, 5, 4, 1, 3, 7, 2, 5, 31, 22, 0])[i],
    fours: Math.floor(scores[i] / 10), sixes: Math.floor(scores[i] / 50),
    how: i === 10 ? '' : i >= 8 ? 'not out' : i % 2 ? 'bowled' : `c ${bowling.players[2]} b ${bowling.players[6]}`,
  }));
  const bowl = bowling.players.slice(6).map((name, i) => ({
    ...player(name), wickets: [3, 2, 2, 1, 0][i], balls: (test ? [248, 214, 162, 160, 150] : [22, 18, 18, 18, 12])[i],
    runs: (test ? [165, 148, 132, 108, 62] : [32, 22, 29, 21, 16])[i],
  }));
  const shots = Array.from({ length: test ? 180 : 36 }, (_, i) => ({
    angle: random() * 300 - 150, boundary: i % 15 === 0 ? 6 : i % 4 === 0 ? 4 : 0, runs: i % 3 + 1,
  }));
  return {
    batting, bowling, bat, bowl, shots, bowler: bowl[bowler], striker: 8, nonStriker: 9,
    balls: test ? 934 : 88, overs: test ? null : 20, maxBalls: test ? Infinity : 120,
    runs: test ? 636 : 124, wickets: 8, extras: test ? 21 : 4, target: test ? null : 158,
    over: ['1', 'wd', '4', 'nb', '0', '2'],
    ...(test && { dayText: 'Day 2', title: 'Second innings', status: 'After lunch. Bangladesh lead by 43' }),
  };
}

function render(next) {
  state = next;
  const bat = next !== 'bowl';
  const inn = sample(!['bat', 'call'].includes(next));
  if (!bat) {
    inn.balls = 930;
    inn.over = [];
  }
  ui.showHud();
  ui.call('');
  ui.hint('');
  ui.bowlPanel(null);
  ui.meter(null);
  ui.timing(null);
  ui.speed(139);
  ui.score(inn, bat);
  ui.touchLabels(bat);
  if (state === 'menu' || state === 'fresh') {
    ui.menu(() => navigate(ui.settings.first === 'bat' && ui.settings.overs === 'test' ? 'test' : ui.settings.first), backdrop,
      state === 'fresh' ? null : { text: 'Bangladesh v Sri Lanka, Test, day 2', go: () => navigate('test') });
  } else if (['card', 'result', 'break'].includes(state)) {
    const titles = ['First innings', 'Second innings', 'Third innings', 'Fourth innings'];
    function card(index) {
      const current = sample(true, index % 2 === 0);
      current.title = titles[index];
      current.declared = index === 1;
      ui.card(current, {
        result: state === 'break' ? 'Sri Lanka need 637 to win' : state === 'result' ? 'Sri Lanka win by 34 runs' : 'Match drawn',
        note: state === 'card' ? 'Day 5 · Stumps. Bangladesh and Sri Lanka share the series.' : '',
        buttons: state === 'break' ? [{ text: "Start Sri Lanka's innings", main: true, go: () => navigate('bowl') }] : [
          ...titles.flatMap((text, i) => i === index ? [] : [{ text, go: () => card(i) }]),
          { text: 'Menu', go: () => navigate('menu') },
          { text: 'Play again', main: true, go: () => navigate(ui.settings.first) },
        ],
      });
    }
    card(1);
  } else if (state === 'pause') {
    ui.pause([
      { text: 'Resume', main: true, go: () => navigate(previous) },
      ...['Simulate this over', 'Simulate 10 overs', 'Simulate to end of session', 'Simulate to end of day']
        .map(text => ({ text, group: 'sim', go: () => navigate(previous) })),
      { text: 'Declare innings', group: 'match', go: () => navigate('card') },
      { text: 'Save and quit', group: 'match', go: () => navigate('menu') },
      { text: 'Restart match', group: 'match', go: () => navigate(ui.settings.first) },
    ], inn);
  } else if (state === 'bowl') {
    ui.bowlPanel({
      bowler: inn.bowler.name, list: deliveries, sel: selected, field, info: 'Ball 34 overs old',
      onPick: i => { selected = i; render('bowl'); },
      onField: cycleField, onBowler: cycleBowler,
    });
    ui.map(fieldFor(field), null, null, `${field} field`);
    ui.meter(0.84);
  } else if (state === 'call') {
    ui.map(fieldFor(field), { x: 44, z: -48 }, null, 'Cover drive');
    ui.call('Six!', 'Clean as you like, into the crowd.', 'six');
    ui.timing('Perfect', 0.08);
  } else {
    ui.hint('<div><kbd>←</kbd> <kbd>↑</kbd> <kbd>→</kbd> <kbd>↓</kbd> aim</div><div><kbd>Space</kbd> ground shot</div><div><kbd>X</kbd> lofted shot</div><div><kbd>R</kbd> extra run</div>');
    ui.map(fieldFor(field), null, 48, 'Cover drive');
  }
}

function navigate(next) {
  if (next === 'pause') previous = state;
  history.pushState(null, '', `?state=${next}`);
  render(next);
}
function cycleField() {
  field = { Balanced: 'Attacking', Attacking: 'Defensive', Defensive: 'Balanced' }[field];
  render('bowl');
}
function cycleBowler() {
  bowler = (bowler + 1) % innBowlerCount;
  render('bowl');
}
const innBowlerCount = sriLanka.players.slice(6).length;
addEventListener('keydown', e => {
  if (state === 'bowl' && e.code === 'KeyB' && !e.repeat) cycleBowler();
});
input.playing = () => ['bat', 'test', 'bowl', 'call'].includes(state);
input.onAction = action => {
  if (action === 'pause' && state === 'pause') return navigate(previous);
  if (!input.playing()) return;
  if (action === 'pause') navigate('pause');
  else if (action === 'mute') {
    muted = !muted;
    ui.root.querySelector('[data-t=mute]').textContent = muted ? 'Sound off' : 'Sound on';
  } else if (action === 'cam') {
    camera = (camera + 1) % 3;
    backdrop();
  } else if (state === 'bowl' && ['field', 'run'].includes(action)) cycleField();
  else if (state === 'bowl' && (action.startsWith('d') || action === 'loft')) {
    selected = action === 'loft' ? (selected + 1) % 4 : Number(action[1]);
    render('bowl');
  } else if (['ground', 'loft'].includes(action)) navigate(state === 'call' ? 'card' : 'call');
};
function aim() {
  if (state === 'bat' || state === 'test') {
    const { x, y } = input.dir;
    const shot = SHOTS[shotFromInput(x, y)];
    ui.map(fieldFor(field), null, shot.kind === 'block' ? null : shot.angle, shot.name);
  }
}
for (const type of ['keydown', 'keyup', 'pointermove', 'pointerup']) addEventListener(type, aim);

// A static, low-cost lighting and contrast reference. No WebGL or game loop.
function backdrop() {
  const w = canvas.width = innerWidth, h = canvas.height = innerHeight;
  const g = canvas.getContext('2d'), random = makeRng(2027);
  const ground = state === 'menu' || state === 'fresh' ? groundById(ui.settings.ground) : null;
  const horizon = h * [0.46, 0.37, 0.53][camera];
  const sky = g.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, ground?.dusk[2] ?? '#172446');
  sky.addColorStop(.6, ground?.dusk[1] ?? '#a45450');
  sky.addColorStop(1, ground?.dusk[0] ?? '#ff9c53');
  g.fillStyle = sky;
  g.fillRect(0, 0, w, h);
  const turf = g.createLinearGradient(0, horizon, 0, h);
  turf.addColorStop(0, ground?.grass ?? '#548642');
  turf.addColorStop(1, '#21432b');
  g.fillStyle = turf;
  g.fillRect(0, horizon, w, h - horizon);
  for (let i = -12; i < 12; i += 2) {
    g.fillStyle = '#0f371522';
    g.beginPath();
    g.moveTo(w / 2 + i * h * .12, horizon);
    g.lineTo(w / 2 + (i + 1) * h * .12, horizon);
    g.lineTo(w / 2 + (i + 1) * h * .32, h);
    g.lineTo(w / 2 + i * h * .32, h);
    g.fill();
  }
  for (const x of [.14, .66, .91]) {
    const y = horizon - h * (x === .66 ? .26 : .32);
    g.fillStyle = '#1a2638';
    g.fillRect(w * x - 4, y, 8, horizon - y);
    g.fillRect(w * x - 39, y - 22, 78, 44);
    g.fillStyle = '#fff6d9';
    for (let i = 0; i < 32; i++) g.fillRect(w * x - 35 + i % 8 * 9, y - 17 + Math.floor(i / 8) * 9, 7, 7);
  }
  const colors = ['#96a1b3', '#e3d1b0', bangladesh.shirt, sriLanka.shirt];
  for (let x = 0; x < w; x += 3) {
    const edge = horizon + h * .08 * (2 * x / w - 1) ** 2;
    g.fillStyle = '#111d2e';
    g.fillRect(x, edge - .16 * h, 3, .16 * h);
    g.fillStyle = '#c3ced7';
    g.fillRect(x, edge - .004 * h, 3, 2);
    for (let i = 0; i < 12; i++) {
      g.fillStyle = colors[Math.floor(random() * colors.length)];
      g.globalAlpha = .3 + .55 * random();
      g.fillRect(x, edge - h * (.025 + .126 * random()), 2, 2);
    }
    g.globalAlpha = 1;
  }
  g.fillStyle = '#ae996d';
  g.beginPath();
  for (const [x, y] of [[-.035, .05], [.035, .05], [.17, .52], [-.17, .52]]) g.lineTo(w / 2 + x * h, horizon + y * h);
  g.fill();
  for (const [y, width] of [[.077, .05], [.38, .16]]) {
    g.fillStyle = '#faf4dc';
    g.fillRect(w / 2 - width * h, horizon + y * h, width * h * 2, 2);
  }
}

async function load() {
  const requested = new URLSearchParams(location.search).get('state');
  const next = ['fresh', 'bat', 'test', 'bowl', 'call', 'card', 'result', 'break', 'pause'].includes(requested) ? requested : 'menu';
  backdrop();
  await document.fonts.load('600 52px "Saira Extra Condensed"');
  render(next);
}
addEventListener('resize', backdrop);
addEventListener('popstate', load);
load();

