import type { EngineEvent } from "@talo/engine";

export interface SoundPreferences {
  muted: boolean;
  volume: number;
}

export const DEFAULT_SOUND_PREFERENCES: SoundPreferences = {
  muted: false,
  volume: 0.7
};

export type SoundCue =
  | "card_play"
  | "card_slam"
  | "card_deal"
  | "card_draw"
  | "card_select"
  | "score_tick"
  | "bomb"
  | "pass_check"
  | "chip"
  | "your_turn"
  | "win"
  | "loss_fold"
  | "timer_tick"
  | "error";

let audioCtx: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function clampVolume(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_SOUND_PREFERENCES.volume;
  return Math.max(0, Math.min(1, value));
}

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!Ctor) return null;

  try {
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    if (audioCtx.state === "suspended") {
      void audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  } catch {
    return null;
  }
}

function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.35);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

function playTone(
  ctx: AudioContext,
  options: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    duration: number;
    gain: number;
    delay?: number;
  }
): void {
  const start = ctx.currentTime + (options.delay ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = options.type ?? "sine";
  osc.frequency.setValueAtTime(options.freq, start);
  if (options.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, options.endFreq),
      start + options.duration
    );
  }

  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(options.gain, start + 0.008);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + options.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + options.duration + 0.02);
}

function playNoiseBurst(
  ctx: AudioContext,
  options: {
    filterType: BiquadFilterType;
    freq: number;
    q?: number;
    duration: number;
    gain: number;
    delay?: number;
  }
): void {
  const start = ctx.currentTime + (options.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType;
  filter.frequency.setValueAtTime(options.freq, start);
  if (options.q !== undefined) {
    filter.Q.setValueAtTime(options.q, start);
  }

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.linearRampToValueAtTime(options.gain, start + 0.006);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + options.duration);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);
  src.start(start);
  src.stop(start + options.duration + 0.02);
}

export function playSoundEffect(cue: SoundCue, prefs: SoundPreferences): void {
  if (prefs.muted) return;
  const vol = clampVolume(prefs.volume);
  if (vol <= 0) return;

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (cue) {
      case "card_play":
        playNoiseBurst(ctx, {
          filterType: "bandpass",
          freq: 1450,
          q: 1.2,
          duration: 0.055,
          gain: 0.22 * vol
        });
        playTone(ctx, {
          freq: 155,
          endFreq: 72,
          type: "triangle",
          duration: 0.075,
          gain: 0.14 * vol
        });
        break;
      case "card_slam":
        playTone(ctx, {
          freq: 135,
          endFreq: 38,
          type: "triangle",
          duration: 0.19,
          gain: 0.36 * vol
        });
        playNoiseBurst(ctx, {
          filterType: "bandpass",
          freq: 820,
          q: 0.9,
          duration: 0.11,
          gain: 0.28 * vol
        });
        playNoiseBurst(ctx, {
          filterType: "highpass",
          freq: 2100,
          duration: 0.04,
          gain: 0.14 * vol
        });
        break;
      case "card_deal":
        playNoiseBurst(ctx, {
          filterType: "bandpass",
          freq: 2400,
          q: 1.9,
          duration: 0.032,
          gain: 0.11 * vol
        });
        break;
      case "score_tick":
        playTone(ctx, {
          freq: 720,
          endFreq: 960,
          type: "sine",
          duration: 0.045,
          gain: 0.065 * vol
        });
        break;
      case "card_draw":
        playNoiseBurst(ctx, {
          filterType: "highpass",
          freq: 2200,
          duration: 0.075,
          gain: 0.14 * vol
        });
        break;
      case "card_select":
        // Crisp filtered-noise paper flick instead of retro sine chirp
        playNoiseBurst(ctx, {
          filterType: "bandpass",
          freq: 1950,
          q: 2.2,
          duration: 0.026,
          gain: 0.11 * vol
        });
        break;
      case "bomb":
        playTone(ctx, {
          freq: 120,
          endFreq: 36,
          type: "triangle",
          duration: 0.28,
          gain: 0.34 * vol
        });
        playNoiseBurst(ctx, {
          filterType: "bandpass",
          freq: 420,
          q: 1.8,
          duration: 0.24,
          gain: 0.22 * vol
        });
        break;
      case "pass_check":
        playTone(ctx, {
          freq: 190,
          endFreq: 130,
          type: "triangle",
          duration: 0.055,
          gain: 0.12 * vol
        });
        playTone(ctx, {
          freq: 165,
          endFreq: 110,
          type: "triangle",
          duration: 0.055,
          gain: 0.1 * vol,
          delay: 0.06
        });
        break;
      case "chip":
        // Warm dual clay poker chip clack
        playNoiseBurst(ctx, {
          filterType: "bandpass",
          freq: 1450,
          q: 3.1,
          duration: 0.028,
          gain: 0.15 * vol
        });
        playTone(ctx, {
          freq: 1120,
          endFreq: 860,
          type: "triangle",
          duration: 0.032,
          gain: 0.08 * vol
        });
        playTone(ctx, {
          freq: 1580,
          endFreq: 1240,
          type: "sine",
          duration: 0.026,
          gain: 0.06 * vol,
          delay: 0.018
        });
        break;
      case "your_turn":
        playTone(ctx, {
          freq: 523.25,
          type: "sine",
          duration: 0.13,
          gain: 0.09 * vol
        });
        playTone(ctx, {
          freq: 659.25,
          type: "sine",
          duration: 0.16,
          gain: 0.095 * vol,
          delay: 0.095
        });
        break;
      case "win":
        // Warm lush major-9th chord swell
        playTone(ctx, { freq: 392.0, type: "sine", duration: 0.42, gain: 0.09 * vol });
        playTone(ctx, { freq: 493.88, type: "sine", duration: 0.44, gain: 0.085 * vol, delay: 0.05 });
        playTone(ctx, { freq: 587.33, type: "sine", duration: 0.46, gain: 0.085 * vol, delay: 0.1 });
        playTone(ctx, { freq: 783.99, type: "sine", duration: 0.52, gain: 0.08 * vol, delay: 0.15 });
        break;
      case "timer_tick":
        playTone(ctx, {
          freq: 880,
          endFreq: 700,
          type: "sine",
          duration: 0.03,
          gain: 0.055 * vol
        });
        break;
      case "loss_fold":
        playTone(ctx, {
          freq: 220,
          endFreq: 152,
          type: "sine",
          duration: 0.16,
          gain: 0.11 * vol
        });
        break;
      case "error":
        playTone(ctx, {
          freq: 138,
          endFreq: 96,
          type: "sawtooth",
          duration: 0.09,
          gain: 0.07 * vol
        });
        break;
    }
  } catch {
    // Never let Web Audio failures interrupt gameplay.
  }
}

export function deriveSoundCuesFromEvents(
  events: readonly EngineEvent[],
  viewerPlayerId: string,
  didBecomeViewerTurn: boolean,
  options?: { viewerSettlementNetDelta?: number | undefined }
): SoundCue[] {
  let primary: SoundCue | null = null;
  let winTriggered = false;

  const setPriority = (cue: SoundCue, high = false) => {
    if (cue === "win") {
      winTriggered = true;
      primary = "win";
      return;
    }
    if (primary === "win") return;
    if (high || primary === null) {
      primary = cue;
    }
  };

  for (const event of events) {
    switch (event.type) {
      case "cards_played":
        if (event.combo && event.combo.overrideTier > 0) {
          setPriority("bomb", true);
        } else if ((event.slamIntensity ?? 0) >= 0.25) {
          setPriority("card_slam", true);
        } else {
          setPriority("card_play");
        }
        break;
      case "deck_cut":
        setPriority("card_draw");
        break;
      case "card_drawn":
      case "blackjack_cards_dealt":
      case "poker_street_dealt":
      case "cards_exchanged":
        setPriority("card_draw");
        break;
      case "player_passed":
        setPriority("pass_check");
        break;
      case "bet_placed":
      case "poker_blinds_posted":
        setPriority("chip");
        break;
      case "blackjack_action_taken":
        if (event.action === "double_down" || event.action === "split") {
          setPriority("chip", true);
        } else if (event.action === "hit") {
          setPriority("card_draw");
        } else {
          setPriority("pass_check");
        }
        break;
      case "poker_action_taken":
        if (event.action === "fold") {
          setPriority("loss_fold");
        } else if (event.action === "check") {
          setPriority("pass_check");
        } else {
          setPriority("chip");
        }
        break;
      case "hand_settled":
        if (options?.viewerSettlementNetDelta !== undefined) {
          if (options.viewerSettlementNetDelta > 0) {
            setPriority("win", true);
          } else if (options.viewerSettlementNetDelta < 0) {
            setPriority("loss_fold", true);
          } else {
            setPriority("chip");
          }
        } else if (viewerPlayerId) {
          if (/bust|lost|no win/i.test(event.headline)) {
            setPriority("loss_fold", true);
          } else {
            setPriority("win", true);
          }
        }
        break;
      case "player_finished_round":
        if (event.playerId === viewerPlayerId && event.placement === 1) {
          setPriority("win", true);
        }
        break;
      default:
        break;
    }
  }

  const cues: SoundCue[] = [];
  if (primary) cues.push(primary);
  if (didBecomeViewerTurn && !winTriggered) {
    cues.push("your_turn");
  }
  return cues.slice(0, 2);
}

export function playEventsAudio(
  events: readonly EngineEvent[],
  viewerPlayerId: string,
  didBecomeViewerTurn: boolean,
  prefs: SoundPreferences,
  options?: { viewerSettlementNetDelta?: number | undefined }
): void {
  if (prefs.muted || prefs.volume <= 0) return;
  const cues = deriveSoundCuesFromEvents(
    events,
    viewerPlayerId,
    didBecomeViewerTurn,
    options
  );
  cues.forEach((cue, idx) => {
    if (idx === 0) {
      playSoundEffect(cue, prefs);
    } else if (typeof window !== "undefined") {
      window.setTimeout(() => playSoundEffect(cue, prefs), 110);
    }
  });
}
