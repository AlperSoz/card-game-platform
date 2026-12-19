import type { QuickReactionId } from "@talo/protocol";
import { useEffect, useRef, useState } from "react";

export interface QuickReactionDefinition {
  id: QuickReactionId;
  label: string;
  shortLabel: string;
  emoji?: string;
}

export const QUICK_REACTIONS: readonly QuickReactionDefinition[] = [
  { id: "gg", label: "Good game", shortLabel: "GG" },
  { id: "nice", label: "Nice play", shortLabel: "Nice!" },
  { id: "bomb", label: "Bomb", shortLabel: "💣", emoji: "💣" },
  { id: "fire", label: "Fire", shortLabel: "🔥", emoji: "🔥" },
  { id: "clap", label: "Applause", shortLabel: "👏", emoji: "👏" },
  { id: "sweat", label: "Close call", shortLabel: "😅", emoji: "😅" }
] as const;

export function getQuickReactionLabel(reactionId: QuickReactionId): string {
  return (
    QUICK_REACTIONS.find((item) => item.id === reactionId)?.shortLabel ??
    reactionId.toUpperCase()
  );
}

interface QuickReactionsBarProps {
  onSend: (reactionId: QuickReactionId) => Promise<boolean> | boolean;
  compact?: boolean | undefined;
}

export function QuickReactionsBar({
  onSend,
  compact = false
}: QuickReactionsBarProps) {
  const [onCooldown, setOnCooldown] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleClick = async (reactionId: QuickReactionId) => {
    if (onCooldown) return;
    setOnCooldown(true);
    timerRef.current = window.setTimeout(() => {
      setOnCooldown(false);
      timerRef.current = null;
    }, 1250);
    await onSend(reactionId);
  };

  return (
    <div
      className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/85 p-1"
      role="group"
      aria-label="Quick reactions"
    >
      {QUICK_REACTIONS.map((item) => (
        <button
          key={item.id}
          type="button"
          disabled={onCooldown}
          title={item.label}
          aria-label={`Send reaction: ${item.label}`}
          onClick={() => void handleClick(item.id)}
          className={`rounded-lg font-semibold transition hover:bg-[var(--accent-primary)]/18 hover:text-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 ${
            compact
              ? "px-1.5 py-0.5 text-[11px] text-[var(--text-primary)]"
              : "px-2 py-1 text-xs text-[var(--text-primary)]"
          }`}
        >
          {item.shortLabel}
        </button>
      ))}
    </div>
  );
}
