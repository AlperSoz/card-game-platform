import { afterEach, describe, expect, it } from "vitest";
import { createServer, type TaloServerInstance } from "../src/server.js";
import {
  connectGuestClient,
  emitAck,
  waitForEvent,
  type TestSocket
} from "./helpers/test-client.js";

describe("Murlan server-paced deck cut, hand arrange, and trick hold", () => {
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

  it("starts in deck_cut, deals on cut_deck, enters hand_arrange, and accepts slamIntensity", async () => {
    server = await createServer({
      dbPath: ":memory:",
      port: 0,
      botTurnDelayMs: 50
    });
    const { url } = await server.listen();

    const p1 = await connectGuestClient(url, { displayName: "Cutter" }, sockets);
    const created = await emitAck(p1.socket, "lobby:create", {
      name: "Pacing Room",
      presetId: "murlan",
      visibility: "private",
      botCount: 1,
      houseRuleOverrides: { matchEndMode: "target_points", targetPoints: 21 }
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const startedP = waitForEvent(p1.socket, "match:started");
    const startAck = await emitAck(p1.socket, "lobby:start_match", {
      seed: "pacing-seed-1"
    });
    expect(startAck.ok).toBe(true);

    const started = await startedP;
    expect(started.state.phase).toBe("deck_cut");
    expect(started.state.viewerHand).toHaveLength(0);
    expect(started.state.deckCut?.deckSize).toBe(54);
    expect(started.state.sessionEndMode).toBe("target_points");
    expect(started.state.targetPoints).toBe(21);

    const arrangedP = waitForEvent(
      p1.socket,
      "match:state",
      (e) => e.state.phase === "hand_arrange"
    );
    const cutAck = await emitAck(p1.socket, "match:intent", {
      intent: { type: "cut_deck", cutIndex: 17 }
    });
    expect(cutAck.ok).toBe(true);

    const arranged = await arrangedP;
    expect(arranged.state.viewerHand).toHaveLength(27);
    expect(arranged.state.handArrange?.durationSeconds).toBe(7);

    const playingP = waitForEvent(
      p1.socket,
      "match:state",
      (e) => e.state.phase === "playing"
    );
    const readyAck = await emitAck(p1.socket, "match:intent", {
      intent: { type: "ready_hand" }
    });
    expect(readyAck.ok).toBe(true);

    const playing = await playingP;
    const threeSpades = playing.state.viewerHand.find(
      (c) => c.templateId === "3_spades"
    );
    if (
      threeSpades &&
      playing.state.currentTurnPlayerId === p1.ready.session.playerId
    ) {
      const slamAck = await emitAck(p1.socket, "match:intent", {
        intent: {
          type: "play_cards",
          cardIds: [threeSpades.instanceId],
          slamIntensity: 0.9
        }
      });
      expect(slamAck.ok).toBe(true);
    }
  });
});
