// audio.js — every sound is synthesised with WebAudio: sword swipes, bowstrings,
// ember crackle, healing chimes, phase banners and a low war-drum under it all.
// No audio files, no network. Starts on the first user gesture (browser rule).

let ctx = null;
let muted = false;
let drumTimer = null;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  if (ctx) startDrum();
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

function noise(dur, { gain = 0.1, freq = 1200, delay = 0, q = 0.8 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
  const g = ctx.createGain(); g.gain.value = gain;
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start(t0);
}

// A slow heartbeat drum while a battle runs — quiet enough to think over.
function startDrum() {
  if (drumTimer) return;
  const beat = () => { tone(58, 0.28, { type: 'sine', gain: 0.05, slide: -18 }); };
  beat();
  drumTimer = setInterval(beat, 2400);
}

export const sfx = {
  select: () => tone(660, 0.07, { type: 'triangle', gain: 0.05 }),
  move: () => { noise(0.09, { gain: 0.04, freq: 500 }); tone(220, 0.08, { type: 'triangle', gain: 0.03 }); },
  sword: () => { noise(0.16, { gain: 0.14, freq: 2600, q: 2 }); tone(180, 0.14, { type: 'square', gain: 0.05, slide: -90 }); },
  bow: () => { noise(0.2, { gain: 0.09, freq: 3400, q: 3 }); tone(880, 0.16, { type: 'sine', gain: 0.04, slide: -420 }); },
  magic: () => { tone(392, 0.3, { type: 'sawtooth', gain: 0.05, slide: 392 }); noise(0.32, { gain: 0.08, freq: 900 }); },
  heal: () => [523, 659, 784].forEach((f, i) => tone(f, 0.28, { type: 'sine', gain: 0.07, delay: i * 0.09 })),
  hurt: () => tone(140, 0.18, { type: 'square', gain: 0.07, slide: -60 }),
  miss: () => noise(0.14, { gain: 0.05, freq: 1800, q: 2 }),
  death: () => { tone(220, 0.5, { type: 'triangle', gain: 0.1, slide: -160 }); noise(0.4, { gain: 0.06, freq: 400 }); },
  shield: () => { tone(330, 0.2, { type: 'triangle', gain: 0.08 }); tone(495, 0.26, { type: 'triangle', gain: 0.06, delay: 0.08 }); },
  teleport: () => tone(1180, 0.24, { type: 'sine', gain: 0.06, slide: -760 }),
  phase: () => [262, 392].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.07, delay: i * 0.12 })),
  enemyPhase: () => [196, 147].forEach((f, i) => tone(f, 0.26, { type: 'triangle', gain: 0.07, delay: i * 0.13 })),
  victory: () => [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.42, { type: 'triangle', gain: 0.09, delay: i * 0.14 })),
  defeat: () => [330, 262, 196, 131].forEach((f, i) => tone(f, 0.5, { type: 'triangle', gain: 0.09, delay: i * 0.2 })),
  denied: () => tone(160, 0.12, { type: 'square', gain: 0.05 }),
};
