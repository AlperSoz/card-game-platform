import {
  calculateSidePots,
  distributeSidePots,
  type PokerHandEvaluation
} from "../src/index.js";
import { describe, expect, it } from "vitest";

const evalHigh = (rank: number, label: string): PokerHandEvaluation => ({
  category: 1,
  categoryName: "One Pair",
  label,
  tiebreakers: [rank, 14, 13, 12],
  bestFiveCardIds: []
});

describe("calculateSidePots & distributeSidePots", () => {
  it("computes main and side pots accurately for multi-way all-ins with folded dead money", () => {
    const pots = calculateSidePots(
      {
        p1: 100, // short all-in
        p2: 300, // medium all-in
        p3: 500, // deep stack
        p4: 50 // folded dead money
      },
      new Set(["p4"])
    );

    expect(pots).toEqual([
      { amount: 350, eligiblePlayerIds: ["p1", "p2", "p3"] }, // 50*4 + 50*3 = 350
      { amount: 400, eligiblePlayerIds: ["p2", "p3"] },       // 200*2 = 400
      { amount: 200, eligiblePlayerIds: ["p3"] }              // uncalled 200 back to p3
    ]);
  });

  it("splits tied pots evenly and assigns odd remainder chip clockwise from left of dealer", () => {
    const pots = [{ amount: 101, eligiblePlayerIds: ["p1", "p2", "p3"] }];
    const evaluations = {
      p1: evalHigh(10, "One Pair, Tens"),
      p2: evalHigh(10, "One Pair, Tens"),
      p3: evalHigh(8, "One Pair, Eights")
    };

    // p2 is left of dealer before p1, so p2 receives the extra odd chip
    const result = distributeSidePots(pots, evaluations, ["p2", "p3", "p1"]);
    expect(result.payouts).toEqual({
      p2: 51,
      p1: 50
    });
    expect(result.potBreakdown[0]?.winnerIds).toEqual(["p2", "p1"]);
  });

  it("awards main pot to best hand while deep stack captures side pot", () => {
    const pots = [
      { amount: 300, eligiblePlayerIds: ["short", "mid", "deep"] },
      { amount: 400, eligiblePlayerIds: ["mid", "deep"] }
    ];
    const evaluations = {
      short: evalHigh(14, "One Pair, Aces"),
      mid: evalHigh(12, "One Pair, Queens"),
      deep: evalHigh(13, "One Pair, Kings")
    };

    const result = distributeSidePots(pots, evaluations, ["short", "mid", "deep"]);
    expect(result.payouts).toEqual({
      short: 300,
      deep: 400
    });
  });
});
