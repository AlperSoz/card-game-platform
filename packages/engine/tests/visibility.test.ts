import { describe, expect, it } from "vitest";
import {
  COLOR_RUSH_PRESET,
  createMatch,
  filterStateForPlayer,
  MURLAN_PRESET,
  type PlayerInput
} from "../src/index.js";

const PLAYERS: PlayerInput[] = [
  { playerId: "p1", displayName: "Alice" },
  { playerId: "p2", displayName: "Bob" },
  { playerId: "p3", displayName: "Charlie" }
];

describe("Server-authoritative visibility filtering", () => {
  it("never leaks opponent hand card IDs or drawPile card IDs in Murlan", () => {
    const { state } = createMatch(MURLAN_PRESET, PLAYERS, {
      matchId: "vis-murlan",
      seed: "vis-1"
    });

    const p1View = filterStateForPlayer(state, "p1");
    const serialized = JSON.stringify(p1View);

    expect(p1View.viewerHand.length).toBe(state.players[0]!.hand.length);
    for (const card of state.players[0]!.hand) {
      expect(serialized).toContain(card.instanceId);
    }

    for (const opp of [state.players[1]!, state.players[2]!]) {
      const publicOpp = p1View.players.find(
        (p) => p.playerId === opp.playerId
      )!;
      expect(publicOpp.handCount).toBe(opp.hand.length);
      expect("hand" in publicOpp).toBe(false);
      for (const hiddenCard of opp.hand) {
        expect(serialized).not.toContain(hiddenCard.instanceId);
      }
    }
  });

  it("never leaks drawPile card identities in draw-discard games", () => {
    const { state } = createMatch(COLOR_RUSH_PRESET, PLAYERS, {
      matchId: "vis-color",
      seed: "vis-2"
    });

    const p2View = filterStateForPlayer(state, "p2");
    const serialized = JSON.stringify(p2View);

    expect(p2View.drawPileCount).toBe(state.drawPile.length);
    expect(p2View.drawPileCount).toBeGreaterThan(0);
    expect("drawPile" in p2View).toBe(false);

    for (const deckCard of state.drawPile) {
      expect(serialized).not.toContain(deckCard.instanceId);
    }

    expect(p2View.topPlayCard?.instanceId).toBe(
      state.playPile[state.playPile.length - 1]!.instanceId
    );
  });

  it("hides card details of private exchanges and reveals them publicly when publicReveal=true, and never leaks pendingCutDeck", () => {
    const { state } = createMatch(MURLAN_PRESET, PLAYERS, {
      matchId: "vis-ex",
      seed: "vis-3"
    });

    // pendingCutDeck must NEVER leak during deck_cut
    expect(state.phase).toBe("deck_cut");
    expect(state.pendingCutDeck?.length).toBe(54);
    const cutView = filterStateForPlayer(state, "p1");
    expect("pendingCutDeck" in cutView).toBe(false);
    expect(JSON.stringify(cutView)).not.toContain(
      state.pendingCutDeck![0]!.instanceId
    );

    const exchangeState = structuredClone(state);
    exchangeState.phase = "card_exchange";
    const secretCard = {
      instanceId: "secret_ex_card#1",
      templateId: "2_spades",
      name: "2 of Spades",
      rank: "2",
      rankValue: 15,
      suit: "spades",
      color: "black",
      effects: [],
      tags: ["standard"]
    };
    exchangeState.pendingExchanges = [
      {
        id: "ex-1",
        highPlayerId: "p2",
        lowPlayerId: "p3",
        count: 1,
        step: "high_returns_any",
        transferredToHigh: [secretCard],
        returnedToLow: []
      }
    ];

    // Murlan enables publicReveal=true so everyone sees the traded card
    const publicView = filterStateForPlayer(exchangeState, "p1");
    expect(publicView.pendingExchanges[0]!.transferredToHigh?.[0]?.instanceId).toBe(
      secretCard.instanceId
    );

    // When publicReveal=false, non-participants must NOT see the traded card
    const privateState = structuredClone(exchangeState);
    privateState.definition.roundRules.betweenRoundsExchange.publicReveal = false;
    const privateView = filterStateForPlayer(privateState, "p1");
    expect(privateView.pendingExchanges[0]!.transferredToHigh).toBeNull();
    expect(JSON.stringify(privateView.pendingExchanges)).not.toContain(
      secretCard.instanceId
    );

    const p2View = filterStateForPlayer(privateState, "p2");
    expect(p2View.pendingExchanges[0]!.transferredToHigh?.[0]?.instanceId).toBe(
      secretCard.instanceId
    );
  });
});
