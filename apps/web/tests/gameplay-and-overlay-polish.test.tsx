import {
  COLOR_RUSH_PRESET,
  MURLAN_PRESET,
  type CardInstance,
  type EngineEvent,
  type MatchResult,
  type PlayerViewState
} from "@talo/engine";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Mesh, MeshStandardMaterial } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLoungeTableCardsController } from "../src/components/lounge3d/table-cards.js";
import { CardExchangePanel } from "../src/components/table/CardExchangePanel.js";
import { CenterPile } from "../src/components/table/CenterPile.js";
import { DeckCutOverlay } from "../src/components/table/DeckCutOverlay.js";
import { MatchResultsOverlay } from "../src/components/table/MatchResultsOverlay.js";
import { PlayerHand } from "../src/components/table/PlayerHand.js";
import { RoundSummaryOverlay } from "../src/components/table/RoundSummaryOverlay.js";
import {
  appendEventsToRoundPlays3d,
  capRoundPlays3d,
  extractFreshEvents,
  reconcileActiveTrickPlays3d
} from "../src/lib/trick-pile-3d.js";
import { useAppStore } from "../src/store/useAppStore.js";
import { MatchTableView } from "../src/views/MatchTableView.js";

function makeCard(
  instanceId: string,
  rank: string,
  rankValue: number,
  suit: string | null = "spades",
  color: string | null = suit === "hearts" || suit === "diamonds" ? "red" : "black"
): CardInstance {
  return {
    instanceId,
    templateId: `${rank}_${suit ?? color ?? "none"}`,
    name: `${rank}${suit ? ` of ${suit}` : ""}`,
    rank,
    rankValue,
    suit,
    color,
    effects: [],
    tags: []
  };
}

function makeBaseState(overrides: Partial<PlayerViewState> = {}): PlayerViewState {
  return {
    matchId: "m-polish",
    presetId: "murlan",
    presetName: "Murlan",
    presetVersion: "1.0.0",
    houseRulesApplied: {},
    startedAt: "2027-01-01T00:00:00.000Z",
    finishedAt: null,
    phase: "playing",
    roundNumber: 1,
    totalRounds: 3,
    sessionEndMode: "fixed_rounds",
    targetPoints: 21,
    scoringMode: "placement_points",
    turnNumber: 1,
    roundTurnNumber: 1,
    viewerPlayerId: "p1",
    viewerHand: [
      makeCard("h1", "3", 3, "spades"),
      makeCard("h2", "K", 13, "hearts")
    ],
    players: [
      {
        playerId: "p1",
        displayName: "Alper",
        seatIndex: 0,
        handCount: 2,
        hasPassed: false,
        finishedPlacement: null,
        score: 0,
        roundPlacements: []
      },
      {
        playerId: "p2",
        displayName: "Bot Nova",
        seatIndex: 1,
        handCount: 2,
        hasPassed: false,
        finishedPlacement: null,
        score: 0,
        roundPlacements: []
      }
    ],
    currentTurnPlayerId: "p1",
    direction: 1,
    drawPileCount: 0,
    discardPileCount: 0,
    playPile: [],
    topPlayCard: null,
    activeTrick: {
      combo: null,
      lastPlayedBy: null,
      plays: [],
      passedPlayerIds: []
    },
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

describe("trick-pile-3d helpers", () => {
  it("preserves stable playKeys across trick_cleared and resets on round_started", () => {
    const seq = { current: 0 };
    const c1 = makeCard("c1", "3", 3, "spades");
    const c2 = makeCard("c2", "K", 13, "hearts");
    const e1: EngineEvent = {
      type: "cards_played",
      playerId: "p1",
      cards: [c1],
      declaredSuit: null,
      declaredColor: null,
      combo: {
        ruleId: "single",
        kind: "single",
        length: 1,
        compareValue: 3,
        overrideTier: 0,
        rank: "3",
        suit: "spades"
      }
    };
    const e2: EngineEvent = {
      type: "cards_played",
      playerId: "p2",
      cards: [c2],
      declaredSuit: null,
      declaredColor: null,
      combo: {
        ruleId: "single",
        kind: "single",
        length: 1,
        compareValue: 13,
        overrideTier: 0,
        rank: "K",
        suit: "hearts"
      }
    };
    const eClear: EngineEvent = {
      type: "trick_cleared",
      nextLeaderPlayerId: "p2",
      reason: "all_passed"
    };

    const roundPlays = appendEventsToRoundPlays3d([], [e1, e2, eClear], "m1:1", seq);
    expect(roundPlays).toHaveLength(2);
    expect(roundPlays[0]!.playKey).toBe("m1:1:p1:c1");
    expect(roundPlays[1]!.playKey).toBe("m1:1:p2:c2");

    // Reconcile before clear (activeTrick.plays has e1, e2) vs after clear (activeTrick.plays is [])
    const beforeClear = reconcileActiveTrickPlays3d(
      roundPlays,
      [
        { playerId: "p1", cards: [c1] },
        { playerId: "p2", cards: [c2] }
      ],
      "m1:1",
      {}
    );
    const afterClear = reconcileActiveTrickPlays3d(roundPlays, [], "m1:1", {});
    expect(afterClear.map((p) => p.playKey)).toEqual(beforeClear.map((p) => p.playKey));
    expect(afterClear.some((p) => p.playKey.includes("winhold:"))).toBe(false);

    // New round clears the pile cleanly
    const afterNewRound = appendEventsToRoundPlays3d(
      roundPlays,
      [{ type: "round_started", roundNumber: 2, leaderPlayerId: "p1" }],
      "m1:2",
      seq
    );
    expect(afterNewRound).toEqual([]);
  });

  it("caps rolling pile cleanly while always keeping the newest play", () => {
    const plays = Array.from({ length: 12 }, (_, i) => ({
      playKey: `m1:1:p1:c${i}`,
      actorId: "p1",
      cards: [makeCard(`c${i}`, "5", 5, "spades"), makeCard(`d${i}`, "5", 5, "hearts")]
    }));
    const capped = capRoundPlays3d(plays, 10, 8);
    expect(capped).toHaveLength(4);
    expect(capped[capped.length - 1]!.playKey).toBe("m1:1:p1:c11");

    // Single play bigger than maxCards is still retained
    const bigPlay = [
      {
        playKey: "m1:1:p1:big",
        actorId: "p1",
        cards: Array.from({ length: 10 }, (_, i) => makeCard(`b${i}`, `${i + 3}`, i + 3))
      }
    ];
    expect(capRoundPlays3d(bigPlay, 10, 4)).toHaveLength(1);
  });

  it("extracts fresh events even when the sliding buffer stays at capacity 80", () => {
    const makeEv = (i: number): EngineEvent => ({
      type: "player_passed",
      playerId: `p${i}`
    });
    const all = Array.from({ length: 82 }, (_, i) => makeEv(i));
    const window1 = all.slice(0, 80);
    const lastSeen = window1[window1.length - 1]!;
    const window2 = all.slice(2, 82);
    expect(window2).toHaveLength(80);
    const fresh = extractFreshEvents(window2, lastSeen);
    expect(fresh).toHaveLength(2);
    expect(fresh[0]).toBe(all[80]);
    expect(fresh[1]).toBe(all[81]);
  });
});

describe("table-cards.ts continuous trick pile", () => {
  const seatLookup = {
    cardAnchorBySeatId: new Map([["p2", { x: -1.1, z: -0.4 }]]),
    seatOriginBySeatId: new Map([["p2", { x: -2.1, z: -0.9 }]]),
    seatYawBySeatId: new Map([["p2", 1.1]])
  };

  it("does not re-throw winning card when playKey persists and dims prior trick without sweeping left", () => {
    const ctrl = createLoungeTableCardsController(
      "classic-ivory",
      "/themes/cards/backs/talo-gold-filigree.jpg"
    );
    const c1 = makeCard("c1", "4", 4, "spades");
    const c2 = makeCard("c2", "K", 13, "hearts");
    const c3 = makeCard("c3", "6", 6, "clubs");

    ctrl.updateSpec(
      {
        mode: "trick_pile",
        plays: [
          { playKey: "m:1:p1:c1", actorId: "viewer", cards: [c1] },
          { playKey: "m:1:p2:c2", actorId: "p2", cards: [c2] }
        ]
      },
      seatLookup,
      false
    );
    // Advance past animation completion
    ctrl.tick(1.0, false);
    const cardsLayer = ctrl.group.children[0]!;
    expect(cardsLayer.children).toHaveLength(2);
    const winnerGroup = cardsLayer.children[1]!;
    const winnerPosBefore = winnerGroup.position.clone();

    // Trick clears -> activeTrick.plays becomes [], roundPlays keeps exact same playKeys
    ctrl.updateSpec(
      {
        mode: "trick_pile",
        plays: [
          { playKey: "m:1:p1:c1", actorId: "viewer", cards: [c1] },
          { playKey: "m:1:p2:c2", actorId: "p2", cards: [c2] }
        ]
      },
      seatLookup,
      false
    );
    ctrl.tick(0.05, false);
    expect(cardsLayer.children).toHaveLength(2);
    expect(cardsLayer.children[1]).toBe(winnerGroup);
    expect(winnerGroup.position.distanceTo(winnerPosBefore)).toBeLessThan(0.001);

    // Next trick starts -> c2 stays flat on felt, dimmed (0x8a847a), and NOT swept left
    ctrl.updateSpec(
      {
        mode: "trick_pile",
        plays: [
          { playKey: "m:1:p1:c1", actorId: "viewer", cards: [c1] },
          { playKey: "m:1:p2:c2", actorId: "p2", cards: [c2] },
          { playKey: "m:1:p1:c3", actorId: "viewer", cards: [c3] }
        ]
      },
      seatLookup,
      false
    );
    ctrl.tick(0.5, false);
    expect(cardsLayer.children).toHaveLength(3);
    expect(winnerGroup.rotation.x).toBe(0);
    expect(winnerGroup.position.x).toBeGreaterThan(-1.0);
    const winnerMesh = winnerGroup.children[0] as Mesh;
    const winnerFaceMat = (winnerMesh.material as MeshStandardMaterial[])[2]!;
    expect(winnerFaceMat.color.getHex()).toBe(0x8a847a);
    expect(winnerFaceMat.emissiveIntensity).toBe(0);

    // Newest card c3 is bright white (0xffffff)
    const c3Mesh = (cardsLayer.children[2]!.children[0] as Mesh);
    const c3FaceMat = (c3Mesh.material as MeshStandardMaterial[])[2]!;
    expect(c3FaceMat.color.getHex()).toBe(0xffffff);

    // Pruning oldest play from a non-empty pile disposes immediately without sweeping left
    ctrl.updateSpec(
      {
        mode: "trick_pile",
        plays: [
          { playKey: "m:1:p2:c2", actorId: "p2", cards: [c2] },
          { playKey: "m:1:p1:c3", actorId: "viewer", cards: [c3] }
        ]
      },
      seatLookup,
      false
    );
    expect(cardsLayer.children).toHaveLength(2);
    for (const child of cardsLayer.children) {
      expect(child.position.x).toBeGreaterThan(-1.0);
    }

    // Round reset clears cards cleanly
    ctrl.updateSpec({ mode: "trick_pile", plays: [] }, seatLookup, false);
    ctrl.tick(0.5, false);
    expect(cardsLayer.children).toHaveLength(0);

    ctrl.dispose();
  });
});

describe("CenterPile 2D Classic trick clear stability", () => {
  it("keeps the winning card DOM node mounted without re-throwing when activeTrick empties", () => {
    const kSpades = makeCard("ks", "K", 13, "spades");
    const combo = {
      ruleId: "single",
      kind: "single" as const,
      length: 1,
      compareValue: 13,
      overrideTier: 0,
      rank: "K",
      suit: "spades"
    };

    const { rerender } = render(
      <CenterPile
        state={makeBaseState({
          turnNumber: 4,
          activeTrick: {
            combo,
            lastPlayedBy: "p2",
            plays: [{ playerId: "p2", cards: [kSpades], combo }],
            passedPlayerIds: []
          }
        })}
        definition={MURLAN_PRESET}
        recentEvents={[]}
        isViewerTurn={false}
        onDrawCard={vi.fn()}
      />
    );
    const cardBefore = screen.getByLabelText("K of spades");

    rerender(
      <CenterPile
        state={makeBaseState({
          turnNumber: 5,
          activeTrick: {
            combo: null,
            lastPlayedBy: null,
            plays: [],
            passedPlayerIds: []
          }
        })}
        definition={MURLAN_PRESET}
        recentEvents={[]}
        isViewerTurn={false}
        heldTrickWin={{
          cards: [kSpades],
          combo,
          winnerId: "p2",
          winnerName: "Bot Nova"
        }}
        onDrawCard={vi.fn()}
      />
    );

    expect(screen.getByTestId("trick-won-pill")).toHaveTextContent(
      "Trick Won by Bot Nova"
    );
    expect(screen.getByLabelText("K of spades")).toBe(cardBefore);
  });
});

describe("Color Rush zero dimming & Fullscreen overlays", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useAppStore.setState({
      session: {
        playerId: "p1",
        displayName: "Alper",
        accountKind: "guest",
        role: "user",
        username: null,
        token: "tok"
      } as never,
      room: null,
      matchState: null,
      postMatchResult: null,
      recentEvents: [],
      selectedCardIds: [],
      presetDefinitions: {
        [MURLAN_PRESET.meta.id]: MURLAN_PRESET,
        [COLOR_RUSH_PRESET.meta.id]: COLOR_RUSH_PRESET
      },
      isMatchFullscreen: false,
      tableViewPreference: "classic"
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    useAppStore.setState({
      isMatchFullscreen: false,
      tableViewPreference: "auto",
      matchState: null,
      selectedCardIds: []
    });
  });

  it("renders all Color Rush cards at full brightness with zero dimming and no match_top preview spoiler", () => {
    const topCard = makeCard("top_red_5", "5", 5, null, "red");
    const playableRed = makeCard("hand_red_2", "2", 2, null, "red");
    const unplayableBlue = makeCard("hand_blue_9", "9", 9, null, "blue");

    useAppStore.setState({
      tableViewPreference: "classic",
      matchState: makeBaseState({
        presetId: COLOR_RUSH_PRESET.meta.id,
        presetName: COLOR_RUSH_PRESET.meta.name,
        viewerHand: [playableRed, unplayableBlue],
        topPlayCard: topCard,
        activeColor: "red",
        drawPileCount: 24,
        currentTurnPlayerId: "p1"
      }),
      selectedCardIds: ["hand_blue_9"]
    });

    render(<MatchTableView />);
    const fan = screen.getByTestId("player-hand-fan");
    const slots = fan.querySelectorAll(".hand-card-slot");
    expect(slots).toHaveLength(2);
    for (const slot of slots) {
      expect(slot.className).toContain("opacity-100");
      expect(slot.className).not.toContain("brightness-[0.72]");
      expect(slot.className).not.toContain("saturate-[0.75]");
    }
    expect(screen.queryByTestId("selection-preview-pill")).not.toBeInTheDocument();
  });

  it("preserves disabledCardIds dimming during forced card_exchange rules", () => {
    const eligible = makeCard("c4", "4", 4, "clubs");
    const disallowed = makeCard("cK", "K", 13, "hearts");
    render(
      <PlayerHand
        cards={[eligible, disallowed]}
        selectedCardIds={[]}
        sortMode="rank_asc"
        openingRequiredCardId={null}
        disabledCardIds={["cK"]}
        onToggleCard={vi.fn()}
        onClearSelection={vi.fn()}
        onChangeSortMode={vi.fn()}
      />
    );
    const slots = screen.getByTestId("player-hand-fan").querySelectorAll(".hand-card-slot");
    expect(slots[0]!.className).toContain("opacity-100");
    expect(slots[1]!.className).toContain("opacity-40");
    expect(slots[1]!.getAttribute("aria-disabled")).toBe("true");
  });

  it("gives RoundSummaryOverlay, DeckCutOverlay, CardExchangePanel, and MatchResultsOverlay viewport-safe scrolling", () => {
    const summaryState = makeBaseState({
      phase: "round_summary",
      roundSummary: {
        roundNumber: 1,
        durationSeconds: 10,
        readyPlayerIds: [],
        entries: [
          {
            playerId: "p1",
            displayName: "Alper",
            teamId: null,
            placement: 1,
            roundPoints: 3,
            previousScore: 0,
            newScore: 3
          }
        ]
      }
    });
    const { unmount: u1 } = render(
      <RoundSummaryOverlay state={summaryState} isSubmitting={false} onContinue={vi.fn()} />
    );
    expect(screen.getByTestId("round-summary-overlay").className).toContain("overflow-y-auto");
    expect(screen.getByTestId("round-summary-overlay").className).toContain("100dvh");
    u1();

    const { unmount: u2 } = render(
      <DeckCutOverlay
        state={makeBaseState({
          phase: "deck_cut",
          deckCut: { cutterPlayerId: "p1", deckSize: 54, completedCutIndex: null }
        })}
        isSubmitting={false}
        onCutDeck={vi.fn()}
      />
    );
    expect(screen.getByTestId("deck-cut-overlay").className).toContain("overflow-y-auto");
    expect(screen.getByTestId("deck-cut-overlay").className).toContain("100dvh");
    u2();

    const { unmount: u3 } = render(
      <CardExchangePanel
        state={makeBaseState({
          phase: "card_exchange",
          pendingExchanges: [
            {
              id: "ex1",
              highPlayerId: "p1",
              lowPlayerId: "p2",
              count: 1,
              step: "low_gives_highest",
              transferredToHigh: [],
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
    expect(screen.getByTestId("card-exchange-panel").className).toContain("overflow-y-auto");
    expect(screen.getByTestId("card-exchange-panel").className).toContain("100dvh");
    u3();

    const matchResult: MatchResult = {
      matchId: "m1",
      presetId: "murlan",
      presetName: "Murlan",
      presetVersion: "1.0.0",
      houseRulesApplied: { rounds: 3 },
      startedAt: "2027-01-01T00:00:00.000Z",
      finishedAt: "2027-01-01T00:05:00.000Z",
      roundsPlayed: 3,
      placements: [
        { playerId: "p1", displayName: "Alper", placement: 1, score: 6, roundPlacements: [1, 1, 1] }
      ]
    };
    render(
      <MatchResultsOverlay matchResult={matchResult} viewerPlayerId="p1" onReturnToLobby={vi.fn()} />
    );
    expect(screen.getByTestId("match-results-overlay").className).toContain("overflow-y-auto");
    expect(screen.getByTestId("match-results-overlay").className).toContain("100dvh");
  });

  it("renders RoundSummaryOverlay in modalOverlaySlot and hides player hand during Fullscreen round_summary", () => {
    Object.defineProperty(window, "innerWidth", { value: 1440, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 900, configurable: true });
    useAppStore.setState({
      isMatchFullscreen: true,
      tableViewPreference: "lounge-3d",
      matchState: makeBaseState({
        phase: "round_summary",
        roundSummary: {
          roundNumber: 1,
          durationSeconds: 12,
          readyPlayerIds: [],
          entries: [
            {
              playerId: "p1",
              displayName: "Alper",
              teamId: null,
              placement: 1,
              roundPoints: 3,
              previousScore: 0,
              newScore: 3
            },
            {
              playerId: "p2",
              displayName: "Bot Nova",
              teamId: null,
              placement: 2,
              roundPoints: 1,
              previousScore: 0,
              newScore: 1
            }
          ]
        }
      })
    });

    render(<MatchTableView />);
    act(() => {
      vi.advanceTimersByTime(900);
    });

    const modalSlot = screen.getByTestId("lounge-modal-overlay-slot");
    expect(modalSlot).toContainElement(screen.getByTestId("round-summary-overlay"));
    expect(screen.queryByTestId("player-hand-fan")).not.toBeInTheDocument();
  });
});
