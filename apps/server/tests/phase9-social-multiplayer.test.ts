import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Phase 9 — Live Spectators, Turn Shot-Clock & AFK Auto-Action, Chat & Reactions", () => {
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

  it("supports live spectator discovery, strict card isolation, leave without abort, and take_seat after match", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 500
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "Host" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "Guest" }, sockets);
    const watcher = await connectGuestClient(url, { displayName: "Watcher" }, sockets);

    // Public room with 0 bots defaults to 30s turn timer
    const created = await emitAck(host.socket, "lobby:create", {
      name: "Live Murlan Table",
      presetId: "murlan",
      visibility: "public",
      houseRuleOverrides: { matchEndMode: "fixed_rounds", rounds: 1 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.turnTimerSeconds).toBe(30);

    // Turn off timer for clean manual test
    const disableTimer = await emitAck(host.socket, "lobby:set_turn_timer", {
      turnTimerSeconds: 0
    });
    expect(disableTimer.ok).toBe(true);
    if (!disableTimer.ok) return;
    expect(disableTimer.room.turnTimerSeconds).toBe(0);

    await emitAck(guest.socket, "lobby:join", { roomId: created.room.roomId });
    await emitAck(guest.socket, "lobby:set_ready", { isReady: true });

    const matchStartPromise = waitForEvent(host.socket, "match:started");
    const startedAck = await emitAck(host.socket, "lobby:start_match", {
      seed: "phase9-spec-seed"
    });
    expect(startedAck.ok).toBe(true);
    const startedEvent = await matchStartPromise;

    // Live public match appears in GET /api/lobbies
    const lobbiesRes1 = await fetch(`${url}/api/lobbies`);
    const lobbies1 = (await lobbiesRes1.json()) as {
      lobbies: Array<{
        roomId: string;
        status: string;
        spectatorCount: number;
      }>;
    };
    const liveSummary = lobbies1.lobbies.find(
      (l) => l.roomId === created.room.roomId
    );
    expect(liveSummary?.status).toBe("in_match");
    expect(liveSummary?.spectatorCount).toBe(0);

    // Late watcher joins and gets filtered state with ZERO hidden cards
    const joinWatch = await emitAck(watcher.socket, "lobby:join", {
      roomId: created.room.roomId,
      asSpectator: true
    });
    expect(joinWatch.ok).toBe(true);
    if (!joinWatch.ok || joinWatch.pendingApproval) return;
    expect(joinWatch.room.spectators).toHaveLength(1);
    expect(joinWatch.room.spectators[0]?.playerId).toBe(
      watcher.ready.session.playerId
    );
    expect(joinWatch.matchState).toBeTruthy();
    expect(joinWatch.matchState?.viewerHand).toEqual([]);
    expect(joinWatch.matchState?.players).toHaveLength(2);
    for (const player of joinWatch.matchState?.players ?? []) {
      expect("hand" in player).toBe(false);
    }

    // Spectator count updated in /api/lobbies
    const lobbiesRes2 = await fetch(`${url}/api/lobbies`);
    const lobbies2 = (await lobbiesRes2.json()) as {
      lobbies: Array<{ roomId: string; spectatorCount: number }>;
    };
    expect(
      lobbies2.lobbies.find((l) => l.roomId === created.room.roomId)
        ?.spectatorCount
    ).toBe(1);

    // Spectator cannot submit game intents
    const blockedIntent = await emitAck(watcher.socket, "match:intent", {
      intent: { type: "pass" }
    });
    expect(blockedIntent.ok).toBe(false);
    if (!blockedIntent.ok) {
      expect(blockedIntent.error.code).toBe("NOT_SEATED_PLAYER");
    }

    // Spectator leaving does NOT abort the active match
    const hostAborted = { called: false };
    host.socket.once("match:aborted", () => {
      hostAborted.called = true;
    });
    const leaveRes = await emitAck(watcher.socket, "lobby:leave");
    expect(leaveRes.ok).toBe(true);

    // Give a brief tick and verify match is still active
    await new Promise((r) => setTimeout(r, 40));
    expect(hostAborted.called).toBe(false);
    expect(server.roomManager.getRoomSnapshot(created.room.roomId)?.status).toBe(
      "in_match"
    );

    // Check spectator joining an in-match room WITHOUT asSpectator auto-spectates
    const autoWatch = await emitAck(watcher.socket, "lobby:join", {
      roomId: created.room.roomId
    });
    expect(autoWatch.ok).toBe(true);
    if (!autoWatch.ok || autoWatch.pendingApproval) return;
    expect(autoWatch.room.spectators).toHaveLength(1);
    expect(autoWatch.matchState?.matchId).toBe(startedEvent.matchId);

    // Cannot take seat mid-match
    const midTakeSeat = await emitAck(watcher.socket, "lobby:take_seat");
    expect(midTakeSeat.ok).toBe(false);
    if (!midTakeSeat.ok) {
      expect(midTakeSeat.error.code).toBe("MATCH_IN_PROGRESS");
    }

    // Guest leaves -> Seamless Bot Takeover keeps match alive for Host & Watcher
    const takeoverPromise = waitForEvent(watcher.socket, "match:seat_bot_takeover");
    await emitAck(guest.socket, "lobby:leave");
    const takeover = await takeoverPromise;
    expect(takeover.playerId).toBe(guest.ready.session.playerId);
    expect(
      server.roomManager.getRoomSnapshot(created.room.roomId)?.status
    ).toBe("in_match");

    // In a fresh lobby room, a spectator can call lobby:take_seat cleanly
    await emitAck(watcher.socket, "lobby:leave");
    const secondRoom = await emitAck(guest.socket, "lobby:create", {
      name: "Open Lobby Seat",
      presetId: "murlan",
      visibility: "public"
    });
    expect(secondRoom.ok).toBe(true);
    if (!secondRoom.ok) return;
    await emitAck(watcher.socket, "lobby:join", {
      roomId: secondRoom.room.roomId,
      asSpectator: true
    });
    const takeSeatRes = await emitAck(watcher.socket, "lobby:take_seat");
    expect(takeSeatRes.ok).toBe(true);
    if (!takeSeatRes.ok) return;
    expect(takeSeatRes.room.spectators).toHaveLength(0);
    expect(
      takeSeatRes.room.players.some(
        (p) => p.playerId === watcher.ready.session.playerId
      )
    ).toBe(true);
  });

  it("triggers AFK auto-action when turn shot-clock expires in Murlan and Texas Hold'em, and enforces HOST_ONLY on timer updates", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 5000,
      turnTimerScaleMs: 8 // 20s -> ~160ms
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "Alice" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "Bob" }, sockets);

    // 1. Murlan shot-clock
    const created = await emitAck(host.socket, "lobby:create", {
      name: "Blitz Murlan",
      presetId: "murlan",
      visibility: "public",
      turnTimerSeconds: 20,
      houseRuleOverrides: { matchEndMode: "fixed_rounds", rounds: 1 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await emitAck(guest.socket, "lobby:join", { roomId: created.room.roomId });

    // Non-host rejected on lobby:set_turn_timer
    const nonHostTimer = await emitAck(guest.socket, "lobby:set_turn_timer", {
      turnTimerSeconds: 45
    });
    expect(nonHostTimer.ok).toBe(false);
    if (!nonHostTimer.ok) {
      expect(nonHostTimer.error.code).toBe("HOST_ONLY");
    }

    await emitAck(guest.socket, "lobby:set_ready", { isReady: true });

    const startedP = waitForEvent(host.socket, "match:started");
    const timerPromise = waitForEvent(
      host.socket,
      "match:turn_timer",
      (evt) => evt.deadline?.durationSeconds === 20,
      4000
    );
    const afkPromise = waitForEvent(
      host.socket,
      "match:afk_auto_action",
      undefined,
      4000
    );
    const startRes = await emitAck(host.socket, "lobby:start_match", {
      seed: "murlan-afk-seed"
    });
    expect(startRes.ok).toBe(true);

    const startedEvt = await startedP;
    if (startedEvt.state.phase === "deck_cut") {
      const cutter =
        startedEvt.state.deckCut?.cutterPlayerId === host.ready.session.playerId
          ? host
          : guest;
      const arrangeP = waitForEvent(
        host.socket,
        "match:state",
        (e) => e.state.phase === "hand_arrange" || e.state.phase === "playing"
      );
      await emitAck(cutter.socket, "match:intent", {
        intent: { type: "cut_deck", cutIndex: 20 }
      });
      const next = await arrangeP;
      if (next.state.phase === "hand_arrange") {
        await emitAck(host.socket, "match:intent", {
          intent: { type: "ready_hand" }
        });
        await emitAck(guest.socket, "match:intent", {
          intent: { type: "ready_hand" }
        });
      }
    }

    const timerEvent = await timerPromise;
    expect(timerEvent.deadline?.durationSeconds).toBe(20);

    const afkEvent = await afkPromise;
    expect(afkEvent.matchId).toBe(timerEvent.matchId);
    expect(afkEvent.actionSummary.length).toBeGreaterThan(0);

    // Leave to clean up and start Hold'em test
    await emitAck(host.socket, "lobby:leave");
    await emitAck(guest.socket, "lobby:leave");

    // 2. Texas Hold'em shot-clock (facing BB -> auto-folds on pre-flop)
    const pkCreated = await emitAck(host.socket, "lobby:create", {
      name: "Blitz Holdem",
      presetId: "texas_holdem",
      visibility: "public",
      turnTimerSeconds: 20
    });
    expect(pkCreated.ok).toBe(true);
    if (!pkCreated.ok) return;

    await emitAck(guest.socket, "lobby:join", { roomId: pkCreated.room.roomId });
    await emitAck(guest.socket, "lobby:set_ready", { isReady: true });

    const pkAfkPromise = waitForEvent(
      host.socket,
      "match:afk_auto_action",
      undefined,
      4000
    );
    const pkStart = await emitAck(host.socket, "lobby:start_match", {
      seed: "holdem-afk-seed"
    });
    expect(pkStart.ok).toBe(true);

    const pkAfk = await pkAfkPromise;
    expect(pkAfk.actionSummary).toBe("auto-folded");
  });

  it("replays room chat history (capped at 50) and enforces chat & reaction rate limits", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "ChatHost" }, sockets);
    const guest = await connectGuestClient(url, { displayName: "ChatGuest" }, sockets);

    const created = await emitAck(host.socket, "lobby:create", {
      name: "Chat Lounge",
      presetId: "murlan",
      visibility: "private"
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.turnTimerSeconds).toBe(0);

    // Send 5 chat messages -> all allowed; 6th within 5s -> RATE_LIMITED
    for (let i = 1; i <= 5; i++) {
      const msgRes = await emitAck(host.socket, "room:chat_send", {
        text: `Message ${i}`
      });
      expect(msgRes.ok).toBe(true);
    }
    const rateLimitedChat = await emitAck(host.socket, "room:chat_send", {
      text: "Message 6 too fast"
    });
    expect(rateLimitedChat.ok).toBe(false);
    if (!rateLimitedChat.ok) {
      expect(rateLimitedChat.error.code).toBe("RATE_LIMITED");
    }

    // Late joiner receives recent chat history in lobby:join ack
    const joinRes = await emitAck(guest.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    expect(joinRes.ok).toBe(true);
    if (!joinRes.ok || joinRes.pendingApproval) return;
    expect(joinRes.chatMessages).toHaveLength(5);
    expect(joinRes.chatMessages?.[0]?.text).toBe("Message 1");
    expect(joinRes.chatMessages?.[4]?.text).toBe("Message 5");

    // Quick reaction broadcasts and enforces 1.2s cooldown
    const rxEventPromise = waitForEvent(guest.socket, "room:reaction");
    const rx1 = await emitAck(host.socket, "room:reaction_send", {
      reactionId: "fire"
    });
    expect(rx1.ok).toBe(true);
    const rxEvent = await rxEventPromise;
    expect(rxEvent.reaction.reactionId).toBe("fire");
    expect(rxEvent.reaction.senderDisplayName).toBe("ChatHost");

    const rx2 = await emitAck(host.socket, "room:reaction_send", {
      reactionId: "gg"
    });
    expect(rx2.ok).toBe(false);
    if (!rx2.ok) {
      expect(rx2.error.code).toBe("RATE_LIMITED");
    }

    // Spectator joining also gets tagged isSpectator: true on chat messages
    const spec = await connectGuestClient(url, { displayName: "SpecChat" }, sockets);
    const specJoin = await emitAck(spec.socket, "lobby:join", {
      roomId: created.room.roomId,
      inviteCode: created.room.inviteCode,
      asSpectator: true
    });
    expect(specJoin.ok).toBe(true);
    const specMsgEvent = waitForEvent(host.socket, "room:chat_message");
    const specMsgAck = await emitAck(spec.socket, "room:chat_send", {
      text: "Hello from the gallery!"
    });
    expect(specMsgAck.ok).toBe(true);
    const received = await specMsgEvent;
    expect(received.message.isSpectator).toBe(true);
  });
});
