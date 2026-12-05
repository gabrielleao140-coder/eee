// One AudioContext, one sfx bus → master → limiter. Recorded CC0 sounds (Kenney).
import type { GameEvent } from "./sim/types";

const NAMES = [
  "pickup",
  "drop",
  "throw",
  "deliver",
  "expire",
  "wrong",
  "ready",
  "jam",
  "hit",
  "dash",
  "weld",
  "press",
  "trash",
  "door",
  "star",
  "click",
  "order",
  "tick",
] as const;
type SoundName = (typeof NAMES)[number];

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<SoundName, AudioBuffer>();
const lastPlayed = new Map<SoundName, number>();
let muted = false;

export function initAudio() {
  if (typeof window === "undefined") return;
  if (ctx) {
    if (ctx.state === "suspended") void ctx.resume();
    return;
  }
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.ratio.value = 12;
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.8;
  master.connect(limiter).connect(ctx.destination);
  for (const n of NAMES) {
    fetch(`/audio/${n}.ogg`)
      .then((r) => r.arrayBuffer())
      .then((b) => ctx?.decodeAudioData(b))
      .then((buf) => {
        if (buf) buffers.set(n, buf);
      })
      .catch(() => {});
  }
}

export function setMuted(m: boolean) {
  muted = m;
  if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.8, ctx.currentTime, 0.02);
}

export function play(name: SoundName, vol = 1, rate = 1) {
  if (!ctx || !master) return;
  const buf = buffers.get(name);
  if (!buf) return;
  const now = ctx.currentTime;
  if (now - (lastPlayed.get(name) ?? -1) < 0.04) return;
  lastPlayed.set(name, now);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = rate;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(g).connect(master);
  src.start();
}

const jitter = () => 0.92 + Math.random() * 0.16;

export function playEvents(events: GameEvent[]) {
  for (const e of events) {
    switch (e.type) {
      case "pickup":
        play("pickup", 0.7, jitter());
        break;
      case "drop":
      case "place":
        play("drop", 0.6, jitter());
        break;
      case "throw":
        play("throw", 0.6, 1.2);
        break;
      case "dash":
        play("dash", 0.6, jitter());
        break;
      case "ready":
        play("ready", 0.6);
        break;
      case "warn":
        play("tick", 0.8, 1.4);
        break;
      case "jam":
        play("jam", 0.9);
        break;
      case "weld":
        play("weld", 0.3, 0.8 + Math.random() * 0.5);
        break;
      case "press":
        play("press", 0.35, jitter());
        break;
      case "deliver":
        play("deliver", 0.9);
        break;
      case "wrong":
        play("wrong", 0.8);
        break;
      case "reject":
        play("click", 0.35, 0.7);
        break;
      case "expire":
        play("expire", 0.9);
        break;
      case "order":
        play("order", 0.5, e.vip ? 1.3 : 1);
        break;
      case "trash":
        play("trash", 0.7);
        break;
      case "hit":
        play("hit", 0.9);
        break;
      case "door":
        play("door", 0.25, e.open ? 1.1 : 0.8);
        break;
      case "clean":
        play("weld", 0.08, 0.5);
        break;
      case "agv":
        play("press", 0.05, 0.6);
        break;
      case "oil":
        play("drop", 0.6, 0.55);
        break;
      case "tick":
        play("tick", 0.6);
        break;
      case "start":
        play("star", 0.7);
        break;
      case "transport":
        transportSound(e.modal);
        break;
      case "logistics":
        play(e.good ? "deliver" : "wrong", 0.75);
        break;
      case "end":
        play("star", 0.8, 0.8);
        break;
    }
  }
}

function transportSound(modal: "rodoviario" | "ferroviario" | "aeroviario" | "maritimo") {
  if (!ctx || !master) return;
  const now = ctx.currentTime;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = modal === "aeroviario" ? "sawtooth" : "sine";
  oscillator.frequency.setValueAtTime(
    modal === "ferroviario" ? 660 : modal === "aeroviario" ? 90 : 220,
    now,
  );
  oscillator.frequency.exponentialRampToValueAtTime(
    modal === "aeroviario" ? 360 : modal === "ferroviario" ? 440 : 165,
    now + 0.6,
  );
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(0.12, now + 0.05);
  gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
  oscillator.connect(gain).connect(master);
  oscillator.start(now);
  oscillator.stop(now + 0.85);
}
