import {
  applyHouseRules,
  BLACKJACK_PRESET,
  COLOR_RUSH_PRESET,
  CRAZY_EIGHTS_PRESET,
  createMatch,
  filterStateForPlayer,
  PRESIDENT_PRESET,
  TEXAS_HOLDEM_PRESET
} from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlayingCard } from "../src/components/cards/PlayingCard.js";
import { PokerTable } from "../src/components/casino/PokerTable.js";
import { HouseRulesPanel } from "../src/components/lobby/HouseRulesPanel.js";
import { MatchResultsOverlay } from "../src/components/table/MatchResultsOverlay.js";

describe("Phase 14 — Card Action Art, Conditional House Rules & Poker UI", () => {
  it("renders inline SVG artwork for Color Rush action cards and suited badges for Crazy Eights / President", () => {
    const skipCard = COLOR_RUSH_PRESET.deck.cards.find((c) => c.id === "red_skip")!;
    const wild4Card = COLOR_RUSH_PRESET.deck.cards.find((c) => c.id === "wild_draw4")!;
    const crazy8 = CRAZY_EIGHTS_PRESET.deck.cards.find((c) => c.rank === "8")!;
    const pres2 = PRESIDENT_PRESET.deck.cards.find((c) => c.rank === "2")!;

    const { container: skipC } = render(
      <PlayingCard
        card={{ ...skipCard, instanceId: "s1", templateId: skipCard.id }}
        size="lg"
      />
    );
    expect(skipC.querySelector("svg")).not.toBeNull();
    expect(skipC.textContent).toContain("Skip");

    const { container: w4C } = render(
      <PlayingCard
        card={{ ...wild4Card, instanceId: "w4", templateId: wild4Card.id }}
        size="lg"
        cardFaceIdOverride="noir-slate"
      />
    );
    expect(w4C.textContent).toContain("+4");
    expect(w4C.querySelector("svg")).not.toBeNull();

    const { container: c8C } = render(
      <PlayingCard
        card={{ ...crazy8, instanceId: "c8", templateId: crazy8.id }}
        size="md"
      />
    );
    expect(c8C.querySelector('[title="Wild"]')).not.toBeNull();

    const { container: p2C } = render(
      <PlayingCard
        card={{ ...pres2, instanceId: "p2", templateId: pres2.id }}
        size="md"
      />
    );
    expect(p2C.querySelector('[title="Clear"]')).not.toBeNull();
  });

  it("hides Cash Game rules when Tournament format is selected in HouseRulesPanel", () => {
    const cashApplied = applyHouseRules(TEXAS_HOLDEM_PRESET, { format: "cash" });
    const { rerender } = render(
      <HouseRulesPanel
        definitions={TEXAS_HOLDEM_PRESET.houseRules}
        appliedValues={cashApplied.applied}
        isHost={true}
        onUpdateRule={vi.fn()}
      />
    );
    expect(screen.getByText("Buy-In Rule")).toBeInTheDocument();
    expect(screen.queryByText("Blind Schedule")).not.toBeInTheDocument();

    const tournApplied = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "tournament"
    });
    rerender(
      <HouseRulesPanel
        definitions={TEXAS_HOLDEM_PRESET.houseRules}
        appliedValues={tournApplied.applied}
        isHost={true}
        onUpdateRule={vi.fn()}
      />
    );
    expect(screen.queryByText("Buy-In Rule")).not.toBeInTheDocument();
    expect(screen.getByText("Blind Schedule")).toBeInTheDocument();
    expect(screen.getByText("Tournament Antes")).toBeInTheDocument();
  });

  it("renders Poker buy_in controls, 1/3 Pot quick bet, and Tournament blind-level HUD pill", () => {
    const onSubmit = vi.fn().mockResolvedValue(true);

    const rangeDef = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "cash",
      buyInRule: "range"
    }).definition;
    const buyInMatch = createMatch(
      rangeDef,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" }
      ],
      { matchId: "ui-buyin", seed: 10 }
    );
    const buyInView = filterStateForPlayer(buyInMatch.state, "p1");

    const { rerender } = render(
      <PokerTable
        state={buyInView}
        room={null}
        isSubmitting={false}
        onSubmitIntent={onSubmit}
      />
    );
    expect(screen.getByText("Buy-In Range")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Buy In 1,000/i }));
    expect(onSubmit).toHaveBeenCalledWith({ type: "buy_in", amount: 1000 });

    const tournDef = applyHouseRules(TEXAS_HOLDEM_PRESET, {
      format: "tournament",
      blindSpeed: "turbo"
    }).definition;
    const tournMatch = createMatch(
      tournDef,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" }
      ],
      { matchId: "ui-tourn", seed: 20 }
    );
    const tournView = filterStateForPlayer(tournMatch.state, "p1");

    rerender(
      <PokerTable
        state={tournView}
        room={null}
        isSubmitting={false}
        onSubmitIntent={onSubmit}
      />
    );
    expect(screen.getByText(/Lvl 1 · 10\/20 · ↑3h/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "⅓ Pot" })).toBeInTheDocument();
  });

  it("formats signed Net Profit in MatchResultsOverlay", () => {
    render(
      <MatchResultsOverlay
        matchResult={{
          matchId: "m-np",
          presetId: BLACKJACK_PRESET.meta.id,
          presetName: "Texas Hold'em",
          presetVersion: "1.1.0",
          houseRulesApplied: { format: "cash" },
          startedAt: "2026-01-01T00:00:00Z",
          finishedAt: "2026-01-01T00:10:00Z",
          roundsPlayed: 6,
          placements: [
            {
              playerId: "p1",
              displayName: "Alice",
              placement: 1,
              score: 450,
              roundPlacements: [1]
            },
            {
              playerId: "p2",
              displayName: "Bob",
              placement: 2,
              score: -450,
              roundPlacements: [2]
            }
          ]
        }}
        viewerPlayerId="p1"
        isCasino={true}
        scoringMode="net_profit"
        onReturnToLobby={vi.fn()}
      />
    );
    expect(screen.getByText("+450")).toBeInTheDocument();
    expect(screen.getByText("-450")).toBeInTheDocument();
    expect(screen.getAllByText("net chips").length).toBe(2);
  });
});
