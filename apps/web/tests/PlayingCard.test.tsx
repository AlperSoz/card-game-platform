import type { CardInstance } from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { PlayingCard } from "../src/components/cards/PlayingCard.js";

describe("PlayingCard", () => {
  it("renders standard card, selection state, and click handler", () => {
    const card: CardInstance = {
      instanceId: "3_spades#1-1",
      templateId: "3_spades",
      name: "3 of Spades",
      rank: "3",
      rankValue: 3,
      suit: "spades",
      color: "black",
      effects: [],
      tags: ["standard"]
    };

    const onClick = vi.fn();
    render(
      <PlayingCard card={card} selected={true} badge="Lead" onClick={onClick} />
    );

    const btn = screen.getByRole("button", { name: "3 of Spades" });
    expect(btn).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByText("Lead")).toBeInTheDocument();

    fireEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders distinct Black Joker and Red Joker cards", () => {
    const blackJoker: CardInstance = {
      instanceId: "joker_black#1-1",
      templateId: "joker_black",
      name: "Black Joker",
      rank: "BJ",
      rankValue: 16,
      suit: null,
      color: "black",
      effects: [],
      tags: ["joker"]
    };
    const redJoker: CardInstance = {
      instanceId: "joker_red#1-1",
      templateId: "joker_red",
      name: "Red Joker",
      rank: "RJ",
      rankValue: 17,
      suit: null,
      color: "red",
      effects: [],
      tags: ["joker"]
    };

    render(
      <div>
        <PlayingCard card={blackJoker} />
        <PlayingCard card={redJoker} />
      </div>
    );

    expect(screen.getByLabelText("Black Joker")).toBeInTheDocument();
    expect(screen.getByLabelText("Red Joker")).toBeInTheDocument();
    expect(screen.getByText("Black")).toBeInTheDocument();
    expect(screen.getByText("Red")).toBeInTheDocument();
  });

  it("renders suitless action/wild cards for match_top presets", () => {
    const wild: CardInstance = {
      instanceId: "wild_color#1-1",
      templateId: "wild_color",
      name: "Wild Card",
      rank: "WILD",
      rankValue: 30,
      suit: null,
      color: null,
      effects: [{ type: "wild" }],
      tags: ["wild"]
    };

    const { container } = render(<PlayingCard card={wild} />);
    expect(screen.getByLabelText("Wild Card")).toBeInTheDocument();
    expect(screen.getByText("Wild")).toBeInTheDocument();
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(2);
  });

  it("renders custom non-standard suits and colors cleanly", () => {
    const starCard: CardInstance = {
      instanceId: "7_stars#1-1",
      templateId: "7_stars",
      name: "7 of Stars",
      rank: "7",
      rankValue: 7,
      suit: "stars",
      color: "purple",
      effects: [],
      tags: ["custom"]
    };

    render(<PlayingCard card={starCard} />);
    expect(screen.getByLabelText("7 of Stars")).toBeInTheDocument();
    expect(screen.getByText("stars")).toBeInTheDocument();
    expect(screen.getAllByText("sta").length).toBeGreaterThanOrEqual(2);
  });
});
