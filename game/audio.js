// audio.js — every sound in Sunpatch Garden, synthesized with the Web
// Audio API. No audio files, no network, no Math.random: the noise buffer
// is filled from a seeded stream, and music steps come from a fixed
// pattern, so the same garden always sounds the same.

import { mulberry32 } from './rng.js';

let ctx = null;
let masterGain = null;
let musicGain = null;
let sfxGain = null;
let noiseBuffer = null;
let muted = false;
let musicTimer = null;
let musicStep = 0;
let musicNextTime = 0;
let musicBar = 0;

try {
  muted = window.localStorage.getItem('sunpatch-muted') === '1';
} catch (_) {
  muted = false;
}

// The context only ever starts on a user gesture.
export function unlockAudio() {
  const c = ensureAudio();
  if (c && c.state === 'suspended') c.resume();
}

function ensureAudio() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch (_) {
    return null;
  }
  masterGain = ctx.createGain();
  masterGain.gain.value = muted ? 0 : 0.9;
  masterGain.connect(ctx.destination);
  musicGain = ctx.createGain();
  musicGain.gain.value = 0.3;
  musicGain.connect(masterGain);
  sfxGain = ctx.createGain();
  sfxGain.gain.value = 0.9;
  sfxGain.connect(masterGain);
  // Two seconds of white noise, seeded so it is identical every run.
  const len = ctx.sampleRate * 2;
  noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  const rnd = mulberry32(0x51ab);
  for (let i = 0; i < len; i++) data[i] = rnd() * 2 - 1;
  return ctx;
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  try {
    window.localStorage.setItem('sunpatch-muted', muted ? '1' : '0');
  } catch (_) {
    // Storage may be unavailable on a hosted page; mute still works.
  }
  if (ctx && masterGain) {
    masterGain.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.02);
  }
  return muted;
}

// One tone: oscillator through a quick-attack, decaying gain envelope.
function tone({ type = 'sine', freq = 440, freqEnd = null, at = 0, dur = 0.15, vol = 0.4, bus = null }) {
  const c = ensureAudio();
  if (!c || !sfxGain) return;
  const t0 = c.currentTime + at;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(1, freq), t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.004);
  g.gain.setTargetAtTime(0.0001, t0 + 0.004, dur / 4);
  osc.connect(g);
  g.connect(bus || sfxGain);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

// One filtered noise burst: the body of splashes, rustles and pops.
function noise({ at = 0, dur = 0.2, vol = 0.4, filter = 'lowpass', freq = 1200, freqEnd = null, q = 1, bus = null }) {
  const c = ensureAudio();
  if (!c || !noiseBuffer || !sfxGain) return;
  const t0 = c.currentTime + at;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer;
  src.loop = true;
  const f = c.createBiquadFilter();
  f.type = filter;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t0);
  if (freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(10, freqEnd), t0 + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.003);
  g.gain.setTargetAtTime(0.0001, t0 + 0.003, dur / 4);
  src.connect(f);
  f.connect(g);
  g.connect(bus || sfxGain);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

// A cooldown so a burst of identical events plays one sound, not a stack.
const lastPlayed = {};
function playOnce(key, fn, ms = 40) {
  const now = (typeof performance !== 'undefined') ? performance.now() : 0;
  if (lastPlayed[key] && now - lastPlayed[key] < ms) return;
  lastPlayed[key] = now;
  fn();
}

export const SFX = {
  // Seed tucked into soil: soft tick + low thud.
  plant() {
    playOnce('plant', () => {
      noise({ dur: 0.008, vol: 0.3, filter: 'bandpass', freq: 3000, q: 3 });
      tone({ type: 'sine', freq: 180, freqEnd: 90, dur: 0.1, vol: 0.35 });
    });
  },
  // Watering: a falling splash of bandpassed noise.
  water() {
    playOnce('water', () => {
      noise({ dur: 0.28, vol: 0.35, filter: 'bandpass', freq: 1800, freqEnd: 500, q: 1.5 });
      noise({ at: 0.05, dur: 0.2, vol: 0.2, filter: 'highpass', freq: 4000 });
    });
  },
  // Harvest: a bright two-note pop, rising with the combo.
  harvest(combo = 0) {
    const r = 2 ** (Math.min(combo, 12) / 12);
    tone({ type: 'square', freq: 988 * r, dur: 0.07, vol: 0.2 });
    tone({ type: 'square', freq: 1319 * r, at: 0.07, dur: 0.22, vol: 0.2 });
  },
  // Weed pulled: a short dry rustle.
  weed() {
    noise({ dur: 0.14, vol: 0.35, filter: 'bandpass', freq: 900, freqEnd: 300, q: 2 });
  },
  // Button click: contact tick + blip.
  click() {
    noise({ dur: 0.008, vol: 0.3, filter: 'bandpass', freq: 3500, q: 3 });
    tone({ type: 'sine', freq: 1700, freqEnd: 900, dur: 0.05, vol: 0.22 });
  },
  // Day ends: a soft chime, one note per ripe crop waiting.
  dayEnd() {
    [523, 659, 784].forEach((f, i) => tone({ type: 'triangle', freq: f, at: i * 0.09, dur: 0.25, vol: 0.22 }));
  },
  // Season turns: a warm four-note turn.
  season() {
    [392, 494, 587, 784].forEach((f, i) => tone({ type: 'sine', freq: f, at: i * 0.1, dur: 0.3, vol: 0.22 }));
  },
  // Goal reached: the win fanfare.
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'square', freq: f, at: i * 0.11, dur: 0.22, vol: 0.22 }));
    tone({ type: 'sine', freq: 2093, at: 0.44, dur: 0.5, vol: 0.1 });
  },
  // A seed bought: a single coin tick.
  coin() {
    tone({ type: 'square', freq: 1319, dur: 0.06, vol: 0.18 });
    tone({ type: 'square', freq: 1760, at: 0.06, dur: 0.14, vol: 0.18 });
  },
};

// ---- Music: a small step sequencer, C major pentatonic, 100 BPM. ----
// One bar of 16 steps; every fourth bar the lead lifts two semitones.
const BPM = 100;
const SPB = 60 / BPM / 4;
const TRACK = {
  lead: [72, null, 76, null, 79, null, 76, null, 81, null, 79, 76, 74, 76, null, null],
  bass: [48, null, null, 48, null, null, 53, null, 45, null, null, 45, null, null, 50, null],
  hat: [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
};
const midiToHz = (m) => 440 * 2 ** ((m - 69) / 12);

function scheduleStep(step, when) {
  const c = ctx;
  if (!c) return;
  const at = when - c.currentTime;
  if (at < -0.05) return;
  const lift = musicBar % 4 === 3 ? 2 : 0;
  const lead = TRACK.lead[step];
  if (lead != null) {
    tone({ type: 'square', freq: midiToHz(lead + lift), at, dur: SPB * 0.9, vol: 0.1, bus: musicGain });
  }
  const bass = TRACK.bass[step];
  if (bass != null) {
    tone({ type: 'triangle', freq: midiToHz(bass), at, dur: SPB * 1.8, vol: 0.18, bus: musicGain });
  }
  if (TRACK.hat[step]) {
    noise({ at, dur: 0.03, vol: 0.04, filter: 'highpass', freq: 6000, bus: musicGain });
  }
}

function musicTick() {
  const c = ctx;
  if (!c) return;
  while (musicNextTime < c.currentTime + 0.1) {
    scheduleStep(musicStep, musicNextTime);
    musicNextTime += SPB;
    musicStep = (musicStep + 1) % 16;
    if (musicStep === 0) musicBar++;
  }
}

export function startMusic() {
  const c = ensureAudio();
  if (!c) return;
  if (musicTimer) return;
  musicStep = 0;
  musicBar = 0;
  musicNextTime = c.currentTime + 0.05;
  musicTimer = setInterval(musicTick, 25);
}

export function stopMusic() {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = null;
  }
}
