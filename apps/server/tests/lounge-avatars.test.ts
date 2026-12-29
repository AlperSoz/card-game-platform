import type {
  AckResult,
  AvatarConfig,
  ClientToServerEvents,
  LobbyStateEvent,
  RoomSnapshot,
  ServerToClientEvents,
  SessionReadyEvent
} from "@talo/protocol";
import { io as createClient, type Socket } from "socket.io-client";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";

type TestSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function waitForEvent<T>(
  socket: TestSocket,
  event: keyof ServerToClientEvents,
  predicate?: (data: T) => boolean,
  timeoutMs = 5000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler as never);
      reject(new Error(`Timed out waiting for event '${String(event)}'`));
    }, timeoutMs);

    const handler = (data: T) => {
      if (predicate && !predicate(data)) return;
      clearTimeout(timer);
      socket.off(event, handler as never);
      resolve(data);
    };
    socket.on(event, handler as never);
  });
}

function connectClient(url: string): Promise<TestSocket> {
  return new Promise((resolve, reject) => {
    const socket: TestSocket = createClient(url, {
      transports: ["websocket"],
      reconnection: false
    });
    socket.once("connect", () => resolve(socket));
    socket.once("connect_error", reject);
  });
}

describe("2.5D Lounge — Synced Avatar Cosmetics & Bot Wardrobes", () => {
  let server: TaloServerInstance | null = null;
  const sockets: TestSocket[] = [];

  afterEach(async () => {
    for (const s of sockets.splice(0)) {
      s.disconnect();
    }
    if (server) {
      await server.close();
      server = null;
    }
  });

  it("enforces avatar unlock rules and broadcasts live avatar updates to room peers", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      enableRateLimit: false,
      disconnectGraceMs: 50,
      lobbyDisconnectGraceMs: 50
    });
    const { url } = await server.listen();

    const s1 = await connectClient(url);
    const s2 = await connectClient(url);
    sockets.push(s1, s2);

    const id1 = await new Promise<AckResult<SessionReadyEvent>>((resolve) => {
      s1.emit(
        "session:identify",
        {
          displayName: "HostAlper",
          avatar: {
            base: "base-golden-olive",
            outfit: "outfit-ivory-vest",
            hair: "hair-wavy-bob",
            eyewear: "eyewear-gold-rounds",
            jewelry: "jewelry-pearl-studs"
          }
        },
        resolve
      );
    });
    expect(id1.ok).toBe(true);
    if (!id1.ok) return;

    const id2 = await new Promise<AckResult<SessionReadyEvent>>((resolve) => {
      s2.emit("session:identify", { displayName: "PeerBesa" }, resolve);
    });
    expect(id2.ok).toBe(true);
    if (!id2.ok) return;

    // Guest creates room with 2 AI bots
    const created = await new Promise<AckResult<{ room: RoomSnapshot }>>(
      (resolve) => {
        s1.emit(
          "lobby:create",
          {
            name: "Lounge Test",
            presetId: "murlan",
            visibility: "public",
            botCount: 2
          },
          resolve
        );
      }
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const hostInRoom = created.room.players.find(
      (p) => p.playerId === id1.session.playerId
    );
    expect(hostInRoom?.avatar.outfit).toBe("outfit-ivory-vest");
    expect(hostInRoom?.avatar.eyewear).toBe("eyewear-gold-rounds");

    // Bots have distinct curated wardrobes showcasing Noir Lounge Animals
    const bots = created.room.players.filter((p) => p.isBot);
    expect(bots.length).toBe(2);
    expect(bots[0]!.avatar.base).toBe("base-noir-fox");
    expect(bots[1]!.avatar.base).toBe("base-noir-hound");
    expect(bots[0]!.avatar.outfit).not.toBe(bots[1]!.avatar.outfit);
    expect(bots[0]!.avatar.hair).not.toBe(bots[1]!.avatar.hair);

    // Peer joins
    const joined = await new Promise<AckResult<{ room: RoomSnapshot }>>(
      (resolve) => {
        s2.emit("lobby:join", { roomId: created.room.roomId }, (res) =>
          resolve(res as AckResult<{ room: RoomSnapshot }>)
        );
      }
    );
    expect(joined.ok).toBe(true);

    // Locked account-only avatar outfit rejected for guest
    const lockedRes = await new Promise<AckResult<{ avatar: AvatarConfig }>>(
      (resolve) => {
        s1.emit(
          "profile:update_avatar",
          { avatar: { outfit: "outfit-emerald-jacket" } },
          resolve
        );
      }
    );
    expect(lockedRes.ok).toBe(false);
    if (!lockedRes.ok) {
      expect(lockedRes.error.code).toBe("COSMETIC_LOCKED");
    }

    // Valid starter avatar change updates live for peer via lobby:state
    const peerUpdatePromise = waitForEvent<LobbyStateEvent>(
      s2,
      "lobby:state",
      (evt) =>
        evt.room.players.find((p) => p.playerId === id1.session.playerId)
          ?.avatar.outfit === "outfit-noir-turtleneck"
    );

    const okRes = await new Promise<AckResult<{ avatar: AvatarConfig }>>(
      (resolve) => {
        s1.emit(
          "profile:update_avatar",
          {
            avatar: {
              outfit: "outfit-noir-turtleneck",
              eyewear: "eyewear-tortoise-browline"
            }
          },
          resolve
        );
      }
    );
    expect(okRes.ok).toBe(true);
    const peerSaw = await peerUpdatePromise;
    const hostFromPeer = peerSaw.room.players.find(
      (p) => p.playerId === id1.session.playerId
    );
    expect(hostFromPeer?.avatar.outfit).toBe("outfit-noir-turtleneck");
    expect(hostFromPeer?.avatar.eyewear).toBe("eyewear-tortoise-browline");

    // REST PATCH /api/profile/me also triggers live room broadcast
    const peerRestPromise = waitForEvent<LobbyStateEvent>(
      s2,
      "lobby:state",
      (evt) =>
        evt.room.players.find((p) => p.playerId === id1.session.playerId)
          ?.avatar.jewelry === "jewelry-gold-lapel"
    );
    const patchRes = await fetch(`${url}/api/profile/me`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${id1.session.token}`,
        connection: "close"
      },
      body: JSON.stringify({
        equippedCosmetics: {
          avatar: { jewelry: "jewelry-gold-lapel" }
        }
      })
    });
    expect(patchRes.status).toBe(200);
    await peerRestPromise;
    s1.disconnect();
    s2.disconnect();
  });

  it("pre-unlocks every cosmetic item for admin accounts", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      enableRateLimit: false,
      adminUsernames: ["adminalper"]
    });
    const { url } = await server.listen();

    const regRes = await fetch(`${url}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json", connection: "close" },
      body: JSON.stringify({
        username: "adminalper",
        password: "StrongPassword123!",
        displayName: "AdminAlper"
      })
    });
    expect(regRes.status).toBe(201);
    const regJson = (await regRes.json()) as {
      session: { token: string };
      profile: { role: string };
    };
    expect(regJson.profile.role).toBe("admin");

    const catalogRes = await fetch(`${url}/api/profile/me`, {
      headers: {
        authorization: `Bearer ${regJson.session.token}`,
        connection: "close"
      }
    });
    expect(catalogRes.status).toBe(200);
    const catalogJson = (await catalogRes.json()) as {
      catalog: Array<{ id: string; isUnlocked: boolean }>;
    };
    expect(catalogJson.catalog.length).toBeGreaterThan(20);
    expect(catalogJson.catalog.every((item) => item.isUnlocked)).toBe(true);

    // Admin can immediately equip milestone-locked items
    const equipRes = await fetch(`${url}/api/profile/me`, {
      method: "PATCH",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${regJson.session.token}`,
        connection: "close"
      },
      body: JSON.stringify({
        equippedCosmetics: {
          feltId: "royal-velvet-burgundy",
          avatar: {
            base: "base-noir-panther",
            outfit: "outfit-crimson-tux",
            eyewear: "eyewear-amber-aviators"
          }
        }
      })
    });
    expect(equipRes.status).toBe(200);
  });

  it("broadcasts room:peek_state to seated peers and rejects spectators", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      enableRateLimit: false
    });
    const { url } = await server.listen();

    const s1 = await connectClient(url);
    const s2 = await connectClient(url);
    const s3 = await connectClient(url);
    sockets.push(s1, s2, s3);

    const id1 = await new Promise<AckResult<SessionReadyEvent>>((r) =>
      s1.emit("session:identify", { displayName: "PeekHost" }, r)
    );
    const id2 = await new Promise<AckResult<SessionReadyEvent>>((r) =>
      s2.emit("session:identify", { displayName: "PeekPeer" }, r)
    );
    const id3 = await new Promise<AckResult<SessionReadyEvent>>((r) =>
      s3.emit("session:identify", { displayName: "PeekSpec" }, r)
    );
    expect(id1.ok && id2.ok && id3.ok).toBe(true);
    if (!id1.ok || !id2.ok || !id3.ok) return;

    const created = await new Promise<AckResult<{ room: RoomSnapshot }>>((r) =>
      s1.emit(
        "lobby:create",
        { name: "Peek Room", presetId: "texas_holdem", visibility: "public" },
        r
      )
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await new Promise<AckResult<{ room: RoomSnapshot }>>((r) =>
      s2.emit("lobby:join", { roomId: created.room.roomId }, (res) =>
        r(res as AckResult<{ room: RoomSnapshot }>)
      )
    );
    await new Promise<AckResult<{ room: RoomSnapshot }>>((r) =>
      s1.emit("lobby:set_ready", { isReady: true }, r)
    );
    await new Promise<AckResult<{ room: RoomSnapshot }>>((r) =>
      s2.emit("lobby:set_ready", { isReady: true }, r)
    );
    const started = await new Promise<AckResult<{ matchId: string }>>((r) =>
      s1.emit("lobby:start_match", {}, r)
    );
    expect(started.ok).toBe(true);

    // Spectator joins active match
    await new Promise<AckResult<{ room: RoomSnapshot }>>((r) =>
      s3.emit(
        "lobby:join",
        { roomId: created.room.roomId, asSpectator: true },
        (res) => r(res as AckResult<{ room: RoomSnapshot }>)
      )
    );

    const peerSawPeek = waitForEvent<{
      roomId: string;
      playerId: string;
      isPeeking: boolean;
    }>(s2, "room:peek_state", (evt) => evt.isPeeking === true);

    const ackHost = await new Promise<AckResult>((r) =>
      s1.emit("room:peek_send", { isPeeking: true }, r)
    );
    expect(ackHost.ok).toBe(true);
    const peekEvt = await peerSawPeek;
    expect(peekEvt.playerId).toBe(id1.session.playerId);

    const specAck = await new Promise<AckResult>((r) =>
      s3.emit("room:peek_send", { isPeeking: true }, r)
    );
    expect(specAck.ok).toBe(false);
    if (!specAck.ok) {
      expect(specAck.error.code).toBe("NOT_SEATED_PLAYER");
    }

    // Dedupe: sending identical isPeeking=true acks ok without spamming a second broadcast
    const receivedPeeks: Array<{ playerId: string; isPeeking: boolean }> = [];
    const onPeek = (evt: { playerId: string; isPeeking: boolean }) => {
      receivedPeeks.push(evt);
    };
    s2.on("room:peek_state", onPeek);
    const dupAck = await new Promise<AckResult>((r) =>
      s1.emit("room:peek_send", { isPeeking: true }, r)
    );
    expect(dupAck.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 40));
    expect(receivedPeeks.length).toBe(0);

    // Rapid un-peek (isPeeking: false) immediately inside 180ms MUST succeed (never stuck peeking!)
    const fastLower = await new Promise<AckResult>((r) =>
      s1.emit("room:peek_send", { isPeeking: false }, r)
    );
    expect(fastLower.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 40));
    expect(receivedPeeks).toEqual([
      {
        roomId: created.room.roomId,
        playerId: id1.session.playerId,
        isPeeking: false
      }
    ]);

    // Rapid re-peek (isPeeking: true) inside 180ms IS rate-limited
    const fastRePeek = await new Promise<AckResult>((r) =>
      s1.emit("room:peek_send", { isPeeking: true }, r)
    );
    expect(fastRePeek.ok).toBe(false);
    if (!fastRePeek.ok) {
      expect(fastRePeek.error.code).toBe("RATE_LIMITED");
    }

    // Wait past rate limit, re-peek & lower both work cleanly
    await new Promise((r) => setTimeout(r, 210));
    const rePeekOk = await new Promise<AckResult>((r) =>
      s1.emit("room:peek_send", { isPeeking: true }, r)
    );
    expect(rePeekOk.ok).toBe(true);
    const lowerAck = await new Promise<AckResult>((r) =>
      s1.emit("room:peek_send", { isPeeking: false }, r)
    );
    expect(lowerAck.ok).toBe(true);
    await new Promise((r) => setTimeout(r, 40));
    expect(receivedPeeks.at(-1)).toEqual({
      roomId: created.room.roomId,
      playerId: id1.session.playerId,
      isPeeking: false
    });

    // Conditional leave cleanup: leaving when NOT peeking must NOT emit room:peek_state
    receivedPeeks.length = 0;
    await new Promise<AckResult>((r) => s1.emit("lobby:leave", r));
    await new Promise((r) => setTimeout(r, 40));
    expect(receivedPeeks.length).toBe(0);
    s2.off("room:peek_state", onPeek);
  });
});
