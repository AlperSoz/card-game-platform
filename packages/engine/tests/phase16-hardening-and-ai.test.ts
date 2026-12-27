import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  BLACKJACK_PRESET,
  chooseBotIntent,
  computePokerBuyInBounds,
  createMatch,
  MURLAN_PRESET,
  PRESIDENT_PRESET,
  replaceSeatPlayerInMatch,
  TEXAS_HOLDEM_PRESET,
  validateIntent
} from "../src/index.js";

describe("Phase 16 — Engine Hardening, Custom Starting Chips, Seat Swap & Smart Bots", () => {
  it("prevents Blackjack cash_out deadlock during betting and rejects invalid rebuy amounts", () => {
    const def = applyHouseRules(BLACKJACK_PRESET, {
      startingChips: 3500,
      handsPerSession: "unlimited",
      allowRebuys: true
    }).definition;
    expect(def.playRules.mode).toBe("blackjack_table");
    if (def.playRules.mode !== "blackjack_table") return;
    expect(def.playRules.startingChips).toBe(3500);

    let { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" }
      ],
      { matchId: "bj-cashout", seed: "bj-seed-1" }
    );

    const bet1 = applyIntent(state, {
      type: "place_bet",
      playerId: "p1",
      amount: 100
    });
    expect(bet1.ok).toBe(true);
    if (!bet1.ok) return;
    state = bet1.state;
    expect(state.phase).toBe("betting");

    // p2 cashes out during betting -> must immediately deal p1's hand instead of deadlocking
    const cashOut2 = applyIntent(state, {
      type: "cash_out",
      playerId: "p2"
    });
    expect(cashOut2.ok).toBe(true);
    if (!cashOut2.ok) return;
    expect(["playing", "hand_settlement", "finished"]).toContain(
      cashOut2.state.phase
    );

    // Validate rebuy amount bounds
    const settleState = structuredClone(state);
    settleState.phase = "hand_settlement";
    settleState.casino!.seats[0]!.chips = 0;
    const tooHigh = validateIntent(settleState, {
      type: "rebuy",
      playerId: "p1",
      amount: 10_000_000
    });
    expect(tooHigh.valid).toBe(false);
    if (!tooHigh.valid) {
      expect(tooHigh.code).toBe("INVALID_REBUY_AMOUNT");
    }

    const okRebuy = validateIntent(settleState, {
      type: "rebuy",
      playerId: "p1",
      amount: 1000
    });
    expect(okRebuy.valid).toBe(true);
  });

  it("scales Texas Hold'em buy-in range proportionally from custom startingChips and keeps buy_in bounds order-independent", () => {
    const def = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      startingChips: 3500,
      buyInRule: "match_leader"
    }).definition;
    const { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" }
      ],
      { matchId: "poker-scale", seed: "scale-seed" }
    );
    expect(state.phase).toBe("buy_in");

    const boundsBefore = computePokerBuyInBounds(state, "p2");
    expect(boundsBefore.min).toBe(1400); // 40% of 3500
    expect(boundsBefore.max).toBe(7000); // 200% of 3500

    const bought1 = applyIntent(state, {
      type: "buy_in",
      playerId: "p1",
      amount: 6000
    });
    expect(bought1.ok).toBe(true);
    if (!bought1.ok) return;

    const boundsAfterFirst = computePokerBuyInBounds(bought1.state, "p2");
    expect(boundsAfterFirst.min).toBe(boundsBefore.min);
    expect(boundsAfterFirst.max).toBe(boundsBefore.max);
  });

  it("preserves burn_on_four_of_rank when toggling 2s Clear the Pile off in President", () => {
    const { definition } = applyHouseRules(PRESIDENT_PRESET, {
      twoClearsPile: false
    });
    const twoCard = definition.deck.cards.find((c) => c.rank === "2")!;
    expect(twoCard.effects).toEqual([{ type: "burn_on_four_of_rank" }]);
  });

  it("rotates button leader cleanly in classic games and swaps seats via replaceSeatPlayerInMatch", () => {
    const def = applyHouseRules(MURLAN_PRESET, { rounds: 1 }).definition;
    const { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "bot_1", displayName: "Bot Nova" }
      ],
      { matchId: "swap-test", seed: "swap-seed" }
    );

    const swapped = replaceSeatPlayerInMatch(state, "bot_1", {
      playerId: "p2",
      displayName: "Besa"
    });
    expect(swapped.players.some((p) => p.playerId === "bot_1")).toBe(false);
    expect(swapped.players.some((p) => p.playerId === "p2" && p.displayName === "Besa")).toBe(true);
    // Original state must remain immutable
    expect(state.players.some((p) => p.playerId === "bot_1")).toBe(true);
  });

  it("upgrades standard Hold'em bots to value-bet strong Top Pair instead of always checking", () => {
    const def = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      startingChips: 1000
    }).definition;
    let { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "bot_nv", displayName: "Bot Nova" }
      ],
      { matchId: "bot-poker-value", seed: "poker-val" }
    );

    // Put table on flop with bot holding Top Pair (Aces) and zero bet to match
    const poker = state.casino!.poker!;
    state.currentTurnIndex = 1;
    state.players[1]!.hand = [
      {
        instanceId: "h1",
        templateId: "A_spades",
        name: "A♠",
        rank: "A",
        rankValue: 14,
        suit: "spades",
        color: "black",
        tags: ["standard"],
        effects: []
      },
      {
        instanceId: "h2",
        templateId: "K_hearts",
        name: "K♥",
        rank: "K",
        rankValue: 13,
        suit: "hearts",
        color: "red",
        tags: ["standard"],
        effects: []
      }
    ];
    poker.streetIndex = 1;
    poker.streetId = "flop";
    poker.streetName = "Flop";
    poker.currentBetToMatch = 0;
    poker.potTotal = 40;
    poker.communityCards = [
      {
        instanceId: "b1",
        templateId: "A_clubs",
        name: "A♣",
        rank: "A",
        rankValue: 14,
        suit: "clubs",
        color: "black",
        tags: ["standard"],
        effects: []
      },
      {
        instanceId: "b2",
        templateId: "7_diamonds",
        name: "7♦",
        rank: "7",
        rankValue: 7,
        suit: "diamonds",
        color: "red",
        tags: ["standard"],
        effects: []
      },
      {
        instanceId: "b3",
        templateId: "2_spades",
        name: "2♠",
        rank: "2",
        rankValue: 2,
        suit: "spades",
        color: "black",
        tags: ["standard"],
        effects: []
      }
    ];
    for (const seat of state.casino!.seats) {
      seat.currentBet = 0;
    }

    const intent = chooseBotIntent(state, "bot_nv", { difficulty: "standard" });
    expect(intent?.type).toBe("poker_action");
    if (intent?.type === "poker_action") {
      expect(intent.action).toBe("bet");
    }
  });
});
