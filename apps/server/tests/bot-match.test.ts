import {
  chooseBotIntent,
  MURLAN_PRESET,
  type MatchState,
  type PlayerIntent
} from "@talo/engine";
import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("AI Bot seats, Socket.IO turn loop & room cleanup", () => {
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

  it("supports host add/remove bot controls, automated bot turns to match completion, and room cleanup", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 5
    });
    const { url } = await server.listen();

    const host = await connectGuestClient(url, { displayName: "SoloHost" }, sockets);
    const visitor = await connectGuestClient(url, { displayName: "Visitor" }, sockets);

    // 1. Host creates a private lobby with 0 bots, then adds 2 bots & removes 1
    const created = await emitAck(host.socket, "lobby:create", {
      name: "Bot Test Room",
      presetId: "murlan",
      visibility: "private",
      houseRuleOverrides: { matchEndMode: "fixed_rounds", rounds: 1 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const joinVisitor = await emitAck(visitor.socket, "lobby:join", {
      inviteCode: created.room.inviteCode
    });
    expect(joinVisitor.ok).toBe(true);

    // Non-host cannot add bots
    const nonHostAdd = await emitAck(visitor.socket, "lobby:add_bot", {
      difficulty: "casual"
    });
    expect(nonHostAdd.ok).toBe(false);
    if (!nonHostAdd.ok) {
      expect(nonHostAdd.error.code).toBe("HOST_ONLY");
    }

    // Host kicks visitor, adds 2 bots, removes 1 bot
    await emitAck(host.socket, "lobby:kick", {
      targetPlayerId: visitor.ready.session.playerId
    });

    const addBot1 = await emitAck(host.socket, "lobby:add_bot", {
      difficulty: "standard"
    });
    expect(addBot1.ok).toBe(true);
    if (!addBot1.ok) return;
    expect(addBot1.room.players).toHaveLength(2);
    expect(addBot1.room.players[1]?.isBot).toBe(true);
    expect(addBot1.room.players[1]?.isReady).toBe(true);

    const addBot2 = await emitAck(host.socket, "lobby:add_bot", {
      difficulty: "casual"
    });
    expect(addBot2.ok).toBe(true);
    if (!addBot2.ok) return;
    expect(addBot2.room.players).toHaveLength(3);

    const removed = await emitAck(host.socket, "lobby:remove_bot", {
      botPlayerId: addBot2.room.players[2]!.playerId
    });
    expect(removed.ok).toBe(true);
    if (!removed.ok) return;
    expect(removed.room.players).toHaveLength(2);

    // 2. Host starts a 1-human vs 1-bot Murlan match and plays to completion
    const matchEndedPromise = waitForEvent(host.socket, "match:ended", undefined, 10_000);
    const matchStartedPromise = waitForEvent(host.socket, "match:started");

    const startRes = await emitAck(host.socket, "lobby:start_match", {
      seed: "bot-e2e-seed"
    });
    expect(startRes.ok).toBe(true);
    if (!startRes.ok) return;

    const started = await matchStartedPromise;
    let latestView = started.state;

    // Helper shadow state so test client chooses valid moves quickly without hardcoding cards
    // Wait: we can derive legal moves purely from latestView using a shadow MatchState or simple single plays!
    // Even simpler: use engine's createMatch? No, latestView doesn't share rngState, so construct a minimal helper on latestView:
    const hostId = host.ready.session.playerId;
    const playTurnFromView = async (view: typeof latestView) => {
      if (
        view.phase === "deck_cut" &&
        view.deckCut?.cutterPlayerId === hostId
      ) {
        await emitAck(host.socket, "match:intent", {
          intent: {
            type: "cut_deck",
            cutIndex: Math.max(1, Math.floor((view.deckCut.deckSize ?? 54) / 2))
          }
        });
        return;
      }
      if (
        view.phase === "hand_arrange" &&
        !(view.handArrange?.readyPlayerIds.includes(hostId) ?? true)
      ) {
        await emitAck(host.socket, "match:intent", {
          intent: { type: "ready_hand" }
        });
        return;
      }
      if (
        view.phase === "round_summary" &&
        !(view.roundSummary?.readyPlayerIds.includes(hostId) ?? true)
      ) {
        await emitAck(host.socket, "match:intent", {
          intent: { type: "continue_round" }
        });
        return;
      }
      if (view.phase !== "playing" || view.currentTurnPlayerId !== hostId) return;
      // Construct a synthetic MatchState containing viewerHand to reuse chooseBotIntent legally on the client side
      const syntheticState: MatchState = {
        matchId: view.matchId,
        presetId: view.presetId,
        presetName: view.presetName,
        presetVersion: view.presetVersion,
        definition: {
          ...MURLAN_PRESET,
          roundRules: { ...MURLAN_PRESET.roundRules, totalRounds: 1 }
        },
        houseRulesApplied: view.houseRulesApplied,
        startedAt: view.startedAt,
        finishedAt: view.finishedAt,
        phase: view.phase,
        roundNumber: view.roundNumber,
        turnNumber: view.turnNumber,
        roundTurnNumber: view.roundTurnNumber,
        players: view.players.map((p) => ({
          playerId: p.playerId,
          displayName: p.displayName,
          seatIndex: p.seatIndex,
          hand: p.playerId === hostId ? view.viewerHand : [],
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
      const intent: PlayerIntent | null = chooseBotIntent(syntheticState, hostId);
      if (!intent) return;

      if (intent.type === "play_cards") {
        await emitAck(host.socket, "match:intent", {
          intent: { type: "play_cards", cardIds: intent.cardIds }
        });
      } else if (intent.type === "pass") {
        await emitAck(host.socket, "match:intent", { intent: { type: "pass" } });
      }
    };

    let finished = false;
    host.socket.on("match:state", (evt) => {
      latestView = evt.state;
      if (!finished) {
        void playTurnFromView(evt.state);
      }
    });

    void playTurnFromView(latestView);

    const ended = await matchEndedPromise;
    finished = true;
    expect(ended.matchResult.placements).toHaveLength(2);

    // 3. Post-match: bot stays ready automatically, and when last human leaves, room is deleted
    const postLobby = server.roomManager.getRoomSnapshot(created.room.roomId);
    expect(postLobby?.players.find((p) => p.isBot)?.isReady).toBe(true);

    const leaveRes = await emitAck(host.socket, "lobby:leave");
    expect(leaveRes.ok).toBe(true);
    expect(server.roomManager.getActiveRoomCount()).toBe(0);
  });
});
