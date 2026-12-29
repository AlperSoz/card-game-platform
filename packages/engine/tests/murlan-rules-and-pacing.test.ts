import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  chooseBotIntent,
  createMatch,
  filterStateForPlayer,
  getEligibleHighReturnCards,
  MURLAN_PRESET,
  validateIntent,
  type CardInstance,
  type PlayerInput
} from "../src/index.js";
import {
  advanceMurlanHandArrange,
  advanceMurlanPreRound,
  advanceMurlanRoundSummary
} from "./helpers/murlan-helpers.js";

const FOUR_PLAYERS: PlayerInput[] = [
  { playerId: "p1", displayName: "Alper" },
  { playerId: "p2", displayName: "Besa" },
  { playerId: "p3", displayName: "Dritan" },
  { playerId: "p4", displayName: "Elona" }
];

function makeCard(
  id: string,
  rank: string,
  rankValue: number,
  suit: string | null = "spades",
  tags: string[] = suit ? ["standard"] : ["joker"]
): CardInstance {
  return {
    instanceId: id,
    templateId: rank === "BJ" ? "joker_black" : rank === "RJ" ? "joker_red" : `${rank}_${suit}`,
    name: rank === "BJ" ? "Black Joker" : rank === "RJ" ? "Red Joker" : `${rank} of ${suit}`,
    rank,
    rankValue,
    suit,
    color: suit === "hearts" || suit === "diamonds" || rank === "RJ" ? "red" : "black",
    effects: [],
    tags
  };
}

describe("Track 1 & 2 — Murlan rules, exchanges, immunity, target points & pacing", () => {
  it("enforces Beggar RJ (17) > BJ (16) > 2 (15) > A (14) priority", () => {
    const { state: raw } = createMatch(MURLAN_PRESET, FOUR_PLAYERS.slice(0, 2), {
      matchId: "beggar-prio",
      seed: 10
    });
    const state = advanceMurlanPreRound(raw);
    state.phase = "card_exchange";
    state.pendingExchanges = [
      {
        id: "ex-1",
        highPlayerId: "p1",
        lowPlayerId: "p2",
        count: 1,
        highGivesMaxRankValue: 10,
        step: "low_gives_highest",
        transferredToHigh: [],
        returnedToLow: []
      }
    ];
    state.players[1]!.hand = [
      makeCard("a", "A", 14, "spades"),
      makeCard("two", "2", 15, "hearts"),
      makeCard("bj", "BJ", 16, null),
      makeCard("rj", "RJ", 17, null)
    ];

    expect(
      validateIntent(state, { type: "exchange_cards", playerId: "p2", cardIds: ["bj"] }).valid
    ).toBe(false);
    expect(
      validateIntent(state, { type: "exchange_cards", playerId: "p2", cardIds: ["two"] }).valid
    ).toBe(false);
    expect(
      validateIntent(state, { type: "exchange_cards", playerId: "p2", cardIds: ["rj"] }).valid
    ).toBe(true);
  });

  it("restricts King return to 3–10 only and safely falls back to lowest card if King holds none <= 10", () => {
    const { state: raw } = createMatch(MURLAN_PRESET, FOUR_PLAYERS.slice(0, 2), {
      matchId: "king-return",
      seed: 11
    });
    const state = advanceMurlanPreRound(raw);
    state.phase = "card_exchange";
    state.pendingExchanges = [
      {
        id: "ex-r2-0",
        highPlayerId: "p1",
        lowPlayerId: "p2",
        count: 1,
        highGivesMaxRankValue: 10,
        step: "high_returns_any",
        transferredToHigh: [makeCard("rj", "RJ", 17, null)],
        returnedToLow: []
      }
    ];
    state.players[0]!.hand = [
      makeCard("c3", "3", 3, "clubs"),
      makeCard("c10", "10", 10, "diamonds"),
      makeCard("cj", "J", 11, "spades"),
      makeCard("ca", "A", 14, "hearts")
    ];

    // J and A must be rejected
    const badJ = applyIntent(state, {
      type: "exchange_cards",
      playerId: "p1",
      cardIds: ["cj"]
    });
    expect(badJ.ok).toBe(false);
    if (!badJ.ok) expect(badJ.code).toBe("EXCHANGE_CARD_TOO_HIGH");

    // 10 is eligible and succeeds, emitting public cards_exchanged with card details
    const ok10 = applyIntent(state, {
      type: "exchange_cards",
      playerId: "p1",
      cardIds: ["c10"]
    });
    expect(ok10.ok).toBe(true);
    if (!ok10.ok) return;
    const ev = ok10.events.find((e) => e.type === "cards_exchanged");
    expect(ev?.type).toBe("cards_exchanged");
    if (ev?.type === "cards_exchanged") {
      expect(ev.cards?.[0]?.instanceId).toBe("c10");
    }
    expect(ok10.state.lastExchangeReveals).toHaveLength(1);
    expect(ok10.state.lastExchangeReveals![0]!.returnedToLow[0]!.instanceId).toBe("c10");

    // Deadlock-free fallback: King holds ONLY J, Q, K
    const fallbackState = structuredClone(state);
    fallbackState.players[0]!.hand = [
      makeCard("cj", "J", 11, "spades"),
      makeCard("cq", "Q", 12, "hearts"),
      makeCard("ck", "K", 13, "clubs")
    ];
    const eligible = getEligibleHighReturnCards(fallbackState.players[0]!.hand, 1, 10);
    expect(eligible.map((c) => c.instanceId)).toEqual(["cj"]);
    expect(
      validateIntent(fallbackState, {
        type: "exchange_cards",
        playerId: "p1",
        cardIds: ["cj"]
      }).valid
    ).toBe(true);
    expect(
      validateIntent(fallbackState, {
        type: "exchange_cards",
        playerId: "p1",
        cardIds: ["ck"]
      }).valid
    ).toBe(false);
  });

  it("cancels exchange with Double-Joker Immunity and lets King lead", () => {
    const { state: raw } = createMatch(MURLAN_PRESET, FOUR_PLAYERS.slice(0, 2), {
      matchId: "dj-immunity",
      seed: 12
    });
    let state = advanceMurlanPreRound(raw);
    state.roundNumber = 2;
    state.previousRoundFinishedOrder = ["p1", "p2"];
    state.phase = "deck_cut";
    state.pendingCutDeck = [
      // Give p2 (index 1 in round 2 rotation offset) both jokers
      makeCard("c3", "3", 3, "clubs"),
      makeCard("rj", "RJ", 17, null),
      makeCard("c4", "4", 4, "clubs"),
      makeCard("bj", "BJ", 16, null),
      makeCard("c5", "5", 5, "clubs"),
      makeCard("c6", "6", 6, "clubs")
    ];
    state.deckCut = {
      cutterPlayerId: "p2",
      deckSize: state.pendingCutDeck.length,
      completedCutIndex: null
    };

    // Cut index 2 rotates: [c4, bj, c5, c6, c3, rj] -> startOffset (2-1)%2 = 1:
    // p2 gets [c4, c5, c3], p1 gets [bj, c6, rj] -> swap to ensure p2 gets both jokers!
    const cutRes = applyIntent(state, {
      type: "cut_deck",
      playerId: "p2",
      cutIndex: 1
    });
    // With cutIndex 1: rotated = [rj, c4, bj, c5, c6, c3], offset=1:
    // seat 1 (p2) gets indices 0,2,4 = rj, bj, c6!
    expect(cutRes.ok).toBe(true);
    if (!cutRes.ok) return;
    expect(cutRes.state.pendingExchanges).toHaveLength(0);
    expect(cutRes.state.exchangeExemptions).toHaveLength(1);
    expect(cutRes.events.some((e) => e.type === "exchange_exempted")).toBe(true);

    // Advance hand_arrange -> King (p1) leads instead of Beggar (p2)!
    const playing = advanceMurlanHandArrange(cutRes.state);
    expect(playing.phase).toBe("playing");
    expect(playing.players[playing.currentTurnIndex]!.playerId).toBe("p1");
  });

  it("pairs 1st and 4th place in 2v2 Murlan even when they are teammates (placement_order)", () => {
    const { state: raw } = createMatch(
      MURLAN_PRESET,
      [
        { playerId: "a1", displayName: "A1" },
        { playerId: "a2", displayName: "A2" },
        { playerId: "b1", displayName: "B1" },
        { playerId: "b2", displayName: "B2" }
      ],
      {
        matchId: "2v2-placement-order",
        seed: 77,
        teamAssignments: { a1: "team_a", a2: "team_a", b1: "team_b", b2: "team_b" }
      }
    );
    let state = advanceMurlanPreRound(raw);
    expect(state.definition.teamRules.teammateExchangeMode).toBe("placement_order");
    state.definition.roundRules.betweenRoundsExchange.exemption!.enabled = false;
    state.roundNumber = 2;
    // a1 finishes 1st, b1 2nd, b2 3rd, a2 4th (a1 & a2 are BOTH team_a!)
    state.previousRoundFinishedOrder = ["a1", "b1", "b2", "a2"];
    state.phase = "deck_cut";
    state.pendingCutDeck = state.players.flatMap((p) => p.hand);
    state.deckCut = {
      cutterPlayerId: "a2",
      deckSize: state.pendingCutDeck.length,
      completedCutIndex: null
    };
    const cutRes = applyIntent(state, {
      type: "cut_deck",
      playerId: "a2",
      cutIndex: 10
    });
    expect(cutRes.ok).toBe(true);
    if (!cutRes.ok) return;
    expect(cutRes.state.phase).toBe("card_exchange");
    expect(cutRes.state.pendingExchanges[0]!.highPlayerId).toBe("a1");
    expect(cutRes.state.pendingExchanges[0]!.lowPlayerId).toBe("a2");
  });

  it("ends match when target_points (default 21) is reached and pauses on round_summary between rounds", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      targetPoints: 5,
      cardExchangeEnabled: false
    });
    const { state: raw } = createMatch(definition, FOUR_PLAYERS, {
      matchId: "target-pts-test",
      seed: 33
    });
    expect(raw.phase).toBe("deck_cut");

    // Verify deck_cut hides pendingCutDeck and rotates cleanly
    const view = filterStateForPlayer(raw, "p1");
    expect("pendingCutDeck" in view).toBe(false);
    expect(view.deckCut?.cutterPlayerId).toBe("p1");

    const cutRes = applyIntent(raw, {
      type: "cut_deck",
      playerId: "p1",
      cutIndex: 15
    });
    expect(cutRes.ok).toBe(true);
    if (!cutRes.ok) return;
    expect(cutRes.state.phase).toBe("hand_arrange");
    const playing = advanceMurlanHandArrange(cutRes.state);

    // Finish round 1 quickly with p1 = 1st (+3 pts), below targetPoints = 5 -> round_summary
    playing.roundTurnNumber = 1;
    playing.currentTurnIndex = 0;
    playing.players[0]!.hand = [makeCard("c3", "3", 3, "spades")];
    playing.players[1]!.hand = [makeCard("c4", "4", 4, "hearts")];
    playing.players[2]!.hand = [makeCard("c5", "5", 5, "clubs"), makeCard("c6", "6", 6, "clubs")];
    playing.players[3]!.hand = [
      makeCard("c7", "7", 7, "diamonds"),
      makeCard("c8", "8", 8, "diamonds"),
      makeCard("c9", "9", 9, "diamonds")
    ];
    playing.players[1]!.finishedPlacement = 2;
    playing.players[2]!.finishedPlacement = 3;
    playing.roundFinishedOrder = ["p2", "p3"];

    const r1End = applyIntent(playing, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["c3"]
    });
    expect(r1End.ok).toBe(true);
    if (!r1End.ok) return;
    // Wait: p1 was assigned placement 3 (+1), total < 5 -> enters round_summary
    expect(r1End.state.phase).toBe("round_summary");
    expect(r1End.state.roundSummary?.entries).toHaveLength(4);

    // Advance round_summary -> Round 2 deck_cut
    const round2Cut = advanceMurlanRoundSummary(r1End.state);
    expect(round2Cut.phase).toBe("deck_cut");
    expect(round2Cut.roundNumber).toBe(2);

    // Push p1 over targetPoints (5) and finish Round 2 -> phase === "finished"
    const r2Playing = advanceMurlanPreRound(round2Cut);
    r2Playing.players[0]!.score = 4;
    r2Playing.roundTurnNumber = 1;
    r2Playing.currentTurnIndex = 0;
    r2Playing.players[0]!.hand = [makeCard("k3", "3", 3, "spades")];
    r2Playing.players[1]!.hand = [makeCard("k4", "4", 4, "hearts")];
    r2Playing.players[2]!.finishedPlacement = 1;
    r2Playing.players[3]!.finishedPlacement = 2;
    r2Playing.roundFinishedOrder = ["p3", "p4"];

    const finishRes = applyIntent(r2Playing, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["k3"]
    });
    expect(finishRes.ok).toBe(true);
    if (!finishRes.ok) return;
    expect(finishRes.state.phase).toBe("finished");
    expect(finishRes.matchResult).toBeDefined();
    expect(finishRes.matchResult!.placements[0]!.score).toBeGreaterThanOrEqual(5);
  });

  it("handles bot AI for deck_cut, hand_arrange, round_summary, flanked_triple, and King 3–10 return", () => {
    const { state } = createMatch(MURLAN_PRESET, FOUR_PLAYERS, {
      matchId: "bot-new-phases",
      seed: 55
    });
    const cutIntent = chooseBotIntent(state, state.deckCut!.cutterPlayerId);
    expect(cutIntent?.type).toBe("cut_deck");

    const afterCut = applyIntent(state, cutIntent!);
    expect(afterCut.ok).toBe(true);
    if (!afterCut.ok) return;
    const readyIntent = chooseBotIntent(afterCut.state, "p1");
    expect(readyIntent).toEqual({ type: "ready_hand", playerId: "p1" });

    // Bot plays 5-6-6-6-7 Triple Bridge over 4-5-5-5-6
    const playState = advanceMurlanHandArrange(afterCut.state);
    playState.roundTurnNumber = 2;
    playState.currentTurnIndex = 0;
    playState.activeTrick = {
      combo: {
        ruleId: "flanked_triple",
        kind: "flanked_triple",
        overrideTier: 0,
        length: 5,
        compareValue: 4,
        rank: "5",
        suit: null
      },
      lastPlayedBy: "p2",
      passedPlayerIds: [],
      plays: []
    };
    playState.players[0]!.hand = [
      makeCard("a5", "5", 5, "spades"),
      makeCard("a6s", "6", 6, "spades"),
      makeCard("a6h", "6", 6, "hearts"),
      makeCard("a6c", "6", 6, "clubs"),
      makeCard("a7", "7", 7, "diamonds")
    ];
    const bridgeIntent = chooseBotIntent(playState, "p1", { difficulty: "standard" });
    expect(bridgeIntent?.type).toBe("play_cards");
    if (bridgeIntent?.type === "play_cards") {
      expect(bridgeIntent.cardIds).toHaveLength(5);
    }

    // Bot respects King 3–10 exchange return
    playState.phase = "card_exchange";
    playState.pendingExchanges = [
      {
        id: "ex-bot",
        highPlayerId: "p1",
        lowPlayerId: "p2",
        count: 1,
        highGivesMaxRankValue: 10,
        step: "high_returns_any",
        transferredToHigh: [makeCard("rj", "RJ", 17, null)],
        returnedToLow: []
      }
    ];
    playState.players[0]!.hand = [
      makeCard("c9", "9", 9, "clubs"),
      makeCard("cj", "J", 11, "spades"),
      makeCard("ca", "A", 14, "hearts")
    ];
    const retIntent = chooseBotIntent(playState, "p1", { difficulty: "standard" });
    expect(retIntent).toEqual({
      type: "exchange_cards",
      playerId: "p1",
      cardIds: ["c9"]
    });
  });
});
