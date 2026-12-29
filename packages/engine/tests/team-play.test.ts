import { describe, expect, it } from "vitest";
import {
  applyHouseRules,
  applyIntent,
  BLACKJACK_PRESET,
  chooseBotIntent,
  COLOR_RUSH_PRESET,
  createMatch,
  filterStateForPlayer,
  MURLAN_PRESET,
  validateIntent
} from "../src/index.js";
import { advanceMurlanPreRound } from "./helpers/murlan-helpers.js";

describe("Phase 12 — Declarative Team Play (@talo/engine)", () => {
  it("interleaves 2v2 and 3v3 seats so teammates sit opposite each other", () => {
    const four = createMatch(
      MURLAN_PRESET,
      [
        { playerId: "p1", displayName: "A1" },
        { playerId: "p2", displayName: "A2" },
        { playerId: "p3", displayName: "B1" },
        { playerId: "p4", displayName: "B2" }
      ],
      {
        matchId: "team-2v2-seat",
        seed: 101,
        teamAssignments: {
          p1: "team_a",
          p2: "team_a",
          p3: "team_b",
          p4: "team_b"
        }
      }
    );
    expect(four.state.players.map((p) => p.teamId)).toEqual([
      "team_a",
      "team_b",
      "team_a",
      "team_b"
    ]);
    expect(four.state.teams).toHaveLength(2);
    expect(four.state.teams![0]!.name).toBe("Team Gold");
    expect(four.state.teams![1]!.name).toBe("Team Sapphire");

    const six = createMatch(
      MURLAN_PRESET,
      [
        { playerId: "a1", displayName: "A1" },
        { playerId: "a2", displayName: "A2" },
        { playerId: "b1", displayName: "B1" },
        { playerId: "b2", displayName: "B2" },
        { playerId: "c1", displayName: "C1" },
        { playerId: "c2", displayName: "C2" }
      ],
      {
        matchId: "team-3v3-seat",
        seed: 102,
        teamAssignments: {
          a1: "team_a",
          a2: "team_a",
          b1: "team_b",
          b2: "team_b",
          c1: "team_c",
          c2: "team_c"
        }
      }
    );
    expect(six.state.players.map((p) => p.teamId)).toEqual([
      "team_a",
      "team_b",
      "team_c",
      "team_a",
      "team_b",
      "team_c"
    ]);
    expect(six.state.teams).toHaveLength(3);

    // Exposes team info safely in PlayerViewState
    const view = filterStateForPlayer(four.state, "p1");
    expect(view.teams).toHaveLength(2);
    expect(view.players[0]!.teamId).toBe("team_a");
  });

  it("rejects team play when preset does not support it or teams are uneven", () => {
    expect(() =>
      createMatch(
        BLACKJACK_PRESET,
        [
          { playerId: "p1", displayName: "P1" },
          { playerId: "p2", displayName: "P2" }
        ],
        {
          matchId: "bj-teams",
          seed: 1,
          teamAssignments: { p1: "team_a", p2: "team_b" }
        }
      )
    ).toThrow(/not supported/i);

    expect(() =>
      createMatch(
        MURLAN_PRESET,
        [
          { playerId: "p1", displayName: "P1" },
          { playerId: "p2", displayName: "P2" },
          { playerId: "p3", displayName: "P3" }
        ],
        {
          matchId: "uneven",
          seed: 2,
          teamAssignments: { p1: "team_a", p2: "team_a", p3: "team_b" }
        }
      )
    ).toThrow(/equal/i);
  });

  it("transfers trick lead to finished player's active partner when all others pass", () => {
    const { state: rawState } = createMatch(
      MURLAN_PRESET,
      [
        { playerId: "a1", displayName: "A1" },
        { playerId: "b1", displayName: "B1" },
        { playerId: "a2", displayName: "A2" },
        { playerId: "b2", displayName: "B2" }
      ],
      {
        matchId: "partner-lead",
        seed: 7,
        teamAssignments: {
          a1: "team_a",
          b1: "team_b",
          a2: "team_a",
          b2: "team_b"
        }
      }
    );
    const state = advanceMurlanPreRound(rawState);

    // Arrange: a1 (seat 0) just finished on their last card, b1 (seat 1) already passed, b2 (seat 3) to act
    state.players[0]!.finishedPlacement = 1;
    state.players[0]!.hand = [];
    state.roundFinishedOrder = ["a1"];
    state.players[1]!.hasPassed = true;
    state.players[2]!.hasPassed = true;
    state.activeTrick = {
      combo: {
        ruleId: "single",
        kind: "single",
        overrideTier: 0,
        length: 1,
        compareValue: 15,
        rank: "2",
        suit: "spades"
      },
      lastPlayedBy: "a1",
      passedPlayerIds: ["b1", "a2"],
      plays: []
    };
    state.currentTurnIndex = 3; // b2

    const res = applyIntent(state, { type: "pass", playerId: "b2" });
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // Lead should jump directly to a1's active teammate a2 (seat 2), NOT b1 (seat 1)
    expect(res.state.players[res.state.currentTurnIndex]!.playerId).toBe("a2");
    expect(res.events.some((e) => e.type === "trick_cleared")).toBe(true);
  });

  it("makes standard bots pass when their partner is winning the trick (unless going out)", () => {
    const { state: rawState } = createMatch(
      MURLAN_PRESET,
      [
        { playerId: "a1", displayName: "A1" },
        { playerId: "b1", displayName: "B1" },
        { playerId: "a2", displayName: "A2" },
        { playerId: "b2", displayName: "B2" }
      ],
      {
        matchId: "bot-partner",
        seed: 12,
        teamAssignments: {
          a1: "team_a",
          b1: "team_b",
          a2: "team_a",
          b2: "team_b"
        }
      }
    );
    const state = advanceMurlanPreRound(rawState);

    // Ensure a2 has strong cards that could beat partner a1's low single, but > 1 card so cannot go out
    state.currentTurnIndex = 2; // a2
    state.roundTurnNumber = 2;
    state.players[2]!.hand = [
      {
        instanceId: "A_spades#1-1",
        templateId: "A_spades",
        name: "Ace of Spades",
        rank: "A",
        rankValue: 14,
        suit: "spades",
        color: "black",
        effects: [],
        tags: ["standard"]
      },
      {
        instanceId: "2_hearts#1-1",
        templateId: "2_hearts",
        name: "2 of Hearts",
        rank: "2",
        rankValue: 15,
        suit: "hearts",
        color: "red",
        effects: [],
        tags: ["standard"]
      }
    ];
    state.activeTrick = {
      combo: {
        ruleId: "single",
        kind: "single",
        overrideTier: 0,
        length: 1,
        compareValue: 5,
        rank: "5",
        suit: "clubs"
      },
      lastPlayedBy: "a1",
      passedPlayerIds: [],
      plays: []
    };

    const intent = chooseBotIntent(state, "a2", { difficulty: "standard" });
    expect(intent).toEqual({ type: "pass", playerId: "a2" });
  });

  it("plays a complete 2v2 Murlan match with teamPlacements, combined scoring, and sweep bonus", () => {
    const { definition, applied } = applyHouseRules(MURLAN_PRESET, {
      matchEndMode: "fixed_rounds",
      rounds: 3,
      cardExchangeEnabled: true
    });
    let { state } = createMatch(
      definition,
      [
        { playerId: "a1", displayName: "Gold One" },
        { playerId: "a2", displayName: "Gold Two" },
        { playerId: "b1", displayName: "Sapphire One" },
        { playerId: "b2", displayName: "Sapphire Two" }
      ],
      {
        matchId: "full-2v2-murlan",
        seed: 2026,
        houseRulesApplied: applied,
        teamAssignments: {
          a1: "team_a",
          a2: "team_a",
          b1: "team_b",
          b2: "team_b"
        }
      }
    );

    let finishedResult = null;
    for (let step = 0; step < 3000 && !finishedResult; step++) {
      let actorId: string | null = null;
      if (state.phase === "deck_cut" && state.deckCut) {
        actorId = state.deckCut.cutterPlayerId;
      } else if (state.phase === "hand_arrange" && state.handArrange) {
        actorId =
          state.players.find(
            (p) => !state.handArrange!.readyPlayerIds.includes(p.playerId)
          )?.playerId ?? null;
      } else if (state.phase === "round_summary" && state.roundSummary) {
        actorId =
          state.players.find(
            (p) => !state.roundSummary!.readyPlayerIds.includes(p.playerId)
          )?.playerId ?? null;
      } else if (state.phase === "playing") {
        actorId = state.players[state.currentTurnIndex]!.playerId;
      } else if (state.phase === "card_exchange") {
        const ex = state.pendingExchanges.find((e) => e.step !== "done");
        if (ex) {
          actorId =
            ex.step === "low_gives_highest"
              ? ex.lowPlayerId
              : ex.highPlayerId;
        }
      }
      expect(actorId).not.toBeNull();
      const intent = chooseBotIntent(state, actorId!, {
        difficulty: "standard"
      });
      expect(intent).not.toBeNull();
      expect(validateIntent(state, intent!).valid).toBe(true);
      const res = applyIntent(state, intent!);
      expect(res.ok).toBe(true);
      if (!res.ok) return;
      state = res.state;
      if (res.matchResult) {
        finishedResult = res.matchResult;
      }
    }

    expect(finishedResult).not.toBeNull();
    expect(finishedResult!.teamPlacements).toHaveLength(2);
    const totalIndividualScores = finishedResult!.placements.reduce(
      (s, p) => s + p.score,
      0
    );
    const totalTeamScores = finishedResult!.teamPlacements!.reduce(
      (s, t) => s + t.score,
      0
    );
    // Combined team points >= sum of individual scores (due to optional sweepBonus)
    expect(totalTeamScores).toBeGreaterThanOrEqual(totalIndividualScores);
    expect(COLOR_RUSH_PRESET.teamRules.supported).toBe(true);
  });
});
