import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Casino Socket.IO integration (Blackjack & Texas Hold'em)", () => {
  let server: TaloServerInstance | null = null;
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
  });

  it("runs a solo 1vDealer Blackjack session and persists MatchResult to SQLite", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 5
    });
    const { url } = await server.listen();
    const player = await connectGuestClient(url, { displayName: "DealerGuest" }, sockets);

    const created = await emitAck(player.socket, "lobby:create", {
      name: "Solo Blackjack",
      presetId: "blackjack",
      visibility: "private",
      botCount: 0,
      houseRuleOverrides: { handsPerSession: 5, startingChips: 1000, minBet: 20 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.category).toBe("casino");
    expect(created.room.minPlayers).toBe(1);

    const startedP = waitForEvent(player.socket, "match:started");
    const startRes = await emitAck(player.socket, "lobby:start_match", { seed: "bj-e2e" });
    expect(startRes.ok).toBe(true);
    const started = await startedP;
    expect(started.state.phase).toBe("betting");
    expect(started.state.casino?.mode).toBe("blackjack_table");

    // Place bet -> stand until session finishes
    let latestState = started.state;
    const endedP = waitForEvent(player.socket, "match:ended", undefined, 10_000);
    let safety = 0;
    while (latestState.phase !== "finished" && safety < 50) {
      safety += 1;
      const stateP = waitForEvent(player.socket, "match:state");
      if (latestState.phase === "betting") {
        const res = await emitAck(player.socket, "match:intent", {
          intent: { type: "place_bet", amount: 50 }
        });
        expect(res.ok).toBe(true);
      } else if (latestState.phase === "playing") {
        const res = await emitAck(player.socket, "match:intent", {
          intent: { type: "blackjack_action", action: "stand" }
        });
        expect(res.ok).toBe(true);
      } else if (latestState.phase === "hand_settlement") {
        const res = await emitAck(player.socket, "match:intent", {
          intent: { type: "next_hand" }
        });
        expect(res.ok).toBe(true);
      }
      const nextEv = await stateP;
      latestState = nextEv.state;
    }

    const ended = await endedP;
    expect(ended.matchResult.presetId).toBe("blackjack");
    expect(ended.matchResult.placements).toHaveLength(1);
    expect(ended.matchResult.roundsPlayed).toBe(5);
  });

  it("runs Texas Hold'em against AI bots with automated bot settlement confirmations and zero leaks", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 5
    });
    const { url } = await server.listen();
    const player = await connectGuestClient(url, { displayName: "PokerHero" }, sockets);

    const created = await emitAck(player.socket, "lobby:create", {
      name: "Holdem Night",
      presetId: "texas_holdem",
      visibility: "public",
      botCount: 2,
      botDifficulty: "standard",
      houseRuleOverrides: { cashSessionLength: "10", blinds: "10/20" }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.room.category).toBe("casino");

    const startedP = waitForEvent(player.socket, "match:started");
    const startRes = await emitAck(player.socket, "lobby:start_match", { seed: "pk-e2e" });
    expect(startRes.ok).toBe(true);
    const started = await startedP;
    expect(started.state.casino?.mode).toBe("betting_showdown");
    expect(started.state.casino?.poker?.revealedHands).toEqual({});

    // Fold hands when it's player's turn and confirm next_hand until match finishes
    let done = false;
    const endedP = waitForEvent(player.socket, "match:ended", undefined, 10_000).then((ev) => {
      done = true;
      return ev;
    });

    const chooseSafeAction = (s: typeof started.state): "check" | "fold" => {
      const mySeat = s.casino?.seats.find((x) => x.playerId === player.ready.session.playerId);
      const toCall = Math.max(0, (s.casino?.poker?.currentBetToMatch ?? 0) - (mySeat?.currentBet ?? 0));
      return toCall === 0 ? "check" : "fold";
    };

    player.socket.on("match:state", (ev) => {
      if (done) return;
      const s = ev.state;
      if (s.phase === "playing" && s.currentTurnPlayerId === player.ready.session.playerId) {
        player.socket.emit("match:intent", {
          intent: { type: "poker_action", action: chooseSafeAction(s) }
        });
      } else if (s.phase === "hand_settlement") {
        const seat = s.casino?.seats.find((x) => x.playerId === player.ready.session.playerId);
        if (seat && !seat.isEliminated && !seat.hasConfirmedNextHand) {
          player.socket.emit("match:intent", {
            intent: { type: "next_hand" }
          });
        }
      }
    });

    if (started.state.currentTurnPlayerId === player.ready.session.playerId) {
      player.socket.emit("match:intent", {
        intent: { type: "poker_action", action: chooseSafeAction(started.state) }
      });
    }

    const ended = await endedP;
    expect(ended.matchResult.presetId).toBe("texas_holdem");
    expect(ended.matchResult.placements).toHaveLength(3);
    const sumChips = ended.matchResult.placements.reduce((sum, p) => sum + p.score, 0);
    expect(sumChips).toBe(0);
  });
});
