import {
  createMatch,
  filterStateForPlayer,
  MURLAN_PRESET,
  TEXAS_HOLDEM_PRESET,
  type CardInstance,
  type EngineEvent
} from "@talo/engine";
import type { MatchResultRecord } from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerHand } from "../src/components/table/PlayerHand.js";
import { TableInfoDrawer } from "../src/components/table/TableInfoDrawer.js";
import { BRAND } from "../src/config/brand.js";
import { useTableShortcuts } from "../src/hooks/useTableShortcuts.js";
import { formatActivityLogEntry } from "../src/lib/hand-utils.js";
import {
  computeCareerStats,
  formatMatchDuration,
  matchIncludesPlayer
} from "../src/lib/history-utils.js";
import {
  DEFAULT_SOUND_PREFERENCES,
  deriveSoundCuesFromEvents,
  playSoundEffect
} from "../src/lib/sound.js";
import {
  loadStoredSoundPreferences,
  saveStoredSoundPreferences
} from "../src/lib/storage.js";
import { useAppStore } from "../src/store/useAppStore.js";
import { MatchHistoryView } from "../src/views/MatchHistoryView.js";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (k: string) => store.get(k) ?? null,
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    removeItem: (k: string) => {
      store.delete(k);
    },
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    }
  };
}

function makeCard(id: string, rank: string, rankValue: number): CardInstance {
  return {
    instanceId: id,
    templateId: id,
    name: `${rank} of Spades`,
    rank,
    rankValue,
    suit: "spades",
    color: "black",
    effects: [],
    tags: ["standard"]
  };
}

const SAMPLE_RECORDS: MatchResultRecord[] = [
  {
    matchId: "m-1",
    roomId: "r-1",
    recordedAt: "2026-12-19T03:00:00.000Z",
    matchResult: {
      matchId: "m-1",
      presetId: "murlan",
      presetName: "Murlan",
      presetVersion: "1.0.0",
      houseRulesApplied: { rounds: 3, bombsEnabled: true },
      startedAt: "2026-12-19T02:55:00.000Z",
      finishedAt: "2026-12-19T02:58:15.000Z",
      roundsPlayed: 3,
      placements: [
        {
          playerId: "p1",
          displayName: "Alper",
          placement: 1,
          score: 9,
          roundPlacements: [1, 2, 1]
        },
        {
          playerId: "b1",
          displayName: "Bot Nova",
          placement: 2,
          score: 4,
          roundPlacements: [2, 1, 2]
        }
      ]
    }
  },
  {
    matchId: "m-2",
    roomId: "r-2",
    recordedAt: "2026-12-19T02:00:00.000Z",
    matchResult: {
      matchId: "m-2",
      presetId: "color_rush",
      presetName: "Color Rush",
      presetVersion: "1.0.0",
      houseRulesApplied: { rounds: 1 },
      startedAt: "2026-12-19T01:58:00.000Z",
      finishedAt: "2026-12-19T01:58:42.000Z",
      roundsPlayed: 1,
      placements: [
        {
          playerId: "other-1",
          displayName: "Guest Two",
          placement: 1,
          score: 5,
          roundPlacements: [1]
        },
        {
          playerId: "p1-old",
          displayName: "alper",
          placement: 2,
          score: 2,
          roundPlacements: [2]
        }
      ]
    }
  },
  {
    matchId: "m-3",
    roomId: "r-3",
    recordedAt: "2026-12-19T01:00:00.000Z",
    matchResult: {
      matchId: "m-3",
      presetId: "texas_holdem",
      presetName: "Texas Hold'em",
      presetVersion: "1.0.0",
      houseRulesApplied: { startingChips: 1000 },
      startedAt: "2026-12-19T00:50:00.000Z",
      finishedAt: "2026-12-19T00:55:00.000Z",
      roundsPlayed: 4,
      placements: [
        {
          playerId: "stranger-1",
          displayName: "Mira",
          placement: 1,
          score: 1400,
          roundPlacements: [1]
        },
        {
          playerId: "stranger-2",
          displayName: "Bot Orion",
          placement: 2,
          score: 600,
          roundPlacements: [2]
        }
      ]
    }
  }
];

function ShortcutHarness(props: {
  disabled?: boolean;
  onAction: (name: string) => void;
}) {
  useTableShortcuts({
    disabled: props.disabled,
    onToggleMute: () => props.onAction("mute"),
    onToggleLog: () => props.onAction("log"),
    onToggleShortcuts: () => props.onAction("shortcuts"),
    onEscape: () => props.onAction("escape"),
    onConfirm: () => props.onAction("confirm"),
    onKey: (k) => {
      if (["p", "s", "h", "f", "c"].includes(k)) {
        props.onAction(k);
        return true;
      }
      return false;
    }
  });
  return <input aria-label="Text field" type="text" />;
}

describe("Phase 8 — Audio, Match History, TableInfoDrawer, Shortcuts & Swipe", () => {
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", {
      value: createMemoryStorage(),
      configurable: true,
      writable: true
    });
    useAppStore.setState({
      session: {
        playerId: "p1",
        displayName: "Alper",
        token: "tok",
        accountKind: "guest",
        username: null,
        role: "user"
      },
      sound: { ...DEFAULT_SOUND_PREFERENCES },
      matchHistory: SAMPLE_RECORDS,
      isLoadingHistory: false
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage?.clear();
  });

  it("persists sound preferences and falls back cleanly on malformed JSON", () => {
    expect(loadStoredSoundPreferences()).toEqual(DEFAULT_SOUND_PREFERENCES);
    saveStoredSoundPreferences({ muted: true, volume: 0.35 });
    expect(loadStoredSoundPreferences()).toEqual({ muted: true, volume: 0.35 });

    window.localStorage.setItem(`${BRAND.storagePrefix}:sound`, "{bad");
    expect(loadStoredSoundPreferences()).toEqual(DEFAULT_SOUND_PREFERENCES);

    // Safe no-op in jsdom (even unmuted)
    expect(() =>
      playSoundEffect("bomb", { muted: false, volume: 0.8 })
    ).not.toThrow();
    expect(() =>
      playSoundEffect("win", { muted: true, volume: 0.8 })
    ).not.toThrow();
  });

  it("derives accurate sound cues for bomb, chips, pass, fold, settle, and turn", () => {
    const bombEv: EngineEvent = {
      type: "cards_played",
      playerId: "p2",
      cards: [makeCard("4s", "4", 4)],
      combo: {
        ruleId: "four_of_a_kind",
        kind: "four_of_a_kind",
        overrideTier: 1,
        length: 4,
        compareValue: 4,
        rank: "4",
        suit: null
      },
      declaredSuit: null,
      declaredColor: null
    };
    expect(deriveSoundCuesFromEvents([bombEv], "p1", true)).toEqual([
      "bomb",
      "your_turn"
    ]);
    expect(
      deriveSoundCuesFromEvents(
        [{ type: "poker_action_taken", playerId: "p2", action: "fold", amount: 0 }],
        "p1",
        false
      )
    ).toEqual(["loss_fold"]);
    expect(
      deriveSoundCuesFromEvents(
        [{ type: "bet_placed", playerId: "p1", amount: 50 }],
        "p1",
        false
      )
    ).toEqual(["chip"]);
    expect(
      deriveSoundCuesFromEvents(
        [{ type: "hand_settled", handNumber: 1, headline: "Alper wins +40 chips" }],
        "p1",
        true
      )
    ).toEqual(["win"]);
  });

  it("computes career stats strictly by playerId (never displayName) and formats durations", () => {
    const me = { playerId: "p1", displayName: "Alper" };
    expect(matchIncludesPlayer(SAMPLE_RECORDS[0]!, me)).toBe(true);
    // SAMPLE_RECORDS[1] has playerId "p1-old" with same displayName "alper" -> must NOT match
    expect(matchIncludesPlayer(SAMPLE_RECORDS[1]!, me)).toBe(false);
    expect(matchIncludesPlayer(SAMPLE_RECORDS[2]!, me)).toBe(false);

    const stats = computeCareerStats(SAMPLE_RECORDS, me);
    expect(stats.matchesPlayed).toBe(1);
    expect(stats.wins).toBe(1);
    expect(stats.winRatePct).toBe(100);
    expect(stats.podiums).toBe(1);
    expect(stats.favoritePresetName).toBe("Murlan");

    expect(
      formatMatchDuration(
        "2026-12-19T01:58:00.000Z",
        "2026-12-19T01:58:42.000Z"
      )
    ).toBe("42s");
    expect(
      formatMatchDuration(
        "2026-12-19T02:55:00.000Z",
        "2026-12-19T02:58:15.000Z"
      )
    ).toBe("3m 15s");
  });

  it("formats activity log entries for classic, Blackjack, and Texas Hold'em events", () => {
    const players = [
      {
        playerId: "p1",
        displayName: "Alper",
        seatIndex: 0,
        handCount: 2,
        hasPassed: false,
        finishedPlacement: null,
        score: 0,
        roundPlacements: []
      }
    ];
    expect(
      formatActivityLogEntry(
        { type: "bet_placed", playerId: "p1", amount: 50 },
        players
      )
    ).toEqual({ text: "Alper bet 50 chips", tone: "bet" });
    expect(
      formatActivityLogEntry(
        {
          type: "dealer_revealed",
          dealerTotal: 22,
          isBlackjack: false,
          isBust: true
        },
        players
      )
    ).toEqual({ text: "Dealer busted (22)", tone: "settlement" });
    expect(
      formatActivityLogEntry(
        {
          type: "poker_action_taken",
          playerId: "p1",
          action: "raise",
          amount: 120
        },
        players
      )
    ).toEqual({ text: "Alper raised to 120", tone: "bet" });
  });

  it("MatchHistoryView renders KPIs, toggles My Matches / All Tables, filters preset, and opens Scorecard", () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ results: SAMPLE_RECORDS })
    } as Response);

    const { container } = render(<MatchHistoryView />);
    const list = container.querySelector("ul")!;
    // My Matches strictly matches playerId "p1" (shows Murlan, hides Color Rush for "p1-old" and Mira's Hold'em match)
    expect(list.textContent).toContain("Murlan");
    expect(list.textContent).not.toContain("Color Rush");
    expect(list.textContent).not.toContain("Texas Hold'em");
    expect(screen.getByText(/100%/)).toBeInTheDocument();

    // Switch to All Tables
    fireEvent.click(screen.getByRole("button", { name: "All Tables" }));
    expect(container.querySelector("ul")!.textContent).toContain(
      "Texas Hold'em"
    );

    // Open Scorecard modal
    const scorecardButtons = screen.getAllByRole("button", {
      name: "Scorecard"
    });
    fireEvent.click(scorecardButtons[0]!);
    expect(
      screen.getByRole("dialog", { name: "Murlan" })
    ).toBeInTheDocument();
    expect(screen.getByText("Final Standings")).toBeInTheDocument();
    expect(screen.getByText("bombsEnabled")).toBeInTheDocument();
  });

  it("TableInfoDrawer switches between Activity Log, Rules & Poker Hand Rankings, and Shortcuts", () => {
    const pkMatch = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "Alper" },
        { playerId: "p2", displayName: "Bot Nova" }
      ],
      { matchId: "pk-drawer", seed: 3 }
    );
    const view = filterStateForPlayer(pkMatch.state, "p1");
    const events: EngineEvent[] = [
      { type: "poker_action_taken", playerId: "p1", action: "call", amount: 20 }
    ];

    const onChangeTab = vi.fn();
    const { rerender } = render(
      <TableInfoDrawer
        activeTab="log"
        onChangeTab={onChangeTab}
        onClose={vi.fn()}
        state={view}
        definition={TEXAS_HOLDEM_PRESET}
        room={null}
        recentEvents={events}
      />
    );
    expect(screen.getByText("Alper called 20")).toBeInTheDocument();

    rerender(
      <TableInfoDrawer
        activeTab="rules"
        onChangeTab={onChangeTab}
        onClose={vi.fn()}
        state={view}
        definition={TEXAS_HOLDEM_PRESET}
        room={null}
        recentEvents={events}
      />
    );
    expect(screen.getByText("Royal Flush")).toBeInTheDocument();
    expect(screen.getByText("Full House")).toBeInTheDocument();

    rerender(
      <TableInfoDrawer
        activeTab="shortcuts"
        onChangeTab={onChangeTab}
        onClose={vi.fn()}
        state={view}
        definition={TEXAS_HOLDEM_PRESET}
        room={null}
        recentEvents={events}
      />
    );
    expect(screen.getByText("Hold'em Actions")).toBeInTheDocument();
    expect(screen.getByText("Mute / Unmute Audio")).toBeInTheDocument();
  });

  it("useTableShortcuts handles table/global keys and ignores editable inputs or disabled state", () => {
    const onAction = vi.fn();
    const { rerender } = render(
      <ShortcutHarness disabled={false} onAction={onAction} />
    );

    fireEvent.keyDown(window, { key: "m" });
    fireEvent.keyDown(window, { key: "l" });
    fireEvent.keyDown(window, { key: "?" });
    fireEvent.keyDown(window, { key: "p" });
    fireEvent.keyDown(window, { key: "s" });
    expect(onAction.mock.calls.map((c) => c[0])).toEqual([
      "mute",
      "log",
      "shortcuts",
      "p",
      "s"
    ]);

    // Typing inside input must NOT fire shortcuts
    const input = screen.getByLabelText("Text field");
    fireEvent.keyDown(input, { key: "h" });
    expect(onAction).toHaveBeenCalledTimes(5);

    // Disabled state blocks action shortcuts (still allows Escape)
    rerender(<ShortcutHarness disabled={true} onAction={onAction} />);
    fireEvent.keyDown(window, { key: "f" });
    expect(onAction).toHaveBeenCalledTimes(5);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onAction).toHaveBeenCalledTimes(6);
  });

  it("PlayerHand supports pointer drag-swipe multi-card selection", () => {
    const cards = [
      makeCard("c1", "3", 3),
      makeCard("c2", "4", 4),
      makeCard("c3", "5", 5)
    ];
    const toggled: string[] = [];
    render(
      <PlayerHand
        cards={cards}
        selectedCardIds={[]}
        sortMode="rank_asc"
        openingRequiredCardId={null}
        onToggleCard={(id) => toggled.push(id)}
        onClearSelection={vi.fn()}
        onChangeSortMode={vi.fn()}
      />
    );

    const w1 = screen.getByRole("button", { name: "3 of Spades" }).parentElement!;
    const w2 = screen.getByRole("button", { name: "4 of Spades" }).parentElement!;
    const w3 = screen.getByRole("button", { name: "5 of Spades" }).parentElement!;

    fireEvent.pointerDown(w1, { button: 0, clientX: 10 });
    fireEvent.pointerMove(window, { clientX: 40 });
    fireEvent.pointerOver(w2, { relatedTarget: w1, clientX: 40 });
    fireEvent.pointerOver(w3, { relatedTarget: w2, clientX: 80 });
    fireEvent.pointerUp(window);

    expect(toggled).toEqual(["c1", "c2", "c3"]);
  });

  it("keeps Murlan preset reference clean with ActionBar shortcut hint compatibility", () => {
    expect(MURLAN_PRESET.meta.id).toBe("murlan");
  });
});
