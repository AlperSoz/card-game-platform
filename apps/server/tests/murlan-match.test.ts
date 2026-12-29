import {
  canBeatCombo,
  evaluateCombo,
  getEligibleHighReturnCards,
  MURLAN_PRESET,
  type ClimbComboPlayRules,
  type PlayerViewState
} from "@talo/engine";
import type { ClientGameIntent, MatchResultRecord } from "@talo/protocol";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

const MURLAN_PLAY_RULES = MURLAN_PRESET.playRules as ClimbComboPlayRules;

function pickIntentFromView(view: PlayerViewState): ClientGameIntent {
  if (view.phase === "deck_cut") {
    const deckSize = view.deckCut?.deckSize ?? 54;
    return {
      type: "cut_deck",
      cutIndex: Math.max(1, Math.floor(deckSize / 2))
    };
  }

  if (view.phase === "hand_arrange") {
    return { type: "ready_hand" };
  }

  if (view.phase === "round_summary") {
    return { type: "continue_round" };
  }

  if (view.phase === "card_exchange") {
    const myExchange = view.pendingExchanges.find(
      (ex) =>
        (ex.step === "low_gives_highest" &&
          ex.lowPlayerId === view.viewerPlayerId) ||
        (ex.step === "high_returns_any" &&
          ex.highPlayerId === view.viewerPlayerId)
    );
    if (!myExchange) {
      throw new Error("Expected pending exchange for viewer");
    }
    const sorted = [...view.viewerHand].sort(
      (a, b) => a.rankValue - b.rankValue
    );
    if (myExchange.step === "low_gives_highest") {
      return {
        type: "exchange_cards",
        cardIds: sorted.slice(-myExchange.count).map((c) => c.instanceId)
      };
    }
    const eligible = getEligibleHighReturnCards(
      sorted,
      myExchange.count,
      myExchange.highGivesMaxRankValue ?? null
    );
    return {
      type: "exchange_cards",
      cardIds: eligible.slice(0, myExchange.count).map((c) => c.instanceId)
    };
  }

  const sortedHand = [...view.viewerHand].sort(
    (a, b) => a.rankValue - b.rankValue
  );
  const isForcedOpen =
    view.roundNumber === 1 && view.roundTurnNumber === 0;

  if (isForcedOpen) {
    const threeSpades = sortedHand.find((c) => c.templateId === "3_spades");
    if (threeSpades) {
      return {
        type: "play_cards",
        cardIds: [threeSpades.instanceId]
      };
    }
  }

  if (view.activeTrick.combo === null) {
    return {
      type: "play_cards",
      cardIds: [sortedHand[0]!.instanceId]
    };
  }

  if (view.activeTrick.combo.kind === "single") {
    for (const card of sortedHand) {
      const evaluated = evaluateCombo([card], MURLAN_PLAY_RULES);
      if (
        evaluated &&
        canBeatCombo(evaluated, view.activeTrick.combo, MURLAN_PLAY_RULES)
      ) {
        return {
          type: "play_cards",
          cardIds: [card.instanceId]
        };
      }
    }
  }

  return { type: "pass" };
}

async function playFullMurlanMatch(
  players: Array<{ playerId: string; socket: TestSocket }>,
  initialViews: Map<string, PlayerViewState>
) {
  const views = new Map(initialViews);
  const endedPromises = players.map((p) => waitForEvent(p.socket, "match:ended", undefined, 15_000));

  for (const p of players) {
    p.socket.on("match:state", (payload) => {
      views.set(p.playerId, payload.state);
    });
  }

  let guard = 0;
  while (guard < 500) {
    guard++;
    const sampleView = views.values().next().value;
    if (!sampleView || sampleView.phase === "finished") {
      break;
    }

    let actorId: string | null = null;
    if (sampleView.phase === "deck_cut") {
      actorId = sampleView.deckCut?.cutterPlayerId ?? null;
    } else if (sampleView.phase === "hand_arrange") {
      const readySet = new Set(sampleView.handArrange?.readyPlayerIds ?? []);
      actorId = players.find((p) => !readySet.has(p.playerId))?.playerId ?? null;
    } else if (sampleView.phase === "round_summary") {
      const readySet = new Set(sampleView.roundSummary?.readyPlayerIds ?? []);
      actorId = players.find((p) => !readySet.has(p.playerId))?.playerId ?? null;
    } else if (sampleView.phase === "card_exchange") {
      const activeEx = sampleView.pendingExchanges.find(
        (ex) => ex.step !== "done"
      );
      if (activeEx) {
        actorId =
          activeEx.step === "low_gives_highest"
            ? activeEx.lowPlayerId
            : activeEx.highPlayerId;
      }
    } else {
      actorId = sampleView.currentTurnPlayerId;
    }

    if (!actorId) break;

    const actor = players.find((p) => p.playerId === actorId)!;
    const actorView = views.get(actorId)!;
    const intent = pickIntentFromView(actorView);

    const stateSyncPromises = players.map((p) =>
      waitForEvent(p.socket, "match:state", undefined, 5000)
    );
    const ack = await emitAck(actor.socket, "match:intent", { intent });
    expect(ack.ok).toBe(true);

    const updated = await Promise.all(stateSyncPromises);
    updated.forEach((u, idx) => {
      views.set(players[idx]!.playerId, u.state);
    });

    if (ack.ok && ack.matchResult) {
      break;
    }
  }

  return Promise.all(endedPromises);
}

describe("Full playable Murlan match over Socket.IO & SQLite MatchResult persistence", () => {
  let server: TaloServerInstance | null = null;
  const sockets: TestSocket[] = [];

  afterEach(async () => {
    for (const s of sockets) {
      if (s.connected) {
        s.disconnect();
      }
    }
    sockets.length = 0;
    if (server) {
      await server.close();
      server = null;
    }
  });

  it("plays a complete 1-round Murlan match over Socket.IO, persists MatchResult, and returns room to lobby for rematch", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const p1 = await connectGuestClient(url, { displayName: "Alper" }, sockets);
    const p2 = await connectGuestClient(url, { displayName: "Besa" }, sockets);

    const created = await emitAck(p1.socket, "lobby:create", {
      name: "Murlan Finals",
      presetId: "murlan",
      visibility: "public",
      houseRuleOverrides: { matchEndMode: "fixed_rounds", rounds: 1 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitAck(p2.socket, "lobby:join", { roomId: created.room.roomId });
    await emitAck(p2.socket, "lobby:set_ready", { isReady: true });

    const p1StartPromise = waitForEvent(p1.socket, "match:started");
    const p2StartPromise = waitForEvent(p2.socket, "match:started");
    const startAck = await emitAck(p1.socket, "lobby:start_match", {
      seed: "murlan-e2e-1"
    });
    expect(startAck.ok).toBe(true);
    if (!startAck.ok) return;

    const [p1Start, p2Start] = await Promise.all([
      p1StartPromise,
      p2StartPromise
    ]);

    const lobbyReturnedPromise = waitForEvent(
      p1.socket,
      "lobby:state",
      (evt) =>
        evt.room.status === "lobby" && evt.room.lastMatchResult !== null
    );

    const [p1End, p2End] = await playFullMurlanMatch(
      [
        { playerId: p1.ready.session.playerId, socket: p1.socket },
        { playerId: p2.ready.session.playerId, socket: p2.socket }
      ],
      new Map([
        [p1.ready.session.playerId, p1Start.state],
        [p2.ready.session.playerId, p2Start.state]
      ])
    );

    expect(p1End).toBeDefined();
    expect(p2End).toBeDefined();
    expect(p1End!.matchId).toBe(startAck.matchId);
    expect(p2End!.matchId).toBe(startAck.matchId);
    expect(p1End!.matchResult.roundsPlayed).toBe(1);
    expect(p1End!.matchResult.placements).toHaveLength(2);
    expect(p1End!.finalState.phase).toBe("finished");

    // Verify MatchResult persisted in SQLite and queryable via REST
    const byMatchRes = await fetch(
      `${url}/api/matches/results/${startAck.matchId}`
    );
    expect(byMatchRes.status).toBe(200);
    const byMatchBody = (await byMatchRes.json()) as {
      result: MatchResultRecord;
    };
    expect(byMatchBody.result.roomId).toBe("hidden");
    expect(byMatchBody.result.matchResult.placements).toEqual(
      p1End!.matchResult.placements
    );

    const listRes = await fetch(`${url}/api/matches/results?presetId=murlan`);
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as {
      results: MatchResultRecord[];
    };
    expect(listBody.results).toHaveLength(1);

    // Room automatically returns to lobby with ready flags reset for rematch
    const lobbyReturned = await lobbyReturnedPromise;
    expect(lobbyReturned.room.status).toBe("lobby");
    expect(lobbyReturned.room.lastMatchResult?.matchId).toBe(startAck.matchId);
    expect(lobbyReturned.room.players.every((p) => !p.isReady)).toBe(true);

    // Rematch can start once guest readies up again
    await emitAck(p2.socket, "lobby:set_ready", { isReady: true });
    const rematchAck = await emitAck(p1.socket, "lobby:start_match", {
      seed: "murlan-e2e-rematch"
    });
    expect(rematchAck.ok).toBe(true);
  });

  it("completes a multi-round (3 rounds) Murlan match including King/Beggar card exchange over Socket.IO", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const p1 = await connectGuestClient(url, { displayName: "Alper" }, sockets);
    const p2 = await connectGuestClient(url, { displayName: "Besa" }, sockets);

    const created = await emitAck(p1.socket, "lobby:create", {
      name: "3-Round Exchange Room",
      presetId: "murlan",
      visibility: "public",
      houseRuleOverrides: {
        matchEndMode: "fixed_rounds",
        rounds: 3,
        cardExchangeEnabled: true
      }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitAck(p2.socket, "lobby:join", { roomId: created.room.roomId });
    await emitAck(p2.socket, "lobby:set_ready", { isReady: true });

    let sawExchangePhase = false;
    p1.socket.on("match:state", (evt) => {
      if (evt.state.phase === "card_exchange") {
        sawExchangePhase = true;
      }
    });

    const p1StartPromise = waitForEvent(p1.socket, "match:started");
    const p2StartPromise = waitForEvent(p2.socket, "match:started");
    const startAck = await emitAck(p1.socket, "lobby:start_match", {
      seed: "murlan-3round-seed"
    });
    expect(startAck.ok).toBe(true);
    if (!startAck.ok) return;

    const [p1Start, p2Start] = await Promise.all([
      p1StartPromise,
      p2StartPromise
    ]);

    const [p1End] = await playFullMurlanMatch(
      [
        { playerId: p1.ready.session.playerId, socket: p1.socket },
        { playerId: p2.ready.session.playerId, socket: p2.socket }
      ],
      new Map([
        [p1.ready.session.playerId, p1Start.state],
        [p2.ready.session.playerId, p2Start.state]
      ])
    );

    expect(sawExchangePhase).toBe(true);
    expect(p1End).toBeDefined();
    expect(p1End!.matchResult.roundsPlayed).toBe(3);
    expect(p1End!.matchResult.placements[0]?.roundPlacements).toHaveLength(3);
  });
});
