/**
 * PIXEL OLAMI — 8-bit ovoz effektlari. Hech qanday fayl yuklanmaydi:
 * hammasi brauzerning o'zida (Web Audio) sintez qilinadi. Ovoz past va qisqa;
 * o'chirib qo'yish mumkin (holati eslab qolinadi).
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
try {
  muted = typeof window !== "undefined" && localStorage.getItem("pixel-mute") === "1";
} catch {
  /* e'tiborsiz */
}

export function isMuted() {
  return muted;
}
export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem("pixel-mute", m ? "1" : "0");
  } catch {
    /* e'tiborsiz */
  }
}

/** Brauzer ovozni faqat foydalanuvchi bosgandan keyin ruxsat beradi */
export function unlock() {
  if (typeof window === "undefined") return;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") void ctx.resume();
  } catch {
    ctx = null;
  }
}

function ready() {
  return !muted && ctx && master && ctx.state === "running" ? ctx : null;
}

function tone(freq: number, dur: number, type: OscillatorType = "square", vol = 0.06, slideTo?: number, delay = 0) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master!);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol = 0.05, freq = 1200, type: BiquadFilterType = "lowpass", delay = 0) {
  const c = ready();
  if (!c) return;
  const t = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = buf;
  f.type = type;
  f.frequency.value = freq;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master!);
  src.start(t);
}

export const sfx = {
  plant: () => {
    tone(420, 0.07, "square", 0.05);
    tone(640, 0.09, "square", 0.04, undefined, 0.06);
  },
  water: () => {
    noise(0.28, 0.07, 1800);
    tone(900, 0.12, "sine", 0.03, 500, 0.05);
  },
  harvest: () => {
    tone(660, 0.08, "triangle", 0.07);
    tone(880, 0.08, "triangle", 0.07, undefined, 0.07);
    tone(1320, 0.14, "triangle", 0.06, undefined, 0.14);
  },
  coin: () => {
    tone(988, 0.06, "square", 0.04);
    tone(1319, 0.16, "square", 0.04, undefined, 0.06);
  },
  buy: () => {
    tone(784, 0.07, "square", 0.05);
    tone(1046, 0.07, "square", 0.05, undefined, 0.07);
    tone(1568, 0.18, "square", 0.04, undefined, 0.14);
  },
  trip: () => {
    tone(520, 0.3, "sawtooth", 0.05, 90);
    noise(0.18, 0.12, 300, "lowpass", 0.25);
  },
  bonk: () => tone(140, 0.09, "square", 0.05, 90),
  leaves: () => noise(0.16, 0.05, 2500, "highpass"),
  splash: () => {
    noise(0.35, 0.08, 1400);
    tone(300, 0.2, "sine", 0.03, 700);
  },
  portal: () => {
    tone(260, 0.45, "sine", 0.06, 1400);
    tone(390, 0.45, "triangle", 0.03, 2000, 0.05);
  },
  chat: () => tone(1250, 0.04, "square", 0.025),
  error: () => {
    tone(220, 0.1, "square", 0.04);
    tone(165, 0.16, "square", 0.04, undefined, 0.1);
  },
  pop: () => tone(700, 0.06, "sine", 0.05, 1100),
  reward: () => [523, 659, 784, 1046, 1319].forEach((f, i) => tone(f, 0.12, "triangle", 0.06, undefined, i * 0.08)),
};
