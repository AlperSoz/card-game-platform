import {
  createMatch,
  filterStateForPlayer,
  TEXAS_HOLDEM_PRESET,
  type CardInstance
} from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardBack } from "../src/components/cards/CardBack.js";
import { PlayingCard } from "../src/components/cards/PlayingCard.js";
import { PokerTable } from "../src/components/casino/PokerTable.js";
import { ThemePickerDrawer } from "../src/components/layout/ThemePickerDrawer.js";
import { ToastStack } from "../src/components/layout/ToastStack.js";
import { BRAND } from "../src/config/brand.js";
import {
  CARD_BACKS,
  DEFAULT_THEME_PREFERENCES,
  ROYAL_GILDED_EMBLEMS
} from "../src/config/themes.js";
import {
  loadStoredThemePreferences,
  saveStoredThemePreferences
} from "../src/lib/storage.js";
import { useAppStore } from "../src/store/useAppStore.js";

const KING_SPADES: CardInstance = {
  instanceId: "K_spades#1",
  templateId: "K_spades",
  name: "King of Spades",
  rank: "K",
  rankValue: 13,
  suit: "spades",
  color: "black",
  effects: [],
  tags: ["standard"]
};

const ACE_DIAMONDS: CardInstance = {
  instanceId: "A_diamonds#1",
  templateId: "A_diamonds",
  name: "Ace of Diamonds",
  rank: "A",
  rankValue: 14,
  suit: "diamonds",
  color: "red",
  effects: [],
  tags: ["standard"]
};

const TWO_CLUBS: CardInstance = {
  instanceId: "2_clubs#1",
  templateId: "2_clubs",
  name: "2 of Clubs",
  rank: "2",
  rankValue: 15,
  suit: "clubs",
  color: "black",
  effects: [],
  tags: ["standard"]
};

const RED_JOKER: CardInstance = {
  instanceId: "joker_red#1",
  templateId: "joker_red",
  name: "Red Joker",
  rank: "RJ",
  rankValue: 17,
  suit: null,
  color: "red",
  effects: [],
  tags: ["joker"]
};

const GREEN_SEVEN: CardInstance = {
  instanceId: "green_7#1",
  templateId: "green_7",
  name: "Green 7",
  rank: "7",
  rankValue: 7,
  suit: null,
  color: "green",
  effects: [],
  tags: ["number"]
};

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    }
  };
}

describe("Phase 7 Themes & Table Polish", () => {
  beforeEach(() => {
    Object.defineProperty(window, "localStorage", {
      value: createMemoryStorage(),
      configurable: true,
      writable: true
    });
    window.localStorage.clear();
    useAppStore.getState().resetThemeToDefault();
    useAppStore.setState({ isThemeDrawerOpen: false, toasts: [] });
  });

  afterEach(() => {
    window.localStorage?.clear();
    useAppStore.setState({ isThemeDrawerOpen: false, toasts: [] });
  });

  it("persists theme preferences and falls back safely on corrupted storage", () => {
    expect(loadStoredThemePreferences()).toEqual(DEFAULT_THEME_PREFERENCES);

    saveStoredThemePreferences({
      feltId: "monte-carlo-emerald",
      cardBackId: "emerald-guilloche",
      cardFaceId: "noir-slate"
    });
    expect(loadStoredThemePreferences()).toEqual({
      feltId: "monte-carlo-emerald",
      cardBackId: "emerald-guilloche",
      cardFaceId: "noir-slate"
    });

    // Partially invalid payload falls back per-field
    window.localStorage.setItem(
      `${BRAND.storagePrefix}:theme`,
      JSON.stringify({
        feltId: "royal-velvet-burgundy",
        cardBackId: "invalid-back",
        cardFaceId: 123
      })
    );
    expect(loadStoredThemePreferences()).toEqual({
      feltId: "royal-velvet-burgundy",
      cardBackId: DEFAULT_THEME_PREFERENCES.cardBackId,
      cardFaceId: DEFAULT_THEME_PREFERENCES.cardFaceId
    });

    // Completely invalid JSON falls back cleanly
    window.localStorage.setItem(`${BRAND.storagePrefix}:theme`, "{not-json");
    expect(loadStoredThemePreferences()).toEqual(DEFAULT_THEME_PREFERENCES);
  });

  it("updates store, localStorage, and :root --felt-image CSS variable", () => {
    useAppStore.getState().setTableFelt("midnight-sapphire");
    useAppStore.getState().setCardBack("celestial-midnight");
    useAppStore.getState().setCardFace("royal-gilded");

    expect(useAppStore.getState().theme).toEqual({
      feltId: "midnight-sapphire",
      cardBackId: "celestial-midnight",
      cardFaceId: "royal-gilded"
    });
    expect(loadStoredThemePreferences()).toEqual({
      feltId: "midnight-sapphire",
      cardBackId: "celestial-midnight",
      cardFaceId: "royal-gilded"
    });
    expect(
      document.documentElement.style.getPropertyValue("--felt-image")
    ).toContain("/themes/felts/midnight-sapphire.webp");

    useAppStore.getState().resetThemeToDefault();
    expect(useAppStore.getState().theme).toEqual(DEFAULT_THEME_PREFERENCES);
    expect(
      document.documentElement.style.getPropertyValue("--felt-image")
    ).toContain("/themes/felts/obsidian-gold.webp");
  });

  it("renders PlayingCard across all 4 face styles including Royal Gilded emblems, Noir Slate Color Rush, and Tournament 4-Color", () => {
    const { container, rerender } = render(
      <PlayingCard card={KING_SPADES} cardFaceIdOverride="classic-ivory" />
    );
    expect(
      container.querySelector('[data-card-face="classic-ivory"]')
    ).toBeInTheDocument();

    // Royal Gilded court emblem (.webp) and Red Joker emblem (.svg)
    rerender(
      <div>
        <PlayingCard card={KING_SPADES} cardFaceIdOverride="royal-gilded" />
        <PlayingCard card={RED_JOKER} cardFaceIdOverride="royal-gilded" />
      </div>
    );
    const imgs = container.querySelectorAll("img");
    expect(imgs[0]?.getAttribute("src")).toBe(ROYAL_GILDED_EMBLEMS.K);
    expect(imgs[1]?.getAttribute("src")).toBe(ROYAL_GILDED_EMBLEMS.RJ);
    expect(screen.getByText("Red")).toBeInTheDocument();

    // Noir Slate dark surface + luminous Color Rush green ink
    rerender(
      <PlayingCard card={GREEN_SEVEN} cardFaceIdOverride="noir-slate" />
    );
    const noirEl = container.querySelector('[data-card-face="noir-slate"]');
    expect(noirEl).toBeInTheDocument();
    expect(noirEl?.className).toContain("card-surface-noir");
    expect(noirEl?.innerHTML).toContain("text-[#34D399]");

    // Tournament 4-Color blue diamonds & emerald clubs
    rerender(
      <div>
        <PlayingCard card={ACE_DIAMONDS} cardFaceIdOverride="tournament-4color" />
        <PlayingCard card={TWO_CLUBS} cardFaceIdOverride="tournament-4color" />
      </div>
    );
    const fourColorEls = container.querySelectorAll(
      '[data-card-face="tournament-4color"]'
    );
    expect(fourColorEls[0]?.innerHTML).toContain("--suit-diamond-4c");
    expect(fourColorEls[1]?.innerHTML).toContain("--suit-club-4c");
  });

  it("renders all 4 CardBack themes with correct image paths", () => {
    const { container } = render(
      <div>
        {CARD_BACKS.map((b) => (
          <CardBack key={b.id} cardBackIdOverride={b.id} />
        ))}
      </div>
    );

    for (const back of CARD_BACKS) {
      const el = container.querySelector(`[data-card-back="${back.id}"]`);
      expect(el).toBeInTheDocument();
      const img = el?.querySelector("img");
      expect(img?.getAttribute("src")).toBe(back.imageUrl);
    }
  });

  it("ThemePickerDrawer selects felt/back/face and resets to default", () => {
    useAppStore.getState().openThemeDrawer();
    render(<ThemePickerDrawer />);

    expect(
      screen.getByRole("dialog", { name: "Table Appearance" })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Monte Carlo Emerald/i }));
    fireEvent.click(screen.getByRole("button", { name: /Emerald Guilloch/i }));
    fireEvent.click(screen.getByRole("button", { name: /Noir Slate/i }));

    expect(useAppStore.getState().theme).toEqual({
      feltId: "monte-carlo-emerald",
      cardBackId: "emerald-guilloche",
      cardFaceId: "noir-slate"
    });

    fireEvent.click(
      screen.getByRole("button", { name: /Reset to Talo Default/i })
    );
    expect(useAppStore.getState().theme).toEqual(DEFAULT_THEME_PREFERENCES);
  });

  it("PokerTable suppresses Main/Side pills on normal Pre-Flop blinds and shows them when all-in creates side pots", () => {
    const pkMatch = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "Hero" },
        { playerId: "p2", displayName: "Bot Nova" },
        { playerId: "p3", displayName: "Bot Orion" }
      ],
      { matchId: "pk-pots-test", seed: 7 }
    );
    const view = filterStateForPlayer(pkMatch.state, "p1");
    expect(view.casino?.poker).toBeTruthy();

    // Normal Pre-Flop blind posting (even if pots array has 2 uneven blind entries, no all-in occurred)
    const normalBlindView = structuredClone(view);
    normalBlindView.casino!.poker!.allInPlayerIds = [];
    normalBlindView.casino!.poker!.pots = [
      { amount: 20, eligiblePlayerIds: ["p1", "p2", "p3"] },
      { amount: 10, eligiblePlayerIds: ["p2", "p3"] }
    ];
    normalBlindView.casino!.poker!.potTotal = 30;

    const { rerender } = render(
      <PokerTable
        state={normalBlindView}
        room={null}
        isSubmitting={false}
        onSubmitIntent={vi.fn(async () => true)}
      />
    );
    expect(screen.queryByText(/Main:/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Side 1:/i)).not.toBeInTheDocument();

    // Real all-in side pot
    const sidePotView = structuredClone(normalBlindView);
    sidePotView.casino!.poker!.allInPlayerIds = ["p2"];
    sidePotView.casino!.poker!.pots = [
      { amount: 150, eligiblePlayerIds: ["p1", "p2", "p3"] },
      { amount: 200, eligiblePlayerIds: ["p1", "p3"] }
    ];
    sidePotView.casino!.poker!.potTotal = 350;

    rerender(
      <PokerTable
        state={sidePotView}
        room={null}
        isSubmitting={false}
        onSubmitIntent={vi.fn(async () => true)}
      />
    );
    expect(screen.getByText(/Main:\s*150/i)).toBeInTheDocument();
    expect(screen.getByText(/Side 1:\s*200/i)).toBeInTheDocument();
  });

  it("ToastStack positions cleanly below mobile Table HUD and bottom-right on desktop", () => {
    useAppStore.getState().pushToast({
      tone: "success",
      title: "Custom game saved",
      message: "Share code: ABC123"
    });
    const { container } = render(<ToastStack />);
    const stack = container.firstElementChild;
    expect(stack?.className).toContain("bottom-20");
    expect(stack?.className).toContain("sm:bottom-5");
    expect(stack?.className).toContain("sm:right-4");
  });
});
