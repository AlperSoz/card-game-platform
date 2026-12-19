import {
  comparePokerHands,
  evaluateBestPokerHand,
  type CardInstance
} from "../src/index.js";
import { describe, expect, it } from "vitest";

const SUIT_NAME: Record<string, string> = {
  s: "spades",
  h: "hearts",
  d: "diamonds",
  c: "clubs"
};

function c(code: string): CardInstance {
  const suitChar = code.slice(-1).toLowerCase();
  const rank = code.slice(0, -1).toUpperCase().replace("T", "10");
  const suit = SUIT_NAME[suitChar]!;
  const rankValue =
    rank === "A"
      ? 14
      : rank === "K"
        ? 13
        : rank === "Q"
          ? 12
          : rank === "J"
            ? 11
            : Number(rank);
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

describe("evaluateBestPokerHand (5-to-7 card evaluator)", () => {
  it("ranks all 10 standard Poker hand categories accurately", () => {
    const royalFlush = evaluateBestPokerHand([c("As"), c("Ks"), c("Qs"), c("Js"), c("10s"), c("2d"), c("3c")]);
    const straightFlush = evaluateBestPokerHand([c("9h"), c("8h"), c("7h"), c("6h"), c("5h"), c("2c"), c("Kd")]);
    const quads = evaluateBestPokerHand([c("Ah"), c("As"), c("Ad"), c("Ac"), c("Ks"), c("2d"), c("3c")]);
    const fullHouse = evaluateBestPokerHand([c("Kh"), c("Ks"), c("Kd"), c("10c"), c("10s"), c("2d"), c("3c")]);
    const flush = evaluateBestPokerHand([c("Ah"), c("Jh"), c("8h"), c("5h"), c("2h"), c("Kc"), c("Qd")]);
    const straight = evaluateBestPokerHand([c("Qh"), c("Js"), c("10d"), c("9c"), c("8s"), c("2h"), c("3d")]);
    const trips = evaluateBestPokerHand([c("Jh"), c("Js"), c("Jd"), c("Ac"), c("4s"), c("2d"), c("3c")]);
    const twoPair = evaluateBestPokerHand([c("Qh"), c("Qs"), c("8d"), c("8c"), c("As"), c("2d"), c("3c")]);
    const onePair = evaluateBestPokerHand([c("Kh"), c("Ks"), c("Ad"), c("9c"), c("4s"), c("2d"), c("3c")]);
    const highCard = evaluateBestPokerHand([c("Ah"), c("Js"), c("9d"), c("7c"), c("4s"), c("2d"), c("3c")]);

    expect(royalFlush.category).toBe(9);
    expect(royalFlush.label).toBe("Royal Flush");
    expect(straightFlush.category).toBe(8);
    expect(quads.category).toBe(7);
    expect(fullHouse.category).toBe(6);
    expect(fullHouse.label).toBe("Full House, Kings full of Tens");
    expect(flush.category).toBe(5);
    expect(straight.category).toBe(4);
    expect(trips.category).toBe(3);
    expect(twoPair.category).toBe(2);
    expect(onePair.category).toBe(1);
    expect(highCard.category).toBe(0);

    const ordered = [
      royalFlush,
      straightFlush,
      quads,
      fullHouse,
      flush,
      straight,
      trips,
      twoPair,
      onePair,
      highCard
    ];
    for (let i = 0; i < ordered.length - 1; i++) {
      expect(comparePokerHands(ordered[i]!, ordered[i + 1]!)).toBeGreaterThan(0);
    }
  });

  it("recognizes wheel straights (A-2-3-4-5) as lower than 6-high straights", () => {
    const wheel = evaluateBestPokerHand([c("Ah"), c("2s"), c("3d"), c("4c"), c("5s"), c("Kd"), c("Qc")]);
    const sixHigh = evaluateBestPokerHand([c("2h"), c("3s"), c("4d"), c("5c"), c("6s"), c("Kd"), c("Qc")]);
    const wheelFlush = evaluateBestPokerHand([c("As"), c("2s"), c("3s"), c("4s"), c("5s")]);

    expect(wheel.category).toBe(4);
    expect(wheel.tiebreakers).toEqual([5]);
    expect(sixHigh.category).toBe(4);
    expect(comparePokerHands(sixHigh, wheel)).toBeGreaterThan(0);
    expect(wheelFlush.category).toBe(8);
    expect(wheelFlush.tiebreakers).toEqual([5]);
  });

  it("breaks ties accurately using exact kickers and detects true split pots", () => {
    const aceKingHigh = evaluateBestPokerHand([c("Qh"), c("Qs"), c("Ad"), c("Kc"), c("4s"), c("2d"), c("3c")]);
    const aceJackHigh = evaluateBestPokerHand([c("Qd"), c("Qc"), c("As"), c("Jc"), c("4h"), c("2s"), c("3d")]);
    const tiedOne = evaluateBestPokerHand([c("As"), c("Ks"), c("Qd"), c("Jc"), c("9h")]);
    const tiedTwo = evaluateBestPokerHand([c("Ah"), c("Kd"), c("Qc"), c("Js"), c("9d")]);

    expect(comparePokerHands(aceKingHigh, aceJackHigh)).toBeGreaterThan(0);
    expect(comparePokerHands(tiedOne, tiedTwo)).toBe(0);
  });
});
