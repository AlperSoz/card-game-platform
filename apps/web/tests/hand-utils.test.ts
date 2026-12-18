import {
  COLOR_RUSH_PRESET,
  MURLAN_PRESET,
  type CardInstance,
  type PublicPlayerView
} from "@talo/engine";
import { describe, expect, it } from "vitest";
import {
  formatComboLabel,
  getDeclarationChoices,
  getHighestRankCardIds,
  getWildDeclarationTarget,
  orderOpponentsRelativeToViewer,
  sortHand
} from "../src/lib/hand-utils.js";

function makeCard(overrides: Partial<CardInstance>): CardInstance {
  return {
    instanceId: "c1",
    templateId: "3_spades",
    name: "3 of Spades",
    rank: "3",
    rankValue: 3,
    suit: "spades",
    color: "black",
    effects: [],
    tags: ["standard"],
    ...overrides
  };
}

describe("hand-utils", () => {
  it("sorts cards by rank ascending, descending, and suit", () => {
    const c1 = makeCard({
      instanceId: "a",
      rank: "K",
      rankValue: 13,
      suit: "hearts",
      color: "red"
    });
    const c2 = makeCard({
      instanceId: "b",
      rank: "3",
      rankValue: 3,
      suit: "spades",
      color: "black"
    });
    const c3 = makeCard({
      instanceId: "c",
      rank: "2",
      rankValue: 15,
      suit: "clubs",
      color: "black"
    });

    expect(sortHand([c1, c2, c3], "rank_asc").map((c) => c.instanceId)).toEqual([
      "b",
      "a",
      "c"
    ]);
    expect(sortHand([c1, c2, c3], "rank_desc").map((c) => c.instanceId)).toEqual([
      "c",
      "a",
      "b"
    ]);
    expect(sortHand([c1, c2, c3], "suit").map((c) => c.instanceId)).toEqual([
      "b",
      "c",
      "a"
    ]);
  });

  it("picks highest-ranked cards for card exchange", () => {
    const cards = [
      makeCard({ instanceId: "low", rank: "4", rankValue: 4 }),
      makeCard({ instanceId: "mid", rank: "A", rankValue: 14 }),
      makeCard({ instanceId: "top", rank: "RJ", rankValue: 17, suit: null })
    ];

    expect(getHighestRankCardIds(cards, 1)).toEqual(["top"]);
    expect(getHighestRankCardIds(cards, 2)).toEqual(["top", "mid"]);
  });

  it("orders opponents clockwise relative to viewer seat", () => {
    const players: PublicPlayerView[] = [0, 1, 2, 3].map((seatIndex) => ({
      playerId: `p${seatIndex}`,
      displayName: `Player ${seatIndex}`,
      seatIndex,
      handCount: 5,
      hasPassed: false,
      finishedPlacement: null,
      score: 0,
      roundPlacements: []
    }));

    expect(
      orderOpponentsRelativeToViewer(players, "p2").map((p) => p.playerId)
    ).toEqual(["p3", "p0", "p1"]);
  });

  it("detects wild declaration targets and extracts choices from definition", () => {
    const wildCard = makeCard({
      instanceId: "w1",
      templateId: "wild_color",
      name: "Wild Card",
      rank: "WILD",
      rankValue: 30,
      suit: null,
      color: null,
      effects: [{ type: "wild" }, { type: "choose_suit", target: "color" }],
      tags: ["wild"]
    });

    expect(getWildDeclarationTarget([wildCard], COLOR_RUSH_PRESET)).toBe(
      "color"
    );
    expect(
      getWildDeclarationTarget([makeCard({})], MURLAN_PRESET)
    ).toBeNull();
    expect(getDeclarationChoices("color", COLOR_RUSH_PRESET)).toEqual([
      "red",
      "blue",
      "green",
      "gold"
    ]);
  });

  it("formats evaluated combo labels cleanly", () => {
    expect(
      formatComboLabel({
        ruleId: "four_of_a_kind",
        kind: "four_of_a_kind",
        overrideTier: 1,
        length: 4,
        compareValue: 10,
        rank: "10",
        suit: null
      })
    ).toBe("Four of a Kind · 10s");
  });
});
