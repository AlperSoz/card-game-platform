import {
  BLACKJACK_PRESET,
  createMatch,
  filterStateForPlayer,
  PRESIDENT_PRESET,
  TEXAS_HOLDEM_PRESET
} from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HouseRulesPanel } from "../src/components/lobby/HouseRulesPanel.js";
import { PlayerHand } from "../src/components/table/PlayerHand.js";
import { TableInfoDrawer } from "../src/components/table/TableInfoDrawer.js";
import {
  cloneGameDefinition,
  diagnoseGameDefinition,
  generateStandard52Cards
} from "../src/lib/builder-utils.js";

describe("Phase 16 — Custom Buy-Ins, Accurate Rules, Mobile 2-Row Hand & Builder Parity", () => {
  const originalClientWidth = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    "clientWidth"
  );

  afterEach(() => {
    if (originalClientWidth) {
      Object.defineProperty(
        HTMLElement.prototype,
        "clientWidth",
        originalClientWidth
      );
    }
  });

  it("renders numeric startingChips input and quick-pick buttons in HouseRulesPanel", () => {
    const onUpdateRule = vi.fn();
    render(
      <HouseRulesPanel
        definitions={BLACKJACK_PRESET.houseRules}
        appliedValues={{ startingChips: 1000 }}
        isHost={true}
        onUpdateRule={onUpdateRule}
      />
    );

    const chipsInput = screen.getByRole("spinbutton", {
      name: /Starting Chips/i
    }) as HTMLInputElement;
    expect(chipsInput.value).toBe("1000");

    fireEvent.change(chipsInput, { target: { value: "3500" } });
    expect(onUpdateRule).toHaveBeenCalledWith("startingChips", 3500);

    fireEvent.click(screen.getByRole("button", { name: "5,000" }));
    expect(onUpdateRule).toHaveBeenCalledWith("startingChips", 5000);
  });

  it("shows President-accurate rules in TableInfoDrawer without false Bombs or lockout claims", () => {
    const match = createMatch(
      PRESIDENT_PRESET,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" },
        { playerId: "p3", displayName: "Cara" }
      ],
      { matchId: "pres-rules-check", seed: 7 }
    );
    const view = filterStateForPlayer(match.state, "p1");

    render(
      <TableInfoDrawer
        activeTab="rules"
        onChangeTab={vi.fn()}
        onClose={vi.fn()}
        state={view}
        definition={PRESIDENT_PRESET}
        room={null}
        recentEvents={[]}
      />
    );

    expect(screen.queryByText(/Bombs:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/locked out until the trick clears/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Clear Pile:/i)).toBeInTheDocument();
    expect(screen.getByText(/Four-of-a-Rank Burn:/i)).toBeInTheDocument();
    expect(screen.getByText(/jump back in on the next play/i)).toBeInTheDocument();
  });

  it("uses adaptive 2-row layout for large hands on narrow mobile widths", () => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get() {
        return 390;
      }
    });

    const cards = Array.from({ length: 27 }, (_, i) => ({
      instanceId: `m-${i}`,
      templateId: `mt-${i}`,
      name: `Card ${i}`,
      rank: String((i % 13) + 1),
      rankValue: (i % 13) + 1,
      suit: "hearts",
      color: "red",
      effects: [],
      tags: ["standard"]
    }));

    render(
      <PlayerHand
        cards={cards}
        selectedCardIds={[]}
        sortMode="rank_asc"
        openingRequiredCardId={null}
        onToggleCard={vi.fn()}
        onClearSelection={vi.fn()}
        onChangeSortMode={vi.fn()}
      />
    );

    expect(screen.getByTestId("player-hand-two-row")).toBeInTheDocument();
  });

  it("produces zero false chip_stack warnings for cloned Hold'em and uses standard 52-card rank values", () => {
    const clonedHoldem = cloneGameDefinition(
      TEXAS_HOLDEM_PRESET,
      new Set<string>()
    );
    const diag = diagnoseGameDefinition(clonedHoldem, {
      mode: "create",
      existingIds: new Set<string>()
    });

    expect(diag.isValid).toBe(true);
    expect(
      diag.warnings.some((w) => w.path === "roundRules.scoring.mode")
    ).toBe(false);

    const standard52 = generateStandard52Cards();
    expect(standard52).toHaveLength(52);
    const twoOfSpades = standard52.find(
      (c) => c.rank === "2" && c.suit === "spades"
    );
    expect(twoOfSpades?.rankValue).toBe(2);
  });
});
