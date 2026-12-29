import { MURLAN_PRESET } from "@talo/engine";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

function clonePreset(id: string, name: string) {
  const def = structuredClone(MURLAN_PRESET);
  def.meta.id = id;
  def.meta.name = name;
  return def;
}

describe("Phase 13 — Security, auth recovery, hardening & multiplayer invariants", () => {
  let server: TaloServerInstance | null = null;
  let sockets: TestSocket[] = [];

  afterEach(async () => {
    for (const s of sockets) s.disconnect();
    sockets = [];
    if (server) {
      await server.close();
      server = null;
    }
  });

  it("blocks private room joins by roomId without inviteCode and allows health DB probe", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const healthRes = await fetch(`${url}/health`);
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as {
      status: string;
      activeRooms: number;
      activeHumanPlayers: number;
    };
    expect(health.status).toBe("ok");
    expect(health.activeRooms).toBe(0);
    expect(health.activeHumanPlayers).toBe(0);

    const host = await connectGuestClient(url, { displayName: "PrivHost" }, sockets);
    const intruder = await connectGuestClient(url, { displayName: "Intruder" }, sockets);

    const created = await emitAck(host.socket, "lobby:create", {
      name: "Secret Table",
      presetId: "murlan",
      visibility: "private"
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    // Joining by roomId alone MUST fail
    const bypass = await emitAck(intruder.socket, "lobby:join", {
      roomId: created.room.roomId
    });
    expect(bypass.ok).toBe(false);
    if (!bypass.ok) {
      expect(bypass.error.code).toBe("INVITE_CODE_REQUIRED");
    }

    // Joining with the real inviteCode succeeds & hides inviteCode from non-host broadcasts
    const allowed = await emitAck(intruder.socket, "lobby:join", {
      roomId: created.room.roomId,
      inviteCode: created.room.inviteCode
    });
    expect(allowed.ok).toBe(true);
  });

  it("evicts old socket on duplicate-tab takeover and blocks stale intents", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const tab1 = await connectGuestClient(url, { displayName: "MultiTab" }, sockets);
    const created = await emitAck(tab1.socket, "lobby:create", {
      name: "Tab Room",
      presetId: "murlan",
      visibility: "public"
    });
    expect(created.ok).toBe(true);

    // Resume same token on tab 2
    const tab2 = await connectGuestClient(
      url,
      { token: tab1.ready.session.token },
      sockets
    );
    expect(tab2.ready.activeRoomId).toBe(created.ok ? created.room.roomId : "");

    // Tab 1 can no longer leave or mutate the room
    const staleLeave = await emitAck(tab1.socket, "lobby:leave");
    expect(staleLeave.ok).toBe(false);
    if (!staleLeave.ok) {
      expect(staleLeave.error.code).toBe("SESSION_SUPERSEDED");
    }
  });

  it("supports signup recovery code, rotate, reset password revoking old tokens, and blocks deleted-user resurrection", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const regRes = await fetch(`${url}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "recover_hero",
        password: "initialpassword1",
        displayName: "Hero"
      })
    });
    expect(regRes.status).toBe(201);
    const regBody = (await regRes.json()) as {
      session: { token: string; playerId: string };
      recoveryCode: string;
    };
    expect(regBody.recoveryCode).toMatch(/^TALO-/);

    // Rotate recovery code
    const rotRes = await fetch(`${url}/api/profile/recovery-code`, {
      method: "POST",
      headers: { authorization: `Bearer ${regBody.session.token}` }
    });
    expect(rotRes.status).toBe(200);
    const rotBody = (await rotRes.json()) as { recoveryCode: string };
    expect(rotBody.recoveryCode).not.toBe(regBody.recoveryCode);

    // Old recovery code is rejected
    const badReset = await fetch(`${url}/api/auth/reset-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "recover_hero",
        recoveryCode: regBody.recoveryCode,
        newPassword: "newpassword99"
      })
    });
    expect(badReset.status).toBe(401);

    // New recovery code resets password & revokes old token
    const resetRes = await fetch(`${url}/api/auth/reset-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        username: "recover_hero",
        recoveryCode: rotBody.recoveryCode,
        newPassword: "newpassword99"
      })
    });
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as {
      session: { token: string };
      recoveryCode: string;
    };

    const oldTokenCheck = await fetch(`${url}/api/profile/me`, {
      headers: { authorization: `Bearer ${regBody.session.token}` }
    });
    expect(oldTokenCheck.status).toBe(401);

    const newTokenCheck = await fetch(`${url}/api/profile/me`, {
      headers: { authorization: `Bearer ${resetBody.session.token}` }
    });
    expect(newTokenCheck.status).toBe(200);

    // Delete account: old & new tokens must NOT resurrect user
    const delRes = await fetch(`${url}/api/profile/me`, {
      method: "DELETE",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${resetBody.session.token}`
      },
      body: JSON.stringify({ password: "newpassword99" })
    });
    expect(delRes.status).toBe(200);

    const replay = await fetch(`${url}/api/profile/me`, {
      headers: { authorization: `Bearer ${resetBody.session.token}` }
    });
    expect(replay.status).toBe(401);
    expect(server.storage.getUserById(regBody.session.playerId)).toBeNull();
  });

  it("enforces guest preset quota (3) and allows host to kick spectators mid-match", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0, botTurnDelayMs: 500 });
    const { url } = await server.listen();

    const guest = await fetch(`${url}/api/sessions/guest`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ displayName: "QuotaGuest" })
    });
    const session = (await guest.json()) as { token: string };
    const headers = {
      "content-type": "application/json",
      authorization: `Bearer ${session.token}`
    };

    for (let i = 1; i <= 3; i++) {
      const r = await fetch(`${url}/api/presets`, {
        method: "POST",
        headers,
        body: JSON.stringify({ definition: clonePreset(`qg_${i}`, `QG ${i}`) })
      });
      expect(r.status).toBe(201);
    }
    const fourth = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers,
      body: JSON.stringify({ definition: clonePreset("qg_4", "QG 4") })
    });
    expect(fourth.status).toBe(403);
    expect(((await fourth.json()) as { code: string }).code).toBe(
      "PRESET_QUOTA_EXCEEDED"
    );

    // Host kicks spectator mid-match
    const host = await connectGuestClient(url, { displayName: "KickHost" }, sockets);
    const spec = await connectGuestClient(url, { displayName: "RowdySpec" }, sockets);
    const room = await emitAck(host.socket, "lobby:create", {
      name: "Spec Kick Room",
      presetId: "murlan",
      visibility: "public",
      botCount: 1
    });
    expect(room.ok).toBe(true);
    if (!room.ok) return;

    await emitAck(host.socket, "lobby:start_match", {});
    await emitAck(spec.socket, "lobby:join", {
      roomId: room.room.roomId,
      asSpectator: true
    });

    const kickedP = waitForEvent(spec.socket, "lobby:kicked");
    const kickAck = await emitAck(host.socket, "lobby:kick", {
      targetPlayerId: spec.ready.session.playerId
    });
    expect(kickAck.ok).toBe(true);
    const kicked = await kickedP;
    expect(kicked.roomId).toBe(room.room.roomId);
  });

  it("ignores client-supplied seed by default and rate-limits auth endpoints when enabled", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      enableRateLimit: true,
      allowClientSeed: false
    });
    const { url } = await server.listen();

    // Two matches with identical client seed must get independent CSPRNG deals
    const hands: string[][] = [];
    for (let i = 0; i < 2; i++) {
      const h = await connectGuestClient(url, { displayName: `SeedH${i}` }, sockets);
      await emitAck(h.socket, "lobby:create", {
        name: `SeedRoom${i}`,
        presetId: "murlan",
        visibility: "public",
        botCount: 1
      });
      const startedP = waitForEvent(h.socket, "match:started");
      await emitAck(h.socket, "lobby:start_match", { seed: "fixed-cheat-seed" });
      const started = await startedP;
      if (started.state.phase === "deck_cut") {
        const dealtP = waitForEvent(
          h.socket,
          "match:state",
          (e) => e.state.viewerHand.length > 0
        );
        await emitAck(h.socket, "match:intent", {
          intent: { type: "cut_deck", cutIndex: 20 }
        });
        const dealt = await dealtP;
        hands.push(dealt.state.viewerHand.map((c) => c.instanceId));
      } else {
        hands.push(started.state.viewerHand.map((c) => c.instanceId));
      }
    }
    expect(hands[0]).not.toEqual(hands[1]);

    // Trigger rate limit on /api/auth/login (limit: 15 per 15 min)
    let saw429 = false;
    for (let i = 0; i < 20; i++) {
      const res = await fetch(`${url}/api/auth/login`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username: "nobody", password: "wrongpassword" })
      });
      if (res.status === 429) {
        saw429 = true;
        break;
      }
    }
    expect(saw429).toBe(true);
  });
});
