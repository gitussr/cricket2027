// All sound is synthesised, so there are no audio files to load.
let ac, master, crowdGain, noise, muted = false;

export function initAudio() {
  if (ac) return ac.resume();
  ac = new AudioContext();
  master = ac.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate * 4, ac.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  crowdGain = ac.createGain();
  crowdGain.gain.value = 0.05;
  crowdGain.connect(master);
  for (const [f, q, g, rate] of [[420, 0.7, 1, 1], [950, 1.1, 0.55, 0.83], [1900, 1.5, 0.16, 1.13]]) {
    const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate;
    const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q;
    const a = ac.createGain(); a.gain.value = g;
    const lfo = ac.createOscillator(), lg = ac.createGain();
    lfo.frequency.value = 0.13 + rate * 0.21; lg.gain.value = g * 0.25; lfo.connect(lg).connect(a.gain); lfo.start();
    s.connect(b).connect(a).connect(crowdGain); s.start();
  }
}
export function setMuted(m) { muted = m; if (master) master.gain.setTargetAtTime(m ? 0 : 0.8, ac.currentTime, 0.05); }

function burst(freq, q, vol, dur, type = 'bandpass', delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 3); s.stop(t + dur);
}
function tone(f0, f1, vol, dur, type = 'sine', delay = 0) {
  if (!ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur);
}
export const sfx = {
  bat(q) { burst(1500 + q * 900, 1.2, 0.5 + q * 0.7, 0.07); tone(320 + q * 180, 130, 0.5 + q * 0.4, 0.09, 'triangle'); },
  edge() { burst(3800, 3, 0.5, 0.04); },
  bounce() { tone(130, 60, 0.35, 0.07); burst(600, 1, 0.12, 0.05); },
  stumps() { for (let i = 0; i < 4; i++) tone(900 + Math.random() * 700, 500, 0.35, 0.1, 'triangle', i * 0.045); burst(2500, 1, 0.5, 0.12); },
  glove() { burst(500, 1, 0.45, 0.06); },
  click() { tone(660, 880, 0.07, 0.05, 'triangle'); },
  cheer(level) {
    if (!ac) return;
    const g = crowdGain.gain, t = ac.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.05 + level * 0.5, t + 0.35);
    g.setTargetAtTime(0.05, t + 0.8 + level * 1.6, 0.9);
  },
};
