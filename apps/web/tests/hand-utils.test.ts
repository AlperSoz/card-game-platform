import {
  COLOR_RUSH_PRESET,
  MURLAN_PRESET,
  type CardInstance,
  type PublicPlayerView
} from "@talo/engine";
import { describe, expect, it } from "vitest";
import {
  formatActivityLogEntry,
  formatComboLabel,
  getDeclarationChoices,
  getHighestRankCardIds,
  getWildDeclarationTarget,
  orderOpponentsRelativeToViewer,
  orderPlayCardsForDisplay,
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
    expect(
      formatComboLabel({
        ruleId: "flanked_triple",
        kind: "flanked_triple",
        overrideTier: 0,
        length: 5,
        compareValue: 5,
        rank: "5",
        suit: null
      })
    ).toBe("Triple Bridge · 5s");
  });

  it("supports custom hand sort order while appending newly acquired cards", () => {
    const c1 = makeCard({ instanceId: "a", rank: "3", rankValue: 3 });
    const c2 = makeCard({ instanceId: "b", rank: "K", rankValue: 13 });
    const c3 = makeCard({ instanceId: "c", rank: "7", rankValue: 7 });
    const c4 = makeCard({ instanceId: "d", rank: "A", rankValue: 14 });

    expect(
      sortHand([c1, c2, c3, c4], "custom", false, ["b", "a"]).map(
        (c) => c.instanceId
      )
    ).toEqual(["b", "a", "c", "d"]);
  });

  it("orders played straights (including A-low) and flanked triples in sequence order", () => {
    const cards = [
      makeCard({ instanceId: "c5", rank: "5", rankValue: 5, suit: "spades" }),
      makeCard({ instanceId: "cA", rank: "A", rankValue: 14, suit: "hearts" }),
      makeCard({ instanceId: "c3", rank: "3", rankValue: 3, suit: "clubs" }),
      makeCard({ instanceId: "c2", rank: "2", rankValue: 15, suit: "diamonds" }),
      makeCard({ instanceId: "c4", rank: "4", rankValue: 4, suit: "spades" })
    ];
    const ordered = orderPlayCardsForDisplay(
      cards,
      {
        ruleId: "straight",
        kind: "straight",
        overrideTier: 0,
        length: 5,
        compareValue: 4,
        rank: "5",
        suit: null
      },
      MURLAN_PRESET
    );
    expect(ordered.map((c) => c.rank)).toEqual(["A", "2", "3", "4", "5"]);

    const tripleBridge = [
      makeCard({ instanceId: "t6", rank: "6", rankValue: 6, suit: "spades" }),
      makeCard({ instanceId: "t5a", rank: "5", rankValue: 5, suit: "clubs" }),
      makeCard({ instanceId: "t4", rank: "4", rankValue: 4, suit: "hearts" }),
      makeCard({ instanceId: "t5b", rank: "5", rankValue: 5, suit: "diamonds" }),
      makeCard({ instanceId: "t5c", rank: "5", rankValue: 5, suit: "hearts" })
    ];
    const orderedBridge = orderPlayCardsForDisplay(
      tripleBridge,
      {
        ruleId: "flanked_triple",
        kind: "flanked_triple",
        overrideTier: 0,
        length: 5,
        compareValue: 5,
        rank: "5",
        suit: null
      },
      MURLAN_PRESET
    );
    expect(orderedBridge.map((c) => c.rank)).toEqual(["4", "5", "5", "5", "6"]);
  });

  it("formats exact compact cards in activity log for straights, triple bridges, bombs, and exchanges", () => {
    const players: PublicPlayerView[] = [
      {
        playerId: "p1",
        displayName: "Alper",
        seatIndex: 0,
        handCount: 5,
        hasPassed: false,
        finishedPlacement: null,
        score: 0,
        roundPlacements: []
      },
      {
        playerId: "p2",
        displayName: "Besa",
        seatIndex: 1,
        handCount: 5,
        hasPassed: false,
        finishedPlacement: null,
        score: 0,
        roundPlacements: []
      }
    ];

    const straightEntry = formatActivityLogEntry(
      {
        type: "cards_played",
        playerId: "p1",
        cards: [
          makeCard({ instanceId: "1", rank: "3", rankValue: 3, suit: "spades" }),
          makeCard({ instanceId: "2", rank: "4", rankValue: 4, suit: "diamonds" }),
          makeCard({ instanceId: "3", rank: "5", rankValue: 5, suit: "clubs" }),
          makeCard({ instanceId: "4", rank: "6", rankValue: 6, suit: "hearts" }),
          makeCard({ instanceId: "5", rank: "7", rankValue: 7, suit: "spades" })
        ],
        combo: {
          ruleId: "straight",
          kind: "straight",
          overrideTier: 0,
          length: 5,
          compareValue: 6,
          rank: "7",
          suit: null
        },
        declaredSuit: null,
        declaredColor: null
      },
      players
    );
    expect(straightEntry?.text).toContain("3♠ 4♦ 5♣ 6♥ 7♠");

    const bridgeEntry = formatActivityLogEntry(
      {
        type: "cards_played",
        playerId: "p1",
        cards: [
          makeCard({ instanceId: "1", rank: "4", rankValue: 4, suit: "hearts" }),
          makeCard({ instanceId: "2", rank: "5", rankValue: 5, suit: "clubs" }),
          makeCard({ instanceId: "3", rank: "5", rankValue: 5, suit: "diamonds" }),
          makeCard({ instanceId: "4", rank: "5", rankValue: 5, suit: "hearts" }),
          makeCard({ instanceId: "5", rank: "6", rankValue: 6, suit: "spades" })
        ],
        combo: {
          ruleId: "flanked_triple",
          kind: "flanked_triple",
          overrideTier: 0,
          length: 5,
          compareValue: 5,
          rank: "5",
          suit: null
        },
        declaredSuit: null,
        declaredColor: null
      },
      players
    );
    expect(bridgeEntry?.text).toContain("4♥ 5♣ 5♦ 5♥ 6♠");
    expect(bridgeEntry?.text).toContain("Triple Bridge · 5s");

    const bombEntry = formatActivityLogEntry(
      {
        type: "cards_played",
        playerId: "p2",
        cards: [
          makeCard({ instanceId: "1", rank: "7", rankValue: 7, suit: "spades" }),
          makeCard({ instanceId: "2", rank: "7", rankValue: 7, suit: "hearts" }),
          makeCard({ instanceId: "3", rank: "7", rankValue: 7, suit: "diamonds" }),
          makeCard({ instanceId: "4", rank: "7", rankValue: 7, suit: "clubs" })
        ],
        combo: {
          ruleId: "four_of_a_kind",
          kind: "four_of_a_kind",
          overrideTier: 1,
          length: 4,
          compareValue: 7,
          rank: "7",
          suit: null
        },
        declaredSuit: null,
        declaredColor: null
      },
      players
    );
    expect(bombEntry?.text).toContain("7♠ 7♥ 7♦ 7♣");
    expect(bombEntry?.tone).toBe("bomb");

    const exchangeEntry = formatActivityLogEntry(
      {
        type: "cards_exchanged",
        exchangeId: "ex1",
        fromPlayerId: "p2",
        toPlayerId: "p1",
        step: "low_gives_highest",
        count: 1,
        cards: [
          makeCard({ instanceId: "rj", rank: "RJ", rankValue: 17, suit: null })
        ]
      },
      players
    );
    expect(exchangeEntry?.text).toContain("Besa gave RJ to Alper");

    const exemptEntry = formatActivityLogEntry(
      {
        type: "exchange_exempted",
        roundNumber: 2,
        lowPlayerId: "p2",
        highPlayerId: "p1",
        leaderPlayerId: "p1",
        label: "Double-Joker Immunity",
        requiredTemplateIds: ["joker_black", "joker_red"]
      },
      players
    );
    expect(exemptEntry?.text).toContain("Double-Joker Immunity");
    expect(exemptEntry?.text).toContain("Besa keeps both Jokers");
  });
});
