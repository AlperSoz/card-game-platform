import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  createMatch,
  evaluateCombo,
  canBeatCombo,
  MatchResultSchema,
  MURLAN_PRESET,
  type ClimbComboPlayRules,
  type MatchState,
  type PlayerInput
} from "../src/index.js";
import {
  advanceMurlanHandArrange,
  advanceMurlanPreRound,
  advanceMurlanRoundSummary
} from "./helpers/murlan-helpers.js";

const PLAYERS: PlayerInput[] = [
  { playerId: "p1", displayName: "Alper" },
  { playerId: "p2", displayName: "Besa" },
  { playerId: "p3", displayName: "Dritan" },
  { playerId: "p4", displayName: "Elona" }
];

function chooseLowestLegalMove(state: MatchState) {
  const player = state.players[state.currentTurnIndex]!;
  const playRules = state.definition.playRules as ClimbComboPlayRules;
  const sortedHand = [...player.hand].sort((a, b) => a.rankValue - b.rankValue);

  const isForcedOpen =
    state.roundNumber === 1 &&
    state.roundTurnNumber === 0 &&
    state.definition.turnOrder.firstRoundLeader.mode === "card_holder" &&
    state.definition.turnOrder.firstRoundLeader.mustIncludeCard;

  if (isForcedOpen) {
    const threeSpades = sortedHand.find((c) => c.templateId === "3_spades");
    if (threeSpades) {
      return {
        type: "play_cards" as const,
        playerId: player.playerId,
        cardIds: [threeSpades.instanceId]
      };
    }
  }

  if (state.activeTrick.combo === null) {
    const card = sortedHand[0]!;
    return {
      type: "play_cards" as const,
      playerId: player.playerId,
      cardIds: [card.instanceId]
    };
  }

  // Try single if active is single, else try lowest matching single/pair or 4-of-a-kind bomb
  const targetKind = state.activeTrick.combo.kind;
  if (targetKind === "single") {
    for (const c of sortedHand) {
      const ev = evaluateCombo([c], playRules);
      if (ev && canBeatCombo(ev, state.activeTrick.combo, playRules)) {
        return {
          type: "play_cards" as const,
          playerId: player.playerId,
          cardIds: [c.instanceId]
        };
      }
    }
  }

  return {
    type: "pass" as const,
    playerId: player.playerId
  };
}

describe("Murlan full multi-round gameplay flow", () => {
  it("deals 54 cards evenly, enforces 3♠ opening lead, locked-out pass, and trick clear handoff", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      lockoutOnPass: true
    });
    const { state: rawState } = createMatch(definition, PLAYERS, {
      matchId: "m-flow-1",
      seed: "murlan-seed-42",
      startedAt: "2026-12-18T00:00:00.000Z"
    });
    const state = advanceMurlanPreRound(rawState);

    const handCounts = state.players.map((p) => p.hand.length);
    expect(handCounts.reduce((a, b) => a + b, 0)).toBe(54);
    expect(handCounts).toEqual([14, 14, 13, 13]);

    const leader = state.players[state.currentTurnIndex]!;
    const threeSpades = leader.hand.find((c) => c.templateId === "3_spades");
    expect(threeSpades).toBeDefined();

    // Cannot pass on empty opening trick
    const passFirst = applyIntent(state, {
      type: "pass",
      playerId: leader.playerId
    });
    expect(passFirst.ok).toBe(false);

    // Cannot omit 3_spades if holding another card
    const nonThree = leader.hand.find((c) => c.templateId !== "3_spades")!;
    const badOpen = applyIntent(state, {
      type: "play_cards",
      playerId: leader.playerId,
      cardIds: [nonThree.instanceId]
    });
    expect(badOpen.ok).toBe(false);
    if (!badOpen.ok) {
      expect(badOpen.code).toBe("MUST_INCLUDE_OPENING_CARD");
    }

    // Valid opening play with 3_spades
    const openRes = applyIntent(state, {
      type: "play_cards",
      playerId: leader.playerId,
      cardIds: [threeSpades!.instanceId]
    });
    expect(openRes.ok).toBe(true);
    if (!openRes.ok) return;

    // Next 3 players pass -> locked out -> trick clears back to leader
    let cur = openRes.state;
    for (let i = 0; i < 3; i++) {
      const p = cur.players[cur.currentTurnIndex]!;
      const pRes = applyIntent(cur, { type: "pass", playerId: p.playerId });
      expect(pRes.ok).toBe(true);
      if (!pRes.ok) return;
      cur = pRes.state;
    }

    expect(cur.activeTrick.combo).toBeNull();
    expect(cur.discardPile.length).toBe(1);
    expect(cur.players[cur.currentTurnIndex]!.playerId).toBe(leader.playerId);
    expect(cur.players.every((p) => !p.hasPassed)).toBe(true);
  });

  it("advances lead clockwise when trick winner empties hand and all others pass", () => {
    const { state: rawState } = createMatch(MURLAN_PRESET, PLAYERS, {
      matchId: "m-empty-handoff",
      seed: 101
    });
    const state = advanceMurlanPreRound(rawState);

    // Customize hands cleanly for deterministic edge-case test
    const custom = structuredClone(state);
    custom.roundTurnNumber = 1; // after opening
    custom.currentTurnIndex = 1; // p2's turn
    custom.players[0]!.hand = [custom.players[0]!.hand[0]!];
    custom.players[1]!.hand = [
      {
        instanceId: "2_spades#1-1",
        templateId: "2_spades",
        name: "2 of Spades",
        rank: "2",
        rankValue: 15,
        suit: "spades",
        color: "black",
        effects: [],
        tags: ["standard"]
      }
    ];
    custom.players[2]!.hand = [
      {
        instanceId: "4_hearts#1-1",
        templateId: "4_hearts",
        name: "4 of Hearts",
        rank: "4",
        rankValue: 4,
        suit: "hearts",
        color: "red",
        effects: [],
        tags: ["standard"]
      },
      {
        instanceId: "5_hearts#1-1",
        templateId: "5_hearts",
        name: "5 of Hearts",
        rank: "5",
        rankValue: 5,
        suit: "hearts",
        color: "red",
        effects: [],
        tags: ["standard"]
      }
    ];
    custom.players[3]!.hand = [
      {
        instanceId: "6_clubs#1-1",
        templateId: "6_clubs",
        name: "6 of Clubs",
        rank: "6",
        rankValue: 6,
        suit: "clubs",
        color: "black",
        effects: [],
        tags: ["standard"]
      }
    ];

    // p2 plays last card (2♠) and finishes 1st
    const r1 = applyIntent(custom, {
      type: "play_cards",
      playerId: "p2",
      cardIds: ["2_spades#1-1"]
    });
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    expect(r1.state.players[1]!.finishedPlacement).toBe(1);

    // p3, p4, p1 all pass -> trick clears and lead moves clockwise from p2 to p3!
    let cur = r1.state;
    for (const pid of ["p3", "p4", "p1"]) {
      const res = applyIntent(cur, { type: "pass", playerId: pid });
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      cur = res.state;
    }

    expect(cur.activeTrick.combo).toBeNull();
    expect(cur.players[cur.currentTurnIndex]!.playerId).toBe("p3");
  });

  it("plays a full 3-round Murlan match with King/Beggar card exchange and emits valid MatchResult", () => {
    const { definition } = applyHouseRules(MURLAN_PRESET, {
      matchEndMode: "fixed_rounds",
      rounds: 3,
      doubleJokerImmunity: false
    });
    let { state } = createMatch(definition, PLAYERS, {
      matchId: "m-full-3r",
      seed: "deterministic-3-rounds",
      startedAt: "2026-12-18T00:00:00.000Z"
    });

    let exchangeCount = 0;
    let safety = 0;
    let finalResult = undefined;

    while (state.phase !== "finished" && safety < 2500) {
      safety++;

      if (state.phase === "deck_cut") {
        state = advanceMurlanPreRound(state);
        continue;
      }
      if (state.phase === "hand_arrange") {
        state = advanceMurlanHandArrange(state);
        continue;
      }
      if (state.phase === "round_summary") {
        state = advanceMurlanRoundSummary(state);
        continue;
      }

      if (state.phase === "card_exchange") {
        exchangeCount++;
        const ex = state.pendingExchanges[0]!;
        if (ex.step === "low_gives_highest") {
          const low = state.players.find((p) => p.playerId === ex.lowPlayerId)!;
          const sortedDesc = [...low.hand].sort(
            (a, b) => b.rankValue - a.rankValue
          );
          const lowestCard = sortedDesc[sortedDesc.length - 1]!;
          const highestCard = sortedDesc[0]!;

          // Verify giving non-highest card is rejected when a strictly lower card exists
          if (lowestCard.rankValue < highestCard.rankValue) {
            const badEx = applyIntent(state, {
              type: "exchange_cards",
              playerId: low.playerId,
              cardIds: [lowestCard.instanceId]
            });
            expect(badEx.ok).toBe(false);
            if (!badEx.ok) {
              expect(badEx.code).toBe("MUST_GIVE_HIGHEST_CARD");
            }
          }

          const okEx = applyIntent(state, {
            type: "exchange_cards",
            playerId: low.playerId,
            cardIds: [highestCard.instanceId]
          });
          expect(okEx.ok).toBe(true);
          if (!okEx.ok) throw new Error(okEx.message);
          state = okEx.state;
        } else if (ex.step === "high_returns_any") {
          const high = state.players.find((p) => p.playerId === ex.highPlayerId)!;
          const sortedAsc = [...high.hand].sort(
            (a, b) => a.rankValue - b.rankValue
          );
          const okReturn = applyIntent(state, {
            type: "exchange_cards",
            playerId: high.playerId,
            cardIds: [sortedAsc[0]!.instanceId]
          });
          expect(okReturn.ok).toBe(true);
          if (!okReturn.ok) throw new Error(okReturn.message);
          state = okReturn.state;

          // After final exchange completes, enter hand_arrange then previous round's loser leads
          expect(state.phase).toBe("hand_arrange");
          state = advanceMurlanHandArrange(state);
          const expectedLoser =
            state.previousRoundFinishedOrder[
              state.previousRoundFinishedOrder.length - 1
            ];
          expect(state.phase).toBe("playing");
          expect(state.players[state.currentTurnIndex]!.playerId).toBe(
            expectedLoser
          );
        }
        continue;
      }

      const intent = chooseLowestLegalMove(state);
      const res = applyIntent(state, intent, {
        now: "2026-12-18T00:15:00.000Z"
      });
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.message);
      state = res.state;
      if (res.matchResult) {
        finalResult = res.matchResult;
      }
    }

    expect(state.phase).toBe("finished");
    expect(exchangeCount).toBe(4); // 2 exchanges (round 2 & 3) * 2 steps each
    expect(finalResult).toBeDefined();

    const parsed = MatchResultSchema.safeParse(finalResult);
    expect(parsed.success).toBe(true);
    expect(finalResult!.roundsPlayed).toBe(3);
    expect(finalResult!.placements.map((p) => p.placement)).toEqual([
      1, 2, 3, 4
    ]);
  });
});
