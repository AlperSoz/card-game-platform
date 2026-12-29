import {
  BLACKJACK_PRESET,
  COLOR_RUSH_PRESET,
  createMatch,
  filterStateForPlayer,
  MURLAN_PRESET,
  TEXAS_HOLDEM_PRESET,
  type CardInstance
} from "@talo/engine";
import type { PresetSummary } from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BlackjackTable } from "../src/components/casino/BlackjackTable.js";
import { PokerTable } from "../src/components/casino/PokerTable.js";
import { CreateRoomModal } from "../src/components/lobby/CreateRoomModal.js";
import { HouseRulesDesignerTab } from "../src/components/studio/HouseRulesDesignerTab.js";
import { ActionBar } from "../src/components/table/ActionBar.js";
import {
  getDisplayInitials,
  OpponentSeat
} from "../src/components/table/OpponentSeat.js";
import { PlayerHand } from "../src/components/table/PlayerHand.js";
import { WildPickerModal } from "../src/components/table/WildPickerModal.js";
import { isColorOnlyHand, sortHand } from "../src/lib/hand-utils.js";
import { useAppStore } from "../src/store/useAppStore.js";

const PRESET_SUMMARIES: PresetSummary[] = [
  {
    id: "murlan",
    shareCode: null,
    source: "builtin",
    name: "Murlan",
    description: "Classic climbing",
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
    id: "color_rush",
    shareCode: null,
    source: "builtin",
    name: "Color Rush",
    description: "Color matching",
    version: "1.0.0",
    category: "classic",
    minPlayers: 2,
    maxPlayers: 6,
    houseRules: COLOR_RUSH_PRESET.houseRules,
    createdAt: null,
    updatedAt: null,
    authorPlayerId: null,
    authorDisplayName: null,
    authorUsername: null,
    likeCount: 0,
    likedByMe: false,
    playCount: 0
  }
];

function makeColorCard(id: string, color: string, rankValue: number): CardInstance {
  return {
    instanceId: id,
    templateId: id,
    name: `${color} ${rankValue}`,
    rank: String(rankValue),
    rankValue,
    suit: null,
    color,
    effects: [],
    tags: ["number"]
  };
}

describe("Phase 6 Track A UX fixes & Track B Casino tables", () => {
  afterEach(() => {
    useAppStore.setState({
      session: null,
      presets: [],
      room: null,
      matchState: null
    });
  });

  it("CreateRoomModal keeps edited name, preset, and bot count when switching presets", () => {
    useAppStore.setState({
      session: {
        playerId: "p1",
        displayName: "Alper",
        token: "tok",
        accountKind: "guest",
        username: null,
        role: "user"
      },
      presets: PRESET_SUMMARIES
    });

    render(
      <CreateRoomModal
        isOpen={true}
        initialPresetId="murlan"
        onClose={vi.fn()}
      />
    );

    const nameInput = screen.getByLabelText("Room Name") as HTMLInputElement;
    fireEvent.change(nameInput, { target: { value: "Friday Game Night" } });
    fireEvent.click(screen.getByRole("button", { name: "Increase AI bots" }));
    fireEvent.click(screen.getByRole("button", { name: "casual" }));

    // Switch preset to Color Rush -> must NOT reset name, bot count, or snap back to Murlan
    fireEvent.click(screen.getByText("Color Rush"));
    expect(nameInput.value).toBe("Friday Game Night");
    expect(screen.getByText("1")).toBeInTheDocument();
  });

  it("Color Rush sorts strictly by color without interleaving and labels sort button 'Color'", () => {
    const cards = [
      makeColorCard("g2", "green", 2),
      makeColorCard("r5", "red", 5),
      makeColorCard("b1", "blue", 1),
      makeColorCard("r2", "red", 2),
      makeColorCard("g1", "green", 1)
    ];

    expect(isColorOnlyHand(cards, COLOR_RUSH_PRESET)).toBe(true);
    const sorted = sortHand(cards, "suit", true);
    expect(sorted.map((c) => c.instanceId)).toEqual(["b1", "r2", "r5", "g1", "g2"].sort((a, b) => {
      const order: Record<string, number> = { r: 0, b: 1, g: 2 };
      const diff = (order[a[0]!] ?? 9) - (order[b[0]!] ?? 9);
      return diff !== 0 ? diff : Number(a[1]) - Number(b[1]);
    }));

    render(
      <PlayerHand
        cards={sorted}
        selectedCardIds={[]}
        sortMode="suit"
        colorOnly={true}
        openingRequiredCardId={null}
        onToggleCard={vi.fn()}
        onClearSelection={vi.fn()}
        onChangeSortMode={vi.fn()}
      />
    );
    expect(screen.getByRole("button", { name: "Color" })).toBeInTheDocument();
  });

  it("ActionBar disables Draw Card after drawing and highlights Pass", () => {
    const { state } = createMatch(
      COLOR_RUSH_PRESET,
      [
        { playerId: "p1", displayName: "One" },
        { playerId: "p2", displayName: "Two" }
      ],
      { matchId: "cr-post-draw", seed: 11 }
    );
    state.hasDrawnThisTurn = true;
    const view = filterStateForPlayer(state, "p1");

    render(
      <ActionBar
        state={view}
        definition={COLOR_RUSH_PRESET}
        selectedCount={0}
        isSubmitting={false}
        onPlay={vi.fn()}
        onPass={vi.fn()}
        onDraw={vi.fn()}
      />
    );

    const drawBtn = screen.getByRole("button", { name: /Drew Card/i });
    const passBtn = screen.getByRole("button", { name: "Pass" });
    expect(drawBtn).toBeDisabled();
    expect(passBtn).not.toBeDisabled();
  });

  it("OpponentSeat generates distinct bot initials", () => {
    expect(getDisplayInitials("Bot Nova")).toBe("BN");
    expect(getDisplayInitials("Bot Orion")).toBe("BO");
    expect(getDisplayInitials("Bot Atlas")).toBe("BA");

    const { container } = render(
      <OpponentSeat
        player={{
          playerId: "b1",
          displayName: "Bot Nova",
          seatIndex: 1,
          handCount: 5,
          hasPassed: false,
          finishedPlacement: null,
          score: 0,
          roundPlacements: []
        }}
        isCurrentTurn={true}
        isConnected={true}
        isBot={true}
      />
    );
    expect(
      container.querySelector('[data-avatar-variant="compact"]')
    ).not.toBeNull();
    expect(screen.getByText("Thinking…")).toBeInTheDocument();
  });

  it("WildPickerModal displays remaining hand counts per color", () => {
    render(
      <WildPickerModal
        isOpen={true}
        target="color"
        choices={["red", "blue", "green", "gold"]}
        remainingCounts={{ red: 3, blue: 0, green: 2, gold: 1 }}
        onSelect={vi.fn()}
        onCancel={vi.fn()}
      />
    );
    expect(screen.getByText("3")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("HouseRulesDesignerTab preserves input focus while editing Rule ID", () => {
    let current = structuredClone(MURLAN_PRESET);
    const { rerender } = render(
      <HouseRulesDesignerTab
        draft={current}
        onChange={(updater) => {
          current = updater(current);
          rerender(
            <HouseRulesDesignerTab
              draft={current}
              onChange={(u) => {
                current = u(current);
              }}
            />
          );
        }}
      />
    );

    const ruleIdInputs = screen.getAllByDisplayValue(current.houseRules[0]!.id);
    const input = ruleIdInputs[0]!;
    input.focus();
    fireEvent.change(input, { target: { value: "rounds_custom" } });
    expect(document.activeElement).toBe(input);
  });

  it("renders BlackjackTable betting rack and PokerTable community board cleanly", () => {
    const bjMatch = createMatch(
      BLACKJACK_PRESET,
      [{ playerId: "p1", displayName: "Hero" }],
      { matchId: "bj-ui", seed: 1 }
    );
    const bjView = filterStateForPlayer(bjMatch.state, "p1");
    render(
      <BlackjackTable
        state={bjView}
        room={null}
        definition={BLACKJACK_PRESET}
        isSubmitting={false}
        onSubmitIntent={vi.fn(async () => true)}
      />
    );
    expect(screen.getByText("Dealer")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Deal ·/i })).toBeInTheDocument();

    const pkMatch = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "Hero" },
        { playerId: "p2", displayName: "Bot Nova" }
      ],
      { matchId: "pk-ui", seed: 2 }
    );
    const pkView = filterStateForPlayer(pkMatch.state, "p1");
    render(
      <PokerTable
        state={pkView}
        room={null}
        isSubmitting={false}
        onSubmitIntent={vi.fn(async () => true)}
      />
    );
    expect(screen.getByText("Pre-Flop")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Fold" })).toBeInTheDocument();
  });
});
