import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Phase 16 — Security Redaction, Open Hybrid Approval, Friend Invites, Match Privacy & Dynamic OG", () => {
  let server: TaloServerInstance | null = null;
  const sockets: TestSocket[] = [];
  let tempDir: string | null = null;

  afterEach(async () => {
    for (const s of sockets) {
      if (s.connected) s.disconnect();
    }
    sockets.length = 0;
    if (server) {
      await server.close();
      server = null;
    }
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it("redacts private inviteCode and pendingJoinRequests for non-hosts across join ack and reconnect", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 200
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "Host" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "Guest" }, sockets);
    const kicked = await connectGuestClient(url, { displayName: "Kicked" }, sockets);

    const created = await emitAck(host.socket, "lobby:create", {
      name: "Secret Room",
      presetId: "murlan",
      visibility: "private"
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const realCode = created.room.inviteCode;
    expect(realCode).toHaveLength(6);

    const joinGuest = await emitAck(guest.socket, "lobby:join", {
      inviteCode: realCode
    });
    expect(joinGuest.ok).toBe(true);
    if (!joinGuest.ok || joinGuest.pendingApproval) return;
    expect(joinGuest.room.inviteCode).toBe("");

    await emitAck(kicked.socket, "lobby:join", { inviteCode: realCode });
    await emitAck(host.socket, "lobby:kick", {
      targetPlayerId: kicked.ready.session.playerId
    });
    const rejoinReq = await emitAck(kicked.socket, "lobby:join", {
      inviteCode: realCode
    });
    expect(rejoinReq.ok).toBe(true);
    if (!rejoinReq.ok) return;
    expect(rejoinReq.pendingApproval).toBe(true);

    // Non-host reconnect must NOT leak inviteCode or pendingJoinRequests
    const guestReconnect = await connectGuestClient(
      url,
      { token: guest.ready.session.token },
      sockets
    );
    expect(guestReconnect.ready.room?.inviteCode).toBe("");
    expect(guestReconnect.ready.room?.pendingJoinRequests).toEqual([]);
  });

  it("supports Open Hybrid Public Tables with host approval and next-hand bot seat swap", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 20,
      pokerAutoNextHandMs: 0
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "Host" }, sockets);
    const joiner = await connectGuestClient(url, { displayName: "Joiner" }, sockets);

    const created = await emitAck(host.socket, "lobby:create", {
      name: "Hybrid BJ",
      presetId: "blackjack",
      visibility: "public",
      requiresApproval: true,
      botCount: 1,
      houseRuleOverrides: { handsPerSession: 5 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.requiresApproval).toBe(true);

    const startPromise = waitForEvent(host.socket, "match:started");
    await emitAck(host.socket, "lobby:start_match", { seed: "hybrid-bj-seed" });
    await startPromise;

    // Joiner requests to join mid-match -> awaits host approval
    const hostReqPromise = waitForEvent(host.socket, "lobby:join_request");
    const joinRes = await emitAck(joiner.socket, "lobby:join", {
      roomId: created.room.roomId
    });
    expect(joinRes.ok).toBe(true);
    if (!joinRes.ok) return;
    expect(joinRes.pendingApproval).toBe(true);
    await hostReqPromise;

    // Host approves -> joiner spectates current hand queuedForSeat = true
    const approvedPromise = waitForEvent(joiner.socket, "lobby:join_approved");
    const respondRes = await emitAck(host.socket, "lobby:respond_join_request", {
      targetPlayerId: joiner.ready.session.playerId,
      approve: true
    });
    expect(respondRes.ok).toBe(true);
    const approved = await approvedPromise;
    expect(
      approved.room.spectators.find(
        (s) => s.playerId === joiner.ready.session.playerId
      )?.queuedForSeat
    ).toBe(true);

    // Finish hand 1 (host bets -> stands -> confirms next hand; bot acts automatically)
    const swappedPromise = waitForEvent(host.socket, "match:seat_swapped");
    await emitAck(host.socket, "match:intent", {
      intent: { type: "place_bet", amount: 20 }
    });

    // Wait until phase becomes playing or hand_settlement
    const waitSettlement = async () => {
      for (let i = 0; i < 40; i++) {
        const view = server!.roomManager.getPlayerViewState(
          host.ready.session.playerId
        );
        if (!view) break;
        if (view.phase === "playing") {
          await emitAck(host.socket, "match:intent", {
            intent: { type: "blackjack_action", action: "stand" }
          });
        } else if (view.phase === "hand_settlement") {
          await emitAck(host.socket, "match:intent", {
            intent: { type: "next_hand" }
          });
          break;
        }
        await new Promise((r) => setTimeout(r, 30));
      }
    };
    await waitSettlement();

    const swapped = await swappedPromise;
    expect(swapped.newPlayerId).toBe(joiner.ready.session.playerId);
    const snap = server.roomManager.getRoomSnapshot(created.room.roomId);
    expect(
      snap?.players.some((p) => p.playerId === joiner.ready.session.playerId)
    ).toBe(true);
    expect(snap?.spectators).toHaveLength(0);
  });

  it("delivers direct friend invites to private rooms, supports scope=mine history, and injects dynamic OG tags", async () => {
    tempDir = mkdtempSync(path.join(os.tmpdir(), "talo-p16-"));
    writeFileSync(
      path.join(tempDir, "index.html"),
      `<!doctype html><html><head><title>Talo</title><meta property="og:title" content="Talo" /><meta property="og:description" content="Default" /><meta name="twitter:card" content="summary" /><meta name="twitter:title" content="Talo" /><meta name="twitter:description" content="Default" /></head><body>ok</body></html>`
    );

    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      serveStaticWeb: true,
      staticWebDir: tempDir
    });
    const { url } = await server.listen();

    // Register Alice & Bob and become friends
    const regAlice = await fetch(`${url}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "alice_p16",
        password: "Password123!",
        displayName: "Alice"
      })
    });
    const aliceAuth = (await regAlice.json()) as {
      session: { token: string; playerId: string };
    };
    const regBob = await fetch(`${url}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "bob_p16",
        password: "Password123!",
        displayName: "Bob"
      })
    });
    const bobAuth = (await regBob.json()) as {
      session: { token: string; playerId: string };
    };

    const reqFriend = await fetch(`${url}/api/friends/request`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${aliceAuth.session.token}`
      },
      body: JSON.stringify({ username: "bob_p16" })
    });
    expect([200, 201]).toContain(reqFriend.status);
    const acceptFriend = await fetch(`${url}/api/friends/request`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${bobAuth.session.token}`
      },
      body: JSON.stringify({ username: "alice_p16" })
    });
    expect([200, 201]).toContain(acceptFriend.status);

    const alice = await connectGuestClient(url, { token: aliceAuth.session.token }, sockets);
    const bob = await connectGuestClient(url, { token: bobAuth.session.token }, sockets);

    const created = await emitAck(alice.socket, "lobby:create", {
      name: "Friday Private Poker",
      presetId: "texas_holdem",
      visibility: "private"
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const invitePromise = waitForEvent(bob.socket, "social:invite_received");
    const inviteAck = await emitAck(alice.socket, "social:invite_friend", {
      friendPlayerId: bobAuth.session.playerId
    });
    expect(inviteAck.ok).toBe(true);
    const received = await invitePromise;
    expect(received.inviteCode).toBe(created.room.inviteCode);
    expect(received.roomName).toBe("Friday Private Poker");

    // Scope=mine history requires auth and returns 200 for Alice
    const unauthMine = await fetch(`${url}/api/matches/results?scope=mine`);
    expect(unauthMine.status).toBe(401);
    const authMine = await fetch(`${url}/api/matches/results?scope=mine`, {
      headers: { authorization: `Bearer ${aliceAuth.session.token}` }
    });
    expect(authMine.status).toBe(200);

    // Dynamic pulse endpoint
    const pulseRes = await fetch(`${url}/api/pulse`);
    const pulse = (await pulseRes.json()) as {
      activeHumanPlayers: number;
      openPublicRooms: number;
    };
    expect(pulse.activeHumanPlayers).toBeGreaterThanOrEqual(1);

    // Dynamic OG tag injection on ?invite=
    const htmlRes = await fetch(`${url}/?invite=${created.room.inviteCode}`);
    const html = await htmlRes.text();
    expect(html).toContain("og:image");
    expect(html).toContain("summary_large_image");
    expect(html).toContain(created.room.inviteCode);
  });

  it("triggers AFK shot-clock during Cash Game Poker rebuy window instead of freezing", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 20,
      turnTimerScaleMs: 8,
      pokerAutoNextHandMs: 300
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "Alice" }, sockets);
    const created = await emitAck(host.socket, "lobby:create", {
      name: "Cash Rebuy AFK",
      presetId: "texas_holdem",
      visibility: "public",
      botCount: 1,
      turnTimerSeconds: 20
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const startPromise = waitForEvent(host.socket, "match:started");
    await emitAck(host.socket, "lobby:start_match", { seed: "rebuy-afk" });
    await startPromise;

    const room = (server.roomManager as unknown as {
      rooms: Map<string, { matchState: { phase: string; casino?: { seats: Array<{ playerId: string; chips: number; isEliminated: boolean; hasCashedOut: boolean; hasConfirmedNextHand: boolean }> } } }>;
    }).rooms.get(created.room.roomId)!;
    // Simulate a busted human entering hand_settlement rebuy window
    room.matchState.phase = "hand_settlement";
    const hostSeat = room.matchState.casino!.seats.find(
      (s) => s.playerId === host.ready.session.playerId
    )!;
    hostSeat.chips = 0;
    hostSeat.isEliminated = false;
    hostSeat.hasCashedOut = false;
    hostSeat.hasConfirmedNextHand = false;

    const nextActor = (server.roomManager as unknown as {
      findNextHumanActor: (r: unknown) => { playerId: string } | null;
    }).findNextHumanActor(room);
    expect(nextActor?.playerId).toBe(host.ready.session.playerId);
  });
});
