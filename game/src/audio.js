// audio.js — all sound is synthesized in WebAudio: no audio files, no
// network. Engine hum follows speed, drifting adds filtered noise, the
// countdown beeps, boost whooshes, and a soft two-note jingle plays at the
// finish. Mute toggles everything; the context is created on the first
// user gesture, so staged screenshots stay silent.

export function makeAudio() {
  return {
    ctx: null,
    muted: false,
    engine: null, // { osc1, osc2, gain }
    noise: null, // { source, gain, filter } shared drift/boost noise
    started: false,
  };
}

function ensureContext(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
    // Engine: two detuned saws through a low-pass, gain by throttle.
    const osc1 = audio.ctx.createOscillator();
    const osc2 = audio.ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc2.type = 'square';
    osc2.detune.value = 8;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = audio.ctx.createGain();
    gain.gain.value = 0;
    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(audio.ctx.destination);
    osc1.start();
    osc2.start();
    audio.engine = { osc1, osc2, gain, filter };
    // Shared noise buffer for drift + boost whoosh.
    const len = audio.ctx.sampleRate;
    const buf = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const source = audio.ctx.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    const noiseFilter = audio.ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 1200;
    noiseFilter.Q.value = 0.8;
    const noiseGain = audio.ctx.createGain();
    noiseGain.gain.value = 0;
    source.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(audio.ctx.destination);
    source.start();
    audio.noise = { source, gain: noiseGain, filter: noiseFilter };
    audio.started = true;
  } catch {
    audio.ctx = null;
  }
  return audio.ctx;
}

// Call on every user gesture (key, click) so the context may start.
export function unlockAudio(audio) {
  const ctx = ensureContext(audio);
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

export function setMuted(audio, muted) {
  audio.muted = muted;
  if (audio.ctx) {
    audio.ctx.suspend().catch(() => {});
    if (!muted) audio.ctx.resume().catch(() => {});
  }
}

// Per-frame engine + noise mix, from the player car's state.
export function updateAudio(audio, player, state) {
  if (!audio.ctx || audio.muted || state !== 'racing') {
    if (audio.engine) audio.engine.gain.gain.value = 0;
    if (audio.noise) audio.noise.gain.gain.value = 0;
    return;
  }
  const speed = Math.abs(player.speed);
  const rev = 55 + (speed / 360) * 165;
  audio.engine.osc1.frequency.value = rev;
  audio.engine.osc2.frequency.value = rev * 0.5;
  audio.engine.filter.frequency.value = 500 + speed * 2.4;
  audio.engine.gain.gain.value = 0.028 + (player.throttle > 0 ? 0.02 : 0);
  const driftLevel = player.drifting ? 0.05 : 0;
  const boostLevel = player.boosting ? 0.06 : 0;
  audio.noise.filter.frequency.value = player.drifting ? 900 : 2400;
  audio.noise.gain.gain.value = Math.max(driftLevel, boostLevel);
}

function beep(audio, freq, dur, when = 0) {
  if (!audio.ctx || audio.muted) return;
  const t = audio.ctx.currentTime + when;
  const osc = audio.ctx.createOscillator();
  const gain = audio.ctx.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(gain);
  gain.connect(audio.ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

export function beepCountdown(audio, light) {
  ensureContext(audio);
  beep(audio, light === 3 ? 1320 : 880, 0.16);
}

export function beepGo(audio) {
  ensureContext(audio);
  beep(audio, 1320, 0.4);
  beep(audio, 1760, 0.3, 0.08);
}

export function beepFinish(audio) {
  ensureContext(audio);
  beep(audio, 660, 0.18, 0);
  beep(audio, 880, 0.18, 0.18);
  beep(audio, 1320, 0.4, 0.36);
}
