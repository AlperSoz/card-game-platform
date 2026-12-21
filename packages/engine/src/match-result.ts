import { z } from "zod";
import { HouseRuleValueSchema } from "./schema.js";
import type { MatchState } from "./types.js";

export const MatchPlacementSchema = z.object({
  playerId: z.string().min(1),
  displayName: z.string().min(1),
  teamId: z.string().min(1).nullable().optional(),
  placement: z.number().int().min(1),
  score: z.number(),
  roundPlacements: z.array(z.number().int().min(1))
});

export type MatchPlacement = z.infer<typeof MatchPlacementSchema>;

export const TeamPlacementSchema = z.object({
  teamId: z.string().min(1),
  name: z.string().min(1),
  placement: z.number().int().min(1),
  score: z.number(),
  playerIds: z.array(z.string().min(1)),
  roundPlacements: z.array(z.number().int().min(1))
});

export type TeamPlacement = z.infer<typeof TeamPlacementSchema>;

export const MatchResultSchema = z.object({
  matchId: z.string().min(1),
  presetId: z.string().min(1),
  presetName: z.string().min(1),
  presetVersion: z.string().min(1),
  houseRulesApplied: z.record(HouseRuleValueSchema),
  startedAt: z.string().min(1),
  finishedAt: z.string().min(1),
  roundsPlayed: z.number().int().min(1),
  placements: MatchPlacementSchema.array().min(1),
  teamPlacements: TeamPlacementSchema.array().optional()
});

export type MatchResult = z.infer<typeof MatchResultSchema>;

export function buildMatchResult(state: MatchState): MatchResult {
  if (state.phase !== "finished" || state.finishedAt === null) {
    throw new Error("Cannot build MatchResult before match has finished");
  }

  const scoringMode = state.definition.roundRules.scoring.mode;
  const sorted = [...state.players].sort((a, b) => {
    if (scoringMode === "hand_penalty_sum") {
      if (a.score !== b.score) {
        return a.score - b.score;
      }
    } else {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
    }

    // For Tournament elimination tie-breaking when stacks tie (e.g. both 0),
    // the player who survived longer places higher.
    if (state.casino && scoringMode === "chip_stack") {
      const seatA = state.casino.seats.find((s) => s.playerId === a.playerId);
      const seatB = state.casino.seats.find((s) => s.playerId === b.playerId);
      const elimA = seatA?.eliminatedAtHand ?? Number.MAX_SAFE_INTEGER;
      const elimB = seatB?.eliminatedAtHand ?? Number.MAX_SAFE_INTEGER;
      if (elimB !== elimA) {
        return elimB - elimA;
      }
    }

    const aWins = a.roundPlacements.filter((p) => p === 1).length;
    const bWins = b.roundPlacements.filter((p) => p === 1).length;
    if (bWins !== aWins) {
      return bWins - aWins;
    }

    const aLast = a.roundPlacements[a.roundPlacements.length - 1] ?? 999;
    const bLast = b.roundPlacements[b.roundPlacements.length - 1] ?? 999;
    if (aLast !== bLast) {
      return aLast - bLast;
    }

    return a.seatIndex - b.seatIndex;
  });

  const placements: MatchPlacement[] = sorted.map((player, index) => ({
    playerId: player.playerId,
    displayName: player.displayName,
    teamId: player.teamId ?? null,
    placement: index + 1,
    score: player.score,
    roundPlacements: [...player.roundPlacements]
  }));

  const rawResult: MatchResult = {
    matchId: state.matchId,
    presetId: state.presetId,
    presetName: state.presetName,
    presetVersion: state.presetVersion,
    houseRulesApplied: { ...state.houseRulesApplied },
    startedAt: state.startedAt,
    finishedAt: state.finishedAt,
    roundsPlayed: state.roundNumber,
    placements
  };

  if (state.teams && state.teams.length >= 2) {
    const sortedTeams = [...state.teams].sort((a, b) => {
      if (scoringMode === "hand_penalty_sum") {
        if (a.score !== b.score) return a.score - b.score;
      } else {
        if (b.score !== a.score) return b.score - a.score;
      }

      const aWins = a.roundPlacements.filter((p) => p === 1).length;
      const bWins = b.roundPlacements.filter((p) => p === 1).length;
      if (bWins !== aWins) return bWins - aWins;

      const aLast = a.roundPlacements[a.roundPlacements.length - 1] ?? 999;
      const bLast = b.roundPlacements[b.roundPlacements.length - 1] ?? 999;
      if (aLast !== bLast) return aLast - bLast;

      const bestIndividual = (playerIds: readonly string[]): number => {
        let best = 999;
        for (const id of playerIds) {
          const p = state.players.find((pl) => pl.playerId === id);
          const last = p?.roundPlacements[p.roundPlacements.length - 1];
          if (last !== undefined && last < best) best = last;
        }
        return best;
      };
      const aBest = bestIndividual(a.playerIds);
      const bBest = bestIndividual(b.playerIds);
      if (aBest !== bBest) return aBest - bBest;

      return a.teamId.localeCompare(b.teamId);
    });

    rawResult.teamPlacements = sortedTeams.map((team, idx) => ({
      teamId: team.teamId,
      name: team.name,
      placement: idx + 1,
      score: team.score,
      playerIds: [...team.playerIds],
      roundPlacements: [...team.roundPlacements]
    }));
  }

  return MatchResultSchema.parse(rawResult);
}
