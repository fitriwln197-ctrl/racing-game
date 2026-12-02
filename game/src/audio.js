// Synthesised sound only — no audio files. A sawtooth engine whose pitch
// follows speed, a filtered-noise screech while drifting, and a little
// two-note chime at the finish. Created on the first user gesture, as
// browsers require; every call is guarded so headless runs stay silent.
export function createAudio() {
  return { ctx: null, engine: null, engineGain: null, noise: null, noiseGain: null, muted: false, ready: false };
}

export function ensureAudio(audio) {
  if (audio.ready || audio.muted) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 60;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 900;
    engine.connect(lowpass);
    lowpass.connect(engineGain);
    engineGain.connect(ctx.destination);
    engine.start();

    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1400;
    band.Q.value = 1.2;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0.0;
    noise.connect(band);
    band.connect(noiseGain);
    noiseGain.connect(ctx.destination);
    noise.start();

    audio.ctx = ctx;
    audio.engine = engine;
    audio.engineGain = engineGain;
    audio.noise = noise;
    audio.noiseGain = noiseGain;
    audio.ready = true;
  } catch {
    audio.ready = false;
  }
}

// Called every frame with the player's state; silent when audio is off.
export function updateAudio(audio, speed, drifting, racing) {
  if (!audio.ready || audio.muted) return;
  try {
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    const t = audio.ctx.currentTime;
    const norm = Math.max(0, Math.min(1, speed / 560));
    audio.engine.frequency.setTargetAtTime(55 + norm * 165 + (drifting ? 18 : 0), t, 0.06);
    audio.engineGain.gain.setTargetAtTime(racing ? 0.035 + norm * 0.05 : 0.0, t, 0.08);
    audio.noiseGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0.0, t, 0.05);
  } catch {
    // Audio is decoration; a failure never stops the game.
  }
}

export function playBeep(audio, freq, when, duration) {
  if (!audio.ready || audio.muted) return;
  try {
    const t = audio.ctx.currentTime + when;
    const osc = audio.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(audio.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.05);
  } catch {
    // Ignore.
  }
}

export function toggleMute(audio) {
  audio.muted = !audio.muted;
  if (audio.ready) {
    try {
      audio.engineGain.gain.value = 0;
      audio.noiseGain.gain.value = 0;
    } catch {
      // Ignore.
    }
  }
  return audio.muted;
}
