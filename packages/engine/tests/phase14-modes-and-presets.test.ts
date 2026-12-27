import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  BLACKJACK_PRESET,
  chooseBotIntent,
  COLOR_RUSH_PRESET,
  computePokerBuyInBounds,
  CRAZY_EIGHTS_PRESET,
  createMatch,
  filterStateForPlayer,
  isHouseRuleVisible,
  PRESIDENT_PRESET,
  TEXAS_HOLDEM_PRESET,
  validateGameDefinition
} from "../src/index.js";

describe("Phase 14 — Cash & Tournament Poker, Blackjack Freedom, Presets & House Rules", () => {
  it("validates Crazy Eights, President, updated Color Rush, Blackjack, and Texas Hold'em presets", () => {
    for (const preset of [
      CRAZY_EIGHTS_PRESET,
      PRESIDENT_PRESET,
      COLOR_RUSH_PRESET,
      BLACKJACK_PRESET,
      TEXAS_HOLDEM_PRESET
    ]) {
      expect(validateGameDefinition(preset).success).toBe(true);
    }
  });

  it("supports visibleWhen conditional house rules between Cash Game and Tournament Hold'em", () => {
    const cashApplied = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "cash",
      buyInRule: "match_leader"
    });
    expect(cashApplied.definition.playRules.mode).toBe("betting_showdown");
    if (cashApplied.definition.playRules.mode === "betting_showdown") {
      expect(cashApplied.definition.playRules.format).toBe("cash");
      expect(cashApplied.definition.playRules.buyIn.policy).toBe("match_leader");
      expect(cashApplied.definition.roundRules.sessionEndMode).toBe("unlimited");
      expect(cashApplied.definition.roundRules.scoring.mode).toBe("net_profit");
    }

    const tournamentApplied = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "tournament",
      buyInRule: "match_leader",
      blindSpeed: "turbo",
      tournamentAntes: true,
      tournamentRebuys: 1
    });
    const buyInDef = TEXAS_HOLDEM_PRESET.houseRules.find((r) => r.id === "buyInRule")!;
    const blindDef = TEXAS_HOLDEM_PRESET.houseRules.find((r) => r.id === "blindSpeed")!;
    expect(isHouseRuleVisible(buyInDef, tournamentApplied.applied)).toBe(false);
    expect(isHouseRuleVisible(blindDef, tournamentApplied.applied)).toBe(true);

    if (tournamentApplied.definition.playRules.mode === "betting_showdown") {
      // Hidden Cash rule patch was skipped when switching to Tournament
      expect(tournamentApplied.definition.playRules.buyIn.policy).toBe("fixed");
      expect(tournamentApplied.definition.playRules.handsPerBlindLevel).toBe(3);
      expect(tournamentApplied.definition.playRules.antesStartLevel).toBe(3);
      expect(tournamentApplied.definition.playRules.rebuy.enabled).toBe(true);
      expect(tournamentApplied.definition.playRules.rebuy.maxRebuys).toBe(1);
      expect(tournamentApplied.definition.playRules.rebuy.maxBlindLevel).toBe(3);
      expect(tournamentApplied.definition.roundRules.sessionEndMode).toBe("elimination");
    }
  });

  it("handles Cash Game buy_in phase, match_leader / match_second_highest / match_average bounds, rebuy, cash_out, and Net Profit End Session", () => {
    const def = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "cash",
      startingChips: 1000,
      buyInRule: "match_leader"
    }).definition;

    let { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" },
        { playerId: "p3", displayName: "Cara" }
      ],
      { matchId: "pk-cash-buyin", seed: 101 }
    );

    expect(state.phase).toBe("buy_in");

    // Buy in p1=1200, p2=800, p3=1500
    let r = applyIntent(state, { type: "buy_in", playerId: "p1", amount: 1200 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    state = r.state;
    expect(state.phase).toBe("buy_in");

    r = applyIntent(state, { type: "buy_in", playerId: "p2", amount: 800 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    state = r.state;

    // p3 should be able to buy in up to max(baseMax=2000, leader=1200)=2000
    expect(computePokerBuyInBounds(state, "p3").max).toBe(2000);
    r = applyIntent(state, { type: "buy_in", playerId: "p3", amount: 1500 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    state = r.state;
    expect(state.phase).toBe("playing");

    // Simulate p1 winning big and p2 busting in hand_settlement
    state.casino!.seats[0]!.chips = 3000;
    state.casino!.seats[1]!.chips = 0;
    state.casino!.seats[1]!.isEliminated = true;
    state.casino!.seats[2]!.chips = 500;
    state.phase = "hand_settlement";

    // Under match_leader, busted p2 can rebuy up to leader (3000)
    const p2Bounds = computePokerBuyInBounds(state, "p2");
    expect(p2Bounds.canRebuy).toBe(true);
    expect(p2Bounds.max).toBe(3000);

    // Verify match_second_highest & match_average bounds declaratively
    const secondDef = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "cash",
      startingChips: 1000,
      buyInRule: "match_second_highest"
    }).definition;
    const secondState = structuredClone(state);
    secondState.definition = secondDef;
    // Other active stacks for p2 are [3000, 500] -> second highest = 500
    expect(computePokerBuyInBounds(secondState, "p2").max).toBe(500);

    const avgDef = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "cash",
      startingChips: 1000,
      buyInRule: "match_average"
    }).definition;
    const avgState = structuredClone(state);
    avgState.definition = avgDef;
    // Average of [3000, 500] = 1750
    expect(computePokerBuyInBounds(avgState, "p2").max).toBe(1750);

    // p2 rebuys for 1000
    const rebuyRes = applyIntent(state, { type: "rebuy", playerId: "p2", amount: 1000 });
    expect(rebuyRes.ok).toBe(true);
    if (!rebuyRes.ok) return;
    state = rebuyRes.state;
    expect(state.casino!.seats[1]!.chips).toBe(1000);
    expect(state.casino!.seats[1]!.totalBoughtIn).toBe(1800);
    expect(state.casino!.seats[1]!.isEliminated).toBe(false);

    // p3 tops up +500
    const topUpRes = applyIntent(state, { type: "rebuy", playerId: "p3", amount: 500 });
    expect(topUpRes.ok).toBe(true);
    if (!topUpRes.ok) return;
    state = topUpRes.state;
    expect(state.casino!.seats[2]!.chips).toBe(1000);
    expect(state.casino!.seats[2]!.totalBoughtIn).toBe(2000);

    // End session emits Net Profit MatchResult
    const endRes = applyIntent(state, { type: "end_session", playerId: "p1" });
    expect(endRes.ok).toBe(true);
    if (!endRes.ok) return;
    expect(endRes.state.phase).toBe("finished");
    expect(endRes.matchResult).toBeDefined();
    // Alice: 3000 - 1200 = +1800; Bob: 1000 - 1800 = -800; Cara: 1000 - 2000 = -1000
    expect(endRes.matchResult!.placements[0]!.playerId).toBe("p1");
    expect(endRes.matchResult!.placements[0]!.score).toBe(1800);
    expect(endRes.matchResult!.placements[1]!.score).toBe(-800);
    expect(endRes.matchResult!.placements[2]!.score).toBe(-1000);
  });

  it("defers host end_session cleanly when invoked mid-hand in Cash Game poker", () => {
    const def = applyHouseRules(TEXAS_HOLDEM_PRESET, { format: "cash" }).definition;
    let { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Host" },
        { playerId: "p2", displayName: "Guest" }
      ],
      { matchId: "pk-defer-end", seed: 22 }
    );
    expect(state.phase).toBe("playing");

    const schedule = applyIntent(state, { type: "end_session", playerId: "p1" });
    expect(schedule.ok).toBe(true);
    if (!schedule.ok) return;
    expect(schedule.state.phase).toBe("playing");
    expect(schedule.state.casino!.endAfterCurrentHand).toBe(true);

    // Finish the current hand via fold
    const acting = schedule.state.players[schedule.state.currentTurnIndex]!.playerId;
    const foldRes = applyIntent(schedule.state, {
      type: "poker_action",
      playerId: acting,
      action: "fold"
    });
    expect(foldRes.ok).toBe(true);
    if (!foldRes.ok) return;
    expect(foldRes.state.phase).toBe("finished");
    expect(foldRes.matchResult).toBeDefined();
  });

  it("escalates Tournament blinds proportionally with Turbo schedule and Level-3 antes", () => {
    const def = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "tournament",
      blinds: "25/50",
      blindSpeed: "turbo",
      tournamentAntes: true
    }).definition;

    let { state } = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Bot 1" },
        { playerId: "p2", displayName: "Bot 2" }
      ],
      { matchId: "pk-tourn-blinds", seed: 42 }
    );

    expect(state.casino!.poker!.currentSmallBlind).toBe(25);
    expect(state.casino!.poker!.currentBigBlind).toBe(50);
    expect(state.casino!.poker!.currentAnte).toBe(0);

    // Play through 6 quick hands (fold pre-flop each hand)
    let sawLevel2 = false;
    let sawLevel3WithAnte = false;
    for (let hand = 1; hand <= 7 && state.phase !== "finished"; hand++) {
      if (state.phase === "playing") {
        const view = filterStateForPlayer(state, "p1");
        if (view.casino!.poker!.blindLevelIndex === 1) {
          sawLevel2 = true;
          expect(view.casino!.poker!.currentSmallBlind).toBe(38); // round(15 * 2.5)
          expect(view.casino!.poker!.currentBigBlind).toBe(75);
          expect(view.casino!.poker!.currentAnte).toBe(0);
        }
        if (view.casino!.poker!.blindLevelIndex >= 2) {
          sawLevel3WithAnte = true;
          expect(view.casino!.poker!.currentAnte).toBeGreaterThan(0);
        }

        const actor = state.players[state.currentTurnIndex]!.playerId;
        const f = applyIntent(state, { type: "poker_action", playerId: actor, action: "fold" });
        expect(f.ok).toBe(true);
        if (!f.ok) return;
        state = f.state;
      }
      if (state.phase === "hand_settlement") {
        for (const p of state.players) {
          const n = applyIntent(state, { type: "next_hand", playerId: p.playerId });
          if (n.ok) state = n.state;
        }
      }
    }

    expect(sawLevel2).toBe(true);
    expect(sawLevel3WithAnte).toBe(true);
  });

  it("supports Unlimited Blackjack and busted-seat rebuys", () => {
    const def = applyHouseRules(BLACKJACK_PRESET, {
      handsPerSession: "unlimited",
      allowRebuys: true
    }).definition;
    let { state } = createMatch(
      def,
      [{ playerId: "solo", displayName: "Solo" }],
      { matchId: "bj-unlim", seed: 77 }
    );
    expect(state.definition.roundRules.sessionEndMode).toBe("unlimited");
    expect(state.definition.roundRules.scoring.mode).toBe("net_profit");

    // Simulate busted state in hand_settlement
    state.casino!.seats[0]!.chips = 0;
    state.casino!.seats[0]!.isEliminated = true;
    state.phase = "hand_settlement";

    const rebuy = applyIntent(state, { type: "rebuy", playerId: "solo", amount: 1000 });
    expect(rebuy.ok).toBe(true);
    if (!rebuy.ok) return;
    expect(rebuy.state.casino!.seats[0]!.chips).toBe(1000);
    expect(rebuy.state.casino!.seats[0]!.totalBoughtIn).toBe(2000);
    expect(rebuy.state.casino!.seats[0]!.isEliminated).toBe(false);

    const endRes = applyIntent(rebuy.state, { type: "end_session", playerId: "solo" });
    expect(endRes.ok).toBe(true);
    if (!endRes.ok) return;
    expect(endRes.matchResult?.placements[0]?.score).toBe(-1000);
  });

  it("runs full bot matches for Crazy Eights, President, and Color Rush (with Wild +4 toggle)", () => {
    for (const [label, def] of [
      ["crazy_eights_default", CRAZY_EIGHTS_PRESET],
      [
        "crazy_eights_no_actions",
        applyHouseRules(CRAZY_EIGHTS_PRESET, { actionCards: false }).definition
      ],
      ["president_default", PRESIDENT_PRESET],
      [
        "president_no_clear",
        applyHouseRules(PRESIDENT_PRESET, { twoClearsPile: false }).definition
      ],
      [
        "color_rush_no_wild4",
        applyHouseRules(COLOR_RUSH_PRESET, { includeWildDraw4: false }).definition
      ]
    ] as const) {
      if (label === "crazy_eights_no_actions") {
        const twoCard = def.deck.cards.find((c) => c.rank === "2")!;
        expect(twoCard.effects).toEqual([]);
      }
      if (label === "president_no_clear") {
        const twoCard = def.deck.cards.find((c) => c.rank === "2")!;
        expect(twoCard.effects).toEqual([{ type: "burn_on_four_of_rank" }]);
      }
      if (label === "color_rush_no_wild4") {
        expect(def.deck.cards.some((c) => c.id === "wild_draw4")).toBe(false);
      }

      let { state } = createMatch(
        def,
        [
          { playerId: "b1", displayName: "Bot 1" },
          { playerId: "b2", displayName: "Bot 2" },
          { playerId: "b3", displayName: "Bot 3" }
        ],
        { matchId: `sim-${label}`, seed: 123 }
      );

      let steps = 0;
      while (state.phase !== "finished" && steps < 4000) {
        let acted = false;
        for (const p of state.players) {
          const intent = chooseBotIntent(state, p.playerId, {
            difficulty: p.playerId === "b1" ? "standard" : "casual"
          });
          if (!intent) continue;
          const res = applyIntent(state, intent);
          expect(res.ok).toBe(true);
          if (!res.ok) break;
          state = res.state;
          acted = true;
          break;
        }
        expect(acted).toBe(true);
        steps += 1;
      }

      expect(state.phase).toBe("finished");
    }
  });
});
