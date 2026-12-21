import { afterEach, describe, expect, it, vi } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Phase 14 — Server Cash/Tournament Poker, Host End Session & Natural Bot Pacing", () => {
  let server: TaloServerInstance | null = null;
  const sockets: TestSocket[] = [];

  afterEach(async () => {
    vi.useRealTimers();
    for (const s of sockets) {
      if (s.connected) s.disconnect();
    }
    sockets.length = 0;
    if (server) {
      await server.close();
      server = null;
    }
  });

  it("uses 1350ms natural botTurnDelayMs by default", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    expect(server.config.botTurnDelayMs).toBe(1350);
  });

  it("applies humanized jitter and extra breathing room right after a human acts", async () => {
    vi.useFakeTimers();
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 1200
    });

    const host = { playerId: "p-host", displayName: "Host" };
    const created = server.roomManager.createRoom(host, "sock-host", {
      name: "Pacing Room",
      presetId: "crazy_eights",
      visibility: "private",
      botCount: 1,
      botDifficulty: "standard"
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const started = server.roomManager.startMatch(host.playerId);
    expect(started.ok).toBe(true);
    if (!started.ok) return;

    // Right after match start, human goes first (seat_zero in Crazy Eights).
    // Draw a card and pass so it becomes the bot's turn immediately after human action.
    const drawRes = server.roomManager.submitIntent(host.playerId, {
      type: "draw_card"
    });
    expect(drawRes.ok).toBe(true);
    const passRes = server.roomManager.submitIntent(host.playerId, {
      type: "pass"
    });
    expect(passRes.ok).toBe(true);

    // At 650ms (old instant-ish delay), bot MUST still be thinking!
    await vi.advanceTimersByTimeAsync(650);
    const midState = server.roomManager.getPlayerViewState(host.playerId);
    expect(midState).not.toBeNull();
    expect(midState!.currentTurnPlayerId).not.toBe(host.playerId);

    // After full humanized window (1200 * 1.45 + 350 = 2090ms), bot has acted.
    await vi.advanceTimersByTimeAsync(1600);
    const afterState = server.roomManager.getPlayerViewState(host.playerId);
    expect(afterState).not.toBeNull();
    expect(afterState!.turnNumber).toBeGreaterThan(2);
  });

  it("enforces host-only end_session and persists Net Profit MatchResult to SQLite via Socket.IO", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 5,
      pokerAutoNextHandMs: 0
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "Host" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "Guest" }, sockets);

    const created = await emitAck(host.socket, "lobby:create", {
      name: "Cash Table",
      presetId: "texas_holdem",
      visibility: "public",
      houseRuleOverrides: {
        format: "cash",
        buyInRule: "range"
      }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const joined = await emitAck(guest.socket, "lobby:join", {
      roomId: created.room.roomId
    });
    expect(joined.ok).toBe(true);
    if (!joined.ok) return;

    const readyRes = await emitAck(guest.socket, "lobby:set_ready", {
      isReady: true
    });
    expect(readyRes.ok).toBe(true);

    const startedP = waitForEvent(host.socket, "match:started");
    const startRes = await emitAck(host.socket, "lobby:start_match", {
      seed: "cash-e2e"
    });
    expect(startRes.ok).toBe(true);
    const started = await startedP;
    expect(started.state.phase).toBe("buy_in");

    // Non-host cannot end session
    const deniedEnd = await emitAck(guest.socket, "match:intent", {
      intent: { type: "end_session" }
    });
    expect(deniedEnd.ok).toBe(false);
    if (!deniedEnd.ok) {
      expect(deniedEnd.error.code).toBe("HOST_ONLY");
    }

    // Both confirm buy-in
    const b1 = await emitAck(host.socket, "match:intent", {
      intent: { type: "buy_in", amount: 1000 }
    });
    expect(b1.ok).toBe(true);

    const liveP = waitForEvent(host.socket, "match:state");
    const b2 = await emitAck(guest.socket, "match:intent", {
      intent: { type: "buy_in", amount: 1500 }
    });
    expect(b2.ok).toBe(true);
    const live = await liveP;
    expect(live.state.phase).toBe("playing");

    // Acting player folds to reach hand_settlement
    const actingSocket =
      live.state.currentTurnPlayerId === host.ready.session.playerId
        ? host.socket
        : guest.socket;
    const settledP = waitForEvent(host.socket, "match:state");
    const fold = await emitAck(actingSocket, "match:intent", {
      intent: { type: "poker_action", action: "fold" }
    });
    expect(fold.ok).toBe(true);
    const settled = await settledP;
    expect(settled.state.phase).toBe("hand_settlement");

    const endedP = waitForEvent(host.socket, "match:ended");
    const endRes = await emitAck(host.socket, "match:intent", {
      intent: { type: "end_session" }
    });
    expect(endRes.ok).toBe(true);
    const ended = await endedP;
    expect(ended.matchResult.presetId).toBe("texas_holdem");
    const netSum = ended.matchResult.placements.reduce(
      (acc, p) => acc + p.score,
      0
    );
    expect(netSum).toBe(0);

    const saved = server.storage.listMatchResults({ limit: 10 });
    expect(saved.length).toBe(1);
    expect(saved[0]!.matchId).toBe(ended.matchResult.matchId);
  });
});
