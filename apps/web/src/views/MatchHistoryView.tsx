import type { MatchResultRecord } from "@talo/protocol";
import {
  Award,
  Clock,
  Coins,
  Crown,
  History,
  LayoutGrid,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Trophy,
  Users,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import {
  computeCareerStats,
  findPlayerPlacement,
  formatMatchDuration,
  formatRelativeTime,
  matchIncludesPlayer
} from "../lib/history-utils.js";
import { getTeamMeta } from "../lib/team-utils.js";
import { useAppStore } from "../store/useAppStore.js";

function placementBadgeStyle(placement: number): string {
  if (placement === 1) {
    return "border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/18 text-[var(--accent-hover)]";
  }
  if (placement === 2) {
    return "border-slate-300/40 bg-slate-300/12 text-slate-200";
  }
  if (placement === 3) {
    return "border-amber-600/45 bg-amber-700/18 text-amber-300";
  }
  return "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]";
}

function MatchScorecardModal({
  record,
  onClose,
  onPlayAgain
}: {
  record: MatchResultRecord | null;
  onClose: () => void;
  onPlayAgain: (presetId: string, presetName: string) => void;
}) {
  useEffect(() => {
    if (!record) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [record, onClose]);

  if (!record) return null;

  const { matchResult } = record;
  const rulesEntries = Object.entries(matchResult.houseRulesApplied);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="scorecard-modal-title"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                Scorecard
              </span>
              <span className="font-mono text-[11px] text-[var(--text-muted)]">
                {matchResult.roundsPlayed}{" "}
                {matchResult.roundsPlayed === 1 ? "round" : "rounds"} ·{" "}
                {formatMatchDuration(
                  matchResult.startedAt,
                  matchResult.finishedAt
                )}
              </span>
            </div>
            <h2
              id="scorecard-modal-title"
              className="mt-1.5 font-['Space_Grotesk'] text-xl font-bold text-[var(--text-primary)]"
            >
              {matchResult.presetName}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Close match scorecard"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {/* Team Standings (when match used teams) */}
          {(matchResult.teamPlacements?.length ?? 0) >= 2 && (
            <div>
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                Team Standings
              </h3>
              <ul className="mt-2.5 space-y-2">
                {matchResult.teamPlacements!.map((team) => {
                  const meta = getTeamMeta(team.teamId);
                  return (
                    <li
                      key={team.teamId}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-xs ${
                        team.placement === 1
                          ? meta?.ringClass ??
                            "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/10"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/55"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${placementBadgeStyle(team.placement)}`}
                        >
                          {team.placement === 1 && <Crown className="h-3 w-3" />}#
                          {team.placement}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${meta?.dotClass ?? "bg-[var(--accent-primary)]"}`}
                        />
                        <span className="font-bold text-[var(--text-primary)]">
                          {team.name}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[var(--text-primary)]">
                        {team.score} pts
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          {/* Placements Table */}
          <div>
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Final Standings
            </h3>
            <div className="mt-2.5 overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3.5 py-2.5">Rank</th>
                    <th className="px-3.5 py-2.5">Player</th>
                    <th className="px-3.5 py-2.5 text-right">Score</th>
                    <th className="px-3.5 py-2.5 text-right">Rounds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]/70">
                  {matchResult.placements.map((p) => (
                    <tr
                      key={p.playerId}
                      className="bg-[var(--bg-canvas)]/35 hover:bg-[var(--bg-elevated)]/40"
                    >
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${placementBadgeStyle(p.placement)}`}
                        >
                          {p.placement === 1 && <Crown className="h-3 w-3" />}#
                          {p.placement}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 font-semibold text-[var(--text-primary)]">
                        {p.displayName}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono font-bold text-[var(--text-primary)]">
                        {p.score}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-mono text-[var(--text-muted)]">
                        {p.roundPlacements.length > 0
                          ? p.roundPlacements.map((r) => `#${r}`).join(", ")
                          : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* House Rules */}
          {rulesEntries.length > 0 && (
            <div>
              <h3 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                <SlidersHorizontal className="h-3 w-3 text-[var(--accent-primary)]" />
                Applied House Rules
              </h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {rulesEntries.map(([key, value]) => (
                  <span
                    key={key}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2.5 py-1 text-[11px] text-[var(--text-muted)]"
                  >
                    <span className="font-medium text-[var(--text-primary)]">
                      {key}
                    </span>
                    :{" "}
                    <span className="font-mono text-[var(--accent-primary)]">
                      {typeof value === "boolean"
                        ? value
                          ? "On"
                          : "Off"
                        : String(value)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3 font-mono text-[10px] text-[var(--text-muted)]">
            <span className="truncate">Match ID: {record.matchId}</span>
            <span>{new Date(matchResult.finishedAt).toLocaleString()}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/45"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onPlayAgain(matchResult.presetId, matchResult.presetName);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>Play Again vs Bots</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
}

export function MatchHistoryView() {
  const session = useAppStore((s) => s.session);
  const presets = useAppStore((s) => s.presets);
  const matchHistory = useAppStore((s) => s.matchHistory);
  const isLoadingHistory = useAppStore((s) => s.isLoadingHistory);
  const refreshMatchHistory = useAppStore((s) => s.refreshMatchHistory);
  const setActiveMainView = useAppStore((s) => s.setActiveMainView);
  const playtestPresetWithBots = useAppStore((s) => s.playtestPresetWithBots);
  const quickSeatCasino = useAppStore((s) => s.quickSeatCasino);

  const [scope, setScope] = useState<"mine" | "all">("mine");
  const [presetFilter, setPresetFilter] = useState<string>("all");
  const [selectedRecord, setSelectedRecord] =
    useState<MatchResultRecord | null>(null);

  useEffect(() => {
    void refreshMatchHistory();
  }, [refreshMatchHistory]);

  const playerIdentity = useMemo(
    () =>
      session
        ? { playerId: session.playerId, displayName: session.displayName }
        : null,
    [session]
  );

  const careerStats = useMemo(
    () => computeCareerStats(matchHistory, playerIdentity),
    [matchHistory, playerIdentity]
  );

  const presetOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of presets) {
      map.set(p.id, p.name);
    }
    for (const r of matchHistory) {
      if (!map.has(r.matchResult.presetId)) {
        map.set(r.matchResult.presetId, r.matchResult.presetName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [presets, matchHistory]);

  const filteredRecords = useMemo(() => {
    return matchHistory.filter((record) => {
      if (scope === "mine" && !matchIncludesPlayer(record, playerIdentity)) {
        return false;
      }
      if (
        presetFilter !== "all" &&
        record.matchResult.presetId !== presetFilter
      ) {
        return false;
      }
      return true;
    });
  }, [matchHistory, scope, presetFilter, playerIdentity]);

  const handlePlayAgain = (presetId: string, presetName: string) => {
    const presetSummary = presets.find((p) => p.id === presetId);
    if (presetSummary?.category === "casino") {
      void quickSeatCasino(presetId, { presetName });
    } else {
      void playtestPresetWithBots(presetId, {
        presetName,
        origin: "studio"
      });
    }
  };

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
            <History className="h-3 w-3" />
            Career Ledger
          </div>
          <h1 className="mt-2 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Match History &amp; Stats
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Completed matches persisted automatically from every table.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshMatchHistory()}
          disabled={isLoadingHistory}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/45 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 text-[var(--accent-primary)] ${
              isLoadingHistory ? "animate-spin" : ""
            }`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* 4-Card KPI Career Summary Strip */}
      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Trophy className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Matches Played</span>
          </div>
          <p className="mt-2 font-['Space_Grotesk'] text-2xl font-bold text-[var(--text-primary)]">
            {careerStats.matchesPlayed}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Crown className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Wins · Win Rate</span>
          </div>
          <p className="mt-2 font-['Space_Grotesk'] text-2xl font-bold text-[var(--text-primary)]">
            {careerStats.wins}{" "}
            <span className="font-mono text-sm font-semibold text-[var(--status-success)]">
              ({careerStats.winRatePct}%)
            </span>
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Award className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Podium Finishes</span>
          </div>
          <p className="mt-2 font-['Space_Grotesk'] text-2xl font-bold text-[var(--text-primary)]">
            {careerStats.podiums}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
            <Coins className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Favorite Game</span>
          </div>
          <p className="mt-2 truncate font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)] sm:text-xl">
            {careerStats.favoritePresetName ?? "—"}
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="inline-flex w-fit items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-1"
          role="group"
          aria-label="History scope"
        >
          <button
            type="button"
            onClick={() => setScope("mine")}
            aria-pressed={scope === "mine"}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              scope === "mine"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            My Matches
          </button>
          <button
            type="button"
            onClick={() => setScope("all")}
            aria-pressed={scope === "all"}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              scope === "all"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            All Tables
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="history-preset-filter"
            className="text-xs text-[var(--text-muted)]"
          >
            Game:
          </label>
          <select
            id="history-preset-filter"
            value={presetFilter}
            onChange={(e) => setPresetFilter(e.target.value)}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="all">All Games</option>
            {presetOptions.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Match List */}
      <div className="mt-5">
        {isLoadingHistory && filteredRecords.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-6 py-12 text-center text-sm text-[var(--text-muted)]">
            Loading match history…
          </div>
        ) : filteredRecords.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-6 py-12 text-center">
            <History className="mx-auto h-7 w-7 text-[var(--accent-primary)]/70" />
            <p className="mt-3 font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
              {scope === "mine"
                ? "No personal matches recorded yet"
                : "No completed matches found"}
            </p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-[var(--text-muted)]">
              Finish a match in Lobbies, Casino, or Game Studio and it will be
              saved here automatically with full standings and house rules.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => setActiveMainView("lobbies")}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Explore Lobbies</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMainView("casino")}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
              >
                <Coins className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Open Casino</span>
              </button>
            </div>
          </div>
        ) : (
          <ul className="space-y-3">
            {filteredRecords.map((record) => {
              const { matchResult } = record;
              const viewerPlacement = findPlayerPlacement(
                record,
                playerIdentity
              );
              const winner = matchResult.placements[0];
              const duration = formatMatchDuration(
                matchResult.startedAt,
                matchResult.finishedAt
              );
              const relTime = formatRelativeTime(matchResult.finishedAt);

              return (
                <li
                  key={record.matchId}
                  className="flex flex-col gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 transition hover:border-[var(--accent-primary)]/40 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {viewerPlacement && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${placementBadgeStyle(viewerPlacement.placement)}`}
                        >
                          {viewerPlacement.placement === 1 && (
                            <Crown className="h-3 w-3" />
                          )}
                          #{viewerPlacement.placement}
                        </span>
                      )}
                      <span className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
                        {matchResult.presetName}
                      </span>
                      {viewerPlacement && (
                        <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                          {viewerPlacement.score} pts
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3 text-[var(--accent-primary)]" />
                        {matchResult.placements.length}{" "}
                        {matchResult.placements.length === 1
                          ? "player"
                          : "players"}
                      </span>
                      <span>
                        {matchResult.roundsPlayed}{" "}
                        {matchResult.roundsPlayed === 1 ? "round" : "rounds"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono text-[11px]">
                        <Clock className="h-3 w-3" />
                        {duration}
                      </span>
                      <span>{relTime}</span>
                      {winner && (
                        <span className="text-[var(--text-primary)]">
                          Winner:{" "}
                          <strong className="text-[var(--accent-hover)]">
                            {winner.displayName}
                          </strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedRecord(record)}
                    className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)]"
                  >
                    Scorecard
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <MatchScorecardModal
        record={selectedRecord}
        onClose={() => setSelectedRecord(null)}
        onPlayAgain={handlePlayAgain}
      />
    </main>
  );
}
