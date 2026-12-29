import type {
  EngineEvent,
  GameDefinition,
  PlayerViewState
} from "@talo/engine";
import type {
  ChatChannel,
  ChatMessage,
  RoomSnapshot
} from "@talo/protocol";
import {
  BookOpen,
  Coins,
  Flame,
  Info,
  Keyboard,
  Layers,
  MessageSquare,
  ScrollText,
  Trophy,
  X
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useMemo, useRef } from "react";
import {
  formatActivityLogEntry,
  type ActivityLogTone
} from "../../lib/hand-utils.js";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { RoomChatPanel } from "../social/RoomChatPanel.js";

export type TableInfoTab = "chat" | "log" | "rules" | "shortcuts";

interface TableInfoDrawerProps {
  activeTab: TableInfoTab | null;
  onChangeTab: (tab: TableInfoTab) => void;
  onClose: () => void;
  state: PlayerViewState;
  definition: GameDefinition | null;
  room: RoomSnapshot | null;
  recentEvents: readonly EngineEvent[];
  chatMessages?: readonly ChatMessage[] | undefined;
  unreadChatCount?: number | undefined;
  viewerPlayerId?: string | null | undefined;
  onSendChat?: ((text: string, channel?: ChatChannel) => Promise<boolean> | boolean) | undefined;
}

const POKER_HAND_RANKINGS = [
  { name: "Royal Flush", example: "A♠ K♠ Q♠ J♠ 10♠", note: "Highest possible hand" },
  { name: "Straight Flush", example: "9♥ 8♥ 7♥ 6♥ 5♥", note: "5 consecutive, same suit" },
  { name: "Four of a Kind", example: "K♣ K♦ K♥ K♠ 4♦", note: "4 cards of equal rank" },
  { name: "Full House", example: "Q♠ Q♥ Q♦ 7♣ 7♠", note: "Triple + pair" },
  { name: "Flush", example: "A♦ J♦ 8♦ 5♦ 2♦", note: "5 cards, same suit" },
  { name: "Straight", example: "10♣ 9♦ 8♠ 7♥ 6♣", note: "5 consecutive ranks" },
  { name: "Three of a Kind", example: "8♠ 8♦ 8♣ K♥ 3♠", note: "3 cards of equal rank" },
  { name: "Two Pair", example: "J♥ J♣ 4♦ 4♠ A♣", note: "2 different pairs" },
  { name: "One Pair", example: "10♠ 10♦ A♥ 6♣ 2♠", note: "2 cards of equal rank" },
  { name: "High Card", example: "A♣ Q♦ 9♠ 6♥ 3♣", note: "Highest single card wins" }
] as const;

const TONE_META: Record<
  ActivityLogTone,
  { Icon: typeof Info; cls: string; dot: string }
> = {
  bomb: {
    Icon: Flame,
    cls: "border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 text-[var(--accent-hover)]",
    dot: "text-[var(--accent-primary)]"
  },
  settlement: {
    Icon: Trophy,
    cls: "border-[var(--status-success)]/35 bg-[var(--status-success)]/10 text-[var(--text-primary)]",
    dot: "text-[var(--status-success)]"
  },
  bet: {
    Icon: Coins,
    cls: "border-[var(--accent-primary)]/30 bg-[var(--bg-elevated)]/80 text-[var(--text-primary)]",
    dot: "text-[var(--accent-primary)]"
  },
  play: {
    Icon: Layers,
    cls: "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 text-[var(--text-primary)]",
    dot: "text-[var(--text-muted)]"
  },
  system: {
    Icon: Info,
    cls: "border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/50 text-[var(--text-muted)]",
    dot: "text-[var(--text-muted)]"
  }
};

function ShortcutRow({ keys, action }: { keys: string; action: string }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)]/70 bg-[var(--bg-elevated)]/55 px-3 py-2 text-xs">
      <span className="text-[var(--text-muted)]">{action}</span>
      <kbd className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] font-bold text-[var(--accent-primary)] shadow-sm">
        {keys}
      </kbd>
    </div>
  );
}

export function TableInfoDrawer({
  activeTab,
  onChangeTab,
  onClose,
  state,
  definition,
  room,
  recentEvents,
  chatMessages = [],
  unreadChatCount = 0,
  viewerPlayerId = state.viewerPlayerId,
  onSendChat
}: TableInfoDrawerProps) {
  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(drawerRef, activeTab !== null, onClose);

  const mode =
    state.casino?.mode ?? definition?.playRules.mode ?? "climb_combo";

  const logEntries = useMemo(() => {
    const out: Array<{ id: number; text: string; tone: ActivityLogTone }> = [];
    for (let i = recentEvents.length - 1; i >= 0; i--) {
      const ev = recentEvents[i];
      if (!ev) continue;
      const entry = formatActivityLogEntry(ev, state.players);
      if (entry) {
        out.push({ id: i, text: entry.text, tone: entry.tone });
      }
    }
    return out;
  }, [recentEvents, state.players]);

  const appliedRuleEntries = Object.entries(state.houseRulesApplied);

  return (
    <AnimatePresence>
      {activeTab && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="table-info-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
          />

          <motion.aside
            ref={drawerRef}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div>
                <h2
                  id="table-info-drawer-title"
                  className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]"
                >
                  {state.presetName}
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Chat, activity feed, rules guide &amp; keyboard shortcuts
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                aria-label="Close Table Info"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* 4 Tabs */}
            <div
              className="grid grid-cols-4 gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-2"
              role="tablist"
              aria-label="Table info tabs"
            >
              {(
                [
                  { id: "chat", label: "Chat", Icon: MessageSquare },
                  { id: "log", label: "Activity Log", Icon: ScrollText },
                  { id: "rules", label: "Rules & Guide", Icon: BookOpen },
                  { id: "shortcuts", label: "Shortcuts", Icon: Keyboard }
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = activeTab === id;
                const showUnread = id === "chat" && unreadChatCount > 0 && !active;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onChangeTab(id)}
                    className={`inline-flex items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-[11px] font-semibold transition ${
                      active
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                    {showUnread && (
                      <span className="shrink-0 rounded-full bg-[var(--status-danger)] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
                        {unreadChatCount > 9 ? "9+" : unreadChatCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {activeTab === "chat" && (
                <RoomChatPanel
                  messages={chatMessages}
                  viewerPlayerId={viewerPlayerId}
                  teamsEnabled={(state.teams?.length ?? 0) >= 2}
                  viewerTeamId={
                    state.players.find((p) => p.playerId === viewerPlayerId)
                      ?.teamId ?? null
                  }
                  onSend={onSendChat ?? (() => false)}
                />
              )}

              {activeTab === "log" && (
                <div className="space-y-2">
                  {logEntries.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                      No plays recorded yet — actions will appear here live.
                    </div>
                  ) : (
                    <ul className="space-y-1.5">
                      {logEntries.map((entry) => {
                        const meta = TONE_META[entry.tone];
                        const Icon = meta.Icon;
                        return (
                          <li
                            key={entry.id}
                            className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 text-xs leading-relaxed ${meta.cls}`}
                          >
                            <Icon
                              className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${meta.dot}`}
                            />
                            <span>{entry.text}</span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === "rules" && (
                <div className="space-y-5">
                  {appliedRuleEntries.length > 0 && (
                    <section>
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                        Active House Rules
                      </h3>
                      <ul className="mt-2 space-y-1.5 text-xs">
                        {appliedRuleEntries.map(([key, val]) => {
                          const def = room?.houseRuleDefinitions.find(
                            (d) => d.id === key
                          );
                          return (
                            <li
                              key={key}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2"
                            >
                              <span className="truncate text-[var(--text-muted)]">
                                {def?.label ?? key}
                              </span>
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {typeof val === "boolean"
                                  ? val
                                    ? "On"
                                    : "Off"
                                  : String(val)}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  )}

                  <section className="space-y-2.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      How to Play
                    </h3>

                    {mode === "climb_combo" && definition?.playRules.mode === "climb_combo" && (() => {
                      const hasBombs = definition.playRules.combos.some(
                        (c) => c.overrideTier > 0
                      );
                      const hasClear = definition.deck.cards.some((c) =>
                        c.effects.some((e) => e.type === "clear_pile")
                      );
                      const hasBurn4 = definition.deck.cards.some((c) =>
                        c.effects.some((e) => e.type === "burn_on_four_of_rank")
                      );
                      const clearRanks = Array.from(
                        new Set(
                          definition.deck.cards
                            .filter((c) =>
                              c.effects.some((e) => e.type === "clear_pile")
                            )
                            .map((c) => c.rank)
                        )
                      );
                      const shapeLabels = Array.from(
                        new Set(
                          definition.playRules.combos.map((c) =>
                            c.kind.replace(/_/g, " ")
                          )
                        )
                      );
                      const hasFlankedTriple = definition.playRules.combos.some(
                        (c) => c.kind === "flanked_triple"
                      );
                      const hasStepByOne = definition.playRules.combos.some(
                        (c) => c.overrideComparison === "step_by_one"
                      );
                      const exchangeRule = definition.roundRules.betweenRoundsExchange;
                      const exchangeMaxReturn = exchangeRule.enabled
                        ? exchangeRule.tiers.find((t) => t.highGivesMaxRankValue != null)
                            ?.highGivesMaxRankValue
                        : undefined;
                      const hasExemption = Boolean(
                        exchangeRule.enabled && exchangeRule.exemption?.enabled
                      );
                      return (
                        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 p-3.5">
                          <p className="text-[var(--text-primary)]">
                            Empty your hand before everyone else by playing higher
                            matching combinations
                            {hasBombs ? " — or break the trick with a Bomb." : "."}
                          </p>
                          <ul className="list-disc space-y-1 pl-4">
                            <li>
                              Valid shapes:{" "}
                              <span className="capitalize text-[var(--text-primary)]">
                                {shapeLabels.join(", ")}
                              </span>
                              .
                            </li>
                            {hasFlankedTriple && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  Triple Bridge (Flanked Triple):
                                </strong>{" "}
                                5-card formation like <span className="font-mono text-[var(--text-primary)]">4-5-5-5-6</span> (no Jokers; lowest <span className="font-mono">A-2-2-2-3</span>, highest <span className="font-mono">Q-K-K-K-A</span>).
                              </li>
                            )}
                            {hasStepByOne && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  Step-by-1 Progression:
                                </strong>{" "}
                                Straights &amp; Triple Bridges can only be beaten by the exact next higher consecutive rank (e.g. <span className="font-mono">3-4-5-6-7</span> → <span className="font-mono">4-5-6-7-8</span>), unless beaten by a Bomb.
                              </li>
                            )}
                            {exchangeMaxReturn !== undefined && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  King / Beggar Exchange:
                                </strong>{" "}
                                Beggar gives highest card (RJ &gt; BJ &gt; 2 &gt; A…); King may only return a card ranked{" "}
                                <span className="font-mono text-[var(--text-primary)]">
                                  3–{exchangeMaxReturn}
                                </span>{" "}
                                (lowest card fallback if holding none).
                              </li>
                            )}
                            {hasExemption && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  {exchangeRule.exemption!.label}:
                                </strong>{" "}
                                If the Beggar is dealt both Red &amp; Black Jokers, the exchange is cancelled and the King leads instead.
                              </li>
                            )}
                            {hasBombs && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  Bombs:
                                </strong>{" "}
                                Higher-tier combos beat any lower play anytime.
                              </li>
                            )}
                            {hasClear && clearRanks.length > 0 && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  Clear Pile:
                                </strong>{" "}
                                Playing {clearRanks.join(", ")} clears the pile
                                immediately and keeps your lead.
                              </li>
                            )}
                            {hasBurn4 && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  Four-of-a-Rank Burn:
                                </strong>{" "}
                                Four matching cards in a row burn the pile and
                                keep your lead.
                              </li>
                            )}
                            <li>
                              {definition.playRules.passing.lockoutUntilTrickClear
                                ? "Passing locks you out until the trick clears and a new lead starts."
                                : "Passing skips your current turn, but you can jump back in on the next play."}
                            </li>
                            <li>
                              Drag-swipe across cards in your hand (desktop) or
                              double-click a rank to select combos fast.
                            </li>
                          </ul>
                        </div>
                      );
                    })()}

                    {mode === "match_top" && (() => {
                      const specialNotes = definition
                        ? Array.from(
                            new Set(
                              definition.deck.cards
                                .filter((c) => c.effects.length > 0)
                                .map((c) => {
                                  const names = c.effects.map((e) => {
                                    if (e.type === "wild") return "Wild";
                                    if (e.type === "choose_suit")
                                      return `Choose ${e.target}`;
                                    if (e.type === "skip_next") return "Skip";
                                    if (e.type === "reverse_direction")
                                      return "Reverse";
                                    if (e.type === "force_draw")
                                      return `+${e.count}${e.stackable ? " stack" : ""}`;
                                    if (e.type === "clear_pile") return "Clear";
                                    return e.type;
                                  });
                                  return `${c.rank}: ${names.join(", ")}`;
                                })
                            )
                          ).slice(0, 6)
                        : [];
                      return (
                        <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 p-3.5">
                          <p className="text-[var(--text-primary)]">
                            Race to shed your entire hand by matching the top card
                            on the play pile.
                          </p>
                          <ul className="list-disc space-y-1 pl-4">
                            <li>
                              Play a card matching the active color, suit, or
                              rank — or play a Wild card to declare a new one.
                            </li>
                            {specialNotes.length > 0 && (
                              <li>
                                <strong className="text-[var(--accent-hover)]">
                                  Action cards:
                                </strong>{" "}
                                {specialNotes.join(" · ")}
                              </li>
                            )}
                            <li>
                              If you draw a card and still cannot play, hit{" "}
                              <strong className="text-[var(--text-primary)]">
                                Pass
                              </strong>{" "}
                              to end your turn.
                            </li>
                          </ul>
                        </div>
                      );
                    })()}

                    {room?.teamsEnabled && (
                      <div className="space-y-1.5 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/8 p-3.5">
                        <p className="font-semibold text-[var(--accent-hover)]">
                          Team Partnership Mode
                        </p>
                        <ul className="list-disc space-y-1 pl-4">
                          <li>
                            Teammates sit across from each other and share a
                            private <strong>Team</strong> chat tab.
                          </li>
                          <li>
                            Points combine across teammates — sweeping the top
                            spots awards a team sweep bonus.
                          </li>
                          <li>
                            When a partner finishes early, trick control can pass
                            to the remaining teammate.
                          </li>
                        </ul>
                      </div>
                    )}

                    {mode === "blackjack_table" && (
                      <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 p-3.5">
                        <p className="text-[var(--text-primary)]">
                          Get closer to 21 than the Dealer without busting.
                        </p>
                        <ul className="list-disc space-y-1 pl-4">
                          <li>
                            Number cards = face value, J/Q/K = 10, Ace = 1 or
                            11.
                          </li>
                          <li>
                            Natural Blackjack pays{" "}
                            <strong className="text-[var(--accent-hover)]">
                              3:2
                            </strong>
                            .
                          </li>
                          <li>
                            {definition?.playRules.mode === "blackjack_table" &&
                            definition.playRules.dealerHitsSoft17
                              ? "Dealer hits on soft 17."
                              : "Dealer stands on soft 17."}
                          </li>
                          <li>
                            Double Down doubles your wager for one final card;
                            Split separates matching pairs into two hands.
                          </li>
                        </ul>
                      </div>
                    )}

                    {mode === "betting_showdown" && (
                      <div className="space-y-3">
                        <div className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/45 p-3.5">
                          <p className="text-[var(--text-primary)]">
                            Make the strongest 5-card poker hand from your 2
                            hole cards and 5 community cards across Pre-Flop,
                            Flop, Turn, and River.
                          </p>
                          <p>
                            Blinds rotate clockwise every hand. All-in players
                            automatically trigger separate Main &amp; Side Pots.
                          </p>
                        </div>

                        <div>
                          <h4 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                            Poker Hand Rankings (High → Low)
                          </h4>
                          <ol className="space-y-1.5">
                            {POKER_HAND_RANKINGS.map((hand, idx) => (
                              <li
                                key={hand.name}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)]/80 bg-[var(--bg-elevated)]/60 px-3 py-1.5"
                              >
                                <div className="min-w-0">
                                  <span className="font-mono text-[10px] text-[var(--accent-primary)]">
                                    {idx + 1}.{" "}
                                  </span>
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {hand.name}
                                  </span>
                                  <p className="text-[10px] text-[var(--text-muted)]">
                                    {hand.note}
                                  </p>
                                </div>
                                <span className="shrink-0 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                                  {hand.example}
                                </span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {activeTab === "shortcuts" && (
                <div className="space-y-5">
                  <section className="space-y-1.5">
                    <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      {mode === "blackjack_table"
                        ? "Blackjack Actions"
                        : mode === "betting_showdown"
                          ? "Hold'em Actions"
                          : "Table Actions"}
                    </h3>

                    {mode === "blackjack_table" ? (
                      <>
                        <ShortcutRow keys="Enter / Space" action="Deal / Next Hand" />
                        <ShortcutRow keys="H" action="Hit" />
                        <ShortcutRow keys="S" action="Stand" />
                        <ShortcutRow keys="D" action="Double Down" />
                        <ShortcutRow keys="X" action="Split Pair" />
                        <ShortcutRow keys="K" action="Chip Trick Fidget (3D)" />
                      </>
                    ) : mode === "betting_showdown" ? (
                      <>
                        <ShortcutRow keys="F" action="Fold" />
                        <ShortcutRow keys="C" action="Check / Call" />
                        <ShortcutRow keys="R" action="Bet / Raise" />
                        <ShortcutRow keys="A" action="Set Bet to All-In" />
                        <ShortcutRow keys="V" action="Peek / Lower Hole Cards (3D)" />
                        <ShortcutRow keys="K" action="Chip Trick Fidget (3D)" />
                        <ShortcutRow keys="Enter / Space" action="Next Hand (at Showdown)" />
                      </>
                    ) : (
                      <>
                        <ShortcutRow
                          keys="Enter / Space"
                          action="Play Selected / Confirm Exchange"
                        />
                        <ShortcutRow keys="P" action="Pass Turn" />
                        <ShortcutRow keys="D" action="Draw Card" />
                        <ShortcutRow keys="S" action="Cycle Hand Sort Mode" />
                        <ShortcutRow keys="Drag" action="Swipe Across Hand to Multi-Select" />
                        <ShortcutRow keys="Shift + Click" action="Select Range of Cards" />
                        <ShortcutRow keys="Double-Click" action="Select All Matching Rank" />
                      </>
                    )}
                  </section>

                  <section className="space-y-1.5">
                    <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      Global Table Controls
                    </h3>
                    <ShortcutRow keys="M" action="Mute / Unmute Audio" />
                    <ShortcutRow keys="T" action="Toggle Table Chat" />
                    <ShortcutRow keys="L" action="Toggle Activity Log" />
                    <ShortcutRow keys="?" action="Open Keyboard Shortcuts" />
                    <ShortcutRow keys="Esc" action="Close Drawer / Clear Selection" />
                  </section>
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
