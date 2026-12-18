import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  canBeatCombo,
  createMatch,
  evaluateCombo,
  MURLAN_PRESET,
  type CardInstance,
  type ClimbComboPlayRules,
  type PlayerInput
} from "../src/index.js";

const PLAYERS: PlayerInput[] = [
  { playerId: "p1", displayName: "One" },
  { playerId: "p2", displayName: "Two" },
  { playerId: "p3", displayName: "Three" },
  { playerId: "p4", displayName: "Four" }
];

function makeCard(rank: string, rankValue: number, suit: string): CardInstance {
  return {
    instanceId: `${rank}_${suit}#1-1`,
    templateId: `${rank}_${suit}`,
    name: `${rank} of ${suit}`,
    rank,
    rankValue,
    suit,
    color: suit === "hearts" || suit === "diamonds" ? "red" : "black",
    effects: [],
    tags: ["standard"]
  };
}

describe("Declarative Murlan house rules", () => {
  it("disables bombs when bombsEnabled=false", () => {
    const { definition, applied } = applyHouseRules(MURLAN_PRESET, {
      bombsEnabled: false
    });
    expect(applied.bombsEnabled).toBe(false);

    const playRules = definition.playRules as ClimbComboPlayRules;
    const singleTwo = evaluateCombo([makeCard("2", 15, "spades")], playRules)!;
    const fourThrees = evaluateCombo(
      [
        makeCard("3", 3, "spades"),
        makeCard("3", 3, "hearts"),
        makeCard("3", 3, "diamonds"),
        makeCard("3", 3, "clubs")
      ],
      playRules
    )!;

    expect(fourThrees.overrideTier).toBe(0);
    expect(canBeatCombo(fourThrees, singleTwo, playRules)).toBe(false);
  });

  it("supports 3-card straights when minStraightLength=3", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      minStraightLength: 3
    });
    const playRules = definition.playRules as ClimbComboPlayRules;
    const threeCardStraight = evaluateCombo(
      [
        makeCard("3", 3, "spades"),
        makeCard("4", 4, "hearts"),
        makeCard("5", 5, "clubs")
      ],
      playRules
    );
    expect(threeCardStraight?.kind).toBe("straight");
    expect(threeCardStraight?.length).toBe(3);
  });

  it("excludes Jokers (52 cards) and doubles deck (108 cards)", () => {
    const noJokers = applyHouseRules(MURLAN_PRESET, {
      includeJokers: false
    });
    const { state: s52 } = createMatch(noJokers.definition, PLAYERS, {
      matchId: "no-jokers",
      seed: 1
    });
    const total52 = s52.players.reduce((sum, p) => sum + p.hand.length, 0);
    expect(total52).toBe(52);
    expect(
      s52.players.some((p) => p.hand.some((c) => c.tags.includes("joker")))
    ).toBe(false);

    const twoDecks = applyHouseRules(MURLAN_PRESET, {
      decksCount: 2
    });
    const { state: s108 } = createMatch(twoDecks.definition, PLAYERS, {
      matchId: "two-decks",
      seed: 2
    });
    const total108 = s108.players.reduce((sum, p) => sum + p.hand.length, 0);
    expect(total108).toBe(108);
  });

  it("allows free opening play when forceThreeOfSpadesStart=false", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      forceThreeOfSpadesStart: false
    });
    const { state } = createMatch(definition, PLAYERS, {
      matchId: "free-open",
      seed: 7
    });

    const leader = state.players[state.currentTurnIndex]!;
    const nonThree = leader.hand.find((c) => c.templateId !== "3_spades")!;
    const res = applyIntent(state, {
      type: "play_cards",
      playerId: leader.playerId,
      cardIds: [nonThree.instanceId]
    });
    expect(res.ok).toBe(true);
  });

  it("supports soft pass when lockoutOnPass=false", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      lockoutOnPass: false,
      forceThreeOfSpadesStart: false
    });
    const { state } = createMatch(definition, PLAYERS, {
      matchId: "soft-pass",
      seed: 12
    });

    const p0 = state.players[state.currentTurnIndex]!;
    const p1Idx = (state.currentTurnIndex + 1) % 4;
    const p2Idx = (state.currentTurnIndex + 2) % 4;
    const p1 = state.players[p1Idx]!;
    const p2 = state.players[p2Idx]!;

    // Set controlled hands so p0 plays 4, p1 passes, p2 plays 5, p3 passes, and p0/p1 can still bid!
    const custom = structuredClone(state);
    custom.players[state.currentTurnIndex]!.hand = [makeCard("4", 4, "spades")];
    custom.players[p1Idx]!.hand = [
      makeCard("6", 6, "hearts"),
      makeCard("8", 8, "hearts")
    ];
    custom.players[p2Idx]!.hand = [
      makeCard("5", 5, "clubs"),
      makeCard("9", 9, "clubs")
    ];
    const p3Idx = (state.currentTurnIndex + 3) % 4;
    custom.players[p3Idx]!.hand = [makeCard("7", 7, "diamonds")];

    const r1 = applyIntent(custom, {
      type: "play_cards",
      playerId: p0.playerId,
      cardIds: ["4_spades#1-1"]
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    // p1 passes softly
    const r2 = applyIntent(r1.state, {
      type: "pass",
      playerId: p1.playerId
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.players[p1Idx]!.hasPassed).toBe(false);

    // p2 plays 5 -> resets passed list so p1 is eligible when turn wraps around
    const r3 = applyIntent(r2.state, {
      type: "play_cards",
      playerId: p2.playerId,
      cardIds: ["5_clubs#1-1"]
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;

    // p3 plays 7
    const r4 = applyIntent(r3.state, {
      type: "play_cards",
      playerId: custom.players[p3Idx]!.playerId,
      cardIds: ["7_diamonds#1-1"]
    });
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;

    // p0 already finished, so turn goes directly to p1 who previously passed!
    expect(r4.state.players[r4.state.currentTurnIndex]!.playerId).toBe(
      p1.playerId
    );
    const r5 = applyIntent(r4.state, {
      type: "play_cards",
      playerId: p1.playerId,
      cardIds: ["8_hearts#1-1"]
    });
    expect(r5.ok).toBe(true);
  });

  it("supports 1-round quick match with cardExchangeEnabled=false", () => {
    const { definition, applied } = applyHouseRules(MURLAN_PRESET, {
      rounds: 1,
      cardExchangeEnabled: false,
      forceThreeOfSpadesStart: false
    });
    const { state } = createMatch(definition, PLAYERS.slice(0, 2), {
      matchId: "quick-1r",
      seed: 99,
      houseRulesApplied: applied
    });

    const custom = structuredClone(state);
    custom.players[0]!.hand = [makeCard("3", 3, "spades")];
    custom.players[1]!.hand = [makeCard("4", 4, "hearts")];
    custom.currentTurnIndex = 0;

    const res = applyIntent(custom, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["3_spades#1-1"]
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.phase).toBe("finished");
    expect(res.matchResult?.roundsPlayed).toBe(1);
    expect(res.matchResult?.houseRulesApplied.rounds).toBe(1);
  });

  it("rejects unknown house rule keys and out-of-range values", () => {
    expect(() =>
      applyHouseRules(MURLAN_PRESET, { nonexistentRule: true })
    ).toThrow();
    expect(() =>
      applyHouseRules(MURLAN_PRESET, { rounds: 99 })
    ).toThrow();
    expect(() =>
      applyHouseRules(MURLAN_PRESET, { bombsEnabled: "yes" })
    ).toThrow();
  });
});
