import type { MatchResult, PlayerViewState } from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CardExchangePanel } from "../src/components/table/CardExchangePanel.js";
import { MatchResultsOverlay } from "../src/components/table/MatchResultsOverlay.js";

function makeExchangeState(
  step: "low_gives_highest" | "high_returns_any",
  viewerPlayerId: string
): PlayerViewState {
  return {
    matchId: "match-1",
    presetId: "murlan",
    presetName: "Murlan",
    presetVersion: "1.0.0",
    houseRulesApplied: { rounds: 3 },
    phase: "card_exchange",
    roundNumber: 2,
    totalRounds: 3,
    sessionEndMode: "fixed_rounds",
    targetPoints: 21,
    publicExchangeReveal: true,
    scoringMode: "placement_points",
    turnNumber: 0,
    roundTurnNumber: 0,
    viewerPlayerId,
    viewerHand: [
      {
        instanceId: "low_card",
        templateId: "4_clubs",
        name: "4 of Clubs",
        rank: "4",
        rankValue: 4,
        suit: "clubs",
        color: "black",
        effects: [],
        tags: ["standard"]
      },
      {
        instanceId: "high_card",
        templateId: "2_spades",
        name: "2 of Spades",
        rank: "2",
        rankValue: 15,
        suit: "spades",
        color: "black",
        effects: [],
        tags: ["standard"]
      }
    ],
    players: [
      {
        playerId: "p1",
        displayName: "King",
        seatIndex: 0,
        handCount: 27,
        hasPassed: false,
        finishedPlacement: null,
        score: 2,
        roundPlacements: [1]
      },
      {
        playerId: "p2",
        displayName: "Beggar",
        seatIndex: 1,
        handCount: 27,
        hasPassed: false,
        finishedPlacement: null,
        score: 1,
        roundPlacements: [2]
      }
    ],
    currentTurnPlayerId: null,
    direction: 1,
    drawPileCount: 0,
    playPile: [],
    topPlayCard: null,
    discardPileCount: 0,
    activeTrick: {
      combo: null,
      lastPlayedBy: null,
      passedPlayerIds: [],
      plays: []
    },
    activeSuit: null,
    activeColor: null,
    pendingDrawPenalty: 0,
    hasDrawnThisTurn: false,
    pendingExchanges: [
      {
        id: "ex-r2-0",
        highPlayerId: "p1",
        lowPlayerId: "p2",
        count: 1,
        step,
        transferredToHigh:
          step === "high_returns_any"
            ? [
                {
                  instanceId: "high_card",
                  templateId: "2_spades",
                  name: "2 of Spades",
                  rank: "2",
                  rankValue: 15,
                  suit: "spades",
                  color: "black",
                  effects: [],
                  tags: ["standard"]
                }
              ]
            : [],
        returnedToLow: []
      }
    ],
    deckCut: null,
    handArrange: null,
    roundSummary: null,
    lastExchangeReveals: [],
    exchangeExemptions: [],
    startedAt: "2026-01-01T00:00:00.000Z",
    finishedAt: null
  };
}

describe("MatchOverlays", () => {
  it("guides low-ranked player through Select Highest and Confirm Exchange", () => {
    const onSelectHighest = vi.fn();
    const onConfirmExchange = vi.fn();

    render(
      <CardExchangePanel
        state={makeExchangeState("low_gives_highest", "p2")}
        selectedCardIds={["high_card"]}
        isSubmitting={false}
        onSelectHighest={onSelectHighest}
        onConfirmExchange={onConfirmExchange}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: "Select Highest" }));
    expect(onSelectHighest).toHaveBeenCalledWith(["high_card"]);

    fireEvent.click(
      screen.getByRole("button", { name: "Confirm Exchange (1/1)" })
    );
    expect(onConfirmExchange).toHaveBeenCalledTimes(1);
  });

  it("shows received card to high-ranked player during high_returns_any", () => {
    render(
      <CardExchangePanel
        state={makeExchangeState("high_returns_any", "p1")}
        selectedCardIds={[]}
        isSubmitting={false}
        onSelectHighest={vi.fn()}
        onConfirmExchange={vi.fn()}
      />
    );

    expect(screen.getByLabelText("2 of Spades")).toBeInTheDocument();
  });

  it("renders MatchResultsOverlay podium and return callback", () => {
    const onReturnToLobby = vi.fn();
    const matchResult: MatchResult = {
      matchId: "m1",
      presetId: "murlan",
      presetName: "Murlan",
      presetVersion: "1.0.0",
      houseRulesApplied: { rounds: 3 },
      startedAt: "2026-01-01T00:00:00.000Z",
      finishedAt: "2026-01-01T00:10:00.000Z",
      roundsPlayed: 3,
      placements: [
        {
          playerId: "p1",
          displayName: "Alper",
          placement: 1,
          score: 6,
          roundPlacements: [1, 1, 1]
        },
        {
          playerId: "p2",
          displayName: "Elena",
          placement: 2,
          score: 3,
          roundPlacements: [2, 2, 2]
        }
      ]
    };

    render(
      <MatchResultsOverlay
        matchResult={matchResult}
        viewerPlayerId="p1"
        onReturnToLobby={onReturnToLobby}
      />
    );

    expect(screen.getByText("Alper Wins!")).toBeInTheDocument();
    expect(screen.getByText("#1")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Return to Room Lobby" })
    );
    expect(onReturnToLobby).toHaveBeenCalledTimes(1);
  });
});
