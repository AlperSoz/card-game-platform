import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Phase 11 — Moderation, Favorites Migration & Poker Auto-Advance", () => {
  let server: TaloServerInstance | null = null;
  let tempDir: string | null = null;
  const sockets: TestSocket[] = [];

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

  it("requires host approval when a kicked player attempts to rejoin and admits on approve", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "HostMod" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "GuestRetry" }, sockets);

    const created = await emitAck(host.socket, "lobby:create", {
      name: "Moderated Room",
      presetId: "murlan",
      visibility: "private"
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const initialJoin = await emitAck(guest.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    expect(initialJoin.ok).toBe(true);

    const kickedP = waitForEvent(guest.socket, "lobby:kicked");
    const kickRes = await emitAck(host.socket, "lobby:kick", {
      targetPlayerId: guest.ready.session.playerId
    });
    expect(kickRes.ok).toBe(true);
    await kickedP;

    // Guest tries to rejoin -> queued for host approval, NOT admitted directly
    const joinReqP = waitForEvent(host.socket, "lobby:join_request");
    const rejoinAttempt = await emitAck(guest.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    expect(rejoinAttempt.ok).toBe(true);
    if (!rejoinAttempt.ok) return;
    expect(rejoinAttempt.pendingApproval).toBe(true);
    if (rejoinAttempt.pendingApproval) {
      expect(rejoinAttempt.roomId).toBe(created.room.roomId);
      expect(rejoinAttempt.roomName).toBe("Moderated Room");
    }

    const joinReqEvent = await joinReqP;
    expect(joinReqEvent.request.playerId).toBe(guest.ready.session.playerId);
    expect(joinReqEvent.request.displayName).toBe("GuestRetry");

    const hostRoom = server.roomManager.getRoomSnapshot(created.room.roomId);
    expect(hostRoom?.pendingJoinRequests).toHaveLength(1);
    expect(hostRoom?.players).toHaveLength(1);

    // Host approves -> guest receives lobby:join_approved and is seated again
    const approvedP = waitForEvent(guest.socket, "lobby:join_approved");
    const respondRes = await emitAck(host.socket, "lobby:respond_join_request", {
      targetPlayerId: guest.ready.session.playerId,
      approve: true
    });
    expect(respondRes.ok).toBe(true);
    if (!respondRes.ok) return;
    expect(respondRes.room.pendingJoinRequests).toHaveLength(0);
    expect(respondRes.room.players).toHaveLength(2);

    const approved = await approvedP;
    expect(approved.room.roomId).toBe(created.room.roomId);
    expect(
      approved.room.players.some(
        (p) => p.playerId === guest.ready.session.playerId
      )
    ).toBe(true);
  });

  it("permanently blocks a player from the room after host denies their rejoin request", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "HostBan" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "BlockedGuest" }, sockets);

    const created = await emitAck(host.socket, "lobby:create", {
      name: "Strict Salon",
      presetId: "murlan",
      visibility: "private"
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitAck(guest.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    const kickedP = waitForEvent(guest.socket, "lobby:kicked");
    await emitAck(host.socket, "lobby:kick", {
      targetPlayerId: guest.ready.session.playerId
    });
    await kickedP;

    // Guest requests rejoin
    const joinReqP = waitForEvent(host.socket, "lobby:join_request");
    const rejoin = await emitAck(guest.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    expect(rejoin.ok).toBe(true);
    await joinReqP;

    // Host denies & blocks
    const deniedP = waitForEvent(guest.socket, "lobby:join_denied");
    const denyRes = await emitAck(host.socket, "lobby:respond_join_request", {
      targetPlayerId: guest.ready.session.playerId,
      approve: false
    });
    expect(denyRes.ok).toBe(true);
    const denied = await deniedP;
    expect(denied.roomId).toBe(created.room.roomId);
    expect(denied.reason).toContain("blocked");

    // Subsequent retry must be immediately blocked with BANNED_FROM_ROOM and NEVER prompt host again
    let hostPromptedAgain = false;
    host.socket.on("lobby:join_request", () => {
      hostPromptedAgain = true;
    });

    const retry = await emitAck(guest.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    expect(retry.ok).toBe(false);
    if (!retry.ok) {
      expect(retry.error.code).toBe("BANNED_FROM_ROOM");
      expect(retry.error.message).toBe(
        "You have been blocked from rejoining this room."
      );
    }

    await new Promise((r) => setTimeout(r, 40));
    expect(hostPromptedAgain).toBe(false);
  });

  it("safely migrates legacy SQLite users table missing favorite_preset_ids_json and persists favorites via PATCH /api/profile/me", async () => {
    tempDir = mkdtempSync(join(tmpdir(), "talo-p11-"));
    const dbPath = join(tempDir, "legacy.sqlite");

    // Seed pre-Phase-11 schema without favorite_preset_ids_json
    const legacyDb = new DatabaseSync(dbPath);
    legacyDb.exec(`
      CREATE TABLE users (
        player_id TEXT PRIMARY KEY,
        username TEXT UNIQUE COLLATE NOCASE,
        password_hash TEXT,
        display_name TEXT NOT NULL,
        account_kind TEXT NOT NULL DEFAULT 'guest',
        equipped_cosmetics_json TEXT NOT NULL,
        virtual_bankroll INTEGER NOT NULL DEFAULT 1000,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    legacyDb.close();

    server = await createServer({ dbPath, port: 0 });
    const { url } = await server.listen();

    const guestRes = await fetch(`${url}/api/sessions/guest`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName: "FavPlayer" })
    });
    expect(guestRes.status).toBe(201);
    const session = (await guestRes.json()) as { token: string; playerId: string };

    // Initial profile has empty favorites
    const me1 = await fetch(`${url}/api/profile/me`, {
      headers: { Authorization: `Bearer ${session.token}` }
    });
    expect(me1.status).toBe(200);
    const me1Body = (await me1.json()) as {
      profile: { favoritePresetIds: string[] };
    };
    expect(me1Body.profile.favoritePresetIds).toEqual([]);

    // Patch favorites with duplicate entry -> server dedupes and persists
    const patchRes = await fetch(`${url}/api/profile/me`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.token}`
      },
      body: JSON.stringify({
        favoritePresetIds: ["murlan", "texas_holdem", "murlan"]
      })
    });
    expect(patchRes.status).toBe(200);
    const patchBody = (await patchRes.json()) as {
      profile: { favoritePresetIds: string[] };
    };
    expect(patchBody.profile.favoritePresetIds).toEqual([
      "murlan",
      "texas_holdem"
    ]);

    // Reload via GET /api/profile/me
    const me2 = await fetch(`${url}/api/profile/me`, {
      headers: { Authorization: `Bearer ${session.token}` }
    });
    const me2Body = (await me2.json()) as {
      profile: { favoritePresetIds: string[] };
    };
    expect(me2Body.profile.favoritePresetIds).toEqual([
      "murlan",
      "texas_holdem"
    ]);
  });

  it("automatically advances Texas Hold'em from hand_settlement into Hand 2 without manual next_hand", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 5,
      pokerAutoNextHandMs: 80
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "AutoPoker" }, sockets);
    const created = await emitAck(host.socket, "lobby:create", {
      name: "Auto Flow Holdem",
      presetId: "texas_holdem",
      visibility: "private",
      botCount: 1,
      botDifficulty: "standard",
      houseRuleOverrides: { cashSessionLength: "10", blinds: "10/20" }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const reachedHand2P = new Promise<number>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error("Timed out waiting for automatic Hand 2")),
        5000
      );
      host.socket.on("match:state", (ev) => {
        if (ev.state.roundNumber >= 2) {
          clearTimeout(timer);
          resolve(ev.state.roundNumber);
          return;
        }
        // Only act during active play — intentionally DO NOT emit next_hand!
        if (
          ev.state.phase === "playing" &&
          ev.state.currentTurnPlayerId === host.ready.session.playerId
        ) {
          host.socket.emit("match:intent", {
            intent: { type: "poker_action", action: "fold" }
          });
        }
      });
    });

    const startedP = waitForEvent(host.socket, "match:started");
    await emitAck(host.socket, "lobby:start_match", { seed: "auto-adv-seed" });
    const started = await startedP;
    if (started.state.currentTurnPlayerId === host.ready.session.playerId) {
      host.socket.emit("match:intent", {
        intent: { type: "poker_action", action: "fold" }
      });
    }

    const roundNumber = await reachedHand2P;
    expect(roundNumber).toBe(2);
  });
});
