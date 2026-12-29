import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  chooseBotIntent,
  COLOR_RUSH_PRESET,
  createMatch,
  DEFAULT_TEAM_RULES,
  MURLAN_PRESET,
  validateIntent,
  type BotDifficulty,
  type GameDefinition,
  type MatchResult
} from "../src/index.js";

function simulateFullBotMatch(
  definition: GameDefinition,
  playerCount: number,
  seed: number,
  difficulty: BotDifficulty = "standard"
): { turns: number; matchResult: MatchResult } {
  const players = Array.from({ length: playerCount }, (_, idx) => ({
    playerId: `bot_${idx + 1}`,
    displayName: `Bot ${idx + 1}`
  }));

  let { state } = createMatch(definition, players, {
    matchId: `bot_sim_${seed}`,
    seed
  });
  let turns = 0;
  let matchResult: MatchResult | undefined;

  while (state.phase !== "finished" && turns < 2500) {
    let actingBotId: string | null = null;
    if (state.phase === "deck_cut" && state.deckCut) {
      actingBotId = state.deckCut.cutterPlayerId;
    } else if (state.phase === "hand_arrange" && state.handArrange) {
      actingBotId =
        state.players.find(
          (p) => !state.handArrange!.readyPlayerIds.includes(p.playerId)
        )?.playerId ?? null;
    } else if (state.phase === "round_summary" && state.roundSummary) {
      actingBotId =
        state.players.find(
          (p) => !state.roundSummary!.readyPlayerIds.includes(p.playerId)
        )?.playerId ?? null;
    } else if (state.phase === "playing") {
      actingBotId = state.players[state.currentTurnIndex]?.playerId ?? null;
    } else if (state.phase === "card_exchange") {
      for (const ex of state.pendingExchanges) {
        if (ex.step === "low_gives_highest") {
          actingBotId = ex.lowPlayerId;
          break;
        }
        if (ex.step === "high_returns_any") {
          actingBotId = ex.highPlayerId;
          break;
        }
      }
    }

    expect(actingBotId).not.toBeNull();
    const intent = chooseBotIntent(state, actingBotId!, { difficulty });
    expect(intent).not.toBeNull();
    expect(validateIntent(state, intent!).valid).toBe(true);

    const applied = applyIntent(state, intent!);
    expect(applied.ok).toBe(true);
    if (!applied.ok) {
      throw new Error(`Bot intent rejected: ${applied.code} ${applied.message}`);
    }

    state = applied.state;
    if (applied.matchResult) {
      matchResult = applied.matchResult;
    }
    turns += 1;
  }

  expect(state.phase).toBe("finished");
  expect(matchResult).toBeDefined();
  return { turns, matchResult: matchResult! };
}

describe("chooseBotIntent (100% data-driven AI bot engine)", () => {
  it("plays a complete 3-player, 3-round Murlan match including card exchange", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      matchEndMode: "fixed_rounds",
      rounds: 3
    });
    const result = simulateFullBotMatch(definition, 3, 42, "standard");

    expect(result.matchResult.roundsPlayed).toBe(3);
    expect(result.matchResult.placements).toHaveLength(3);
    expect(result.turns).toBeGreaterThan(10);
  });

  it("plays a complete 3-player Color Rush match with draw, wild color declarations, and action cards", () => {
    const result = simulateFullBotMatch(COLOR_RUSH_PRESET, 3, 1337, "standard");

    expect(result.matchResult.roundsPlayed).toBe(1);
    expect(result.matchResult.placements).toHaveLength(3);
  });

  it("plays a custom suit-based match_top game with choose_suit(suit) and clear_pile effects", () => {
    const customSuitGame: GameDefinition = {
      meta: {
        id: "starlight_custom",
        name: "Starlight Custom",
        description: "Custom suit match_top game with clear_pile & choose_suit",
        version: "1.0.0",
        category: "classic",
        minPlayers: 2,
        maxPlayers: 4
      },
      deck: {
        decksCount: 1,
        cards: [
          ...(["stars", "crowns", "moons"] as const).flatMap((suit) =>
            [1, 2, 3, 4, 5].map((n) => ({
              id: `${suit}_${n}`,
              name: `${n} of ${suit}`,
              rank: String(n),
              rankValue: n,
              suit,
              color: null,
              count: 2,
              effects: n === 5 ? [{ type: "clear_pile" as const }] : [],
              tags: ["custom"]
            }))
          ),
          {
            id: "wild_star",
            name: "Celestial Wild",
            rank: "WILD",
            rankValue: 20,
            suit: null,
            color: null,
            count: 3,
            effects: [
              { type: "wild" as const },
              { type: "choose_suit" as const, target: "suit" as const }
            ],
            tags: ["wild"]
          }
        ]
      },
      zones: {
        drawPile: { enabled: true, reshuffleDiscardWhenEmpty: true },
        playPile: { trackHistory: true },
        discardPile: { enabled: true },
        communityBoard: { enabled: false, maxCards: 0 },
        dealerHand: { enabled: false }
      },
      deal: {
        mode: "fixed_count",
        cardsPerPlayer: 5,
        flipInitialPlayCard: true
      },
      turnOrder: {
        initialDirection: 1,
        firstRoundLeader: { mode: "seat_zero" },
        subsequentRoundLeader: "previous_winner"
      },
      playRules: {
        mode: "match_top",
        matchBy: ["suit", "rank"],
        allowMultiSameRank: false,
        drawWhenUnableCount: 1,
        allowPlayDrawnCard: true,
        passAfterDraw: true,
        mustDeclareOnWild: "suit"
      },
      roundRules: {
        totalRounds: 1,
        sessionEndMode: "fixed_rounds",
        endCondition: "single_winner",
        betweenRoundsExchange: { enabled: false, tiers: [] },
        scoring: { mode: "placement_points" }
      },
      houseRules: [],
      teamRules: { ...DEFAULT_TEAM_RULES }
    };

    const result = simulateFullBotMatch(customSuitGame, 2, 99, "casual");
    expect(result.matchResult.presetId).toBe("starlight_custom");
    expect(result.matchResult.placements).toHaveLength(2);
  });

  it("returns null when it is not the bot's turn or match is finished", () => {
    const { state } = createMatch(
      COLOR_RUSH_PRESET,
      [
        { playerId: "human", displayName: "Human" },
        { playerId: "bot_1", displayName: "Bot Nova" }
      ],
      { matchId: "bot_turn_check", seed: 7 }
    );

    // Seat zero leads in Color Rush, so bot_1 should return null
    expect(chooseBotIntent(state, "bot_1")).toBeNull();
    expect(chooseBotIntent(state, "nonexistent")).toBeNull();
  });
});
