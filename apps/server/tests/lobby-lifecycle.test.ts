import { COLOR_RUSH_PRESET } from "@talo/engine";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Lobby lifecycle, invite codes, host controls & dynamic house rules", () => {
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

  it("supports public lobby discovery, private invite-code joining, house-rule editing, kicking, and host transfer", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "Alper" }, sockets);
    const guest1 = await connectGuestClient(url, { displayName: "Besa" }, sockets);
    const guest2 = await connectGuestClient(url, { displayName: "Dritan" }, sockets);

    // 1. Host creates a private lobby
    const createPrivate = await emitAck(host.socket, "lobby:create", {
      name: "Secret Table",
      presetId: "murlan",
      visibility: "private"
    });
    expect(createPrivate.ok).toBe(true);
    if (!createPrivate.ok) return;

    // Private room must NOT appear in /api/lobbies
    const lobbiesRes1 = await fetch(`${url}/api/lobbies`);
    const lobbies1 = (await lobbiesRes1.json()) as { lobbies: unknown[] };
    expect(lobbies1.lobbies).toHaveLength(0);

    // Invalid invite code fails
    const badJoin = await emitAck(guest1.socket, "lobby:join", {
      inviteCode: "ZZZZZZ"
    });
    expect(badJoin.ok).toBe(false);

    // Valid invite code succeeds (case-insensitive)
    const joinByCode = await emitAck(guest1.socket, "lobby:join", {
      inviteCode: createPrivate.room.inviteCode.toLowerCase()
    });
    expect(joinByCode.ok).toBe(true);
    if (!joinByCode.ok || joinByCode.pendingApproval) return;
    expect(joinByCode.room.players).toHaveLength(2);

    // Guest1 toggles ready
    const readyRes = await emitAck(guest1.socket, "lobby:set_ready", {
      isReady: true
    });
    expect(readyRes.ok).toBe(true);
    if (!readyRes.ok) return;
    expect(readyRes.room.players[1]?.isReady).toBe(true);

    // Non-host cannot edit house rules, kick, or start
    const nonHostRules = await emitAck(
      guest1.socket,
      "lobby:update_house_rules",
      { overrides: { rounds: 1 } }
    );
    expect(nonHostRules.ok).toBe(false);
    if (!nonHostRules.ok) {
      expect(nonHostRules.error.code).toBe("HOST_ONLY");
    }

    const nonHostStart = await emitAck(guest1.socket, "lobby:start_match", {});
    expect(nonHostStart.ok).toBe(false);

    // Host updates house rules dynamically -> resets non-host isReady to false
    const updatedRules = await emitAck(
      host.socket,
      "lobby:update_house_rules",
      {
        overrides: {
          rounds: 1,
          bombsEnabled: false,
          minStraightLength: 3
        }
      }
    );
    expect(updatedRules.ok).toBe(true);
    if (!updatedRules.ok) return;
    expect(updatedRules.room.houseRulesApplied).toMatchObject({
      rounds: 1,
      bombsEnabled: false,
      minStraightLength: 3
    });
    expect(updatedRules.room.players[1]?.isReady).toBe(false);

    // Invalid house rule value rejected
    const badRules = await emitAck(host.socket, "lobby:update_house_rules", {
      overrides: { rounds: 99 }
    });
    expect(badRules.ok).toBe(false);

    // Host cannot start while guest1 is unready
    const unreadyStart = await emitAck(host.socket, "lobby:start_match", {});
    expect(unreadyStart.ok).toBe(false);
    if (!unreadyStart.ok) {
      expect(unreadyStart.error.code).toBe("PLAYERS_NOT_READY");
    }

    // Guest2 joins, then host kicks Guest2
    await emitAck(guest2.socket, "lobby:join", {
      inviteCode: createPrivate.room.inviteCode
    });
    const kickedPromise = waitForEvent(guest2.socket, "lobby:kicked");
    const kickRes = await emitAck(host.socket, "lobby:kick", {
      targetPlayerId: guest2.ready.session.playerId
    });
    expect(kickRes.ok).toBe(true);
    const kickedEvent = await kickedPromise;
    expect(kickedEvent.roomId).toBe(createPrivate.room.roomId);

    // Host leaves -> host automatically transfers to Guest1
    const roomUpdatePromise = waitForEvent(
      guest1.socket,
      "lobby:state",
      (evt) => evt.room.hostPlayerId === guest1.ready.session.playerId
    );
    const leaveRes = await emitAck(host.socket, "lobby:leave");
    expect(leaveRes.ok).toBe(true);
    const transferredState = await roomUpdatePromise;
    expect(transferredState.room.players).toHaveLength(1);
    expect(transferredState.room.players[0]?.isHost).toBe(true);

    // Host creates a public lobby and Guest2 discovers it via GET /api/lobbies
    const pubCreate = await emitAck(host.socket, "lobby:create", {
      name: "Open Murlan",
      presetId: "murlan",
      visibility: "public"
    });
    expect(pubCreate.ok).toBe(true);
    if (!pubCreate.ok) return;

    const lobbiesRes2 = await fetch(`${url}/api/lobbies`);
    const lobbies2 = (await lobbiesRes2.json()) as {
      lobbies: Array<{ roomId: string; name: string; visibility: string }>;
    };
    expect(lobbies2.lobbies).toHaveLength(1);
    expect(lobbies2.lobbies[0]?.roomId).toBe(pubCreate.room.roomId);

    const joinById = await emitAck(guest2.socket, "lobby:join", {
      roomId: pubCreate.room.roomId
    });
    expect(joinById.ok).toBe(true);
  });

  it("returns MATCH_START_FAILED cleanly when a custom preset has too few cards to deal", async () => {
    server = await createServer({ dbPath: ":memory:", port: 0 });
    const { url } = await server.listen();

    const undersizedPreset = {
      ...structuredClone(COLOR_RUSH_PRESET),
      meta: {
        ...COLOR_RUSH_PRESET.meta,
        id: "undersized_custom",
        name: "Undersized Custom"
      },
      deck: {
        decksCount: 1,
        cards: COLOR_RUSH_PRESET.deck.cards.slice(0, 2).map((card) => ({
          ...card,
          count: 2
        }))
      },
      deal: {
        mode: "fixed_count" as const,
        cardsPerPlayer: 10,
        flipInitialPlayCard: false
      }
    };

    const host = await connectGuestClient(url, { displayName: "Host" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "Guest" }, sockets);

    const createPresetRes = await fetch(`${url}/api/presets`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${host.ready.session.token}`
      },
      body: JSON.stringify({ definition: undersizedPreset })
    });
    expect(createPresetRes.status).toBe(201);

    const createRoom = await emitAck(host.socket, "lobby:create", {
      name: "Undersized Room",
      presetId: "undersized_custom",
      visibility: "public"
    });
    expect(createRoom.ok).toBe(true);
    if (!createRoom.ok) return;

    const joinRoom = await emitAck(guest.socket, "lobby:join", {
      roomId: createRoom.room.roomId
    });
    expect(joinRoom.ok).toBe(true);

    const ready = await emitAck(guest.socket, "lobby:set_ready", {
      isReady: true
    });
    expect(ready.ok).toBe(true);

    const startRes = await emitAck(host.socket, "lobby:start_match", {});
    expect(startRes.ok).toBe(false);
    if (!startRes.ok) {
      expect(startRes.error.code).toBe("MATCH_START_FAILED");
      expect(startRes.error.message).toContain("cannot deal");
    }
  });
});
