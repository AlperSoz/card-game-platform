import {
  applyHouseRules,
  createMatch,
  filterStateForPlayer,
  MURLAN_PRESET,
  TEXAS_HOLDEM_PRESET
} from "@talo/engine";
import type { PresetSummary } from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PokerTable } from "../src/components/casino/PokerTable.js";
import { PublicLobbyCard } from "../src/components/lobby/PublicLobbyCard.js";
import { PlayerHand } from "../src/components/table/PlayerHand.js";
import { PresetLibraryView } from "../src/views/PresetLibraryView.js";

describe("Phase 15 — Card Fan Fix, Poker Fold Disable, Friend Pinning & Community Hub", () => {
  it("keeps monotonic left-to-right zIndex when selecting a card in a 27-card Murlan hand", () => {
    const cards = Array.from({ length: 27 }, (_, i) => ({
      instanceId: `c-${i}`,
      templateId: `t-${i}`,
      name: `Card ${i}`,
      rank: String((i % 9) + 3),
      rankValue: (i % 9) + 3,
      suit: "spades",
      color: "black",
      effects: [],
      tags: ["standard"]
    }));

    const { container } = render(
      <PlayerHand
        cards={cards}
        selectedCardIds={["c-2"]}
        sortMode="rank_asc"
        openingRequiredCardId={null}
        onToggleCard={vi.fn()}
        onClearSelection={vi.fn()}
        onChangeSortMode={vi.fn()}
      />
    );

    const wrappers = Array.from(
      container.querySelectorAll(".shrink-0")
    ) as HTMLElement[];
    // Selected card c-2 MUST stay underneath c-3 so c-3 remains clickable!
    const zSelected = Number(wrappers[2]?.style.zIndex);
    const zNext = Number(wrappers[3]?.style.zIndex);
    expect(zSelected).toBe(3);
    expect(zNext).toBe(4);
    expect(zNext).toBeGreaterThan(zSelected);
  });

  it("disables Poker Fold button when Check is free (toCall === 0)", () => {
    const def = applyHouseRules(TEXAS_HOLDEM_PRESET, { format: "cash" }).definition;
    const match = createMatch(
      def,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" }
      ],
      { matchId: "pk-fold-disable", seed: 11 }
    );
    // Simulate BB facing no raise (toCall === 0)
    const state = match.state;
    const bbId = state.casino!.poker!.bigBlindPlayerId!;
    state.currentTurnIndex = state.players.findIndex((p) => p.playerId === bbId);
    const bbSeat = state.casino!.seats.find((s) => s.playerId === bbId)!;
    bbSeat.currentBet = state.casino!.poker!.currentBetToMatch;
    const view = filterStateForPlayer(state, bbId);

    render(
      <PokerTable
        state={view}
        room={null}
        isSubmitting={false}
        onSubmitIntent={vi.fn().mockResolvedValue(true)}
      />
    );
    expect(screen.getByRole("button", { name: /Fold/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Check/i })).toBeEnabled();
  });

  it("renders Friend badge on PublicLobbyCard when isFriendTable is true", () => {
    render(
      <PublicLobbyCard
        lobby={{
          roomId: "r-friend",
          name: "Friday Murlan",
          presetId: MURLAN_PRESET.meta.id,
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
          hostPlayerId: "u-friend",
          hostDisplayName: "Alice",
          seatedPlayerIds: ["u-friend"],
          createdAt: "2026-12-21T00:00:00Z"
        }}
        isFavorite={false}
        isFriendTable={true}
        onToggleFavorite={vi.fn()}
        onJoin={vi.fn()}
        onWatch={vi.fn()}
      />
    );
    expect(screen.getByText("Friend")).toBeInTheDocument();
  });

  it("sorts custom Studio games by Popular / Most Played and invokes upvote handler", () => {
    const onToggleLike = vi.fn();
    const presets: PresetSummary[] = [
      {
        id: "game_a",
        shareCode: "AAAA1111",
        source: "custom",
        name: "Alpha Game",
        description: "Low likes, high plays",
        version: "1.0.0",
        category: "classic",
        minPlayers: 2,
        maxPlayers: 4,
        houseRules: [],
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-02T00:00:00Z",
        authorPlayerId: "a",
        authorDisplayName: "Alice",
        authorUsername: "alice",
        likeCount: 1,
        likedByMe: false,
        playCount: 50
      },
      {
        id: "game_b",
        shareCode: "BBBB2222",
        source: "custom",
        name: "Beta Game",
        description: "High likes, fewer plays",
        version: "1.0.0",
        category: "classic",
        minPlayers: 2,
        maxPlayers: 4,
        houseRules: [],
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
        authorPlayerId: "b",
        authorDisplayName: "Bob",
        authorUsername: "bob",
        likeCount: 12,
        likedByMe: true,
        playCount: 10
      }
    ];

    render(
      <PresetLibraryView
        presetsOverride={presets}
        onToggleLike={onToggleLike}
      />
    );

    // Sort by Popular -> Beta Game first
    fireEvent.change(screen.getByLabelText("Sort presets"), {
      target: { value: "popular" }
    });
    const headingsPopular = screen.getAllByRole("heading", { level: 2 });
    expect(headingsPopular[0]?.textContent).toBe("Beta Game");

    // Sort by Most Played -> Alpha Game first
    fireEvent.change(screen.getByLabelText("Sort presets"), {
      target: { value: "most_played" }
    });
    const headingsPlayed = screen.getAllByRole("heading", { level: 2 });
    expect(headingsPlayed[0]?.textContent).toBe("Alpha Game");

    fireEvent.click(screen.getByRole("button", { name: "Upvote Alpha Game" }));
    expect(onToggleLike).toHaveBeenCalledWith("game_a");
  });
});
