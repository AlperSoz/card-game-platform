import type { MatchResult } from "@talo/engine";
import type { AvatarConfig } from "@talo/protocol";
import { Play, RotateCcw, Sparkles, Trophy, Users } from "lucide-react";
import { motion } from "motion/react";
import { useRef } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { getTeamMeta } from "../../lib/team-utils.js";
import { AvatarPortrait } from "../avatar/AvatarPortrait.js";
import { formatChips } from "../casino/ChipBadge.js";

interface MatchResultsOverlayProps {
  matchResult: MatchResult;
  viewerPlayerId: string;
  isCasino?: boolean | undefined;
  scoringMode?:
    | "placement_points"
    | "hand_penalty_sum"
    | "wins_only"
    | "chip_stack"
    | "net_profit"
    | undefined;
  sessionWins?: Record<string, number> | undefined;
  rematchReadyPlayerIds?: string[] | undefined;
  isGuest?: boolean | undefined;
  playerUsernames?: Record<string, string | null> | undefined;
  playerAvatars?: Record<string, AvatarConfig> | undefined;
  onClickProfile?: ((username: string) => void) | undefined;
  onToggleRematchReady?: (() => void) | undefined;
  onOpenUpgradeModal?: (() => void) | undefined;
  onPlayAgain?: (() => void) | undefined;
  onReturnToLobby: () => void;
  onReturnToBuilder?: (() => void) | undefined;
}

export function MatchResultsOverlay({
  matchResult,
  viewerPlayerId,
  isCasino = false,
  scoringMode,
  sessionWins = {},
  rematchReadyPlayerIds = [],
  isGuest = false,
  playerUsernames = {},
  playerAvatars = {},
  onClickProfile,
  onToggleRematchReady,
  onOpenUpgradeModal,
  onPlayAgain,
  onReturnToLobby,
  onReturnToBuilder
}: MatchResultsOverlayProps) {
  const viewerRematchReady = rematchReadyPlayerIds.includes(viewerPlayerId);
  const sessionWinEntries = Object.entries(sessionWins)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const isNetProfit = scoringMode === "net_profit";
  const formatCasinoScore = (score: number): string => {
    if (!isNetProfit) return formatChips(score);
    if (score > 0) return `+${formatChips(score)}`;
    return formatChips(score);
  };
  const winner = matchResult.placements[0];
  const teamPlacements = matchResult.teamPlacements ?? [];
  const winningTeam = teamPlacements[0] ?? null;
  const isSolo = matchResult.placements.length === 1;

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, true, onReturnToLobby);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 backdrop-blur-md sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onReturnToLobby();
      }}
    >
      <motion.div
        ref={dialogRef}
        data-testid="match-results-overlay"
        initial={{ opacity: 0, scale: 0.94, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="max-h-[calc(100dvh-1.25rem)] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-5 shadow-2xl sm:p-7 [@media(max-height:520px)]:p-3.5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="match-results-title"
      >
        <div className="text-center [@media(max-height:520px)]:flex [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center [@media(max-height:520px)]:gap-3 [@media(max-height:520px)]:text-left">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] [@media(max-height:520px)]:mx-0 [@media(max-height:520px)]:h-8 [@media(max-height:520px)]:w-8">
            <Trophy className="h-6 w-6 [@media(max-height:520px)]:h-4 [@media(max-height:520px)]:w-4" />
          </div>

          <div>
            <h2
              id="match-results-title"
              className="mt-3 font-['Space_Grotesk'] text-2xl font-bold text-[var(--text-primary)] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-base"
            >
              {winningTeam
                ? `${winningTeam.name} Wins!`
                : isSolo && winner
                  ? isNetProfit
                    ? `Session Complete · ${formatCasinoScore(winner.score)}`
                    : `Session Complete · ${formatChips(winner.score)} chips`
                  : winner
                    ? `${winner.displayName} Wins!`
                    : "Match Complete"}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-[11px]">
              {matchResult.presetName} ·{" "}
              {matchResult.houseRulesApplied.matchEndMode === "target_points" &&
              matchResult.houseRulesApplied.targetPoints !== undefined
                ? `First to ${String(matchResult.houseRulesApplied.targetPoints)} pts · `
                : ""}
              {matchResult.roundsPlayed} {isCasino ? "hand" : "round"}
              {matchResult.roundsPlayed === 1 ? "" : "s"} played
            </p>
          </div>
        </div>

        {teamPlacements.length >= 2 && (
          <div className="mt-5 space-y-2">
            <h3 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              <Users className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Team Standings</span>
            </h3>
            <ul className="space-y-2">
              {teamPlacements.map((team) => {
                const meta = getTeamMeta(team.teamId);
                const memberNames = team.playerIds
                  .map(
                    (id) =>
                      matchResult.placements.find((p) => p.playerId === id)
                        ?.displayName ?? "Player"
                  )
                  .join(" & ");
                return (
                  <li
                    key={team.teamId}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 ${
                      team.placement === 1
                        ? meta?.ringClass ??
                          "border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/12"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60"
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold ${
                          team.placement === 1
                            ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                            : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                        }`}
                      >
                        #{team.placement}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${meta?.dotClass ?? "bg-[var(--accent-primary)]"}`}
                          />
                          <span className="truncate text-sm font-bold text-[var(--text-primary)]">
                            {team.name}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">
                          {memberNames}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="font-mono text-base font-bold text-[var(--text-primary)]">
                        {team.score}
                      </span>
                      <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                        team pts
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        <ul className="mt-5 space-y-2.5 [@media(max-height:520px)]:mt-2.5 [@media(max-height:520px)]:space-y-1.5">
          {matchResult.placements.map((entry) => {
            const isViewer = entry.playerId === viewerPlayerId;
            const isFirst = entry.placement === 1;
            const entryTeamMeta = getTeamMeta(entry.teamId);
            return (
              <li
                key={entry.playerId}
                className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 [@media(max-height:520px)]:px-3 [@media(max-height:520px)]:py-2 ${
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
                  <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                    <AvatarPortrait
                      avatar={playerAvatars[entry.playerId] ?? null}
                      variant="compact"
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {playerUsernames[entry.playerId] && onClickProfile ? (
                        <button
                          type="button"
                          onClick={() => onClickProfile(playerUsernames[entry.playerId]!)}
                          className="truncate text-left text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] hover:underline"
                        >
                          {entry.displayName}
                        </button>
                      ) : (
                        <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                          {entry.displayName}
                        </span>
                      )}
                      {entryTeamMeta && (
                        <span
                          className={`rounded-full border px-1.5 py-0.5 text-[9px] font-semibold ${entryTeamMeta.badgeClass}`}
                        >
                          {entryTeamMeta.shortLabel}
                        </span>
                      )}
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
                  <span
                    className={`font-mono text-base font-bold ${
                      isNetProfit
                        ? entry.score > 0
                          ? "text-[var(--status-success)]"
                          : entry.score < 0
                            ? "text-[var(--status-danger)]"
                            : "text-[var(--text-primary)]"
                        : "text-[var(--text-primary)]"
                    }`}
                  >
                    {isCasino ? formatCasinoScore(entry.score) : entry.score}
                  </span>
                  <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    {isNetProfit ? "net chips" : isCasino ? "chips" : "pts"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>

        {sessionWinEntries.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-3 py-2 text-[11px]">
            <span className="font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              Tonight&apos;s Wins:
            </span>
            {sessionWinEntries.slice(0, 4).map(([pid, count]) => {
              const name =
                matchResult.placements.find((p) => p.playerId === pid)
                  ?.displayName ?? "Player";
              return (
                <span
                  key={pid}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-primary)]"
                >
                  {name} {count}W
                </span>
              );
            })}
          </div>
        )}

        {isGuest && onOpenUpgradeModal && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-3.5 py-2.5 text-xs">
            <span className="text-[var(--text-primary)]">
              Save your wins &amp; unlock free salon themes.
            </span>
            <button
              type="button"
              onClick={onOpenUpgradeModal}
              className="shrink-0 rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-[11px] font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              Create Account
            </button>
          </div>
        )}

        <div className="mt-5 flex flex-col gap-2.5 [@media(max-height:520px)]:mt-3 [@media(max-height:520px)]:flex-row [@media(max-height:520px)]:flex-wrap [@media(max-height:520px)]:gap-2">
          {onPlayAgain && (
            <button
              type="button"
              onClick={onPlayAgain}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] [@media(max-height:520px)]:flex-1 [@media(max-height:520px)]:py-2"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>
                Play Again
                {rematchReadyPlayerIds.length > 0
                  ? ` (${rematchReadyPlayerIds.length} ready)`
                  : ""}
              </span>
            </button>
          )}

          {!onPlayAgain && onToggleRematchReady && (
            <button
              type="button"
              onClick={onToggleRematchReady}
              className={`flex w-full items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-bold transition [@media(max-height:520px)]:flex-1 [@media(max-height:520px)]:py-2 ${
                viewerRematchReady
                  ? "border-[var(--status-success)]/50 bg-[var(--status-success)]/15 text-[var(--status-success)]"
                  : "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)]"
              }`}
            >
              <span>
                {viewerRematchReady
                  ? `Ready for Rematch ✓ (${rematchReadyPlayerIds.length})`
                  : "Ready for Rematch"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onReturnToLobby}
            className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition [@media(max-height:520px)]:flex-1 [@media(max-height:520px)]:py-2 ${
              onPlayAgain
                ? "border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
                : "bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            }`}
          >
            <RotateCcw className="h-4 w-4" />
            <span>Return to Room Lobby</span>
          </button>

          {onReturnToBuilder && (
            <button
              type="button"
              onClick={onReturnToBuilder}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 [@media(max-height:520px)]:flex-1 [@media(max-height:520px)]:py-2"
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
