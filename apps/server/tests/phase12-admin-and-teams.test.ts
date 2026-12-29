import { MURLAN_PRESET, type GameDefinition } from "@talo/engine";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { io as createClient, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";

function cloneCustomPreset(id: string, name: string): GameDefinition {
  const def = structuredClone(MURLAN_PRESET);
  def.meta.id = id;
  def.meta.name = name;
  return def;
}

function connectSocket(url: string, token: string): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createClient(url, {
      auth: { token },
      transports: ["websocket"]
    });
    socket.once("session:ready", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

function emitAck<T = unknown>(
  socket: Socket,
  event: string,
  payload?: unknown
): Promise<T> {
  return new Promise((resolve) => {
    if (payload !== undefined) {
      socket.emit(event, payload, (res: T) => resolve(res));
    } else {
      socket.emit(event, (res: T) => resolve(res));
    }
  });
}

describe("Phase 12 — Admin governance, account hygiene, persistent secret & team rooms", () => {
  const servers: TaloServerInstance[] = [];
  const sockets: Socket[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    for (const s of sockets.splice(0)) s.disconnect();
    for (const srv of servers.splice(0)) await srv.close();
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("persists auto-generated tokenSecret in SQLite server_meta across server restarts", async () => {
    const dir = mkdtempSync(join(tmpdir(), "talo-secret-"));
    tempDirs.push(dir);
    const dbPath = join(dir, "test.sqlite");

    const srv1 = await createServer({ port: 0, dbPath });
    servers.push(srv1);
    const reg = await srv1.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        username: "persist_user",
        password: "password123",
        displayName: "Persist"
      }
    });
    expect(reg.statusCode).toBe(201);
    const { session } = reg.json() as { session: { token: string } };
    await srv1.close();
    servers.pop();

    const srv2 = await createServer({ port: 0, dbPath });
    servers.push(srv2);
    const me = await srv2.app.inject({
      method: "GET",
      url: "/api/profile/me",
      headers: { Authorization: `Bearer ${session.token}` }
    });
    expect(me.statusCode).toBe(200);
    expect(
      (me.json() as { profile: { username: string } }).profile.username
    ).toBe("persist_user");
  });

  it("enforces TALO_ADMIN_USERNAMES, admin preset overrides, /api/admin/users CRUD, self-guards & password change", async () => {
    const server = await createServer({
      port: 0,
      dbPath: ":memory:",
      tokenSecret: "p12-admin-secret",
      adminUsernames: ["boss"]
    });
    servers.push(server);

    const adminReg = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        username: "Boss",
        password: "password123",
        displayName: "Boss"
      }
    });
    expect(adminReg.statusCode).toBe(201);
    const adminAuth = adminReg.json() as {
      session: { token: string; playerId: string; role: string };
      profile: { role: string };
    };
    expect(adminAuth.profile.role).toBe("admin");
    expect(adminAuth.session.role).toBe("admin");

    const userReg = await server.app.inject({
      method: "POST",
      url: "/api/auth/register",
      payload: {
        username: "regular",
        password: "password123",
        displayName: "Regular"
      }
    });
    const userAuth = userReg.json() as {
      session: { token: string; playerId: string };
      profile: { role: string };
    };
    expect(userAuth.profile.role).toBe("user");

    // Non-admin blocked from /api/admin/users
    const forbidden = await server.app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { Authorization: `Bearer ${userAuth.session.token}` }
    });
    expect(forbidden.statusCode).toBe(403);
    expect((forbidden.json() as { code: string }).code).toBe("ADMIN_ONLY");

    // Regular user creates a custom preset
    const createPreset = await server.app.inject({
      method: "POST",
      url: "/api/presets",
      headers: { Authorization: `Bearer ${userAuth.session.token}` },
      payload: { definition: cloneCustomPreset("reg_game", "Reg Game") }
    });
    expect(createPreset.statusCode).toBe(201);

    // Stranger cannot delete it
    const strangerRes = await server.app.inject({
      method: "POST",
      url: "/api/sessions/guest",
      payload: { displayName: "Stranger" }
    });
    const strangerToken = (strangerRes.json() as { token: string }).token;
    const deniedDelete = await server.app.inject({
      method: "DELETE",
      url: "/api/presets/reg_game",
      headers: { Authorization: `Bearer ${strangerToken}` }
    });
    expect(deniedDelete.statusCode).toBe(403);

    // Admin can edit and delete another user's custom preset
    const adminEdit = await server.app.inject({
      method: "PUT",
      url: "/api/presets/reg_game",
      headers: { Authorization: `Bearer ${adminAuth.session.token}` },
      payload: { definition: cloneCustomPreset("reg_game", "Reg Game Edited") }
    });
    expect(adminEdit.statusCode).toBe(200);

    // Admin lists users
    const listRes = await server.app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { Authorization: `Bearer ${adminAuth.session.token}` }
    });
    expect(listRes.statusCode).toBe(200);
    const listed = listRes.json() as {
      users: Array<{ playerId: string; presetCount: number; role: string }>;
    };
    expect(listed.users.length).toBe(3);

    // Self-demote and self-delete are blocked
    const selfDemote = await server.app.inject({
      method: "PATCH",
      url: `/api/admin/users/${adminAuth.session.playerId}/role`,
      headers: { Authorization: `Bearer ${adminAuth.session.token}` },
      payload: { role: "user" }
    });
    expect(selfDemote.statusCode).toBe(400);

    const selfDelete = await server.app.inject({
      method: "DELETE",
      url: `/api/admin/users/${adminAuth.session.playerId}`,
      headers: { Authorization: `Bearer ${adminAuth.session.token}` }
    });
    expect(selfDelete.statusCode).toBe(400);

    // Admin deletes regular user + their presets
    const delUser = await server.app.inject({
      method: "DELETE",
      url: `/api/admin/users/${userAuth.session.playerId}?deletePresets=true`,
      headers: { Authorization: `Bearer ${adminAuth.session.token}` }
    });
    expect(delUser.statusCode).toBe(200);
    expect(server.presetService.getPreset("reg_game")).toBeNull();

    // Password change self-service on admin account
    const badPw = await server.app.inject({
      method: "POST",
      url: "/api/profile/change-password",
      headers: { Authorization: `Bearer ${adminAuth.session.token}` },
      payload: { currentPassword: "wrongpassword", newPassword: "newpassword99" }
    });
    expect(badPw.statusCode).toBe(401);

    const okPw = await server.app.inject({
      method: "POST",
      url: "/api/profile/change-password",
      headers: { Authorization: `Bearer ${adminAuth.session.token}` },
      payload: { currentPassword: "password123", newPassword: "newpassword99" }
    });
    expect(okPw.statusCode).toBe(200);

    const loginNew = await server.app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { username: "Boss", password: "newpassword99" }
    });
    expect(loginNew.statusCode).toBe(200);
  });

  it("supports team toggle, assignment, auto-balance, UNBALANCED_TEAMS, TEAMS_NOT_SUPPORTED, private team chat isolation, and lobbies:changed", async () => {
    const server = await createServer({
      port: 0,
      dbPath: ":memory:",
      tokenSecret: "p12-team-secret",
      botTurnDelayMs: 10
    });
    servers.push(server);
    const { url } = await server.listen();

    const makeGuest = async (name: string) => {
      const res = await server.app.inject({
        method: "POST",
        url: "/api/sessions/guest",
        payload: { displayName: name }
      });
      return res.json() as { playerId: string; token: string };
    };

    const g1 = await makeGuest("HostA1");
    const g2 = await makeGuest("OppB1");
    const g3 = await makeGuest("PartA2");
    const g4 = await makeGuest("OppB2");

    const s1 = await connectSocket(url, g1.token);
    const s2 = await connectSocket(url, g2.token);
    const s3 = await connectSocket(url, g3.token);
    const s4 = await connectSocket(url, g4.token);
    sockets.push(s1, s2, s3, s4);

    let lobbiesChangedCount = 0;
    s2.on("lobbies:changed", () => {
      lobbiesChangedCount += 1;
    });
    let unsubscribedCount = 0;
    s3.on("lobbies:changed", () => {
      unsubscribedCount += 1;
    });
    s2.emit("lobby:subscribe_browser");
    await new Promise((r) => setTimeout(r, 20));

    // Reject teams on blackjack
    const bjCreate = await emitAck<{ ok: true; room: { roomId: string } }>(
      s1,
      "lobby:create",
      { name: "BJ Room", presetId: "blackjack", visibility: "private" }
    );
    expect(bjCreate.ok).toBe(true);
    const bjTeam = await emitAck<{ ok: false; error: { code: string } }>(
      s1,
      "lobby:set_teams_enabled",
      { enabled: true }
    );
    expect(bjTeam.ok).toBe(false);
    expect(bjTeam.error.code).toBe("TEAMS_NOT_SUPPORTED");
    await emitAck(s1, "lobby:leave");

    // Create public 2v2 Murlan room
    const created = await emitAck<{
      ok: true;
      room: { roomId: string; inviteCode: string; teamsSupported: boolean };
    }>(s1, "lobby:create", {
      name: "Team Murlan",
      presetId: "murlan",
      visibility: "public"
    });
    expect(created.ok).toBe(true);
    expect(created.room.teamsSupported).toBe(true);
    await new Promise((r) => setTimeout(r, 40));
    expect(lobbiesChangedCount).toBeGreaterThan(0);
    expect(unsubscribedCount).toBe(0);

    await emitAck(s2, "lobby:join", { roomId: created.room.roomId });
    await emitAck(s3, "lobby:join", { roomId: created.room.roomId });
    await emitAck(s4, "lobby:join", { roomId: created.room.roomId });
    await emitAck(s2, "lobby:set_ready", { isReady: true });
    await emitAck(s3, "lobby:set_ready", { isReady: true });
    await emitAck(s4, "lobby:set_ready", { isReady: true });

    const enabled = await emitAck<{ ok: true }>(s1, "lobby:set_teams_enabled", {
      enabled: true
    });
    expect(enabled.ok).toBe(true);

    // Put g1,g2,g3 on team_a and g4 on team_b -> UNBALANCED_TEAMS
    await emitAck(s1, "lobby:assign_team", { targetPlayerId: g1.playerId, teamId: "team_a" });
    await emitAck(s1, "lobby:assign_team", { targetPlayerId: g2.playerId, teamId: "team_a" });
    await emitAck(s1, "lobby:assign_team", { targetPlayerId: g3.playerId, teamId: "team_a" });
    await emitAck(s1, "lobby:assign_team", { targetPlayerId: g4.playerId, teamId: "team_b" });

    const unbalancedStart = await emitAck<{
      ok: false;
      error: { code: string };
    }>(s1, "lobby:start_match", {});
    expect(unbalancedStart.ok).toBe(false);
    expect(unbalancedStart.error.code).toBe("UNBALANCED_TEAMS");

    // Assign proper 2v2: (g1, g3) = team_a, (g2, g4) = team_b
    await emitAck(s1, "lobby:assign_team", { targetPlayerId: g2.playerId, teamId: "team_b" });

    // Private team chat must ONLY reach team_a sockets (s1, s3) and NEVER s2/s4
    const s1Msgs: string[] = [];
    const s2Msgs: string[] = [];
    const s3Msgs: string[] = [];
    const s4Msgs: string[] = [];
    s1.on("room:chat_message", ({ message }) => s1Msgs.push(message.text));
    s2.on("room:chat_message", ({ message }) => s2Msgs.push(message.text));
    s3.on("room:chat_message", ({ message }) => s3Msgs.push(message.text));
    s4.on("room:chat_message", ({ message }) => s4Msgs.push(message.text));

    const chatRes = await emitAck<{ ok: true }>(s1, "room:chat_send", {
      text: "Secret bomb plan",
      channel: "team"
    });
    expect(chatRes.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 40));

    expect(s1Msgs).toEqual(["Secret bomb plan"]);
    expect(s3Msgs).toEqual(["Secret bomb plan"]);
    expect(s2Msgs).toEqual([]);
    expect(s4Msgs).toEqual([]);

    // Start 2v2 match and verify interleaved seats
    const started = await emitAck<{ ok: true; matchId: string }>(
      s1,
      "lobby:start_match",
      { seed: 42 }
    );
    expect(started.ok).toBe(true);
    const stateRes = await emitAck<{
      ok: true;
      state: { players: Array<{ teamId: string | null }>; teams: unknown[] };
    }>(s1, "match:request_state");
    expect(stateRes.ok).toBe(true);
    expect(stateRes.state.teams).toHaveLength(2);
    expect(stateRes.state.players.map((p) => p.teamId)).toEqual([
      "team_a",
      "team_b",
      "team_a",
      "team_b"
    ]);
  });

  it("completes a full 2v2 bot match, supports lobby:rematch preserving teams, and prunes only stale unused guests", async () => {
    const dir = mkdtempSync(join(tmpdir(), "talo-prune-"));
    tempDirs.push(dir);
    const dbPath = join(dir, "prune.sqlite");

    const server = await createServer({
      port: 0,
      dbPath,
      tokenSecret: "p12-rematch-secret",
      botTurnDelayMs: 5
    });
    servers.push(server);
    const { url } = await server.listen();

    // Seed 3 old guest accounts via storage directly: one unused (should be pruned),
    // one with a custom preset (keep), and one with a recorded match (keep).
    const staleDate = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000).toISOString();
    const freshGuest = server.storage.upsertGuestUser({
      playerId: "guest_fresh",
      displayName: "FreshGuest"
    });
    expect(freshGuest.playerId).toBe("guest_fresh");

    server.storage.upsertGuestUser({
      playerId: "guest_stale_unused",
      displayName: "StaleUnused"
    });
    server.storage.upsertGuestUser({
      playerId: "guest_stale_preset",
      displayName: "StalePreset"
    });
    server.storage.upsertGuestUser({
      playerId: "guest_stale_match",
      displayName: "StaleMatch"
    });
    server.presetService.createCustomPreset(
      cloneCustomPreset("stale_guest_game", "Stale Guest Game"),
      { playerId: "guest_stale_preset", displayName: "StalePreset" }
    );
    server.storage.saveMatchResult("room-old", {
      matchId: "m-stale-keep",
      presetId: "murlan",
      presetName: "Murlan",
      presetVersion: "1.0.0",
      houseRulesApplied: {},
      startedAt: staleDate,
      finishedAt: staleDate,
      roundsPlayed: 1,
      placements: [
        {
          playerId: "guest_stale_match",
          displayName: "StaleMatch",
          teamId: null,
          placement: 1,
          score: 3,
          roundPlacements: [1]
        }
      ]
    });

    // Backdate updated_at directly on the 3 old guests using node:sqlite
    const { DatabaseSync } = await import("node:sqlite");
    const db = new DatabaseSync(dbPath);
    db.prepare(
      "UPDATE users SET updated_at = ? WHERE player_id IN ('guest_stale_unused','guest_stale_preset','guest_stale_match')"
    ).run(staleDate);
    db.close();

    const pruned = server.storage.pruneStaleGuests(14);
    expect(pruned).toBe(1);
    expect(server.storage.getUserById("guest_stale_unused")).toBeNull();
    expect(server.storage.getUserById("guest_stale_preset")).not.toBeNull();
    expect(server.storage.getUserById("guest_stale_match")).not.toBeNull();
    expect(server.storage.getUserById("guest_fresh")).not.toBeNull();

    // Host a 4-bot 2v2 room (human leaves? No, let host stay and pass/submit or verify rematch
    // with 1 human + 3 bots starting, ending via engine? Even simpler: let 4 players run a 1-round
    // custom team preset or let 1 host test rematch after match ends!)
    const gHost = await server.app.inject({
      method: "POST",
      url: "/api/sessions/guest",
      payload: { displayName: "TeamHost" }
    });
    const host = gHost.json() as { playerId: string; token: string };
    const sHost = await connectSocket(url, host.token);
    sockets.push(sHost);

    // Run 1-round Murlan with 1 human + 3 bots in 2v2 mode; drive host turns with casual bot moves
    const created = await emitAck<{
      ok: true;
      room: { roomId: string; players: Array<{ playerId: string; isBot: boolean }> };
    }>(sHost, "lobby:create", {
      name: "Rematch 2v2",
      presetId: "murlan",
      visibility: "private",
      botCount: 3,
      botDifficulty: "standard"
    });
    expect(created.ok).toBe(true);
    const hrRes = await emitAck<{ ok: true }>(sHost, "lobby:update_house_rules", {
      overrides: {
        matchEndMode: "fixed_rounds",
        rounds: 1,
        cardExchangeEnabled: false
      }
    });
    expect(hrRes.ok).toBe(true);
    const en = await emitAck<{ ok: true }>(sHost, "lobby:set_teams_enabled", {
      enabled: true
    });
    expect(en.ok).toBe(true);
    const bal = await emitAck<{
      ok: true;
      room: { players: Array<{ playerId: string; teamId: string | null }> };
    }>(sHost, "lobby:auto_balance_teams");
    expect(bal.ok).toBe(true);

    const expectedTeams = new Map(
      bal.room.players.map((p) => [p.playerId, p.teamId])
    );

    const { chooseBotIntent } = await import("@talo/engine");
    const endedPromise = new Promise<{
      matchResult: {
        presetId: string;
        teamPlacements?: Array<{ teamId: string; placement: number }>;
      };
    }>((resolve) => {
      sHost.once("match:ended", (payload) => resolve(payload));
    });

    let finished = false;
    const handleState = (view: import("@talo/engine").PlayerViewState) => {
      if (finished) return;
      if (
        view.phase === "deck_cut" &&
        view.deckCut?.cutterPlayerId === host.playerId
      ) {
        sHost.emit(
          "match:intent",
          {
            intent: {
              type: "cut_deck",
              cutIndex: Math.max(1, Math.floor((view.deckCut.deckSize ?? 54) / 2))
            }
          },
          () => {}
        );
        return;
      }
      if (
        view.phase === "hand_arrange" &&
        !(view.handArrange?.readyPlayerIds.includes(host.playerId) ?? true)
      ) {
        sHost.emit(
          "match:intent",
          { intent: { type: "ready_hand" } },
          () => {}
        );
        return;
      }
      if (
        view.phase === "round_summary" &&
        !(view.roundSummary?.readyPlayerIds.includes(host.playerId) ?? true)
      ) {
        sHost.emit(
          "match:intent",
          { intent: { type: "continue_round" } },
          () => {}
        );
        return;
      }
      if (view.phase !== "playing" || view.currentTurnPlayerId !== host.playerId) {
        return;
      }
      const syntheticState: import("@talo/engine").MatchState = {
        matchId: view.matchId,
        presetId: view.presetId,
        presetName: view.presetName,
        presetVersion: view.presetVersion,
        definition: {
          ...MURLAN_PRESET,
          roundRules: {
            ...MURLAN_PRESET.roundRules,
            totalRounds: 1,
            betweenRoundsExchange: {
              ...MURLAN_PRESET.roundRules.betweenRoundsExchange,
              enabled: false
            }
          }
        },
        houseRulesApplied: view.houseRulesApplied,
        startedAt: view.startedAt,
        finishedAt: view.finishedAt,
        phase: view.phase,
        roundNumber: view.roundNumber,
        turnNumber: view.turnNumber,
        roundTurnNumber: view.roundTurnNumber,
        teams: view.teams ?? [],
        players: view.players.map((p) => ({
          playerId: p.playerId,
          displayName: p.displayName,
          seatIndex: p.seatIndex,
          teamId: p.teamId ?? null,
          hand: p.playerId === host.playerId ? view.viewerHand : [],
          hasPassed: p.hasPassed,
          finishedPlacement: p.finishedPlacement,
          score: p.score,
          roundPlacements: p.roundPlacements
        })),
        currentTurnIndex: view.players.findIndex(
          (p) => p.playerId === view.currentTurnPlayerId
        ),
        direction: view.direction,
        drawPile: [],
        playPile: view.playPile,
        discardPile: [],
        activeTrick: view.activeTrick,
        activeSuit: view.activeSuit,
        activeColor: view.activeColor,
        pendingDrawPenalty: view.pendingDrawPenalty,
        hasDrawnThisTurn: view.hasDrawnThisTurn,
        roundFinishedOrder: [],
        previousRoundFinishedOrder: [],
        pendingExchanges: [],
        rngState: "0".repeat(64)
      };
      const intent = chooseBotIntent(syntheticState, host.playerId, {
        difficulty: "standard"
      });
      if (!intent) return;
      if (intent.type === "play_cards") {
        sHost.emit("match:intent", {
          intent: { type: "play_cards", cardIds: intent.cardIds }
        }, () => {});
      } else if (intent.type === "pass") {
        sHost.emit("match:intent", { intent: { type: "pass" } }, () => {});
      }
    };
    sHost.once("match:ended", () => {
      finished = true;
    });
    sHost.on("match:started", ({ state }) => handleState(state));
    sHost.on("match:state", ({ state }) => handleState(state));

    const start1 = await emitAck<{ ok: true; matchId: string }>(
      sHost,
      "lobby:start_match",
      { seed: 7 }
    );
    expect(start1.ok).toBe(true);

    const ended = await endedPromise;
    expect(ended.matchResult.presetId).toBe("murlan");
    expect(ended.matchResult.teamPlacements).toHaveLength(2);

    // Trigger lobby:rematch and verify teams & preset stay intact
    const rematchRes = await emitAck<{ ok: true; matchId: string }>(
      sHost,
      "lobby:rematch"
    );
    expect(rematchRes.ok).toBe(true);
    expect(rematchRes.matchId).not.toBe(start1.matchId);

    const rematchState = await emitAck<{
      ok: true;
      state: {
        presetId: string;
        teams: unknown[];
        players: Array<{ playerId: string; teamId: string | null }>;
      };
    }>(sHost, "match:request_state");
    expect(rematchState.ok).toBe(true);
    expect(rematchState.state.presetId).toBe("murlan");
    expect(rematchState.state.teams).toHaveLength(2);
    for (const p of rematchState.state.players) {
      expect(p.teamId).toBe(expectedTeams.get(p.playerId));
    }
  }, 15_000);
});
