// audio.js — Aurora Skies: all sound is synthesised, no audio files.
// One job: the engine hum, wind rush, ring chime, touchdown thud, crash
// bang and mission fanfare, all from the Web Audio API.

export function createAudio() {
  return {
    ctx: null, master: null, engineOsc: null, engineOsc2: null,
    engineGain: null, windGain: null, muted: false, started: false,
  };
}

export function ensureAudio(A) {
  if (A.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    A.ctx = ctx;
    A.master = ctx.createGain();
    A.master.gain.value = 0.5;
    A.master.connect(ctx.destination);
    // Engine: a sawtooth plus a sub-octave sine, pitched by throttle.
    A.engineOsc = ctx.createOscillator();
    A.engineOsc.type = 'sawtooth';
    A.engineOsc.frequency.value = 70;
    A.engineOsc2 = ctx.createOscillator();
    A.engineOsc2.type = 'sine';
    A.engineOsc2.frequency.value = 35;
    A.engineGain = ctx.createGain();
    A.engineGain.gain.value = 0.0;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    A.engineOsc.connect(lp);
    A.engineOsc2.connect(lp);
    lp.connect(A.engineGain);
    A.engineGain.connect(A.master);
    A.engineOsc.start();
    A.engineOsc2.start();
    // Wind: looped noise through a lowpass, louder with speed.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buf;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 900;
    A.windGain = ctx.createGain();
    A.windGain.gain.value = 0.0;
    noise.connect(windFilter);
    windFilter.connect(A.windGain);
    A.windGain.connect(A.master);
    noise.start();
    A.started = true;
  } catch (_err) {
    // Headless or muted environments: the game plays on silently.
    A.started = false;
  }
}

export function updateAudio(A, G) {
  if (!A.started || A.muted) return;
  try {
    const p = G.plane;
    const t = A.ctx.currentTime;
    const rpm = 55 + p.throttle * 75 + p.speed * 0.12;
    A.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    A.engineOsc2.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    A.engineGain.gain.setTargetAtTime(G.phase === 'flying' ? 0.05 + p.throttle * 0.06 : 0.0, t, 0.1);
    A.windGain.gain.setTargetAtTime(G.phase === 'flying' ? Math.min(0.12, p.speed * 0.0006) : 0.0, t, 0.15);
  } catch (_err) { /* audio is best-effort */ }
}

function tone(A, freq, dur, type, vol, when = 0) {
  if (!A.started || A.muted) return;
  try {
    const ctx = A.ctx;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const t0 = ctx.currentTime + when;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(A.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch (_err) { /* best-effort */ }
}

export function makeSfx(A) {
  return {
    ring() { tone(A, 880, 0.18, 'sine', 0.25); tone(A, 1318, 0.3, 'sine', 0.22, 0.07); },
    land() { tone(A, 140, 0.4, 'sine', 0.4); tone(A, 70, 0.5, 'sine', 0.3, 0.05); },
    crash() {
      if (!A.started || A.muted) return;
      try {
        const ctx = A.ctx;
        const len = ctx.sampleRate * 0.5;
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const g = ctx.createGain();
        g.gain.value = 0.5;
        src.connect(g);
        g.connect(A.master);
        src.start();
      } catch (_err) { /* best-effort */ }
      tone(A, 55, 0.7, 'sine', 0.5);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => tone(A, f, 0.35, 'triangle', 0.22, i * 0.12));
    },
  };
}

export function toggleMute(A) {
  A.muted = !A.muted;
  if (A.master) A.master.gain.value = A.muted ? 0 : 0.5;
  return A.muted;
}
