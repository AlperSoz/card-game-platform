import { Volume2, VolumeX } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { playSoundEffect } from "../../lib/sound.js";
import { useAppStore } from "../../store/useAppStore.js";

interface SoundControlProps {
  compact?: boolean | undefined;
}

export function SoundControl({ compact = false }: SoundControlProps) {
  const sound = useAppStore((s) => s.sound);
  const toggleSoundMuted = useAppStore((s) => s.toggleSoundMuted);
  const setSoundVolume = useAppStore((s) => s.setSoundVolume);

  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const effectiveMuted = sound.muted || sound.volume <= 0;
  const Icon = effectiveMuted ? VolumeX : Volume2;

  if (compact) {
    return (
      <button
        type="button"
        onClick={toggleSoundMuted}
        aria-label={effectiveMuted ? "Unmute sound" : "Mute sound"}
        aria-pressed={effectiveMuted}
        title={effectiveMuted ? "Unmute sound (M)" : "Mute sound (M)"}
        className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-xs text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
      >
        <Icon
          className={`h-3.5 w-3.5 ${
            effectiveMuted
              ? "text-[var(--text-muted)]"
              : "text-[var(--accent-primary)]"
          }`}
        />
      </button>
    );
  }

  return (
    <div ref={wrapperRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Sound settings"
        aria-expanded={open}
        title="Sound settings"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
      >
        <Icon
          className={`h-3.5 w-3.5 ${
            effectiveMuted
              ? "text-[var(--text-muted)]"
              : "text-[var(--accent-primary)]"
          }`}
        />
      </button>

      {open && (
        <div
          className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-2xl"
          role="dialog"
          aria-label="Audio Controls"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              Table Audio
            </span>
            <button
              type="button"
              onClick={toggleSoundMuted}
              className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                sound.muted
                  ? "border-[var(--status-danger)]/45 bg-[var(--status-danger)]/12 text-[var(--status-danger)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
              }`}
            >
              {sound.muted ? "Muted" : "On"}
            </button>
          </div>

          <div className="mt-3">
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <label htmlFor="talo-volume-slider">Volume</label>
              <span className="font-mono text-[var(--text-primary)]">
                {Math.round(sound.volume * 100)}%
              </span>
            </div>
            <input
              id="talo-volume-slider"
              type="range"
              min={0}
              max={100}
              step={5}
              value={Math.round(sound.volume * 100)}
              onChange={(e) => setSoundVolume(Number(e.target.value) / 100)}
              className="mt-1.5 w-full accent-[var(--accent-primary)]"
            />
          </div>

          <button
            type="button"
            disabled={effectiveMuted}
            onClick={() => playSoundEffect("chip", sound)}
            className="mt-3 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Test Sound
          </button>
        </div>
      )}
    </div>
  );
}
