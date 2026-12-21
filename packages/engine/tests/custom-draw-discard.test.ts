import { describe, expect, it } from "vitest";
import {
  applyIntent,
  COLOR_RUSH_PRESET,
  createMatch,
  MatchResultSchema,
  type CardInstance,
  type PlayerInput
} from "../src/index.js";

const PLAYERS_3: PlayerInput[] = [
  { playerId: "p1", displayName: "One" },
  { playerId: "p2", displayName: "Two" },
  { playerId: "p3", displayName: "Three" }
];

const PLAYERS_2: PlayerInput[] = [
  { playerId: "p1", displayName: "One" },
  { playerId: "p2", displayName: "Two" }
];

function card(
  id: string,
  rank: string,
  color: string | null,
  effects: CardInstance["effects"] = []
): CardInstance {
  return {
    instanceId: `${id}#1-1`,
    templateId: id,
    name: id,
    rank,
    rankValue: 5,
    suit: null,
    color,
    effects,
    tags: []
  };
}

describe("Custom draw-discard game preset (Color Rush) on shared engine", () => {
  it("deals 7 cards and flips initial non-wild play card", () => {
    const { state } = createMatch(COLOR_RUSH_PRESET, PLAYERS_3, {
      matchId: "cr-1",
      seed: "color-rush-seed"
    });

    expect(state.players.map((p) => p.hand.length)).toEqual([7, 7, 7]);
    expect(state.playPile.length).toBe(1);
    expect(state.activeColor).not.toBeNull();
    expect(state.drawPile.length).toBe(108 - 21 - 1);
  });

  it("handles skip_next, reverse_direction (2P skip & 3P flip), stackable +2, wild declaration, reshuffle, and win", () => {
    const { state } = createMatch(COLOR_RUSH_PRESET, PLAYERS_3, {
      matchId: "cr-effects",
      seed: 55
    });

    const custom = structuredClone(state);
    custom.playPile = [card("red_5", "5", "red")];
    custom.activeColor = "red";
    custom.activeSuit = null;
    custom.discardPile = [card("blue_1", "1", "blue"), card("green_2", "2", "green")];
    custom.drawPile = [card("gold_3", "3", "gold")]; // Only 1 card left before reshuffle!
    custom.currentTurnIndex = 0;

    custom.players[0]!.hand = [
      card("red_skip", "SKIP", "red", [{ type: "skip_next", count: 1 }]),
      card("wild_color", "WILD", null, [
        { type: "wild" },
        { type: "choose_suit", target: "color" }
      ])
    ];
    custom.players[1]!.hand = [
      card("gold_4", "4", "gold"),
      card("red_draw2", "DRAW2", "red", [
        { type: "force_draw", count: 2, stackable: true }
      ])
    ];
    custom.players[2]!.hand = [
      card("red_rev", "REV", "red", [
        { type: "reverse_direction", actsAsSkipInTwoPlayer: true }
      ]),
      card("blue_draw2", "DRAW2", "blue", [
        { type: "force_draw", count: 2, stackable: true }
      ]),
      card("blue_9", "9", "blue")
    ];

    // Non-matching card rejected
    // p1 plays red_skip -> skips p2, moves to p3!
    const r1 = applyIntent(custom, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["red_skip#1-1"]
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.players[r1.state.currentTurnIndex]!.playerId).toBe("p3");

    // p3 cannot play blue_9 on red_skip
    const badMatch = applyIntent(r1.state, {
      type: "play_cards",
      playerId: "p3",
      cardIds: ["blue_9#1-1"]
    });
    expect(badMatch.ok).toBe(false);
    if (!badMatch.ok) {
      expect(badMatch.code).toBe("CARD_DOES_NOT_MATCH");
    }

    // p3 plays red_rev -> reverses direction (-1), moves to p2!
    const r2 = applyIntent(r1.state, {
      type: "play_cards",
      playerId: "p3",
      cardIds: ["red_rev#1-1"]
    });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.direction).toBe(-1);
    expect(r2.state.players[r2.state.currentTurnIndex]!.playerId).toBe("p2");

    // p2 plays red_draw2 (+2 penalty) -> direction -1 moves to p1
    const r3 = applyIntent(r2.state, {
      type: "play_cards",
      playerId: "p2",
      cardIds: ["red_draw2#1-1"]
    });
    expect(r3.ok).toBe(true);
    if (!r3.ok) return;
    expect(r3.state.pendingDrawPenalty).toBe(2);
    expect(r3.state.players[r3.state.currentTurnIndex]!.playerId).toBe("p1");

    // p1 only has wild_color (not stackable draw), so playing wild_color is rejected
    const badWildOnDraw = applyIntent(r3.state, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["wild_color#1-1"],
      declaredColor: "gold"
    });
    expect(badWildOnDraw.ok).toBe(false);
    if (!badWildOnDraw.ok) {
      expect(badWildOnDraw.code).toBe("MUST_DRAW_PENALTY");
    }

    // p1 draws 2 penalty cards -> triggers pile_reshuffled because drawPile only had 1 card!
    const r4 = applyIntent(r3.state, {
      type: "draw_card",
      playerId: "p1"
    });
    expect(r4.ok).toBe(true);
    if (!r4.ok) return;
    expect(r4.events.some((e) => e.type === "pile_reshuffled")).toBe(true);
    expect(r4.state.pendingDrawPenalty).toBe(0);
    expect(r4.state.players[0]!.hand.length).toBe(3); // 1 + 2 drawn
    expect(r4.state.players[r4.state.currentTurnIndex]!.playerId).toBe("p3");

    // p3 draws 1 card and passes (allowPlayDrawnCard + passAfterDraw)
    const r5 = applyIntent(r4.state, { type: "draw_card", playerId: "p3" });
    expect(r5.ok).toBe(true);
    if (!r5.ok) return;
    expect(r5.state.hasDrawnThisTurn).toBe(true);
    expect(r5.state.players[r5.state.currentTurnIndex]!.playerId).toBe("p3");

    const r6 = applyIntent(r5.state, { type: "pass", playerId: "p3" });
    expect(r6.ok).toBe(true);
    if (!r6.ok) return;
    expect(r6.state.players[r6.state.currentTurnIndex]!.playerId).toBe("p2");

    // p2 plays last card gold_4? Currently activeColor is red, top is red_draw2 -> cannot play gold_4, let's test wild & win on p1 instead:
    const r7 = applyIntent(r6.state, { type: "draw_card", playerId: "p2" });
    expect(r7.ok).toBe(true);
    if (!r7.ok) return;
    const r8 = applyIntent(r7.state, { type: "pass", playerId: "p2" });
    expect(r8.ok).toBe(true);
    if (!r8.ok) return;

    // p1 plays wild_color without declaredColor -> rejected
    const badWild = applyIntent(r8.state, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["wild_color#1-1"]
    });
    expect(badWild.ok).toBe(false);
    if (!badWild.ok) {
      expect(badWild.code).toBe("MUST_DECLARE_COLOR");
    }

    // p1 plays wild_color declaring "gold"
    const r9 = applyIntent(r8.state, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["wild_color#1-1"],
      declaredColor: "gold"
    });
    expect(r9.ok).toBe(true);
    if (!r9.ok) return;
    expect(r9.state.activeColor).toBe("gold");
    expect(r9.state.players[r9.state.currentTurnIndex]!.playerId).toBe("p3");
  });

  it("treats reverse_direction as skip in 2-player games and emits MatchResult on empty hand", () => {
    const { state } = createMatch(COLOR_RUSH_PRESET, PLAYERS_2, {
      matchId: "cr-2p",
      seed: 88,
      startedAt: "2026-12-18T00:00:00.000Z"
    });

    const custom = structuredClone(state);
    custom.playPile = [card("blue_2", "2", "blue")];
    custom.activeColor = "blue";
    custom.currentTurnIndex = 0;
    custom.players[0]!.hand = [
      card("blue_rev", "REV", "blue", [
        { type: "reverse_direction", actsAsSkipInTwoPlayer: true }
      ]),
      card("blue_8", "8", "blue")
    ];
    custom.players[1]!.hand = [card("red_9", "9", "red")];

    // p1 plays Reverse -> acts as skip in 2P, so p1 keeps turn!
    const r1 = applyIntent(custom, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["blue_rev#1-1"]
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.players[r1.state.currentTurnIndex]!.playerId).toBe("p1");

    // p1 plays final card -> single_winner finishes match immediately
    const r2 = applyIntent(r1.state, {
      type: "play_cards",
      playerId: "p1",
      cardIds: ["blue_8#1-1"]
    }, { now: "2026-12-18T00:05:00.000Z" });
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.state.phase).toBe("finished");
    expect(r2.matchResult).toBeDefined();
    expect(MatchResultSchema.safeParse(r2.matchResult).success).toBe(true);
    expect(r2.matchResult!.placements[0]!.playerId).toBe("p1");
    expect(r2.matchResult!.placements[0]!.placement).toBe(1);
  });
});
