import type { MatchResult } from "@talo/engine";
import { RotateCcw, Sparkles, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { useEffect } from "react";
import { formatChips } from "../casino/ChipBadge.js";

interface MatchResultsOverlayProps {
  matchResult: MatchResult;
  viewerPlayerId: string;
  isCasino?: boolean | undefined;
  onReturnToLobby: () => void;
  onReturnToBuilder?: (() => void) | undefined;
}

export function MatchResultsOverlay({
  matchResult,
  viewerPlayerId,
  isCasino = false,
  onReturnToLobby,
  onReturnToBuilder
}: MatchResultsOverlayProps) {
  const winner = matchResult.placements[0];
  const isSolo = matchResult.placements.length === 1;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onReturnToLobby();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onReturnToLobby]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget) onReturnToLobby();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-6 shadow-2xl sm:p-7"
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-results-title"
      >
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
            <Trophy className="h-6 w-6" />
          </div>

          <h2
            id="match-results-title"
            className="mt-3 font-['Space_Grotesk'] text-2xl font-bold text-[var(--text-primary)]"
          >
            {isSolo && winner
              ? `Session Complete · ${formatChips(winner.score)} chips`
              : winner
                ? `${winner.displayName} Wins!`
                : "Match Complete"}
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            {matchResult.presetName} · {matchResult.roundsPlayed}{" "}
            {isCasino ? "hand" : "round"}
            {matchResult.roundsPlayed === 1 ? "" : "s"} played
          </p>
        </div>

        <ul className="mt-6 space-y-2.5">
          {matchResult.placements.map((entry) => {
            const isViewer = entry.playerId === viewerPlayerId;
            const isFirst = entry.placement === 1;
            return (
              <li
                key={entry.playerId}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                  isFirst
                    ? "border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/12"
                    : isViewer
                      ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                      : "border-[var(--border-subtle)]/70 bg-[var(--bg-elevated)]/55"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold ${
                      isFirst
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                    }`}
                  >
                    #{entry.placement}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                        {entry.displayName}
                      </span>
                      {isViewer && (
                        <span className="text-[11px] text-[var(--accent-primary)]">
                          (You)
                        </span>
                      )}
                    </div>
                    {!isCasino && (
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {entry.roundPlacements.map((rp, rIdx) => (
                          <span
                            key={rIdx}
                            className="rounded bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                          >
                            R{rIdx + 1}: #{rp}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <span className="font-mono text-base font-bold text-[var(--text-primary)]">
                    {isCasino ? formatChips(entry.score) : entry.score}
                  </span>
                  <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    {isCasino ? "chips" : "pts"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onReturnToLobby}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Return to Room Lobby</span>
          </button>

          {onReturnToBuilder && (
            <button
              type="button"
              onClick={onReturnToBuilder}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20"
            >
              <Sparkles className="h-4 w-4" />
              <span>Return to Builder</span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}
