import { MURLAN_PRESET, type CardInstance, type PlayerViewState } from "@talo/engine";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ActionBar } from "../src/components/table/ActionBar.js";
import { CardExchangePanel } from "../src/components/table/CardExchangePanel.js";
import { DeckCutOverlay } from "../src/components/table/DeckCutOverlay.js";
import { PlayerHand } from "../src/components/table/PlayerHand.js";
import { RoundSummaryOverlay } from "../src/components/table/RoundSummaryOverlay.js";

function makeCard(
  id: string,
  rank: string,
  rankValue: number,
  suit: string | null = "spades"
): CardInstance {
  return {
    instanceId: id,
    templateId: `${rank}_${suit ?? "none"}`,
    name: `${rank}`,
    rank,
    rankValue,
    suit,
    color: suit === "hearts" || suit === "diamonds" ? "red" : "black",
    effects: [],
    tags: ["standard"]
  };
}

function makeBaseView(overrides: Partial<PlayerViewState> = {}): PlayerViewState {
  return {
    matchId: "m1",
    presetId: "murlan",
    presetName: "Murlan",
    presetVersion: "1.0.0",
    houseRulesApplied: {},
    startedAt: "2026-12-29T00:00:00.000Z",
    finishedAt: null,
    phase: "playing",
    roundNumber: 1,
    totalRounds: 3,
    sessionEndMode: "target_points",
    targetPoints: 21,
    scoringMode: "placement_points",
    turnNumber: 0,
    roundTurnNumber: 0,
    viewerPlayerId: "p1",
    viewerHand: [
      makeCard("c3", "3", 3, "spades"),
      makeCard("c7", "7", 7, "hearts"),
      makeCard("cQ", "Q", 12, "clubs")
    ],
    players: [
      {
        playerId: "p1",
        displayName: "Alper",
        seatIndex: 0,
        handCount: 3,
        hasPassed: false,
        finishedPlacement: null,
        score: 6,
        roundPlacements: []
      },
      {
        playerId: "p2",
        displayName: "Besa",
        seatIndex: 1,
        handCount: 3,
        hasPassed: false,
        finishedPlacement: null,
        score: 4,
        roundPlacements: []
      }
    ],
    currentTurnPlayerId: "p1",
    direction: 1,
    drawPileCount: 0,
    discardPileCount: 0,
    playPile: [],
    topPlayCard: null,
    activeTrick: { combo: null, lastPlayedBy: null, plays: [], passedPlayerIds: [] },
    activeSuit: null,
    activeColor: null,
    pendingDrawPenalty: 0,
    hasDrawnThisTurn: false,
    pendingExchanges: [],
    deckCut: null,
    handArrange: null,
    roundSummary: null,
    exchangeExemptions: [],
    lastExchangeReveals: [],
    publicExchangeReveal: true,
    ...overrides
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("Murlan polish components", () => {
  it("renders PlayerHand without overflow-x-auto and shows Custom sort mode across 10–27 cards", () => {
    const onChangeSortMode = vi.fn();
    const cards27 = Array.from({ length: 27 }, (_, i) =>
      makeCard(`c${i}`, `${(i % 13) + 2}`, (i % 13) + 2, i % 2 === 0 ? "spades" : "hearts")
    );
    const { container } = render(
      <PlayerHand
        cards={cards27}
        selectedCardIds={[]}
        sortMode="rank_asc"
        firstPersonMode={true}
        openingRequiredCardId={null}
        onToggleCard={vi.fn()}
        onClearSelection={vi.fn()}
        onChangeSortMode={onChangeSortMode}
      />
    );

    expect(container.innerHTML).not.toContain("overflow-x-auto");
    const fan = screen.getByTestId("player-hand-fan");
    expect(fan.className).toContain("select-none");
    // Ensure overlap margin never collapses past the card width (no reverse stacking on 27 cards)
    const cardNodes = Array.from(
      fan.querySelectorAll<HTMLElement>(":scope > div > div")
    );
    for (const node of cardNodes.slice(1)) {
      const ml = Number.parseFloat(node.style.marginLeft || "0");
      expect(ml).toBeGreaterThan(-56);
    }
    const customBtn = screen.getByRole("button", { name: /Custom/i });
    expect(customBtn).toBeInTheDocument();
    fireEvent.click(customBtn);
    expect(onChangeSortMode).toHaveBeenCalledWith("custom");
  });

  it("renders DeckCutOverlay slider and confirms cut index", () => {
    const onCutDeck = vi.fn();
    render(
      <DeckCutOverlay
        state={makeBaseView({
          phase: "deck_cut",
          deckCut: { cutterPlayerId: "p1", deckSize: 54, completedCutIndex: null }
        })}
        isSubmitting={false}
        onCutDeck={onCutDeck}
      />
    );

    const slider = screen.getByTestId("deck-cut-slider");
    fireEvent.change(slider, { target: { value: "18" } });
    fireEvent.click(screen.getByTestId("deck-cut-confirm-btn"));
    expect(onCutDeck).toHaveBeenCalledWith(18);
  });

  it("renders RoundSummaryOverlay with animated score progress and continue button", () => {
    const onContinue = vi.fn();
    render(
      <RoundSummaryOverlay
        state={makeBaseView({
          phase: "round_summary",
          roundSummary: {
            roundNumber: 1,
            durationSeconds: 3.5,
            readyPlayerIds: [],
            entries: [
              {
                playerId: "p1",
                displayName: "Alper",
                teamId: null,
                placement: 1,
                roundPoints: 3,
                previousScore: 6,
                newScore: 9
              },
              {
                playerId: "p2",
                displayName: "Besa",
                teamId: null,
                placement: 2,
                roundPoints: 1,
                previousScore: 4,
                newScore: 5
              }
            ]
          }
        })}
        isSubmitting={false}
        onContinue={onContinue}
      />
    );

    expect(screen.getByText("Round 1 Complete")).toBeInTheDocument();
    expect(screen.getByText("First to 21 points wins")).toBeInTheDocument();
    expect(screen.getByText("+3")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("round-summary-continue-btn"));
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("shows 3–10 restriction hint in CardExchangePanel and public reveal cards for observers", () => {
    render(
      <CardExchangePanel
        state={makeBaseView({
          phase: "card_exchange",
          roundNumber: 2,
          pendingExchanges: [
            {
              id: "ex1",
              lowPlayerId: "p2",
              highPlayerId: "p1",
              count: 1,
              step: "high_returns_any",
              highGivesMaxRankValue: 10,
              transferredToHigh: [makeCard("rj", "RJ", 17, null)],
              returnedToLow: []
            }
          ]
        })}
        selectedCardIds={[]}
        isSubmitting={false}
        onSelectHighest={vi.fn()}
        onConfirmExchange={vi.fn()}
      />
    );

    expect(screen.getByText(/ranked 3–10/i)).toBeInTheDocument();
    expect(screen.getByText(/no J, Q, K, A, 2, or Jokers/i)).toBeInTheDocument();
  });

  it("supports Hold-to-Slam charge intensity on ActionBar Play button", () => {
    vi.useFakeTimers();
    const onPlay = vi.fn();
    render(
      <ActionBar
        state={makeBaseView()}
        definition={MURLAN_PRESET}
        selectedCount={1}
        isSubmitting={false}
        onPlay={onPlay}
        onPass={vi.fn()}
        onDraw={vi.fn()}
      />
    );

    const playBtn = screen.getByTestId("action-play-btn");
    fireEvent.pointerDown(playBtn, { button: 0 });
    act(() => {
      vi.advanceTimersByTime(650);
    });
    fireEvent.pointerUp(playBtn);

    expect(onPlay).toHaveBeenCalledTimes(1);
    const intensity = onPlay.mock.calls[0]?.[0] as number;
    expect(intensity).toBeGreaterThanOrEqual(0.25);
    expect(intensity).toBeLessThanOrEqual(1);
  });
});
