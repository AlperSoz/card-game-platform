import {
  applyHouseRules,
  applyIntent,
  chooseBotIntent,
  createMatch,
  filterStateForPlayer,
  TEXAS_HOLDEM_PRESET,
  validateIntent
} from "../src/index.js";
import { describe, expect, it } from "vitest";

describe("Texas Hold'em Poker engine (betting_showdown mode)", () => {
  it("enforces heads-up blind order, street progression, and zero hole-card leaks", () => {
    const { state } = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "DealerSB" },
        { playerId: "p2", displayName: "BigBlind" }
      ],
      { matchId: "pk-hu", seed: 101 }
    );

    expect(state.phase).toBe("playing");
    const pk = state.casino!.poker!;
    expect(pk.smallBlindPlayerId).toBe("p1");
    expect(pk.bigBlindPlayerId).toBe("p2");
    expect(state.players[state.currentTurnIndex]?.playerId).toBe("p1");
    expect(pk.potTotal).toBe(30);

    // Check hidden-card isolation for p1 and p2
    const p1View = filterStateForPlayer(state, "p1");
    const p2HoleId = state.players[1]!.hand[0]!.instanceId;
    expect(p1View.viewerHand).toHaveLength(2);
    expect(p1View.casino?.poker?.revealedHands).toEqual({});
    expect(JSON.stringify(p1View)).not.toContain(p2HoleId);

    // Pre-flop: p1 calls, p2 checks -> Flop dealt (3 community cards)
    let res = applyIntent(state, {
      type: "poker_action",
      playerId: "p1",
      action: "call"
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    res = applyIntent(res.state, {
      type: "poker_action",
      playerId: "p2",
      action: "check"
    });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.state.casino!.poker!.streetId).toBe("flop");
    expect(res.state.casino!.poker!.communityCards).toHaveLength(3);
    // Post-flop heads-up: BB (p2) acts first
    expect(res.state.players[res.state.currentTurnIndex]?.playerId).toBe("p2");
  });

  it("enforces min-raise validation and prevents short all-in from reopening raising", () => {
    const { state } = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "UTG" },
        { playerId: "p2", displayName: "SB" },
        { playerId: "p3", displayName: "BB" }
      ],
      { matchId: "pk-raise", seed: 55 }
    );

    // Make p2 short-stacked (total 55 chips including SB 10)
    const rigged = structuredClone(state);
    const p2Seat = rigged.casino!.seats.find((s) => s.playerId === "p2")!;
    p2Seat.chips = 45; // total 55 after already posting 10 SB

    // p1 raises to 40 (min raise is 40 since BB=20)
    const badRaise = validateIntent(rigged, {
      type: "poker_action",
      playerId: "p1",
      action: "raise",
      amount: 30
    });
    expect(badRaise.valid).toBe(false);

    const r1 = applyIntent(rigged, {
      type: "poker_action",
      playerId: "p1",
      action: "raise",
      amount: 40
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;

    // p2 shoves short all-in to 55 (raise delta = 15 < minRaiseDelta 20)
    const r2 = applyIntent(r1.state, {
      type: "poker_action",
      playerId: "p2",
      action: "all_in"
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;

    // p3 calls 55
    const r3 = applyIntent(r2.state, {
      type: "poker_action",
      playerId: "p3",
      action: "call"
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;

    // Back to p1 who ALREADY acted at full bet 40: raising is NOT reopened!
    const reopenedCheck = validateIntent(r3.state, {
      type: "poker_action",
      playerId: "p1",
      action: "raise",
      amount: 100
    });
    expect(reopenedCheck.valid).toBe(false);
    if (!reopenedCheck.valid) {
      expect(reopenedCheck.code).toBe("RAISE_NOT_REOPENED");
    }
  });

  it("simulates a complete 4-player Texas Hold'em match with Casual & Standard bots", () => {
    const def = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      cashSessionLength: "10",
      blinds: "25/50"
    }).definition;

    let { state } = createMatch(
      def,
      [
        { playerId: "b1", displayName: "Bot Nova" },
        { playerId: "b2", displayName: "Bot Orion" },
        { playerId: "b3", displayName: "Bot Atlas" },
        { playerId: "b4", displayName: "Bot Vega" }
      ],
      { matchId: "pk-bots", seed: 999 }
    );

    let steps = 0;
    let finalResult = undefined;
    while (state.phase !== "finished" && steps < 400) {
      steps += 1;
      const actor =
        state.phase === "hand_settlement"
          ? state.casino!.seats.find((s) => !s.isEliminated && !s.hasConfirmedNextHand)?.playerId
          : state.players[state.currentTurnIndex]?.playerId;
      expect(actor).toBeTruthy();
      const diff = actor === "b1" || actor === "b3" ? "standard" : "casual";
      const intent = chooseBotIntent(state, actor!, { difficulty: diff });
      expect(intent).not.toBeNull();
      expect(validateIntent(state, intent!).valid).toBe(true);

      const res = applyIntent(state, intent!);
      expect(res.ok).toBe(true);
      if (!res.ok) break;
      state = res.state;
      finalResult = res.matchResult;
    }

    expect(state.phase).toBe("finished");
    expect(finalResult).toBeDefined();
    const totalNet = finalResult!.placements.reduce((s, p) => s + p.score, 0);
    expect(totalNet).toBe(0); // Net profit conservation invariant!
    const totalChips = state.casino!.seats.reduce((s, seat) => s + seat.chips, 0);
    const totalBoughtIn = state.casino!.seats.reduce((s, seat) => s + seat.totalBoughtIn, 0);
    expect(totalChips).toBe(totalBoughtIn); // Chip conservation invariant!
  });
});
