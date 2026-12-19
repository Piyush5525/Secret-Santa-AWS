/**
 * Tiny Web Audio sound kit for the delivery film. Everything is synthesised,
 * so there are no audio files to load. Nothing plays until the user unmutes.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function audio() {
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return { ctx, out: master! };
}

function tone(freq: number, start: number, dur: number, gain = 0.3, type: OscillatorType = 'sine') {
  const { ctx, out } = audio();
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(gain, start + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(out);
  o.start(start);
  o.stop(start + dur + 0.05);
}

/** Two-note doorbell: ding (E5) — dong (C5), with soft bell partials. */
export function playDoorbell() {
  const { ctx } = audio();
  const t = ctx.currentTime;
  [
    [659.25, 0],
    [523.25, 0.55],
  ].forEach(([f, d]) => {
    tone(f, t + d, 1.8, 0.32);
    tone(f * 2.76, t + d, 0.9, 0.06);
    tone(f * 5.4, t + d, 0.4, 0.03);
  });
}

/** Rising music-box sparkle for magical moments. */
export function playSparkle() {
  const { ctx } = audio();
  const t = ctx.currentTime;
  [1046.5, 1318.5, 1568, 2093, 2637].forEach((f, i) => tone(f, t + i * 0.07, 0.7, 0.07, 'triangle'));
}

/** A short burst of sleigh bells. */
export function playSleighBells(seconds = 2) {
  const { ctx } = audio();
  const t = ctx.currentTime;
  const hits = Math.floor(seconds * 9);
  for (let i = 0; i < hits; i++) {
    const at = t + i * (1 / 9) + Math.random() * 0.03;
    const f = 2600 + Math.random() * 900;
    tone(f, at, 0.18, 0.035, 'square');
    tone(f * 1.5, at, 0.12, 0.02);
  }
}

/** Soft "ho ho ho" stand-in: three warm low notes. */
export function playHoHo() {
  const { ctx } = audio();
  const t = ctx.currentTime;
  [0, 0.32, 0.64].forEach((d) => tone(147, t + d, 0.28, 0.12, 'triangle'));
}

/** Airy whoosh (filtered noise) for scene transitions and the vanish. */
export function playWhoosh() {
  const { ctx, out } = audio();
  const len = ctx.sampleRate * 1.2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((Math.PI * i) / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(400, ctx.currentTime);
  f.frequency.exponentialRampToValueAtTime(2400, ctx.currentTime + 1.1);
  const g = ctx.createGain();
  g.gain.value = 0.25;
  src.connect(f).connect(g).connect(out);
  src.start();
}

export function unlockAudio() {
  audio();
}
