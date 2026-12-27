import {
  BLACKJACK_PRESET,
  createMatch,
  evaluateBestPokerHand,
  filterStateForPlayer,
  MURLAN_PRESET,
  TEXAS_HOLDEM_PRESET,
  type CardInstance
} from "@talo/engine";
import type { PresetSummary, PublicLobbySummary } from "@talo/protocol";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BlackjackTable } from "../src/components/casino/BlackjackTable.js";
import { decomposeChips } from "../src/components/casino/ChipBadge.js";
import { PokerTable } from "../src/components/casino/PokerTable.js";
import { PendingJoinRequestsBanner } from "../src/components/lobby/PendingJoinRequestsBanner.js";
import { PlayerHand } from "../src/components/table/PlayerHand.js";
import {
  getBlackjackTablematePositions,
  getOpponentSeatPositions
} from "../src/lib/table-layout.js";
import { useAppStore } from "../src/store/useAppStore.js";
import { LobbyBrowserView } from "../src/views/LobbyBrowserView.js";

function makeCard(id: string, rank: string, suit: string, rankValue: number): CardInstance {
  return {
    instanceId: id,
    templateId: `${rank}_${suit}`,
    name: `${rank} of ${suit}`,
    rank,
    rankValue,
    suit,
    color: suit === "hearts" || suit === "diamonds" ? "red" : "black",
    effects: [],
    tags: ["standard"]
  };
}

const PRESETS: PresetSummary[] = [
  {
    id: "murlan",
    shareCode: null,
    source: "builtin",
    name: "Murlan",
    description: "Classic climbing game",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 6,
    houseRules: MURLAN_PRESET.houseRules,
    createdAt: null,
    updatedAt: null,
    authorPlayerId: null,
    authorDisplayName: null,
    authorUsername: null,
    likeCount: 0,
    likedByMe: false,
    playCount: 0
  },
  {
    id: "turbo_custom_a",
    shareCode: "AAAA1111",
    source: "custom",
    name: "Turbo Alpha",
    description: "Custom preset A",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 4,
    houseRules: [],
    createdAt: "2026-12-19T10:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
    authorPlayerId: "p1",
    authorDisplayName: "Alper",
    authorUsername: "alper",
    likeCount: 0,
    likedByMe: false,
    playCount: 0
  },
  {
    id: "turbo_custom_b",
    shareCode: "BBBB2222",
    source: "custom",
    name: "Turbo Beta",
    description: "Custom preset B",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 4,
    houseRules: [],
    createdAt: "2026-12-19T10:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
    authorPlayerId: "p1",
    authorDisplayName: "Alper",
    authorUsername: "alper",
    likeCount: 0,
    likedByMe: false,
    playCount: 0
  }
];

const LOBBIES: PublicLobbySummary[] = [
  {
    roomId: "r_murlan",
    name: "Classic Room",
    presetId: "murlan",
    presetName: "Murlan",
    category: "classic",
    visibility: "public",
    status: "lobby",
    playerCount: 1,
    botCount: 0,
    spectatorCount: 0,
    turnTimerSeconds: 30,
    requiresApproval: false,
    teamsEnabled: false,
    summaryTags: [],
    minPlayers: 2,
    maxPlayers: 6,
    hostDisplayName: "HostA",
    seatedPlayerIds: [],
    createdAt: "2026-12-19T12:00:00.000Z"
  },
  {
    roomId: "r_custom",
    name: "Alpha Arena",
    presetId: "turbo_custom_a",
    presetName: "Turbo Alpha",
    category: "classic",
    visibility: "public",
    status: "lobby",
    playerCount: 1,
    botCount: 0,
    spectatorCount: 0,
    turnTimerSeconds: 0,
    requiresApproval: false,
    teamsEnabled: false,
    summaryTags: [],
    minPlayers: 2,
    maxPlayers: 4,
    hostDisplayName: "HostB",
    seatedPlayerIds: [],
    createdAt: "2026-12-19T12:01:00.000Z"
  }
];

describe("Phase 11 — Feel, Perimeter Seating, Moderation, Favorites & Casino UX", () => {
  beforeEach(() => {
    useAppStore.setState({
      session: {
        playerId: "p1",
        displayName: "Alper",
        token: "tok",
        accountKind: "guest",
        username: null,
        role: "user"
      },
      presets: PRESETS,
      lobbies: LOBBIES,
      lobbyFilterTab: "all",
      lobbySearchQuery: "",
      favoritePresetIds: [],
      refreshLobbies: vi.fn().mockResolvedValue(undefined)
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("maps perimeter seat positions accurately for 1..5 opponents and Blackjack Dealer arcs", () => {
    expect(getOpponentSeatPositions(1).map((s) => s.slot)).toEqual([
      "top-center"
    ]);
    expect(getOpponentSeatPositions(2).map((s) => s.slot)).toEqual([
      "upper-left",
      "upper-right"
    ]);
    expect(getOpponentSeatPositions(3).map((s) => s.slot)).toEqual([
      "mid-left",
      "top-center",
      "mid-right"
    ]);
    expect(getOpponentSeatPositions(4).map((s) => s.slot)).toEqual([
      "lower-left",
      "upper-left",
      "upper-right",
      "lower-right"
    ]);
    expect(getOpponentSeatPositions(5).map((s) => s.slot)).toEqual([
      "lower-left",
      "upper-left",
      "top-center",
      "upper-right",
      "lower-right"
    ]);

    // Blackjack reserves top-center for the Dealer
    const bjSeats = getBlackjackTablematePositions(4);
    expect(bjSeats).toHaveLength(4);
    expect(bjSeats.some((s) => s.slot === "top-center")).toBe(false);
  });

  it("PlayerHand requires >= 18px horizontal drag threshold before swipe-selecting and supports Shift+Click & Same Rank", () => {
    const cards = [
      makeCard("c1", "7", "spades", 7),
      makeCard("c2", "7", "hearts", 7),
      makeCard("c3", "8", "clubs", 8),
      makeCard("c4", "9", "diamonds", 9)
    ];

    const onToggle = vi.fn();
    const onSetSelected = vi.fn();

    const { rerender } = render(
      <PlayerHand
        cards={cards}
        selectedCardIds={[]}
        sortMode="rank_asc"
        openingRequiredCardId={null}
        onToggleCard={onToggle}
        onSetSelectedCardIds={onSetSelected}
        onClearSelection={vi.fn()}
        onChangeSortMode={vi.fn()}
      />
    );

    const b1 = screen.getByRole("button", { name: "7 of spades" });
    const w1 = b1.parentElement!;
    const w2 = screen.getByRole("button", { name: "7 of hearts" }).parentElement!;

    // Small wobble (8px < 18px) must NOT activate swipe mode or select neighbor
    fireEvent.pointerDown(w1, { button: 0, clientX: 100 });
    fireEvent.pointerMove(window, { clientX: 108 });
    fireEvent.pointerOver(w2, { relatedTarget: w1, clientX: 108 });
    fireEvent.pointerUp(window);
    fireEvent.click(b1);

    expect(onSetSelected).not.toHaveBeenCalled();
    expect(onToggle).toHaveBeenCalledTimes(1);
    expect(onToggle).toHaveBeenCalledWith("c1");

    // With 1 card selected, "Same Rank (2)" pill appears and selects both 7s
    rerender(
      <PlayerHand
        cards={cards}
        selectedCardIds={["c1"]}
        sortMode="rank_asc"
        openingRequiredCardId={null}
        onToggleCard={onToggle}
        onSetSelectedCardIds={onSetSelected}
        onClearSelection={vi.fn()}
        onChangeSortMode={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole("button", { name: "Same Rank (2)" }));
    expect(onSetSelected).toHaveBeenLastCalledWith(["c1", "c2"]);

    // Shift+Click from index 0 (c1) to index 3 (c4) selects the entire span
    fireEvent.click(screen.getByRole("button", { name: "9 of diamonds" }), {
      shiftKey: true
    });
    expect(onSetSelected).toHaveBeenLastCalledWith(["c1", "c2", "c3", "c4"]);
  });

  it("LobbyBrowserView replaces per-custom-preset pill sprawl with All/Built-in/Custom/Favorites and star toggle", () => {
    render(<LobbyBrowserView />);

    expect(screen.getByRole("tab", { name: /All \(2\)/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Built-in \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Custom \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Favorites \(0\)/i })).toBeInTheDocument();

    // Unused custom preset MUST NOT appear as a filter pill
    expect(
      screen.queryByRole("button", { name: /Turbo Beta/i })
    ).not.toBeInTheDocument();

    // Star Turbo Alpha -> updates Favorites tab count to 1
    fireEvent.click(
      screen.getByRole("button", { name: "Favorite Turbo Alpha" })
    );
    expect(screen.getByRole("tab", { name: /Favorites \(1\)/i })).toBeInTheDocument();

    // Filter to Favorites -> only Alpha Arena visible
    fireEvent.click(screen.getByRole("tab", { name: /Favorites \(1\)/i }));
    expect(screen.getByText("Alpha Arena")).toBeInTheDocument();
    expect(screen.queryByText("Classic Room")).not.toBeInTheDocument();
  });

  it("PendingJoinRequestsBanner invokes Approve and Deny & Block actions", () => {
    const onRespond = vi.fn();
    render(
      <PendingJoinRequestsBanner
        requests={[
          {
            playerId: "k1",
            displayName: "RemovedGuest",
            requestedAt: "2026-12-19T14:00:00.000Z",
            asSpectator: false
          }
        ]}
        onRespond={onRespond}
      />
    );

    expect(screen.getByText("RemovedGuest")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(onRespond).toHaveBeenLastCalledWith("k1", true);

    fireEvent.click(screen.getByRole("button", { name: /Deny & Block/i }));
    expect(onRespond).toHaveBeenLastCalledWith("k1", false);
  });

  it("BlackjackTable initializes bet at 0, sets exact 250 on +250 click, supports custom input & drag-to-bet", () => {
    const bjMatch = createMatch(
      BLACKJACK_PRESET,
      [{ playerId: "p1", displayName: "Hero" }],
      { matchId: "bj-p11", seed: 9 }
    );
    const bjView = filterStateForPlayer(bjMatch.state, "p1");
    const onSubmit = vi.fn(async () => true);

    render(
      <BlackjackTable
        state={bjView}
        room={null}
        definition={BLACKJACK_PRESET}
        isSubmitting={false}
        onSubmitIntent={onSubmit}
      />
    );

    const dealBtn = screen.getByRole("button", { name: /Deal · 0/i });
    expect(dealBtn).toBeDisabled();
    expect(screen.getByText("Minimum bet is 20 chips")).toBeInTheDocument();

    // Clicking +250 sets exact 250 (NOT 270)
    fireEvent.click(screen.getByRole("button", { name: "Add 250 chips" }));
    expect(screen.getByRole("button", { name: /Deal · 250/i })).toBeEnabled();

    // Custom bet numeric input updates wager cleanly
    const customInput = screen.getByLabelText("Custom bet amount");
    fireEvent.change(customInput, { target: { value: "120" } });
    expect(screen.getByRole("button", { name: /Deal · 120/i })).toBeEnabled();

    // Drag-to-bet dropzone adds chip denomination
    const dropCircle = screen.getByTestId("bj-betting-circle");
    fireEvent.drop(dropCircle, {
      dataTransfer: {
        getData: () => "50"
      }
    });
    expect(screen.getByRole("button", { name: /Deal · 170/i })).toBeEnabled();

    // Verify clay chip stack decomposition
    expect(decomposeChips(170)).toEqual([100, 50, 20]);
  });

  it("PokerTable stages all-in community card runout street-by-street with Skip and non-blocking Deal Now footer", () => {
    vi.useFakeTimers();

    const pkMatch = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "Hero" },
        { playerId: "p2", displayName: "Bot Nova" }
      ],
      { matchId: "pk-runout", seed: 42 }
    );
    const preFlopView = filterStateForPlayer(pkMatch.state, "p1");
    expect(preFlopView.casino?.poker?.communityCards).toHaveLength(0);

    const { rerender, container } = render(
      <PokerTable
        state={preFlopView}
        room={null}
        isSubmitting={false}
        onSubmitIntent={vi.fn(async () => true)}
      />
    );

    // Simulate jump straight from Pre-Flop playing (0 board cards) -> all-in hand_settlement (5 board cards)
    const runoutCards = [
      makeCard("b1", "A", "spades", 14),
      makeCard("b2", "K", "hearts", 13),
      makeCard("b3", "Q", "clubs", 12),
      makeCard("b4", "J", "diamonds", 11),
      makeCard("b5", "10", "spades", 10)
    ];
    const settledView = structuredClone(preFlopView);
    settledView.phase = "hand_settlement";
    settledView.casino!.poker!.allInPlayerIds = ["p1", "p2"];
    settledView.casino!.poker!.communityCards = runoutCards;
    const p1Hole = [
      makeCard("h1", "9", "spades", 9),
      makeCard("h2", "9", "hearts", 9)
    ];
    const p2Hole = [
      makeCard("h3", "2", "clubs", 2),
      makeCard("h4", "3", "diamonds", 3)
    ];
    settledView.casino!.poker!.revealedHands = {
      p1: {
        cards: p1Hole,
        evaluation: evaluateBestPokerHand([...p1Hole, ...runoutCards])
      },
      p2: {
        cards: p2Hole,
        evaluation: evaluateBestPokerHand([...p2Hole, ...runoutCards])
      }
    };
    settledView.casino!.settlement = {
      handNumber: 1,
      headline: "Hero wins 200 chips",
      entries: [
        {
          playerId: "p1",
          displayName: "Hero",
          netDelta: 100,
          chipsAfter: 1100,
          outcomeLabel: "Won",
          wonAmount: 200
        },
        {
          playerId: "p2",
          displayName: "Bot Nova",
          netDelta: -100,
          chipsAfter: 900,
          outcomeLabel: "Lost",
          wonAmount: 0
        }
      ]
    };

    rerender(
      <PokerTable
        state={settledView}
        room={null}
        isSubmitting={false}
        onSubmitIntent={vi.fn(async () => true)}
      />
    );

    // Immediately shows ALL-IN RUNOUT badge & non-blocking Deal Now footer while hiding winner banner
    expect(screen.getByText("ALL-IN RUNOUT")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Deal Now/i })).toBeInTheDocument();
    expect(screen.queryByText("Hero wins 200 chips")).not.toBeInTheDocument();
    // 0 community cards revealed initially during runout staging
    expect(container.querySelectorAll("[aria-hidden='true'].border-dashed")).toHaveLength(5);

    // Advance 500ms -> Flop (3 cards revealed)
    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(screen.getByText("Flop")).toBeInTheDocument();
    expect(container.querySelectorAll("[aria-hidden='true'].border-dashed")).toHaveLength(2);

    // Skip immediately reveals all 5 cards and showdown banner
    fireEvent.click(screen.getByRole("button", { name: /Skip/i }));
    expect(screen.getByText("Hero wins 200 chips")).toBeInTheDocument();
    expect(screen.queryByText("ALL-IN RUNOUT")).not.toBeInTheDocument();
  });
});
