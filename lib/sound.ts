/**
 * Subtle UI sounds generated with WebAudio - no audio files.
 *
 * The AudioContext is created lazily inside a play call, which only ever
 * happens from a user gesture (button click), so browsers allow it.
 * Sounds are ON by default at a very low gain; the mute choice persists
 * in localStorage and is shared with the footer SoundToggle.
 */

const STORAGE_KEY = "vibelink-sound-enabled";

let ctx: AudioContext | null = null;
const listeners = new Set<() => void>();

export function isSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Private mode etc. - the toggle still works for this session via listeners.
  }
  listeners.forEach((fn) => fn());
}

export function subscribeSound(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function audioContext(): AudioContext | null {
  if (typeof window === "undefined" || !isSoundEnabled()) return null;
  try {
    if (!ctx) {
      const AC =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

/** Short soft tone with a gentle pitch glide and decay envelope. */
function tone(
  fromHz: number,
  toHz: number,
  duration: number,
  gainPeak: number,
  delay = 0,
) {
  const ac = audioContext();
  if (!ac) return;
  const start = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(fromHz, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(toHz, 1), start + duration);
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(gainPeak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

/** Primary CTA press: a quiet pop. */
export function playPop() {
  tone(540, 330, 0.09, 0.035);
}

/** Send / share actions: filtered noise sweeping upward. */
export function playSwoosh() {
  const ac = audioContext();
  if (!ac) return;
  try {
    const duration = 0.22;
    const buffer = ac.createBuffer(1, ac.sampleRate * duration, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    }
    const source = ac.createBufferSource();
    source.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.4;
    const now = ac.currentTime;
    filter.frequency.setValueAtTime(420, now);
    filter.frequency.exponentialRampToValueAtTime(1800, now + duration);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.028, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter).connect(gain).connect(ac.destination);
    source.start(now);
  } catch {
    // Sound is decorative; never let it break the action.
  }
}

/** Success: two soft rising notes (A5 -> E6), kept very quiet. */
export function playSuccess() {
  tone(880, 880, 0.16, 0.03);
  tone(1318, 1318, 0.24, 0.026, 0.09);
}
