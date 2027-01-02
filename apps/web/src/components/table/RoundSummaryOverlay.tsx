import type { PlayerViewState } from "@talo/engine";
import { ArrowRight, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { playSoundEffect } from "../../lib/sound.js";
import { getTeamMeta } from "../../lib/team-utils.js";
import { useAppStore } from "../../store/useAppStore.js";

interface RoundSummaryOverlayProps {
  state: PlayerViewState;
  isSubmitting: boolean;
  onContinue: () => void;
}

export function RoundSummaryOverlay({
  state,
  isSubmitting,
  onContinue
}: RoundSummaryOverlayProps) {
  const summary = state.roundSummary;
  const sound = useAppStore((s) => s.sound);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!summary) return;
    setProgress(0);
    const start = performance.now();
    const durationMs = 900;
    let lastTickStep = -1;
    let rafId = 0;

    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(eased);
      const tickStep = Math.floor(eased * 4);
      if (tickStep > lastTickStep && tickStep > 0) {
        lastTickStep = tickStep;
        playSoundEffect("score_tick", sound);
      }
      if (t < 1) {
        rafId = window.requestAnimationFrame(step);
      }
    };

    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [summary?.roundNumber, sound]);

  if (!summary) return null;

  const isTargetPoints = state.sessionEndMode === "target_points";
  const targetPoints = state.targetPoints;
  const viewerReady = summary.readyPlayerIds.includes(state.viewerPlayerId);

  return (
    <motion.div
      data-testid="round-summary-overlay"
      initial={{ opacity: 0, scale: 0.94, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      className="pointer-events-auto mx-auto max-h-[min(100%,calc(100dvh-1.25rem))] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--accent-primary)]/45 bg-[var(--bg-surface)]/96 p-4 shadow-2xl backdrop-blur-md sm:p-5 [@media(max-height:520px)]:p-3"
    >
      <div className="text-center [@media(max-height:520px)]:flex [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center [@media(max-height:520px)]:gap-2.5 [@media(max-height:520px)]:text-left">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] [@media(max-height:520px)]:mx-0 [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7">
          <Trophy className="h-5 w-5 [@media(max-height:520px)]:h-3.5 [@media(max-height:520px)]:w-3.5" />
        </div>
        <div>
          <h2 className="mt-2 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-sm">
            Round {summary.roundNumber} Complete
          </h2>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-[10px]">
            {isTargetPoints
              ? `First to ${targetPoints} points wins`
              : `Round ${summary.roundNumber} of ${state.totalRounds}`}
          </p>
        </div>
      </div>

      {/* Team Summary (2v2 / 3v3) */}
      {summary.teamEntries && summary.teamEntries.length >= 2 && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:grid-cols-2 [@media(max-height:520px)]:gap-1.5">
          {summary.teamEntries.map((team) => {
            const meta = getTeamMeta(team.teamId);
            const shownScore = Math.round(
              team.previousScore + team.roundPoints * progress
            );
            const pct = isTargetPoints
              ? Math.min(100, Math.max(0, (shownScore / targetPoints) * 100))
              : 0;
            return (
              <div
                key={team.teamId}
                className={`rounded-xl border px-3 py-2.5 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1.5 ${
                  team.placement === 1
                    ? meta?.ringClass ?? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/12"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                    <span
                      className={`h-2 w-2 rounded-full ${meta?.dotClass ?? "bg-[var(--accent-primary)]"}`}
                    />
                    {team.name}
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[var(--status-success)]">
                    +{team.roundPoints}
                  </span>
                </div>
                {team.swept && team.sweepBonus > 0 && (
                  <span className="mt-1 inline-block rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--accent-hover)]">
                    Sweep Bonus +{team.sweepBonus}
                  </span>
                )}
                <div className="mt-1.5 flex items-baseline justify-between font-mono text-sm font-bold text-[var(--text-primary)]">
                  <span>{shownScore} pts</span>
                  {isTargetPoints && (
                    <span className="text-[10px] font-normal text-[var(--text-muted)]">
                      / {targetPoints}
                    </span>
                  )}
                </div>
                {isTargetPoints && (
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-75"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Player Placements & Animated Points Count-Up */}
      <ul className="mt-4 space-y-1.5 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:grid [@media(max-height:520px)]:grid-cols-2 [@media(max-height:520px)]:gap-1.5 [@media(max-height:520px)]:space-y-0">
        {summary.entries.map((entry) => {
          const shownScore = Math.round(
            entry.previousScore + entry.roundPoints * progress
          );
          const pct = isTargetPoints
            ? Math.min(100, Math.max(0, (shownScore / targetPoints) * 100))
            : 0;
          const isViewer = entry.playerId === state.viewerPlayerId;
          const roleLabel =
            entry.placement === 1
              ? "King"
              : entry.placement === summary.entries.length
                ? "Beggar"
                : null;
          return (
            <li
              key={entry.playerId}
              className={`rounded-xl border px-3 py-2 [@media(max-height:520px)]:px-2.5 [@media(max-height:520px)]:py-1.5 ${
                entry.placement === 1
                  ? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/10"
                  : isViewer
                    ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)]"
                    : "border-[var(--border-subtle)]/70 bg-[var(--bg-elevated)]/55"
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                      entry.placement === 1
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                    }`}
                  >
                    #{entry.placement}
                  </span>
                  <span className="truncate font-semibold text-[var(--text-primary)]">
                    {entry.displayName}
                  </span>
                  {roleLabel && (
                    <span className="rounded bg-[var(--accent-primary)]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--accent-hover)]">
                      {roleLabel}
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2 font-mono">
                  <span
                    className={`text-[11px] font-bold ${
                      entry.roundPoints > 0
                        ? "text-[var(--status-success)]"
                        : "text-[var(--text-muted)]"
                    }`}
                  >
                    {entry.roundPoints >= 0 ? `+${entry.roundPoints}` : entry.roundPoints}
                  </span>
                  <span className="min-w-[42px] text-right text-sm font-bold text-[var(--text-primary)]">
                    {shownScore}
                  </span>
                </div>
              </div>
              {isTargetPoints && !summary.teamEntries?.length && (
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                  <div
                    className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-75"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex items-center justify-center [@media(max-height:520px)]:mt-2.5">
        <button
          type="button"
          disabled={viewerReady || isSubmitting}
          data-testid="round-summary-continue-btn"
          onClick={onContinue}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-60 [@media(max-height:520px)]:py-1.5"
        >
          <span>{viewerReady ? "Waiting for others…" : "Continue"}</span>
          {!viewerReady && <ArrowRight className="h-3.5 w-3.5" />}
        </button>
      </div>
    </motion.div>
  );
}
