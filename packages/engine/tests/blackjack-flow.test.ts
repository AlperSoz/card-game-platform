import {
  applyHouseRules,
  applyIntent,
  BLACKJACK_PRESET,
  chooseBotIntent,
  createMatch,
  evaluateBlackjackHand,
  filterStateForPlayer,
  validateIntent,
  type CardInstance
} from "../src/index.js";
import { describe, expect, it } from "vitest";

function card(rank: string, suit = "spades"): CardInstance {
  const rankValue =
    rank === "A" ? 14 : rank === "K" ? 13 : rank === "Q" ? 12 : rank === "J" ? 11 : Number(rank);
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

describe("Blackjack engine (blackjack_table mode)", () => {
  it("evaluates soft hands, natural blackjacks, and split 21s accurately", () => {
    expect(evaluateBlackjackHand([card("A"), card("K")], false)).toEqual({
      total: 21,
      isSoft: true,
      isBlackjack: true,
      isBust: false
    });
    expect(evaluateBlackjackHand([card("A"), card("K")], true)).toEqual({
      total: 21,
      isSoft: true,
      isBlackjack: false,
      isBust: false
    });
    expect(evaluateBlackjackHand([card("A"), card("6")], false)).toEqual({
      total: 17,
      isSoft: true,
      isBlackjack: false,
      isBust: false
    });
    expect(evaluateBlackjackHand([card("A"), card("6"), card("9")], false)).toEqual({
      total: 16,
      isSoft: false,
      isBlackjack: false,
      isBust: false
    });
  });

  it("never leaks the dealer face-down hole card before reveal", () => {
    const { state } = createMatch(
      BLACKJACK_PRESET,
      [{ playerId: "p1", displayName: "Solo" }],
      { matchId: "bj-leak", seed: 42 }
    );

    const betRes = applyIntent(state, {
      type: "place_bet",
      playerId: "p1",
      amount: 100
    });
    expect(betRes.ok).toBe(true);
    if (!betRes.ok) return;

    // Ensure a non-peek-settled hand by finding a playing state
    let playingState = betRes.state;
    if (playingState.phase !== "playing") {
      expect(playingState.casino?.blackjack?.dealerHoleCardHidden).toBe(false);
      return;
    }

    const hiddenCard = playingState.casino!.blackjack!.dealerHand[1]!;
    const view = filterStateForPlayer(playingState, "p1");
    expect(view.casino?.blackjack?.dealerHoleCardHidden).toBe(true);
    expect(view.casino?.blackjack?.dealerVisibleCards).toHaveLength(1);
    expect(view.casino?.blackjack?.dealerCardCount).toBe(2);
    expect(JSON.stringify(view)).not.toContain(hiddenCard.instanceId);
  });

  it("supports pair splitting, double down after split, and soft-17 house rules", () => {
    const soft17HitDef = applyHouseRules(BLACKJACK_PRESET, {
      dealerHitsSoft17: true
    }).definition;

    const { state } = createMatch(
      soft17HitDef,
      [{ playerId: "p1", displayName: "Tester" }],
      { matchId: "bj-split", seed: 7 }
    );

    const afterBet = applyIntent(state, {
      type: "place_bet",
      playerId: "p1",
      amount: 100
    });
    expect(afterBet.ok).toBe(true);
    if (!afterBet.ok) return;

    // Construct deterministic split pair (8s) + Dealer soft 17 (A+6) + draw cards
    const rigged = structuredClone(afterBet.state);
    rigged.phase = "playing";
    rigged.currentTurnIndex = 0;
    const bj = rigged.casino!.blackjack!;
    bj.dealerHoleCardHidden = true;
    bj.dealerHand = [card("A", "clubs"), card("6", "diamonds")];
    bj.seatHands["p1"] = [
      {
        handId: "p1-h0",
        cards: [card("8", "spades"), card("8", "hearts")],
        bet: 100,
        status: "playing",
        isSplitHand: false,
        isDoubled: false,
        value: evaluateBlackjackHand([card("8"), card("8")], false)
      }
    ];
    bj.activeHandIndexByPlayer["p1"] = 0;
    // Split cards + double card + dealer hit card (10 -> 17 hard)
    rigged.drawPile = [
      card("3", "clubs"), // hand 0 gets 3 -> 11
      card("10", "clubs"), // hand 1 gets 10 -> 18
      card("9", "diamonds"), // hand 0 double -> 20
      card("10", "hearts") // dealer hits soft 17 -> hard 17
    ];

    const splitRes = applyIntent(rigged, {
      type: "blackjack_action",
      playerId: "p1",
      action: "split"
    });
    expect(splitRes.ok).toBe(true);
    if (!splitRes.ok) return;
    expect(splitRes.state.casino!.blackjack!.seatHands["p1"]).toHaveLength(2);
    expect(splitRes.state.casino!.seats[0]!.chips).toBe(800);

    // Double after split on hand 0 (8+3=11)
    const dblRes = applyIntent(splitRes.state, {
      type: "blackjack_action",
      playerId: "p1",
      action: "double_down"
    });
    expect(dblRes.ok).toBe(true);
    if (!dblRes.ok) return;

    // Hand 1 stands (8+10=18) -> dealer reveals soft 17 and hits per house rule
    const standRes = applyIntent(dblRes.state, {
      type: "blackjack_action",
      playerId: "p1",
      action: "stand"
    });
    expect(standRes.ok).toBe(true);
    if (!standRes.ok) return;
    expect(standRes.state.phase).toBe("hand_settlement");
    expect(standRes.state.casino!.blackjack!.dealerHand).toHaveLength(3);
    // Hand 0 (20 vs 17, bet 200) wins 400; Hand 1 (18 vs 17, bet 100) wins 200 -> chips = 700 + 600 = 1300
    expect(standRes.state.casino!.seats[0]!.chips).toBe(1300);
  });

  it("completes a full solo 1vDealer session with bots emitting valid MatchResult", () => {
    const def = applyHouseRules(BLACKJACK_PRESET, {
      handsPerSession: 5,
      shoeDecks: 1
    }).definition;
    let { state } = createMatch(
      def,
      [{ playerId: "solo", displayName: "SoloBot" }],
      { matchId: "bj-solo-full", seed: 2026 }
    );

    let steps = 0;
    let finalMatchResult = undefined;
    while (state.phase !== "finished" && steps < 200) {
      steps += 1;
      const intent = chooseBotIntent(state, "solo", { difficulty: "standard" });
      expect(intent).not.toBeNull();
      expect(validateIntent(state, intent!).valid).toBe(true);
      const res = applyIntent(state, intent!);
      expect(res.ok).toBe(true);
      if (!res.ok) break;
      state = res.state;
      finalMatchResult = res.matchResult;
    }

    expect(state.phase).toBe("finished");
    expect(finalMatchResult).toBeDefined();
    expect(finalMatchResult!.placements).toHaveLength(1);
    expect(finalMatchResult!.placements[0]!.score).toBe(
      state.casino!.seats[0]!.chips
    );
  });
});
