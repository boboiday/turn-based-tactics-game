// Tiny WebAudio synth: every sound is generated, nothing is loaded.
// Audio only starts after the first user interaction (browser policy).

let ctx = null;
let muted = false;

export function ensureAudio() {
  if (!ctx && typeof window !== "undefined") {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) ctx = new AC();
  }
  if (ctx && ctx.state === "suspended") ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  return muted;
}
export function isMuted() { return muted; }

function tone(freq, dur, type = "sine", gain = 0.12, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noiseBurst(dur, gain = 0.1, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const amp = ctx.createGain();
  amp.gain.value = gain;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 900;
  src.connect(filter).connect(amp).connect(ctx.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, "triangle", 0.06); },
  move() { tone(220, 0.09, "sine", 0.05, 180); },
  swing() { noiseBurst(0.12, 0.08); tone(340, 0.1, "sawtooth", 0.03, 140); },
  hit() { noiseBurst(0.16, 0.16); tone(140, 0.16, "square", 0.08, 70); },
  crit() { noiseBurst(0.25, 0.2); tone(880, 0.22, "sawtooth", 0.08, 220); tone(1320, 0.18, "triangle", 0.07, null, 0.05); },
  miss() { tone(520, 0.16, "sine", 0.06, 900); },
  heal() { tone(523, 0.18, "sine", 0.07); tone(784, 0.24, "sine", 0.07, null, 0.1); },
  fire() { noiseBurst(0.4, 0.18); tone(180, 0.4, "sawtooth", 0.05, 60); },
  guard() { tone(392, 0.14, "triangle", 0.09); tone(587, 0.18, "triangle", 0.07, null, 0.07); },
  turn() { tone(440, 0.1, "triangle", 0.06); tone(660, 0.12, "triangle", 0.06, null, 0.08); },
  victory() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, "triangle", 0.1, null, i * 0.14)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.36, "triangle", 0.09, null, i * 0.16)); },
};
