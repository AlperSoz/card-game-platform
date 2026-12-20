import type { MatchPlacement } from "@talo/engine";
import type { MatchResultRecord } from "@talo/protocol";

export interface PlayerIdentity {
  playerId: string;
  displayName: string;
}

export interface CareerStats {
  matchesPlayed: number;
  wins: number;
  winRatePct: number;
  podiums: number;
  favoritePresetName: string | null;
}

export function findPlayerPlacement(
  record: MatchResultRecord,
  player: PlayerIdentity | null
): MatchPlacement | null {
  if (!player) return null;
  return (
    record.matchResult.placements.find(
      (p) => p.playerId === player.playerId
    ) ?? null
  );
}

export function matchIncludesPlayer(
  record: MatchResultRecord,
  player: PlayerIdentity | null
): boolean {
  return findPlayerPlacement(record, player) !== null;
}

export function computeCareerStats(
  records: readonly MatchResultRecord[],
  player: PlayerIdentity | null
): CareerStats {
  let matchesPlayed = 0;
  let wins = 0;
  let podiums = 0;
  const presetCounts = new Map<string, { name: string; count: number }>();

  for (const record of records) {
    const placement = findPlayerPlacement(record, player);
    if (!placement) continue;

    matchesPlayed += 1;
    const teamId = placement.teamId ?? null;
    const teamEntry =
      teamId && record.matchResult.teamPlacements
        ? record.matchResult.teamPlacements.find((t) => t.teamId === teamId)
        : undefined;
    if (teamEntry ? teamEntry.placement === 1 : placement.placement === 1) {
      wins += 1;
    }
    if (placement.placement <= 3) podiums += 1;

    const prev = presetCounts.get(record.matchResult.presetId);
    if (prev) {
      prev.count += 1;
    } else {
      presetCounts.set(record.matchResult.presetId, {
        name: record.matchResult.presetName,
        count: 1
      });
    }
  }

  let favoritePresetName: string | null = null;
  let maxCount = 0;
  for (const entry of presetCounts.values()) {
    if (entry.count > maxCount) {
      maxCount = entry.count;
      favoritePresetName = entry.name;
    }
  }

  return {
    matchesPlayed,
    wins,
    winRatePct: matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : 0,
    podiums,
    favoritePresetName
  };
}

export function formatMatchDuration(
  startedAt: string,
  finishedAt: string
): string {
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(finishedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    return "—";
  }
  const totalSec = Math.max(1, Math.round((endMs - startMs) / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins < 60) {
    return secs === 0 ? `${mins}m` : `${mins}m ${secs}s`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${String(remMins).padStart(2, "0")}m`;
}

export function formatRelativeTime(iso: string, nowMs = Date.now()): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return iso;
  const diffSec = Math.max(0, Math.floor((nowMs - ms) / 1000));
  if (diffSec < 45) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric"
  });
}
