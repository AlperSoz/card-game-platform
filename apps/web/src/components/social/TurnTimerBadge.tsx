import type { TurnDeadline } from "@talo/protocol";
import { Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { playSoundEffect } from "../../lib/sound.js";
import { useAppStore } from "../../store/useAppStore.js";

interface TurnTimerBadgeProps {
  deadline: TurnDeadline | null | undefined;
  variant?: "pill" | "bar" | undefined;
  compact?: boolean | undefined;
}

export function getTimerTone(remainingSeconds: number): "gold" | "amber" | "crimson" {
  if (remainingSeconds < 5) return "crimson";
  if (remainingSeconds < 10) return "amber";
  return "gold";
}

export function TurnTimerBadge({
  deadline,
  variant = "pill",
  compact = false
}: TurnTimerBadgeProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const sound = useAppStore((s) => s.sound);
  const lastTickSecRef = useRef<number | null>(null);

  useEffect(() => {
    if (!deadline) {
      lastTickSecRef.current = null;
      return;
    }
    setNowMs(Date.now());
    const intervalMs = variant === "bar" ? 200 : 1000;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [deadline, variant]);

  const expiresMs = deadline ? Date.parse(deadline.expiresAt) : 0;
  const startedMs = deadline ? Date.parse(deadline.startedAt) : 0;
  const totalMs = Math.max(100, expiresMs - startedMs);
  const remainingMs = Math.max(0, expiresMs - nowMs);
  const remainingSeconds = deadline ? Math.ceil(remainingMs / 1000) : 0;

  useEffect(() => {
    if (
      deadline &&
      variant === "bar" &&
      remainingSeconds > 0 &&
      remainingSeconds <= 5 &&
      lastTickSecRef.current !== remainingSeconds
    ) {
      lastTickSecRef.current = remainingSeconds;
      playSoundEffect("timer_tick", sound);
    }
  }, [deadline, variant, remainingSeconds, sound]);

  if (!deadline) return null;

  const progress = Math.max(0, Math.min(1, remainingMs / totalMs));
  const tone = getTimerTone(remainingSeconds);

  const pillClasses =
    tone === "crimson"
      ? "animate-pulse border-[var(--status-danger)]/60 bg-[var(--status-danger)]/18 text-[var(--status-danger)]"
      : tone === "amber"
        ? "border-amber-400/55 bg-amber-500/15 text-amber-300"
        : "border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14 text-[var(--accent-primary)]";

  const barFillClass =
    tone === "crimson"
      ? "bg-[var(--status-danger)]"
      : tone === "amber"
        ? "bg-amber-400"
        : "bg-[var(--accent-primary)]";

  if (variant === "bar") {
    return (
      <div
        className="flex min-w-[84px] items-center gap-2"
        aria-label={`Turn timer: ${remainingSeconds} seconds remaining`}
        data-timer-tone={tone}
      >
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
          <div
            className={`h-full rounded-full transition-[width] duration-100 ${barFillClass}`}
            style={{ width: `${Math.round(progress * 100)}%` }}
          />
        </div>
        <span
          className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold leading-none ${pillClasses}`}
        >
          <Clock className="h-3 w-3" />
          {remainingSeconds}s
        </span>
      </div>
    );
  }

  return (
    <span
      data-timer-tone={tone}
      aria-label={`Turn timer: ${remainingSeconds} seconds remaining`}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border font-mono font-bold leading-none ${pillClasses} ${
        compact ? "px-1.5 py-0.5 text-[9px]" : "px-2 py-0.5 text-[10px]"
      }`}
    >
      <Clock className={compact ? "h-2.5 w-2.5" : "h-3 w-3"} />
      {remainingSeconds}s
    </span>
  );
}
