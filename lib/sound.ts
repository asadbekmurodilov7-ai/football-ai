"use client";

// Web Audio bilan yengil ovoz effektlari — hech qanday fayl kerak emas.
// Brauzerlar avtoplay'ni bloklaydi, shu sabab birinchi bosishda unlock() chaqiriladi.

let ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

// Foydalanuvchi bosganda audio kontekstini "uyg'otish" (start/join tugmasida).
export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === "suspended") c.resume().catch(() => {});
}

function tone(
  c: AudioContext,
  freq: number,
  start: number,
  dur: number,
  type: OscillatorType = "sine",
  gain = 0.18
) {
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, c.currentTime + start);
  g.gain.setValueAtTime(0.0001, c.currentTime + start);
  g.gain.exponentialRampToValueAtTime(gain, c.currentTime + start + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur);
  osc.connect(g).connect(c.destination);
  osc.start(c.currentTime + start);
  osc.stop(c.currentTime + start + dur + 0.02);
}

// Gol! — ko'tariluvchi quvnoq jingle + past "hurra" gudogi.
export function playGoal() {
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
  notes.forEach((f, i) => tone(c, f, i * 0.11, 0.28, "triangle", 0.2));
  // Pastki "olqish" tovushi
  tone(c, 196, 0.0, 0.5, "sawtooth", 0.06);
}

// Hushtak — o'yin boshi/oxiri.
export function playWhistle() {
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  tone(c, 2100, 0, 0.16, "square", 0.08);
  tone(c, 2100, 0.2, 0.16, "square", 0.08);
  tone(c, 2100, 0.4, 0.32, "square", 0.09);
}

// Sanoq "bip"i — har soniyada (3, 2, 1) qisqa past ton, "go" bo'lsa balandroq.
export function playCountdownTick(go = false) {
  const c = getCtx();
  if (!c) return;
  if (c.state === "suspended") c.resume().catch(() => {});
  if (go) {
    tone(c, 880, 0, 0.35, "triangle", 0.16); // BOSHLADIK! — baland, uzunroq
  } else {
    tone(c, 440, 0, 0.14, "square", 0.13); // 3 / 2 / 1 — qisqa "bip"
  }
}
