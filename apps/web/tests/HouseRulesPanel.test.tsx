import { MURLAN_PRESET } from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HouseRulesPanel } from "../src/components/lobby/HouseRulesPanel.js";

describe("HouseRulesPanel", () => {
  it("renders dynamic Murlan house rules and invokes onUpdateRule for host", () => {
    const onUpdateRule = vi.fn();
    render(
      <HouseRulesPanel
        definitions={MURLAN_PRESET.houseRules}
        appliedValues={{
          rounds: 3,
          cardExchangeEnabled: true,
          bombsEnabled: true,
          minStraightLength: 5,
          includeJokers: true,
          forceThreeOfSpadesStart: true,
          lockoutOnPass: true,
          decksCount: 1
        }}
        isHost={true}
        onUpdateRule={onUpdateRule}
      />
    );

    expect(screen.getByText("Match Rounds")).toBeInTheDocument();
    expect(
      screen.getByText("Bombs (4-of-a-Kind & Straight Flush)")
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "1 Round (Quick)" }));
    expect(onUpdateRule).toHaveBeenCalledWith("rounds", 1);

    fireEvent.click(
      screen.getByRole("switch", {
        name: "Bombs (4-of-a-Kind & Straight Flush)"
      })
    );
    expect(onUpdateRule).toHaveBeenCalledWith("bombsEnabled", false);
  });

  it("disables controls and shows host hint when viewer is not host", () => {
    const onUpdateRule = vi.fn();
    render(
      <HouseRulesPanel
        definitions={MURLAN_PRESET.houseRules}
        appliedValues={{ rounds: 5 }}
        isHost={false}
        onUpdateRule={onUpdateRule}
      />
    );

    expect(screen.getByText("Host configures rules")).toBeInTheDocument();
    expect(screen.getByText("Modified")).toBeInTheDocument();

    const bombsSwitch = screen.getByRole("switch", {
      name: "Bombs (4-of-a-Kind & Straight Flush)"
    });
    expect(bombsSwitch).toBeDisabled();
  });
});
