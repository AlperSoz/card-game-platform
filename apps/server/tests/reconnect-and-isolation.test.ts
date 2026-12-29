import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Hidden-info isolation & disconnect/reconnect grace recovery", () => {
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

  it("isolates private hands across sockets and hides drawPile cards in color_rush", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const p1 = await connectGuestClient(url, { displayName: "Alper" }, sockets);
    const p2 = await connectGuestClient(url, { displayName: "Besa" }, sockets);

    const created = await emitAck(p1.socket, "lobby:create", {
      name: "Isolation Room",
      presetId: "murlan",
      visibility: "public",
      houseRuleOverrides: { matchEndMode: "fixed_rounds", rounds: 1 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitAck(p2.socket, "lobby:join", { roomId: created.room.roomId });
    await emitAck(p2.socket, "lobby:set_ready", { isReady: true });

    const p1StartedPromise = waitForEvent(p1.socket, "match:started");
    const p2StartedPromise = waitForEvent(p2.socket, "match:started");

    const startRes = await emitAck(p1.socket, "lobby:start_match", {
      seed: "isolation-seed-1"
    });
    expect(startRes.ok).toBe(true);

    let [p1Start, p2Start] = await Promise.all([
      p1StartedPromise,
      p2StartedPromise
    ]);

    if (p1Start.state.phase === "deck_cut") {
      const p1DealtP = waitForEvent(p1.socket, "match:state", (e) => e.state.viewerHand.length > 0);
      const p2DealtP = waitForEvent(p2.socket, "match:state", (e) => e.state.viewerHand.length > 0);
      const cutter = p1Start.state.deckCut?.cutterPlayerId === p1.ready.session.playerId ? p1 : p2;
      const cutAck = await emitAck(cutter.socket, "match:intent", {
        intent: { type: "cut_deck", cutIndex: 20 }
      });
      expect(cutAck.ok).toBe(true);
      [p1Start, p2Start] = await Promise.all([p1DealtP, p2DealtP]);
    }
    if (p1Start.state.phase === "hand_arrange") {
      await emitAck(p1.socket, "match:intent", { intent: { type: "ready_hand" } });
      const p1PlayP = waitForEvent(p1.socket, "match:state", (e) => e.state.phase === "playing");
      const p2PlayP = waitForEvent(p2.socket, "match:state", (e) => e.state.phase === "playing");
      await emitAck(p2.socket, "match:intent", { intent: { type: "ready_hand" } });
      [p1Start, p2Start] = await Promise.all([p1PlayP, p2PlayP]);
    }

    expect(p1Start.state.viewerPlayerId).toBe(p1.ready.session.playerId);
    expect(p2Start.state.viewerPlayerId).toBe(p2.ready.session.playerId);
    expect(p1Start.state.viewerHand).toHaveLength(27);
    expect(p2Start.state.viewerHand).toHaveLength(27);

    // Ensure zero overlap and zero raw hand leaks in JSON payload
    const p1Json = JSON.stringify(p1Start);
    const p2Json = JSON.stringify(p2Start);
    expect(p1Json).not.toContain('"drawPile"');
    expect(p2Json).not.toContain('"drawPile"');
    for (const playerView of p1Start.state.players) {
      expect("hand" in playerView).toBe(false);
    }
    for (const p2Card of p2Start.state.viewerHand) {
      expect(p1Json).not.toContain(p2Card.instanceId);
    }
    for (const p1Card of p1Start.state.viewerHand) {
      expect(p2Json).not.toContain(p1Card.instanceId);
    }

    // Non-current player attempting an out-of-turn play is rejected
    const outOfTurnPlayer =
      p1Start.state.currentTurnPlayerId === p1.ready.session.playerId ? p2 : p1;
    const outOfTurnHand =
      outOfTurnPlayer === p1 ? p1Start.state.viewerHand : p2Start.state.viewerHand;

    const badIntent = await emitAck(outOfTurnPlayer.socket, "match:intent", {
      intent: {
        type: "play_cards",
        cardIds: [outOfTurnHand[0]!.instanceId]
      }
    });
    expect(badIntent.ok).toBe(false);
    if (!badIntent.ok) {
      expect(badIntent.error.code).toBe("NOT_YOUR_TURN");
    }

    // Also test Color Rush drawPile isolation in a fresh room
    const p3 = await connectGuestClient(url, { displayName: "Dritan" }, sockets);
    const p4 = await connectGuestClient(url, { displayName: "Elona" }, sockets);
    const crRoom = await emitAck(p3.socket, "lobby:create", {
      name: "Color Rush Test",
      presetId: "color_rush",
      visibility: "public"
    });
    expect(crRoom.ok).toBe(true);
    if (!crRoom.ok) return;

    await emitAck(p4.socket, "lobby:join", { roomId: crRoom.room.roomId });
    await emitAck(p4.socket, "lobby:set_ready", { isReady: true });

    const crStartP3 = waitForEvent(p3.socket, "match:started");
    const crStartP4 = waitForEvent(p4.socket, "match:started");
    await emitAck(p3.socket, "lobby:start_match", { seed: "cr-seed" });
    const [cr3, cr4] = await Promise.all([crStartP3, crStartP4]);

    expect(cr3.state.drawPileCount).toBeGreaterThan(0);
    expect(JSON.stringify(cr3)).not.toContain('"drawPile":');
    expect(JSON.stringify(cr4)).not.toContain('"drawPile":');
    for (const c4 of cr4.state.viewerHand) {
      expect(JSON.stringify(cr3)).not.toContain(c4.instanceId);
    }
  });

  it("restores seat and exact private hand on reconnect within grace window and rejects tampered tokens", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      disconnectGraceMs: 2000
    });
    const { url } = await server.listen();

    const p1 = await connectGuestClient(url, { displayName: "Alper" }, sockets);
    const p2 = await connectGuestClient(url, { displayName: "Besa" }, sockets);

    const created = await emitAck(p1.socket, "lobby:create", {
      name: "Reconnect Room",
      presetId: "murlan",
      visibility: "private",
      houseRuleOverrides: { matchEndMode: "fixed_rounds", rounds: 1 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitAck(p2.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    await emitAck(p2.socket, "lobby:set_ready", { isReady: true });

    const p1StartPromise = waitForEvent(p1.socket, "match:started");
    const p2StartPromise = waitForEvent(p2.socket, "match:started");
    await emitAck(p1.socket, "lobby:start_match", { seed: "reconnect-seed" });
    let [p1Start, p2Start] = await Promise.all([
      p1StartPromise,
      p2StartPromise
    ]);

    if (p1Start.state.phase === "deck_cut") {
      const p1DealtP = waitForEvent(p1.socket, "match:state", (e) => e.state.viewerHand.length > 0);
      const p2DealtP = waitForEvent(p2.socket, "match:state", (e) => e.state.viewerHand.length > 0);
      const cutter = p1Start.state.deckCut?.cutterPlayerId === p1.ready.session.playerId ? p1 : p2;
      await emitAck(cutter.socket, "match:intent", {
        intent: { type: "cut_deck", cutIndex: 22 }
      });
      [p1Start, p2Start] = await Promise.all([p1DealtP, p2DealtP]);
    }
    if (p1Start.state.phase === "hand_arrange") {
      await emitAck(p1.socket, "match:intent", { intent: { type: "ready_hand" } });
      const p1PlayP = waitForEvent(p1.socket, "match:state", (e) => e.state.phase === "playing");
      const p2PlayP = waitForEvent(p2.socket, "match:state", (e) => e.state.phase === "playing");
      await emitAck(p2.socket, "match:intent", { intent: { type: "ready_hand" } });
      [p1Start, p2Start] = await Promise.all([p1PlayP, p2PlayP]);
    }

    const p2OriginalIds = p2Start.state.viewerHand.map((c) => c.instanceId);
    const p2Token = p2.ready.session.token;

    // Tampered token rejected on handshake
    await expect(
      connectGuestClient(
        url,
        { token: `${p2Token.slice(0, -4)}XXXX` },
        sockets
      )
    ).rejects.toThrow();

    // P2 disconnects mid-match
    const disconnectedEvtPromise = waitForEvent(
      p1.socket,
      "lobby:player_disconnected"
    );
    p2.socket.disconnect();
    const disconnectedEvt = await disconnectedEvtPromise;
    expect(disconnectedEvt.playerId).toBe(p2.ready.session.playerId);
    expect(Date.parse(disconnectedEvt.graceExpiresAt)).toBeGreaterThan(
      Date.now() - 1000
    );

    // P2 reconnects with valid signed token
    const reconnectedEvtPromise = waitForEvent(
      p1.socket,
      "lobby:player_reconnected"
    );
    const p2Reconnected = await connectGuestClient(
      url,
      { token: p2Token },
      sockets
    );
    const reconnectedEvt = await reconnectedEvtPromise;
    expect(reconnectedEvt.playerId).toBe(p2.ready.session.playerId);
    expect(p2Reconnected.ready.activeRoomId).toBe(created.room.roomId);
    expect(p2Reconnected.ready.matchState?.viewerHand.map((c) => c.instanceId)).toEqual(
      p2OriginalIds
    );

    // Also verify restored player can make their turn if they are current leader, or p1 plays then p2 responds
    if (p1Start.state.currentTurnPlayerId === p1.ready.session.playerId) {
      const threeSpades = p1Start.state.viewerHand.find(
        (c) => c.templateId === "3_spades"
      )!;
      const p2StatePromise = waitForEvent(p2Reconnected.socket, "match:state");
      const play1 = await emitAck(p1.socket, "match:intent", {
        intent: { type: "play_cards", cardIds: [threeSpades.instanceId] }
      });
      expect(play1.ok).toBe(true);
      const p2Next = await p2StatePromise;
      expect(p2Next.state.currentTurnPlayerId).toBe(p2.ready.session.playerId);

      const pass2 = await emitAck(p2Reconnected.socket, "match:intent", {
        intent: { type: "pass" }
      });
      expect(pass2.ok).toBe(true);
    } else {
      const threeSpades = p2Reconnected.ready.matchState!.viewerHand.find(
        (c) => c.templateId === "3_spades"
      )!;
      const play2 = await emitAck(p2Reconnected.socket, "match:intent", {
        intent: { type: "play_cards", cardIds: [threeSpades.instanceId] }
      });
      expect(play2.ok).toBe(true);
    }
  });

  it("transitions disconnected player to Seamless Bot Takeover when grace expires and lets them reclaim seat before match end", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      disconnectGraceMs: 150,
      botTurnDelayMs: 5000
    });
    const { url } = await server.listen();

    const p1 = await connectGuestClient(url, { displayName: "Alper" }, sockets);
    const p2 = await connectGuestClient(url, { displayName: "Besa" }, sockets);

    const created = await emitAck(p1.socket, "lobby:create", {
      name: "Takeover Room",
      presetId: "murlan",
      visibility: "public",
      houseRuleOverrides: { matchEndMode: "fixed_rounds", rounds: 1 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitAck(p2.socket, "lobby:join", { roomId: created.room.roomId });
    await emitAck(p2.socket, "lobby:set_ready", { isReady: true });

    const startPromise = waitForEvent(p1.socket, "match:started");
    await emitAck(p1.socket, "lobby:start_match", { seed: "timeout-seed" });
    await startPromise;

    const takeoverPromise = waitForEvent(p1.socket, "match:seat_bot_takeover");
    p2.socket.disconnect();

    const takeover = await takeoverPromise;
    expect(takeover.playerId).toBe(p2.ready.session.playerId);
    expect(
      server.roomManager.getRoomSnapshot(created.room.roomId)?.status
    ).toBe("in_match");

    // Reconnecting before match end reclaims the seat seamlessly
    const reclaimedPromise = waitForEvent(p1.socket, "match:seat_reclaimed");
    const p2Returned = await connectGuestClient(
      url,
      { token: p2.ready.session.token },
      sockets
    );
    const reclaimed = await reclaimedPromise;
    expect(reclaimed.playerId).toBe(p2.ready.session.playerId);
    expect(p2Returned.ready.activeRoomId).toBe(created.room.roomId);
    const meSeat = p2Returned.ready.room?.players.find(
      (p) => p.playerId === p2.ready.session.playerId
    );
    expect(meSeat?.isBotTakeover).toBe(false);
    expect(meSeat?.isConnected).toBe(true);
  });
});
