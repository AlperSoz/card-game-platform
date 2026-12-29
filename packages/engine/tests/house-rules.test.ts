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
import { advanceMurlanPreRound } from "./helpers/murlan-helpers.js";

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

  it("cleans up MURLAN_PRESET house rules defaults and exposes target_points & doubleJokerImmunity", () => {
    const ruleIds = MURLAN_PRESET.houseRules.map((r) => r.id);
    expect(ruleIds).not.toContain("includeJokers");
    expect(ruleIds).not.toContain("forceThreeOfSpadesStart");
    expect(ruleIds).toContain("matchEndMode");
    expect(ruleIds).toContain("targetPoints");
    expect(ruleIds).toContain("doubleJokerImmunity");

    const { definition, applied } = applyHouseRules(MURLAN_PRESET, {});
    expect(applied.matchEndMode).toBe("target_points");
    expect(applied.targetPoints).toBe(21);
    expect(applied.lockoutOnPass).toBe(false);
    expect(applied.doubleJokerImmunity).toBe(true);
    expect(definition.roundRules.sessionEndMode).toBe("target_points");
    expect(definition.roundRules.targetPoints).toBe(21);
    if (definition.playRules.mode === "climb_combo") {
      expect(definition.playRules.passing.lockoutUntilTrickClear).toBe(false);
    }

    const fixed = applyHouseRules(MURLAN_PRESET, {
      matchEndMode: "fixed_rounds",
      rounds: 5
    });
    expect(fixed.definition.roundRules.sessionEndMode).toBe("fixed_rounds");
    expect(fixed.definition.roundRules.totalRounds).toBe(5);
  });

  it("excludes Jokers (52 cards) and allows free open on custom presets using declarative patches", () => {
    const customDef = structuredClone(MURLAN_PRESET);
    customDef.deal.deckCut = { enabled: false, cutter: "seat_zero" };
    customDef.roundRules.handArrange = { enabled: false, durationSeconds: 7 };
    customDef.houseRules.push(
      {
        id: "includeJokers",
        label: "Include Jokers",
        description: "Toggle jokers",
        controlType: "boolean",
        defaultValue: true,
        applyWhen: false,
        patches: [{ op: "exclude_cards_by_tag", tag: "joker" }]
      },
      {
        id: "forceThreeOfSpadesStart",
        label: "Force 3♠",
        description: "Toggle 3♠",
        controlType: "boolean",
        defaultValue: true,
        patches: [
          {
            op: "set",
            path: "turnOrder.firstRoundLeader.mustIncludeCard",
            value: "$value"
          }
        ]
      }
    );

    const noJokers = applyHouseRules(customDef, { includeJokers: false });
    const { state: s52 } = createMatch(noJokers.definition, PLAYERS, {
      matchId: "no-jokers",
      seed: 1
    });
    const total52 = s52.players.reduce((sum, p) => sum + p.hand.length, 0);
    expect(total52).toBe(52);
    expect(
      s52.players.some((p) => p.hand.some((c) => c.tags.includes("joker")))
    ).toBe(false);

    const freeOpen = applyHouseRules(customDef, {
      forceThreeOfSpadesStart: false
    });
    const { state: sOpen } = createMatch(freeOpen.definition, PLAYERS, {
      matchId: "free-open",
      seed: 7
    });
    const leader = sOpen.players[sOpen.currentTurnIndex]!;
    const nonThree = leader.hand.find((c) => c.templateId !== "3_spades")!;
    const res = applyIntent(sOpen, {
      type: "play_cards",
      playerId: leader.playerId,
      cardIds: [nonThree.instanceId]
    });
    expect(res.ok).toBe(true);

    const twoDecks = applyHouseRules(MURLAN_PRESET, { decksCount: 2 });
    const { state: s108Raw } = createMatch(twoDecks.definition, PLAYERS, {
      matchId: "two-decks",
      seed: 2
    });
    const s108 = advanceMurlanPreRound(s108Raw);
    const total108 = s108.players.reduce((sum, p) => sum + p.hand.length, 0);
    expect(total108).toBe(108);
  });

  it("supports soft pass by default in Murlan (lockoutOnPass=false)", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      lockoutOnPass: false
    });
    const { state: rawState } = createMatch(definition, PLAYERS, {
      matchId: "soft-pass",
      seed: 12
    });
    const state = advanceMurlanPreRound(rawState);

    const p0 = state.players[state.currentTurnIndex]!;
    const p1Idx = (state.currentTurnIndex + 1) % 4;
    const p2Idx = (state.currentTurnIndex + 2) % 4;
    const p1 = state.players[p1Idx]!;
    const p2 = state.players[p2Idx]!;

    // Set controlled hands so p0 plays 4, p1 passes, p2 plays 5, p3 plays 7, and p1 can still play!
    const custom = structuredClone(state);
    custom.roundTurnNumber = 1;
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

    const r2 = applyIntent(r1.state, { type: "pass", playerId: p1.playerId });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.players[p1Idx]!.hasPassed).toBe(false);

    const r3 = applyIntent(r2.state, {
      type: "play_cards",
      playerId: p2.playerId,
      cardIds: ["5_clubs#1-1"]
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;

    const r4 = applyIntent(r3.state, {
      type: "play_cards",
      playerId: custom.players[p3Idx]!.playerId,
      cardIds: ["7_diamonds#1-1"]
    });
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;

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
      matchEndMode: "fixed_rounds",
      rounds: 1,
      cardExchangeEnabled: false
    });
    const { state: rawState } = createMatch(definition, PLAYERS.slice(0, 2), {
      matchId: "quick-1r",
      seed: 99,
      houseRulesApplied: applied
    });
    const state = advanceMurlanPreRound(rawState);

    const custom = structuredClone(state);
    custom.roundTurnNumber = 1;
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
      applyHouseRules(MURLAN_PRESET, { targetPoints: 500 })
    ).toThrow();
    expect(() =>
      applyHouseRules(MURLAN_PRESET, { bombsEnabled: "yes" })
    ).toThrow();
  });
});
