import { MURLAN_PRESET } from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HouseRulesPanel } from "../src/components/lobby/HouseRulesPanel.js";

describe("HouseRulesPanel", () => {
  it("renders updated Murlan house rules (target points default, no removed toggles) and invokes onUpdateRule", () => {
    const onUpdateRule = vi.fn();
    render(
      <HouseRulesPanel
        definitions={MURLAN_PRESET.houseRules}
        appliedValues={{
          matchEndMode: "target_points",
          targetPoints: 21,
          rounds: 3,
          cardExchangeEnabled: true,
          doubleJokerImmunity: true,
          bombsEnabled: true,
          minStraightLength: 5,
          lockoutOnPass: false,
          decksCount: 1
        }}
        isHost={true}
        onUpdateRule={onUpdateRule}
      />
    );

    // Core updated Murlan rules
    expect(screen.getByText("Win Condition")).toBeInTheDocument();
    expect(
      screen.getByText("Target Points", { selector: "span" })
    ).toBeInTheDocument();
    expect(screen.getByText("Double-Joker Immunity")).toBeInTheDocument();
    expect(screen.getByText("Lock Out on Pass")).toBeInTheDocument();
    expect(
      screen.getByText("Bombs (4-of-a-Kind & Straight Flush)")
    ).toBeInTheDocument();

    // Removed toggles must not appear
    expect(screen.queryByText(/Include Jokers/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Must Play 3/i)).not.toBeInTheDocument();

    // Match Rounds is hidden while Win Condition is Target Points
    expect(screen.queryByText("Match Rounds")).not.toBeInTheDocument();

    // Default states
    expect(
      screen.getByRole("switch", { name: "Double-Joker Immunity" })
    ).toBeChecked();
    expect(
      screen.getByRole("switch", { name: "Lock Out on Pass" })
    ).not.toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Fixed Rounds" }));
    expect(onUpdateRule).toHaveBeenCalledWith("matchEndMode", "fixed_rounds");

    fireEvent.click(
      screen.getByRole("switch", {
        name: "Bombs (4-of-a-Kind & Straight Flush)"
      })
    );
    expect(onUpdateRule).toHaveBeenCalledWith("bombsEnabled", false);
  });

  it("shows Match Rounds when Fixed Rounds is selected and disables controls for non-hosts", () => {
    const onUpdateRule = vi.fn();
    render(
      <HouseRulesPanel
        definitions={MURLAN_PRESET.houseRules}
        appliedValues={{ matchEndMode: "fixed_rounds", rounds: 5 }}
        isHost={false}
        onUpdateRule={onUpdateRule}
      />
    );

    expect(screen.getByText("Match Rounds")).toBeInTheDocument();
    expect(
      screen.queryByText("Target Points", { selector: "span" })
    ).not.toBeInTheDocument();
    expect(screen.getByText("Host configures rules")).toBeInTheDocument();
    expect(screen.getAllByText("Modified").length).toBeGreaterThan(0);

    const bombsSwitch = screen.getByRole("switch", {
      name: "Bombs (4-of-a-Kind & Straight Flush)"
    });
    expect(bombsSwitch).toBeDisabled();
  });
});
