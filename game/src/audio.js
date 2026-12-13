// Tideglass Banner — procedural WebAudio SFX. No assets, no network.
// Every sound is a few oscillators/noise bursts shaped by envelopes.

let ctx = null, muted = false;

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function ac() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { return null; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator(), g = a.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(a.destination);
  osc.start(t); osc.stop(t + dur + 0.02);
}

function noise(dur, { gain = 0.12, freq = 900, delay = 0 } = {}) {
  const a = ac(); if (!a || muted) return;
  const t = a.currentTime + delay;
  const len = Math.max(1, (dur * a.sampleRate) | 0);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = a.createGain(); g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start(t);
}

export const sfx = {
  select: () => tone(660, 0.07, { type: 'triangle', gain: 0.08 }),
  move:   () => { noise(0.12, { gain: 0.05, freq: 500 }); tone(300, 0.1, { type: 'triangle', gain: 0.05, slide: 80 }); },
  swing:  () => noise(0.14, { gain: 0.14, freq: 1800 }),
  hit:    () => { tone(160, 0.16, { type: 'square', gain: 0.12, slide: -70 }); noise(0.1, { gain: 0.1, freq: 700 }); },
  crit:   () => { tone(880, 0.2, { type: 'sawtooth', gain: 0.1, slide: 500 }); tone(180, 0.22, { type: 'square', gain: 0.14, slide: -90 }); },
  miss:   () => noise(0.16, { gain: 0.07, freq: 2400 }),
  heal:   () => { tone(523, 0.18, { type: 'sine', gain: 0.1 }); tone(784, 0.24, { type: 'sine', gain: 0.1, delay: 0.09 }); },
  shield: () => tone(440, 0.2, { type: 'triangle', gain: 0.1, slide: 220 }),
  zap:    () => { tone(1200, 0.14, { type: 'sawtooth', gain: 0.08, slide: -800 }); noise(0.12, { gain: 0.08, freq: 3200 }); },
  boom:   () => { noise(0.4, { gain: 0.22, freq: 220 }); tone(90, 0.4, { type: 'sine', gain: 0.2, slide: -40 }); },
  splash: () => noise(0.3, { gain: 0.12, freq: 900 }),
  flood:  () => { noise(0.9, { gain: 0.16, freq: 600 }); tone(110, 0.9, { type: 'sine', gain: 0.14, slide: 60 }); tone(165, 0.9, { type: 'sine', gain: 0.08, delay: 0.15, slide: 40 }); },
  bell:   () => { tone(1046, 0.7, { type: 'sine', gain: 0.12 }); tone(1568, 0.5, { type: 'sine', gain: 0.05, delay: 0.02 }); },
  death:  () => tone(320, 0.35, { type: 'triangle', gain: 0.12, slide: -220 }),
  turn:   () => { tone(392, 0.12, { type: 'triangle', gain: 0.09 }); tone(587, 0.16, { type: 'triangle', gain: 0.09, delay: 0.1 }); },
  enemyTurn: () => { tone(220, 0.16, { type: 'triangle', gain: 0.09 }); tone(185, 0.2, { type: 'triangle', gain: 0.09, delay: 0.11 }); },
  victory:() => [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, { type: 'triangle', gain: 0.12, delay: i * 0.13 })),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.11, delay: i * 0.16 })),
  draft:  () => { tone(659, 0.16, { type: 'sine', gain: 0.1 }); tone(988, 0.26, { type: 'sine', gain: 0.1, delay: 0.1 }); },
  levelup:() => [784, 988, 1175].forEach((f, i) => tone(f, 0.2, { type: 'sine', gain: 0.1, delay: i * 0.08 })),
};
