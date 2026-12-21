import { describe, expect, it } from "vitest";
import {
  BUILTIN_PRESETS,
  COLOR_RUSH_PRESET,
  GameDefinitionSchema,
  MURLAN_PRESET,
  validateGameDefinition
} from "../src/index.js";

describe("GameDefinition schema validation", () => {
  it("validates built-in Murlan and Color Rush presets", () => {
    expect(validateGameDefinition(MURLAN_PRESET).success).toBe(true);
    expect(validateGameDefinition(COLOR_RUSH_PRESET).success).toBe(true);
    expect(Object.keys(BUILTIN_PRESETS)).toEqual([
      "murlan",
      "color_rush",
      "crazy_eights",
      "president",
      "blackjack",
      "texas_holdem"
    ]);

    const totalMurlanCards = MURLAN_PRESET.deck.cards.reduce(
      (sum, card) => sum + card.count,
      0
    );
    expect(totalMurlanCards).toBe(54);
  });

  it("validates a minimal custom game JSON definition", () => {
    const custom = {
      meta: {
        id: "mini_climb",
        name: "Mini Climb",
        description: "Compact climbing preset",
        version: "0.1.0",
        minPlayers: 2,
        maxPlayers: 4
      },
      deck: {
        decksCount: 1,
        cards: [
          {
            id: "1_red",
            name: "Red 1",
            rank: "1",
            rankValue: 1,
            suit: null,
            color: "red",
            count: 4,
            effects: [],
            tags: []
          },
          {
            id: "2_blue",
            name: "Blue 2",
            rank: "2",
            rankValue: 2,
            suit: null,
            color: "blue",
            count: 4,
            effects: [{ type: "clear_pile" }],
            tags: []
          }
        ]
      },
      zones: {
        drawPile: { enabled: false, reshuffleDiscardWhenEmpty: false },
        playPile: { trackHistory: true },
        discardPile: { enabled: true }
      },
      deal: {
        mode: "deal_all_evenly",
        flipInitialPlayCard: false
      },
      turnOrder: {
        initialDirection: 1,
        firstRoundLeader: { mode: "seat_zero" },
        subsequentRoundLeader: "previous_winner"
      },
      playRules: {
        mode: "climb_combo",
        combos: [{ id: "single", kind: "single", overrideTier: 0 }],
        passing: {
          lockoutUntilTrickClear: true,
          clearTrickWhenAllOthersPass: true,
          drawOnPassCount: 0
        }
      },
      roundRules: {
        totalRounds: 1,
        endCondition: "single_winner",
        betweenRoundsExchange: { enabled: false, tiers: [] },
        scoring: { mode: "wins_only" }
      }
    };

    const parsed = GameDefinitionSchema.safeParse(custom);
    expect(parsed.success).toBe(true);
  });

  it("rejects maxPlayers < minPlayers", () => {
    const bad = structuredClone(MURLAN_PRESET);
    bad.meta.minPlayers = 5;
    bad.meta.maxPlayers = 3;

    const result = validateGameDefinition(bad);
    expect(result.success).toBe(false);
  });

  it("rejects fixed_count deal without cardsPerPlayer", () => {
    const bad = structuredClone(COLOR_RUSH_PRESET);
    delete bad.deal.cardsPerPlayer;

    const result = validateGameDefinition(bad);
    expect(result.success).toBe(false);
  });

  it("rejects duplicate card template IDs", () => {
    const bad = structuredClone(MURLAN_PRESET);
    bad.deck.cards[1]!.id = bad.deck.cards[0]!.id;

    const result = validateGameDefinition(bad);
    expect(result.success).toBe(false);
  });
});
