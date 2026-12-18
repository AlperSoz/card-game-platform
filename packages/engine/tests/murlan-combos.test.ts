import { describe, expect, it } from "vitest";
import {
  canBeatCombo,
  evaluateCombo,
  MURLAN_PRESET,
  type CardInstance,
  type ClimbComboPlayRules
} from "../src/index.js";

const playRules = MURLAN_PRESET.playRules as ClimbComboPlayRules;

function card(
  rank: string,
  suit: string | null = "spades"
): CardInstance {
  const rankMap: Record<string, number> = {
    "3": 3,
    "4": 4,
    "5": 5,
    "6": 6,
    "7": 7,
    "8": 8,
    "9": 9,
    "10": 10,
    J: 11,
    Q: 12,
    K: 13,
    A: 14,
    "2": 15,
    BJ: 16,
    RJ: 17
  };
  return {
    instanceId: `${rank}_${suit ?? "none"}#${Math.random().toString(36).slice(2, 7)}`,
    templateId:
      rank === "BJ"
        ? "joker_black"
        : rank === "RJ"
          ? "joker_red"
          : `${rank}_${suit}`,
    name: `${rank}`,
    rank,
    rankValue: rankMap[rank]!,
    suit,
    color: suit === "hearts" || suit === "diamonds" || rank === "RJ" ? "red" : "black",
    effects: [],
    tags: rank === "BJ" || rank === "RJ" ? ["joker"] : ["standard"]
  };
}

describe("Murlan combo evaluation & bomb hierarchy", () => {
  it("evaluates singles, pairs, triples, and four-of-a-kind accurately", () => {
    expect(evaluateCombo([card("3", "spades")], playRules)?.kind).toBe("single");
    expect(
      evaluateCombo([card("7", "spades"), card("7", "hearts")], playRules)?.kind
    ).toBe("pair");
    expect(
      evaluateCombo(
        [card("K", "spades"), card("K", "hearts"), card("K", "clubs")],
        playRules
      )?.kind
    ).toBe("triple");

    const four = evaluateCombo(
      [
        card("5", "spades"),
        card("5", "hearts"),
        card("5", "diamonds"),
        card("5", "clubs")
      ],
      playRules
    );
    expect(four?.kind).toBe("four_of_a_kind");
    expect(four?.overrideTier).toBe(1);
  });

  it("rejects pairing Black Joker and Red Joker, and enforces RJ > BJ > 2", () => {
    expect(
      evaluateCombo([card("BJ", null), card("RJ", null)], playRules)
    ).toBeNull();

    const two = evaluateCombo([card("2", "spades")], playRules)!;
    const bj = evaluateCombo([card("BJ", null)], playRules)!;
    const rj = evaluateCombo([card("RJ", null)], playRules)!;

    expect(canBeatCombo(bj, two, playRules)).toBe(true);
    expect(canBeatCombo(rj, bj, playRules)).toBe(true);
    expect(canBeatCombo(bj, rj, playRules)).toBe(false);
  });

  it("validates 5+ straights (A-2-3-4-5, 2-3-4-5-6, 10-J-Q-K-A) and rejects J-Q-K-A-2 and Jokers", () => {
    const lowAceStraight = evaluateCombo(
      [
        card("A", "spades"),
        card("2", "hearts"),
        card("3", "clubs"),
        card("4", "diamonds"),
        card("5", "spades")
      ],
      playRules
    );
    expect(lowAceStraight?.kind).toBe("straight");
    expect(lowAceStraight?.length).toBe(5);

    const twoStartStraight = evaluateCombo(
      [
        card("2", "spades"),
        card("3", "hearts"),
        card("4", "clubs"),
        card("5", "diamonds"),
        card("6", "spades")
      ],
      playRules
    );
    expect(twoStartStraight?.kind).toBe("straight");
    expect(canBeatCombo(twoStartStraight!, lowAceStraight!, playRules)).toBe(
      true
    );

    const broadway = evaluateCombo(
      [
        card("10", "spades"),
        card("J", "hearts"),
        card("Q", "clubs"),
        card("K", "diamonds"),
        card("A", "spades")
      ],
      playRules
    );
    expect(broadway?.kind).toBe("straight");
    expect(canBeatCombo(broadway!, twoStartStraight!, playRules)).toBe(true);

    // Reject J-Q-K-A-2 wrap
    expect(
      evaluateCombo(
        [
          card("J", "spades"),
          card("Q", "hearts"),
          card("K", "clubs"),
          card("A", "diamonds"),
          card("2", "spades")
        ],
        playRules
      )
    ).toBeNull();

    // Reject Jokers in straights
    expect(
      evaluateCombo(
        [
          card("10", "spades"),
          card("J", "hearts"),
          card("Q", "clubs"),
          card("K", "diamonds"),
          card("BJ", null)
        ],
        playRules
      )
    ).toBeNull();

    // Reject duplicate ranks in straights
    expect(
      evaluateCombo(
        [
          card("3", "spades"),
          card("3", "hearts"),
          card("4", "clubs"),
          card("5", "diamonds"),
          card("6", "spades")
        ],
        playRules
      )
    ).toBeNull();

    // Reject mismatched straight lengths for normal straights
    const sixCardStraight = evaluateCombo(
      [
        card("3", "spades"),
        card("4", "hearts"),
        card("5", "clubs"),
        card("6", "diamonds"),
        card("7", "spades"),
        card("8", "hearts")
      ],
      playRules
    )!;
    expect(canBeatCombo(sixCardStraight, lowAceStraight!, playRules)).toBe(
      false
    );
  });

  it("enforces full bomb hierarchy: normal < 4-of-a-kind < straight flush", () => {
    const redJoker = evaluateCombo([card("RJ", null)], playRules)!;
    const pairOfTwos = evaluateCombo(
      [card("2", "spades"), card("2", "hearts")],
      playRules
    )!;
    const broadway = evaluateCombo(
      [
        card("10", "spades"),
        card("J", "hearts"),
        card("Q", "clubs"),
        card("K", "diamonds"),
        card("A", "spades")
      ],
      playRules
    )!;

    const fourThrees = evaluateCombo(
      [
        card("3", "spades"),
        card("3", "hearts"),
        card("3", "diamonds"),
        card("3", "clubs")
      ],
      playRules
    )!;
    const fourAces = evaluateCombo(
      [
        card("A", "spades"),
        card("A", "hearts"),
        card("A", "diamonds"),
        card("A", "clubs")
      ],
      playRules
    )!;

    const sf5Low = evaluateCombo(
      [
        card("A", "hearts"),
        card("2", "hearts"),
        card("3", "hearts"),
        card("4", "hearts"),
        card("5", "hearts")
      ],
      playRules
    )!;
    const sf5High = evaluateCombo(
      [
        card("10", "spades"),
        card("J", "spades"),
        card("Q", "spades"),
        card("K", "spades"),
        card("A", "spades")
      ],
      playRules
    )!;
    const sf6 = evaluateCombo(
      [
        card("3", "clubs"),
        card("4", "clubs"),
        card("5", "clubs"),
        card("6", "clubs"),
        card("7", "clubs"),
        card("8", "clubs")
      ],
      playRules
    )!;

    expect(sf5Low.kind).toBe("straight_flush");
    expect(sf5Low.overrideTier).toBe(2);

    // 4-of-a-kind beats any normal combo
    expect(canBeatCombo(fourThrees, redJoker, playRules)).toBe(true);
    expect(canBeatCombo(fourThrees, pairOfTwos, playRules)).toBe(true);
    expect(canBeatCombo(fourThrees, broadway, playRules)).toBe(true);

    // Normal combos cannot beat 4-of-a-kind
    expect(canBeatCombo(redJoker, fourThrees, playRules)).toBe(false);
    expect(canBeatCombo(broadway, fourThrees, playRules)).toBe(false);

    // Higher 4-of-a-kind beats lower 4-of-a-kind
    expect(canBeatCombo(fourAces, fourThrees, playRules)).toBe(true);
    expect(canBeatCombo(fourThrees, fourAces, playRules)).toBe(false);

    // Straight flush beats 4-of-a-kind (even 4 Aces)
    expect(canBeatCombo(sf5Low, fourAces, playRules)).toBe(true);
    expect(canBeatCombo(fourAces, sf5Low, playRules)).toBe(false);

    // Straight flush vs straight flush: higher equal length beats lower, longer beats shorter
    expect(canBeatCombo(sf5High, sf5Low, playRules)).toBe(true);
    expect(canBeatCombo(sf6, sf5High, playRules)).toBe(true);
    expect(canBeatCombo(sf5High, sf6, playRules)).toBe(false);
  });
});
