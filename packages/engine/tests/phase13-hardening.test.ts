import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  BLACKJACK_PRESET,
  buildStandard52Deck,
  calculateSidePots,
  canBeatCombo,
  chooseBotIntent,
  COLOR_RUSH_PRESET,
  createMatch,
  distributeSidePots,
  evaluateBestPokerHand,
  evaluateCombo,
  filterStateForPlayer,
  GameDefinitionSchema,
  MURLAN_PRESET,
  nextRandom,
  normalizeSeed,
  TEXAS_HOLDEM_PRESET,
  validateIntent
} from "../src/index.js";
import type { CardInstance } from "../src/types.js";

function card(
  instanceId: string,
  rank: string,
  rankValue: number,
  suit: string | null,
  color: string | null = suit === "hearts" || suit === "diamonds" ? "red" : "black",
  tags: string[] = []
): CardInstance {
  return {
    instanceId,
    templateId: `${rank}_${suit ?? "none"}`,
    name: `${rank} of ${suit ?? "none"}`,
    rank,
    rankValue,
    suit,
    color,
    effects: [],
    tags
  };
}

describe("Phase 13 engine security & schema hardening", () => {
  it("blocks prototype pollution and disallowed root keys in applyHouseRules", () => {
    const pollutedDef = structuredClone(MURLAN_PRESET);
    pollutedDef.houseRules.push({
      id: "evil_proto",
      label: "Evil",
      description: "Test",
      controlType: "boolean",
      defaultValue: true,
      patches: [{ op: "set", path: "__proto__.pwnedByTalo", value: true }]
    });

    expect(() => applyHouseRules(pollutedDef, { evil_proto: true })).toThrow(
      /forbidden segment/i
    );
    expect(({} as Record<string, unknown>).pwnedByTalo).toBeUndefined();

    const ctorDef = structuredClone(MURLAN_PRESET);
    ctorDef.houseRules.push({
      id: "evil_ctor",
      label: "Evil",
      description: "Test",
      controlType: "boolean",
      defaultValue: true,
      patches: [{ op: "set", path: "meta.constructor.prototype.x", value: 1 }]
    });
    expect(() => applyHouseRules(ctorDef, { evil_ctor: true })).toThrow(
      /forbidden segment/i
    );

    const badRootDef = structuredClone(MURLAN_PRESET);
    badRootDef.houseRules.push({
      id: "evil_root",
      label: "Evil",
      description: "Test",
      controlType: "boolean",
      defaultValue: true,
      patches: [{ op: "set", path: "houseRules.0.label", value: "Hack" }]
    });
    expect(() => applyHouseRules(badRootDef, { evil_root: true })).toThrow(
      /not allowed/i
    );
  });

  it("rejects oversized decks and deadlocking custom GameDefinitions", () => {
    const hugeDeck = structuredClone(MURLAN_PRESET);
    hugeDeck.deck.cards[0]!.count = 1000;
    expect(GameDefinitionSchema.safeParse(hugeDeck).success).toBe(false);

    const deadlockMatchTop = structuredClone(COLOR_RUSH_PRESET);
    if (deadlockMatchTop.playRules.mode === "match_top") {
      deadlockMatchTop.playRules.allowPlayDrawnCard = true;
      deadlockMatchTop.playRules.passAfterDraw = false;
    }
    expect(GameDefinitionSchema.safeParse(deadlockMatchTop).success).toBe(false);

    const noDrawPile = structuredClone(COLOR_RUSH_PRESET);
    noDrawPile.zones.drawPile.enabled = false;
    expect(GameDefinitionSchema.safeParse(noDrawPile).success).toBe(false);

    const brokeBj = structuredClone(BLACKJACK_PRESET);
    if (brokeBj.playRules.mode === "blackjack_table") {
      brokeBj.playRules.startingChips = 10;
      brokeBj.playRules.minBet = 50;
    }
    expect(GameDefinitionSchema.safeParse(brokeBj).success).toBe(false);

    const shortPoker = structuredClone(TEXAS_HOLDEM_PRESET);
    if (shortPoker.playRules.mode === "betting_showdown") {
      shortPoker.playRules.streets = [
        { id: "preflop", name: "Pre-Flop", dealCommunityCount: 0 }
      ];
    }
    expect(GameDefinitionSchema.safeParse(shortPoker).success).toBe(false);

    const noClearClimb = structuredClone(MURLAN_PRESET);
    if (noClearClimb.playRules.mode === "climb_combo") {
      noClearClimb.playRules.passing.clearTrickWhenAllOthersPass = false;
    }
    expect(GameDefinitionSchema.safeParse(noClearClimb).success).toBe(false);
  });

  it("uses 256-bit serializable PRNG state with deterministic seeds and random default", () => {
    const s1 = normalizeSeed("deterministic-seed-abc");
    const s2 = normalizeSeed("deterministic-seed-abc");
    expect(s1).toMatch(/^[0-9a-f]{64}$/);
    expect(s1).toBe(s2);
    expect(nextRandom(s1)).toEqual(nextRandom(s2));

    const r1 = normalizeSeed();
    const r2 = normalizeSeed();
    expect(r1).toMatch(/^[0-9a-f]{64}$/);
    expect(r2).toMatch(/^[0-9a-f]{64}$/);
    expect(r1).not.toBe(r2);
  });
});

describe("Phase 13 gameplay fixes — Murlan, Color Rush & visibility", () => {
  it("allows suited and unsuited straights to beat each other when bombsEnabled=false", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, { bombsEnabled: false });
    if (definition.playRules.mode !== "climb_combo") throw new Error("expected climb");

    const lowUnsuited = evaluateCombo(
      [
        card("3s", "3", 3, "spades"),
        card("4h", "4", 4, "hearts"),
        card("5c", "5", 5, "clubs"),
        card("6d", "6", 6, "diamonds"),
        card("7s", "7", 7, "spades")
      ],
      definition.playRules
    )!;
    const highSuited = evaluateCombo(
      [
        card("4s", "4", 4, "spades"),
        card("5s", "5", 5, "spades"),
        card("6s", "6", 6, "spades"),
        card("7s", "7", 7, "spades"),
        card("8s", "8", 8, "spades")
      ],
      definition.playRules
    )!;

    expect(highSuited.overrideTier).toBe(0);
    expect(canBeatCombo(highSuited, lowUnsuited, definition.playRules)).toBe(true);
    expect(canBeatCombo(lowUnsuited, highSuited, definition.playRules)).toBe(false);
  });

  it("prevents pairing duplicate jokers in 2-deck Murlan", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, { decksCount: 2 });
    if (definition.playRules.mode !== "climb_combo") throw new Error("expected climb");

    const combo = evaluateCombo(
      [
        card("j1", "BJ", 16, null, "black", ["joker"]),
        card("j2", "BJ", 16, null, "black", ["joker"])
      ],
      definition.playRules
    );
    expect(combo).toBeNull();
  });

  it("rejects spoofed declaredColor on non-wild cards in Color Rush", () => {
    const { state } = createMatch(
      COLOR_RUSH_PRESET,
      [
        { playerId: "p1", displayName: "One" },
        { playerId: "p2", displayName: "Two" }
      ],
      { matchId: "m-cr-spoof", seed: "cr-spoof" }
    );
    const current = state.players[state.currentTurnIndex]!;
    const top = state.playPile[state.playPile.length - 1]!;
    current.hand = [
      {
        instanceId: "forced_match",
        templateId: "forced",
        name: "Forced",
        rank: top.rank,
        rankValue: top.rankValue,
        suit: top.suit,
        color: top.color,
        effects: [],
        tags: []
      }
    ];

    const spoof = validateIntent(state, {
      type: "play_cards",
      playerId: current.playerId,
      cardIds: ["forced_match"],
      declaredColor: "impossible_color"
    });
    expect(spoof.valid).toBe(false);
    if (!spoof.valid) {
      expect(spoof.code).toBe("UNEXPECTED_COLOR_DECLARATION");
    }
  });

  it("honors all_members_of_one_team_out in Team Color Rush", () => {
    const { state } = createMatch(
      COLOR_RUSH_PRESET,
      [
        { playerId: "p1", displayName: "A1", teamId: "team_a" },
        { playerId: "p2", displayName: "B1", teamId: "team_b" },
        { playerId: "p3", displayName: "A2", teamId: "team_a" },
        { playerId: "p4", displayName: "B2", teamId: "team_b" }
      ],
      { matchId: "m-cr-team", seed: "cr-team" }
    );
    const p = state.players[state.currentTurnIndex]!;
    const top = state.playPile[state.playPile.length - 1]!;
    p.hand = [
      {
        instanceId: "last_a1",
        templateId: "last",
        name: "Last",
        rank: top.rank,
        rankValue: top.rankValue,
        suit: top.suit,
        color: top.color,
        effects: [],
        tags: []
      }
    ];

    const res = applyIntent(state, {
      type: "play_cards",
      playerId: p.playerId,
      cardIds: ["last_a1"]
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      // Round must NOT end just because one teammate finished!
      expect(res.state.roundNumber).toBe(1);
      expect(res.state.phase).toBe("playing");
    }
  });

  it("limits playPile to top card when trackHistory is false", () => {
    const def = structuredClone(COLOR_RUSH_PRESET);
    def.zones.playPile.trackHistory = false;
    const { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "One" },
        { playerId: "p2", displayName: "Two" }
      ],
      { matchId: "m-vis", seed: "vis" }
    );
    state.playPile.push(card("extra1", "7", 7, null, "red"));
    const view = filterStateForPlayer(state, "p1");
    expect(view.playPile).toHaveLength(1);
  });
});

describe("Phase 13 casino & bot fixes", () => {
  it("excludes active table cards on mid-hand Blackjack reshuffle and enforces Split Aces auto-stand", () => {
    const { definition } = applyHouseRules(BLACKJACK_PRESET, { shoeDecks: 1 });
    let { state } = createMatch(
      definition,
      [{ playerId: "p1", displayName: "Hero" }],
      { matchId: "m-bj-1", seed: "bj-1" }
    );
    const betRes = applyIntent(state, { type: "place_bet", playerId: "p1", amount: 50 });
    expect(betRes.ok).toBe(true);
    if (!betRes.ok) return;
    state = betRes.state;

    // Force split Aces and empty shoe to trigger mid-hand reshuffle
    const hand = state.casino!.blackjack!.seatHands.p1![0]!;
    const deck = buildStandard52Deck();
    const aceSpades = deck.find((c) => c.id === "A_spades")!;
    const aceHearts = deck.find((c) => c.id === "A_hearts")!;
    hand.cards = [
      { ...aceSpades, instanceId: "A_spades#1-1", templateId: aceSpades.id },
      { ...aceHearts, instanceId: "A_hearts#1-1", templateId: aceHearts.id }
    ];
    hand.status = "playing";
    state.phase = "playing";
    state.currentTurnIndex = 0;
    const fiveClubs = deck.find((c) => c.id === "5_clubs")!;
    const sixClubs = deck.find((c) => c.id === "6_clubs")!;
    state.casino!.blackjack!.dealerHand = [
      { ...fiveClubs, instanceId: "5_clubs#1-1", templateId: fiveClubs.id },
      { ...sixClubs, instanceId: "6_clubs#1-1", templateId: sixClubs.id }
    ];
    state.drawPile = [];

    const splitRes = applyIntent(state, {
      type: "blackjack_action",
      playerId: "p1",
      action: "split"
    });
    expect(splitRes.ok).toBe(true);
    if (!splitRes.ok) return;

    // Split Aces auto-stand immediately so the hand settles without allowing hits
    expect(["hand_settlement", "finished"]).toContain(splitRes.state.phase);
    const seenIds = new Set<string>();
    for (const c of splitRes.state.casino!.blackjack!.dealerHand) {
      expect(seenIds.has(c.instanceId)).toBe(false);
      seenIds.add(c.instanceId);
    }
    for (const h of splitRes.state.casino!.blackjack!.seatHands.p1!) {
      for (const c of h.cards) {
        expect(seenIds.has(c.instanceId)).toBe(false);
        seenIds.add(c.instanceId);
      }
    }
  });

  it("returns null for Blackjack bot when bet is already placed", () => {
    const { state } = createMatch(
      BLACKJACK_PRESET,
      [
        { playerId: "p1", displayName: "One" },
        { playerId: "p2", displayName: "Two" }
      ],
      { matchId: "m-bj-bot", seed: "bj-bot" }
    );
    const r = applyIntent(state, { type: "place_bet", playerId: "p1", amount: 20 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(chooseBotIntent(r.state, "p1", { difficulty: "standard" })).toBeNull();
  });

  it("folds dead-money side-pot slices into eligible contenders instead of destroying chips", () => {
    const pots = calculateSidePots(
      { s1: 50, s2: 50, d1: 200, d2: 200 },
      new Set(["d1", "d2"])
    );
    expect(pots.reduce((sum, p) => sum + p.amount, 0)).toBe(500);
    const evals = {
      s1: evaluateBestPokerHand([
        card("1", "A", 14, "spades"),
        card("2", "A", 14, "hearts"),
        card("3", "K", 13, "clubs"),
        card("4", "Q", 12, "diamonds"),
        card("5", "2", 2, "spades")
      ]),
      s2: evaluateBestPokerHand([
        card("6", "K", 13, "spades"),
        card("7", "K", 13, "hearts"),
        card("8", "Q", 12, "clubs"),
        card("9", "J", 11, "diamonds"),
        card("10", "3", 3, "spades")
      ])
    };
    const res = distributeSidePots(pots, evals, ["s1", "s2", "d1", "d2"]);
    expect(res.payouts.s1).toBe(500);
  });

  it("evaluates 2-deck Five of a Kind as Four of a Kind rather than High Card", () => {
    const ev = evaluateBestPokerHand([
      card("a1", "A", 14, "spades"),
      card("a2", "A", 14, "hearts"),
      card("a3", "A", 14, "diamonds"),
      card("a4", "A", 14, "clubs"),
      card("a5", "A", 14, "spades")
    ]);
    expect(ev.category).toBe(7);
    expect(ev.categoryName).toBe("Four of a Kind");
  });

  it("blocks voluntary fold when toCall === 0 and lets checker raise a short all-in", () => {
    let { state } = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "One" },
        { playerId: "p2", displayName: "Two" },
        { playerId: "p3", displayName: "Three" }
      ],
      { matchId: "m-pk-check", seed: "pk-check" }
    );
    // Advance to flop cleanly by folding nothing: call/check
    const call1 = applyIntent(state, {
      type: "poker_action",
      playerId: state.players[state.currentTurnIndex]!.playerId,
      action: "call"
    });
    expect(call1.ok).toBe(true);
    if (!call1.ok) return;
    state = call1.state;
    const call2 = applyIntent(state, {
      type: "poker_action",
      playerId: state.players[state.currentTurnIndex]!.playerId,
      action: "call"
    });
    expect(call2.ok).toBe(true);
    if (!call2.ok) return;
    state = call2.state;

    // BB has toCall === 0: cannot fold for free
    const bbId = state.players[state.currentTurnIndex]!.playerId;
    const badFold = validateIntent(state, {
      type: "poker_action",
      playerId: bbId,
      action: "fold"
    });
    expect(badFold.valid).toBe(false);

    const chk = applyIntent(state, {
      type: "poker_action",
      playerId: bbId,
      action: "check"
    });
    expect(chk.ok).toBe(true);
    if (!chk.ok) return;
    state = chk.state;
    expect(state.casino!.poker!.streetId).toBe("flop");

    // First actor checks, second actor short-all-ins for 10 (< BB 20)
    const first = state.players[state.currentTurnIndex]!.playerId;
    const r1 = applyIntent(state, {
      type: "poker_action",
      playerId: first,
      action: "check"
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    state = r1.state;

    const shortId = state.players[state.currentTurnIndex]!.playerId;
    const shortSeat = state.casino!.seats.find((s) => s.playerId === shortId)!;
    shortSeat.chips = 10;
    const r2 = applyIntent(state, {
      type: "poker_action",
      playerId: shortId,
      action: "all_in"
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    state = r2.state;

    // Third actor raises normally? First, third actor calls 10, then `first` (who checked) CAN raise!
    const third = state.players[state.currentTurnIndex]!.playerId;
    const r3 = applyIntent(state, {
      type: "poker_action",
      playerId: third,
      action: "call"
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    state = r3.state;

    expect(state.players[state.currentTurnIndex]!.playerId).toBe(first);
    const canRaise = validateIntent(state, {
      type: "poker_action",
      playerId: first,
      action: "raise",
      amount: 40
    });
    expect(canRaise.valid).toBe(true);
  });

  it("standard Poker bot calls with Pocket Aces post-flop instead of folding", () => {
    let { state } = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "hero", displayName: "Hero" },
        { playerId: "bot", displayName: "Bot" }
      ],
      { matchId: "m-pk-aa", seed: "pk-aa" }
    );
    const poker = state.casino!.poker!;
    poker.streetIndex = 1;
    poker.streetId = "flop";
    poker.streetName = "Flop";
    poker.communityCards = [
      card("f1", "7", 7, "clubs"),
      card("f2", "4", 4, "diamonds"),
      card("f3", "2", 2, "hearts")
    ];
    poker.potTotal = 100;
    poker.currentBetToMatch = 50;
    poker.lastFullBetToMatch = 50;
    poker.minRaiseDelta = 50;

    const botIdx = state.players.findIndex((p) => p.playerId === "bot");
    state.currentTurnIndex = botIdx;
    state.players[botIdx]!.hand = [
      card("aa1", "A", 14, "spades"),
      card("aa2", "A", 14, "hearts")
    ];
    const botSeat = state.casino!.seats.find((s) => s.playerId === "bot")!;
    botSeat.currentBet = 0;
    botSeat.chips = 900;

    const intent = chooseBotIntent(state, "bot", { difficulty: "standard" });
    expect(intent).not.toBeNull();
    expect(intent!.type).toBe("poker_action");
    if (intent!.type === "poker_action") {
      expect(["call", "raise"]).toContain(intent!.action);
    }
  });
});
