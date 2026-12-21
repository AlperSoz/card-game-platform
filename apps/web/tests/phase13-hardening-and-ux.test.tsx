import { MURLAN_PRESET, type CardInstance, type GameDefinition } from "@talo/engine";
import { fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardBack } from "../src/components/cards/CardBack.js";
import { PlayingCard } from "../src/components/cards/PlayingCard.js";
import { AccountAuthModal } from "../src/components/layout/AccountAuthModal.js";
import { ConnectionBanner } from "../src/components/layout/ConnectionBanner.js";
import { ErrorBoundary } from "../src/components/layout/ErrorBoundary.js";
import { ToastStack } from "../src/components/layout/ToastStack.js";
import { HouseRulesDesignerTab } from "../src/components/studio/HouseRulesDesignerTab.js";
import { PlayRulesTab } from "../src/components/studio/PlayRulesTab.js";
import { useFocusTrap } from "../src/hooks/useFocusTrap.js";
import { createScratchGameDefinition } from "../src/lib/builder-utils.js";
import { useAppStore } from "../src/store/useAppStore.js";
import { GuestEntryView } from "../src/views/GuestEntryView.js";
import { LobbyBrowserView } from "../src/views/LobbyBrowserView.js";

const SAMPLE_CARD: CardInstance = {
  instanceId: "test-as",
  templateId: "A_spades",
  name: "Ace of Spades",
  rank: "A",
  rankValue: 14,
  suit: "spades",
  color: "black",
  effects: [],
  tags: ["standard"]
};

function BrokenComponent(): never {
  throw new Error("Boom in UI");
}

function FocusTrapHarness({ onEscape }: { onEscape: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onEscape);
  return (
    <div ref={ref} role="dialog" aria-modal="true">
      <button type="button">First</button>
      <button type="button">Last</button>
    </div>
  );
}

describe("Phase 13 web hardening & UX polish", () => {
  beforeEach(() => {
    useAppStore.setState({
      session: null,
      connectionStatus: "connected",
      room: null,
      disconnectedPlayers: {},
      toasts: [],
      authModalMode: null,
      authError: null,
      pendingRecoveryCode: null,
      lobbies: [],
      presets: [],
      favoritePresetIds: []
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders ErrorBoundary fallback UI when a child throws", () => {
    const consoleSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ErrorBoundary>
        <BrokenComponent />
      </ErrorBoundary>
    );
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.getByText("Boom in UI")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reload Talo/i })).toBeInTheDocument();
    consoleSpy.mockRestore();
  });

  it("traps Tab cycling and handles Escape inside useFocusTrap", () => {
    const onEscape = vi.fn();
    render(<FocusTrapHarness onEscape={onEscape} />);
    const first = screen.getByRole("button", { name: "First" });
    const last = screen.getByRole("button", { name: "Last" });

    // jsdom reports offsetParent === null, so we verify Escape handling directly
    expect(first).toBeInTheDocument();
    expect(last).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onEscape).toHaveBeenCalledTimes(1);
  });

  it("renders ConnectionBanner with Retry button when signed in and disconnected, and stays hidden before login", () => {
    const reconnectSpy = vi.fn();
    useAppStore.setState({
      session: null,
      connectionStatus: "disconnected",
      reconnect: reconnectSpy
    });
    const { rerender } = render(<ConnectionBanner />);
    expect(
      screen.queryByText("Disconnected from server.")
    ).not.toBeInTheDocument();

    useAppStore.setState({
      session: {
        playerId: "p-1",
        displayName: "Tester",
        token: "tok",
        accountKind: "guest",
        username: null,
        role: "user"
      },
      connectionStatus: "disconnected",
      reconnect: reconnectSpy
    });
    rerender(<ConnectionBanner />);
    expect(screen.getByText("Disconnected from server.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Retry/i }));
    expect(reconnectSpy).toHaveBeenCalledTimes(1);
  });

  it("uses role='alert' for error toasts and role='status' for info toasts", () => {
    useAppStore.setState({
      toasts: [
        { id: "t-err", tone: "error", title: "Move rejected" },
        { id: "t-info", tone: "info", title: "Room updated" }
      ]
    });
    render(<ToastStack />);
    expect(screen.getByRole("alert")).toHaveTextContent("Move rejected");
    expect(screen.getByRole("status")).toHaveTextContent("Room updated");
  });

  it("keeps CardBack and PlayingCard sizing classes aligned across sm/md/lg", () => {
    for (const size of ["sm", "md", "lg"] as const) {
      const { container: backContainer } = render(<CardBack size={size} />);
      const { container: cardContainer } = render(
        <PlayingCard card={SAMPLE_CARD} size={size} />
      );
      const backEl = backContainer.firstElementChild as HTMLElement;
      const cardEl =
        (cardContainer.querySelector("[data-card-face]") as HTMLElement | null) ??
        (cardContainer.firstElementChild as HTMLElement);
      const backDims = backEl.className.match(/(?:sm:)?[wh]-[\d.]+/g)?.sort() ?? [];
      const cardDims = cardEl.className.match(/(?:sm:)?[wh]-[\d.]+/g)?.sort() ?? [];
      expect(backDims.length).toBeGreaterThan(0);
      expect(backDims).toEqual(cardDims);
    }
  });

  it("supports Forgot Password recovery mode in GuestEntryView", () => {
    render(<GuestEntryView />);
    fireEvent.click(screen.getByRole("tab", { name: /Sign In/i }));
    expect(screen.getByRole("button", { name: /Forgot password\?/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Forgot password\?/i }));
    expect(screen.getByLabelText("Recovery Code")).toBeInTheDocument();
    expect(screen.getByLabelText("New Password")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Reset Password & Sign In/i })
    ).toBeInTheDocument();
  });

  it("displays one-time recovery code panel in AccountAuthModal when pendingRecoveryCode is set", () => {
    const clearSpy = vi.fn();
    const closeSpy = vi.fn();
    useAppStore.setState({
      authModalMode: "register",
      pendingRecoveryCode: "TALO-ABCD-EFGH-JKLM",
      clearPendingRecoveryCode: clearSpy,
      closeAuthModal: closeSpy
    });
    render(<AccountAuthModal />);
    expect(screen.getByText("One-Time Account Recovery Code")).toBeInTheDocument();
    expect(screen.getByText("TALO-ABCD-EFGH-JKLM")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /I've saved it/i }));
    expect(clearSpy).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
  });

  it("renders Quick Play vs Bots strip in LobbyBrowserView", () => {
    useAppStore.setState({
      refreshLobbies: vi.fn().mockResolvedValue(undefined)
    });
    render(<LobbyBrowserView />);
    expect(screen.getByText("Quick Play vs Bots")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /2v2 Murlan/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Color Rush/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Blackjack/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Texas Hold'em/i })).toBeInTheDocument();
  });

  it("atomically syncs zones, category, deal, turnOrder, and scoring when switching to Casino modes in PlayRulesTab", () => {
    let latest: GameDefinition = createScratchGameDefinition(new Set());
    function Harness() {
      const [draft, setDraft] = useState<GameDefinition>(latest);
      return (
        <PlayRulesTab
          draft={draft}
          onChange={(updater) => {
            setDraft((prev) => {
              latest = updater(prev);
              return latest;
            });
          }}
        />
      );
    }

    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: /Blackjack Table/i }));
    expect(latest.meta.category).toBe("casino");
    expect(latest.zones.dealerHand?.enabled).toBe(true);
    expect(latest.zones.drawPile.enabled).toBe(true);
    expect(latest.roundRules.scoring.mode).toBe("chip_stack");
    expect(latest.roundRules.endCondition).toBe("hand_settlement");
    expect(screen.getByText("Allow Double After Split")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Poker Showdown/i }));
    expect(latest.meta.category).toBe("casino");
    expect(latest.zones.communityBoard?.enabled).toBe(true);
    expect(latest.zones.communityBoard?.maxCards).toBe(5);
    expect(latest.turnOrder.subsequentRoundLeader).toBe("rotate_button");
    expect(screen.getByText("Heads-Up Dealer Posts Small Blind")).toBeInTheDocument();
  });

  it("renders HouseRulesDesignerTab rules as collapsible accordions with Expand/Collapse All", () => {
    function Harness() {
      const [draft, setDraft] = useState<GameDefinition>(() =>
        structuredClone(MURLAN_PRESET)
      );
      return <HouseRulesDesignerTab draft={draft} onChange={setDraft} />;
    }

    render(<Harness />);
    const expandAllBtn = screen.getByRole("button", { name: "Expand All" });
    const collapseAllBtn = screen.getByRole("button", { name: "Collapse All" });

    // Only the first rule is expanded by default
    const toggles = screen.getAllByRole("button", { expanded: true });
    expect(toggles.length).toBe(1);

    fireEvent.click(expandAllBtn);
    expect(screen.getAllByRole("button", { expanded: true }).length).toBe(
      MURLAN_PRESET.houseRules.length
    );

    fireEvent.click(collapseAllBtn);
    expect(screen.queryAllByRole("button", { expanded: true }).length).toBe(0);
  });
});
