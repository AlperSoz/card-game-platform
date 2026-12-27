import type {
  BlackjackSeatHand,
  GameDefinition,
  PlayerViewState
} from "@talo/engine";
import {
  ArrowRight,
  Bot,
  Check,
  CopyPlus,
  Hand,
  PlusCircle,
  RotateCcw,
  Split,
  Trash2
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import type {
  ClientGameIntent,
  RoomSnapshot,
  TableReaction,
  TurnDeadline
} from "@talo/protocol";
import { useTableShortcuts } from "../../hooks/useTableShortcuts.js";
import { playSoundEffect } from "../../lib/sound.js";
import {
  getBlackjackTablematePositions,
  getSeatAnchorStyle,
  getSeatChipOriginOffset
} from "../../lib/table-layout.js";
import { useAppStore } from "../../store/useAppStore.js";
import { CardBack } from "../cards/CardBack.js";
import { PlayingCard } from "../cards/PlayingCard.js";
import { SeatReactionBubble } from "../social/SeatReactionBubble.js";
import { TurnTimerBadge } from "../social/TurnTimerBadge.js";
import { getDisplayInitials } from "../table/OpponentSeat.js";
import {
  AnimatedChipFlight,
  ChipBadge,
  ChipButton,
  ChipStack,
  formatChips,
  type ChipFlightItem
} from "./ChipBadge.js";

interface BlackjackTableProps {
  state: PlayerViewState;
  room: RoomSnapshot | null;
  definition: GameDefinition | null;
  isSubmitting: boolean;
  shortcutsEnabled?: boolean | undefined;
  isSpectator?: boolean | undefined;
  turnDeadline?: TurnDeadline | null | undefined;
  activeReactions?: Readonly<Record<string, TableReaction>> | undefined;
  onSubmitIntent: (intent: ClientGameIntent) => Promise<boolean>;
}

const CHIP_DENOMS = [10, 20, 50, 100, 250] as const;

function formatBjValue(hand: {
  total: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBust: boolean;
}): string {
  if (hand.isBlackjack) return "Blackjack!";
  if (hand.isBust) return `Bust (${hand.total})`;
  if (hand.isSoft) return `Soft ${hand.total}`;
  return String(hand.total);
}

function getOutcomeBadgeStyle(outcome: BlackjackSeatHand["outcome"]): string {
  switch (outcome) {
    case "blackjack":
      return "border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 text-[var(--accent-hover)]";
    case "win":
      return "border-[var(--status-success)]/50 bg-[var(--status-success)]/15 text-[var(--status-success)]";
    case "push":
      return "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]";
    case "loss":
      return "border-[var(--status-danger)]/50 bg-[var(--status-danger)]/15 text-[var(--status-danger)]";
    default:
      return "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]";
  }
}

export function BlackjackTable({
  state,
  room,
  definition,
  isSubmitting,
  shortcutsEnabled = true,
  isSpectator = false,
  turnDeadline = null,
  activeReactions = {},
  onSubmitIntent
}: BlackjackTableProps) {
  const sound = useAppStore((s) => s.sound);
  const casino = state.casino;
  const bj = casino?.blackjack;
  const viewerSeat = casino?.seats.find(
    (s) => s.playerId === state.viewerPlayerId
  );

  const minBet = bj?.minBet ?? 20;
  const maxBetAllowed = Math.min(bj?.maxBet ?? 500, viewerSeat?.chips ?? 0);

  // Start cleanly at 0 on every betting phase so clicking +250 gives exact 250.
  const [betAmount, setBetAmount] = useState<number>(0);
  const [betInputText, setBetInputText] = useState<string>("0");
  const [lastPlacedBet, setLastPlacedBet] = useState<number>(0);
  const [isDragOverBetCircle, setIsDragOverBetCircle] = useState(false);
  const [chipFlights, setChipFlights] = useState<ChipFlightItem[]>([]);
  const [revealedDealerCount, setRevealedDealerCount] = useState<number>(99);
  const pendingAutoBetRef = useRef<number | null>(null);
  const revealTimersRef = useRef<number[]>([]);
  const flightTimersRef = useRef<number[]>([]);
  const prevPhaseRef = useRef<string>(state.phase);
  const prevBetRef = useRef<number>(viewerSeat?.currentBet ?? 0);

  const clearRevealTimers = useCallback(() => {
    for (const t of revealTimersRef.current) {
      window.clearTimeout(t);
    }
    revealTimersRef.current = [];
  }, []);

  useEffect(() => {
    const dealerCardsCount = bj?.dealerVisibleCards.length ?? 0;
    const isEnteringSettlement =
      state.phase === "hand_settlement" &&
      prevPhaseRef.current !== "hand_settlement" &&
      dealerCardsCount >= 2;

    if (isEnteringSettlement) {
      clearRevealTimers();
      const reducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (reducedMotion) {
        setRevealedDealerCount(dealerCardsCount);
      } else {
        setRevealedDealerCount(1);
        const holeTimer = window.setTimeout(() => {
          setRevealedDealerCount(2);
        }, 250);
        revealTimersRef.current.push(holeTimer);
        for (let step = 3; step <= dealerCardsCount; step++) {
          const t = window.setTimeout(() => {
            setRevealedDealerCount(step);
          }, 250 + (step - 2) * 550);
          revealTimersRef.current.push(t);
        }
      }
    } else if (state.phase !== "hand_settlement") {
      clearRevealTimers();
      setRevealedDealerCount(99);
    }
    return () => {
      if (state.phase !== "hand_settlement") {
        clearRevealTimers();
      }
    };
  }, [state.phase, bj?.dealerVisibleCards.length, clearRevealTimers]);

  useEffect(() => {
    return () => clearRevealTimers();
  }, [clearRevealTimers]);

  // Execute queued 1-click "Rebet & Deal" once betting phase opens
  useEffect(() => {
    if (
      state.phase === "betting" &&
      pendingAutoBetRef.current !== null &&
      viewerSeat &&
      viewerSeat.currentBet === 0 &&
      !viewerSeat.isEliminated
    ) {
      const queued = pendingAutoBetRef.current;
      pendingAutoBetRef.current = null;
      if (queued >= minBet && queued <= maxBetAllowed) {
        setLastPlacedBet(queued);
        void onSubmitIntent({ type: "place_bet", amount: queued });
      }
    }
  }, [state.phase, viewerSeat, minBet, maxBetAllowed, onSubmitIntent]);

  const isCoarsePointer = useMemo(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return false;
    }
    return window.matchMedia("(pointer: coarse)").matches;
  }, []);

  const enqueueFlight = useCallback((flight: ChipFlightItem, ttlMs = 950) => {
    setChipFlights((prev) => [...prev.slice(-6), flight]);
    const t = window.setTimeout(() => {
      flightTimersRef.current = flightTimersRef.current.filter((id) => id !== t);
      setChipFlights((prev) => prev.filter((f) => f.id !== flight.id));
    }, ttlMs);
    flightTimersRef.current.push(t);
  }, []);

  useEffect(() => {
    return () => {
      for (const t of flightTimersRef.current) {
        window.clearTimeout(t);
      }
      flightTimersRef.current = [];
    };
  }, []);

  const syncBetAmount = useCallback(
    (nextRaw: number) => {
      const clamped = Math.max(
        0,
        Math.min(maxBetAllowed, Math.trunc(Number.isFinite(nextRaw) ? nextRaw : 0))
      );
      setBetAmount(clamped);
      setBetInputText(String(clamped));
    },
    [maxBetAllowed]
  );

  useEffect(() => {
    if (state.phase === "betting") {
      setBetAmount(0);
      setBetInputText("0");
    }
  }, [state.phase, state.roundNumber]);

  const viewerSettlement = casino?.settlement?.entries.find(
    (e) => e.playerId === state.viewerPlayerId
  );

  // Trigger animated chip flights for wagers and settlement payouts
  useEffect(() => {
    const curBet = viewerSeat?.currentBet ?? 0;
    if (curBet > prevBetRef.current && prevBetRef.current === 0) {
      enqueueFlight({
        id: `bj-bet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        amount: curBet,
        from: getSeatChipOriginOffset("viewer"),
        to: { x: 0, y: 8 },
        kind: "wager",
        label: formatChips(curBet)
      });
    }
    prevBetRef.current = curBet;

    if (
      prevPhaseRef.current !== "hand_settlement" &&
      state.phase === "hand_settlement" &&
      viewerSettlement
    ) {
      if (viewerSettlement.netDelta > 0) {
        enqueueFlight(
          {
            id: `bj-win-${Date.now()}`,
            amount: viewerSettlement.netDelta,
            from: getSeatChipOriginOffset("dealer"),
            to: getSeatChipOriginOffset("viewer"),
            kind: "payout",
            label: `+${formatChips(viewerSettlement.netDelta)}`
          },
          1350
        );
      } else if (viewerSettlement.netDelta < 0) {
        enqueueFlight(
          {
            id: `bj-loss-${Date.now()}`,
            amount: Math.abs(viewerSettlement.netDelta),
            from: { x: 0, y: 8 },
            to: getSeatChipOriginOffset("dealer"),
            kind: "wager",
            label: `${formatChips(viewerSettlement.netDelta)}`
          },
          1100
        );
      }
    }
    prevPhaseRef.current = state.phase;
  }, [state.phase, viewerSeat?.currentBet, viewerSettlement, enqueueFlight]);

  const otherPlayers = useMemo(
    () => state.players.filter((p) => p.playerId !== state.viewerPlayerId),
    [state.players, state.viewerPlayerId]
  );

  const tablematePositions = useMemo(
    () => getBlackjackTablematePositions(otherPlayers.length),
    [otherPlayers.length]
  );

  const bjRules =
    definition?.playRules.mode === "blackjack_table"
      ? definition.playRules
      : null;

  const isViewerTurn =
    Boolean(casino && bj) &&
    state.phase === "playing" &&
    state.currentTurnPlayerId === state.viewerPlayerId;

  const viewerHands = bj?.seatHands[state.viewerPlayerId] ?? [];
  const activeHandIdx = bj?.activeHandIndexByPlayer[state.viewerPlayerId] ?? 0;
  const activeHand = viewerHands[activeHandIdx];

  const canDouble =
    isViewerTurn &&
    Boolean(activeHand) &&
    activeHand!.status === "playing" &&
    activeHand!.cards.length === 2 &&
    (bjRules?.allowDoubleDown ?? true) &&
    (!activeHand!.isSplitHand || (bjRules?.allowDoubleAfterSplit ?? true)) &&
    (viewerSeat?.chips ?? 0) >= activeHand!.bet;

  const canSplit = (() => {
    if (!isViewerTurn || !activeHand || activeHand.status !== "playing") {
      return false;
    }
    if (!(bjRules?.allowSplit ?? true)) return false;
    if (activeHand.cards.length !== 2) return false;
    if (viewerHands.length >= (bjRules?.maxHandsPerSeat ?? 2)) return false;
    if ((viewerSeat?.chips ?? 0) < activeHand.bet) return false;
    const c0 = activeHand.cards[0]!;
    const c1 = activeHand.cards[1]!;
    if ((bjRules?.splitMatchingRule ?? "same_value") === "same_rank") {
      return c0.rank === c1.rank;
    }
    const pts = (r: string) =>
      r === "A"
        ? 11
        : ["K", "Q", "J", "10", "T"].includes(r.toUpperCase())
          ? 10
          : Number(r);
    return pts(c0.rank) === pts(c1.rank);
  })();

  const waitingForOthersNextHand =
    state.phase === "hand_settlement" &&
    (viewerSeat?.hasConfirmedNextHand ?? false);

  const isBetValid = betAmount >= minBet && betAmount <= maxBetAllowed;
  const handleDealHand = () => {
    if (isSubmitting || !isBetValid) return;
    setLastPlacedBet(betAmount);
    playSoundEffect("chip", sound);
    void onSubmitIntent({ type: "place_bet", amount: betAmount });
  };

  useTableShortcuts({
    disabled: !casino || !bj || !shortcutsEnabled || isSubmitting || isSpectator,
    onConfirm: () => {
      if (
        state.phase === "betting" &&
        !viewerSeat?.isEliminated &&
        !(viewerSeat && viewerSeat.currentBet > 0) &&
        isBetValid
      ) {
        handleDealHand();
      } else if (
        state.phase === "hand_settlement" &&
        !waitingForOthersNextHand &&
        !(viewerSeat?.isEliminated ?? false)
      ) {
        void onSubmitIntent({ type: "next_hand" });
      }
    },
    onKey: (lower) => {
      if (!isViewerTurn) return false;
      if (lower === "h") {
        void onSubmitIntent({ type: "blackjack_action", action: "hit" });
        return true;
      }
      if (lower === "s") {
        void onSubmitIntent({ type: "blackjack_action", action: "stand" });
        return true;
      }
      if (lower === "d" && canDouble) {
        void onSubmitIntent({
          type: "blackjack_action",
          action: "double_down"
        });
        return true;
      }
      if (lower === "x" && canSplit) {
        void onSubmitIntent({ type: "blackjack_action", action: "split" });
        return true;
      }
      return false;
    }
  });

  if (!casino || !bj) return null;

  const isRevealingDealer =
    state.phase === "hand_settlement" &&
    revealedDealerCount < bj.dealerVisibleCards.length;

  const dealerValueText = bj.dealerHoleCardHidden
    ? bj.dealerVisibleCards.length > 0
      ? `${bj.dealerVisibleValue.total} + ?`
      : "—"
    : isRevealingDealer
      ? "…"
      : formatBjValue(bj.dealerVisibleValue);

  const betHelperText =
    betAmount < minBet
      ? `Minimum bet is ${formatChips(minBet)} chips`
      : betAmount > maxBetAllowed
        ? `Maximum bet is ${formatChips(maxBetAllowed)} chips`
        : null;

  const handleAddChip = (val: number) => {
    if (betAmount + val > maxBetAllowed) return;
    playSoundEffect("chip", sound);
    syncBetAmount(betAmount + val);
  };

  const handleBetCircleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOverBetCircle(false);
    if (
      state.phase !== "betting" ||
      viewerSeat?.isEliminated ||
      (viewerSeat && viewerSeat.currentBet > 0)
    ) {
      return;
    }
    const rawVal = e.dataTransfer.getData("text/plain");
    const parsed = Number.parseInt(rawVal, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      const next = Math.min(maxBetAllowed, betAmount + parsed);
      playSoundEffect("chip", sound);
      syncBetAmount(next);
    }
  };

  const renderTablemateCard = (player: (typeof otherPlayers)[number]) => {
    const seat = casino.seats.find((s) => s.playerId === player.playerId);
    const hands = bj.seatHands[player.playerId] ?? [];
    const lobbyPlayer = room?.players.find(
      (p) => p.playerId === player.playerId
    );
    const isTurn =
      state.phase === "playing" &&
      state.currentTurnPlayerId === player.playerId;

    return (
      <div
        key={player.playerId}
        className={`relative flex min-w-[172px] max-w-[216px] flex-col items-center gap-1 rounded-2xl border px-3 py-1.5 transition ${
          isTurn
            ? "border-[var(--accent-primary)] bg-[var(--bg-surface)]/95 shadow-[0_0_20px_rgba(229,184,105,0.22)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/88"
        }`}
      >
        <SeatReactionBubble reaction={activeReactions[player.playerId]} />
        <div className="flex w-full flex-col gap-1">
          <div className="flex w-full items-center gap-1.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[10px] font-bold text-[var(--text-primary)]">
              {getDisplayInitials(player.displayName)}
            </span>
            <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
              {player.displayName}
            </span>
            {lobbyPlayer?.isBot && (
              <span className="ml-auto inline-flex shrink-0 items-center whitespace-nowrap rounded border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-1 py-0.5 text-[9px] font-bold uppercase text-[var(--accent-primary)]">
                <Bot className="mr-0.5 h-2.5 w-2.5" />
                Bot
              </span>
            )}
          </div>
          <div className="flex w-full items-center justify-between">
            <ChipBadge amount={seat?.chips ?? 0} size="sm" tone="muted" />
          </div>
        </div>

        {hands.length > 0 ? (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {hands.map((hand) => (
              <div key={hand.handId} className="flex flex-col items-center gap-1">
                <div className="flex -space-x-6">
                  {hand.cards.map((card) => (
                    <PlayingCard key={card.instanceId} card={card} size="sm" />
                  ))}
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                  <span>{formatBjValue(hand.value)}</span>
                  <span className="opacity-50">·</span>
                  <span className="text-[var(--accent-primary)]">
                    {formatChips(hand.bet)}
                  </span>
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            {seat?.isEliminated ? (
              <span>Sitting out</span>
            ) : state.phase === "betting" ? (
              seat?.currentBet ? (
                <ChipStack amount={seat.currentBet} size="xs" />
              ) : (
                <span>Betting…</span>
              )
            ) : (
              <span>Waiting</span>
            )}
          </div>
        )}

        {state.phase !== "hand_settlement" && (
          <div className="flex h-3.5 items-center gap-1.5">
            {isTurn && lobbyPlayer?.isBot ? (
              <span className="animate-pulse text-[10px] font-medium text-[var(--accent-hover)]">
                Thinking…
              </span>
            ) : seat?.lastAction && state.phase === "playing" ? (
              <span className="text-[10px] text-[var(--text-muted)]">
                {seat.lastAction}
              </span>
            ) : null}
            {turnDeadline?.playerId === player.playerId && (
              <TurnTimerBadge deadline={turnDeadline} compact />
            )}
          </div>
        )}
      </div>
    );
  };

  const canInteractBetCircle =
    !isSpectator &&
    state.phase === "betting" &&
    !viewerSeat?.isEliminated &&
    !(viewerSeat && viewerSeat.currentBet > 0);
  const displayedCircleBet =
    state.phase === "betting"
      ? viewerSeat && viewerSeat.currentBet > 0
        ? viewerSeat.currentBet
        : betAmount
      : viewerSeat?.currentBet ?? 0;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-2 py-0.5">
      {/* Mobile / Tablet tablemates row (< lg avoids cramped 768px side overlaps) */}
      {otherPlayers.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 lg:hidden">
          {otherPlayers.map((p) => renderTablemateCard(p))}
        </div>
      )}

      {/* Main Blackjack Oval Felt with Perimeter Tablemates */}
      <div
        className={`relative mx-auto flex w-full max-w-6xl flex-1 items-center justify-center ${
          otherPlayers.length > 0 ? "lg:px-52" : ""
        }`}
      >
        {otherPlayers.map((player, idx) => {
          const coord = tablematePositions[idx];
          if (!coord) return null;
          return (
            <div
              key={player.playerId}
              data-seat-slot={coord.slot}
              style={getSeatAnchorStyle(coord)}
              className="absolute z-20 hidden lg:block"
            >
              {renderTablemateCard(player)}
            </div>
          );
        })}

        <div className="table-felt table-felt-rim relative flex w-full flex-1 flex-col items-center justify-between gap-2 rounded-[36px] px-4 py-3 sm:min-h-[370px] sm:rounded-[84px] sm:px-6 sm:py-4">
          <AnimatedChipFlight flights={chipFlights} />

          {/* Dealer Zone (Top-Center) */}
          <div className="flex flex-col items-center gap-1">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="rounded-full border border-[var(--accent-primary)]/45 bg-[var(--bg-canvas)]/70 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                Dealer
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
                {dealerValueText}
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                Shoe {bj.shoeRemaining}/{bj.shoeTotal}
              </span>
            </div>

            <div className="flex min-h-[100px] items-center justify-center gap-2">
              {bj.dealerVisibleCards.length === 0 ? (
                <div className="flex gap-2 opacity-40">
                  <CardBack size="md" />
                  <CardBack size="md" />
                </div>
              ) : (
                <>
                  {bj.dealerVisibleCards
                    .slice(
                      0,
                      state.phase === "hand_settlement"
                        ? Math.min(bj.dealerVisibleCards.length, revealedDealerCount)
                        : bj.dealerVisibleCards.length
                    )
                    .map((card, idx) => (
                      <motion.div
                        key={card.instanceId}
                        initial={{ opacity: 0, y: -16, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        transition={{ delay: state.phase === "hand_settlement" ? 0 : idx * 0.08 }}
                      >
                        <PlayingCard card={card} size="md" />
                      </motion.div>
                    ))}
                  {((bj.dealerHoleCardHidden && bj.dealerCardCount > 1) ||
                    (state.phase === "hand_settlement" &&
                      revealedDealerCount < 2 &&
                      bj.dealerVisibleCards.length >= 2)) && (
                    <motion.div
                      initial={{ opacity: 0, y: -16, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                    >
                      <CardBack size="md" />
                    </motion.div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Center Interactive Betting Circle Dropzone / Settlement Banner */}
          {state.phase === "hand_settlement" &&
          casino.settlement &&
          isRevealingDealer ? (
            <button
              type="button"
              onClick={() => {
                clearRevealTimers();
                setRevealedDealerCount(bj.dealerVisibleCards.length);
              }}
              className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)]/90 px-4 py-1.5 text-xs font-semibold text-[var(--accent-hover)] transition hover:border-[var(--accent-primary)]"
            >
              Dealer drawing… (Skip)
            </button>
          ) : state.phase === "hand_settlement" && casino.settlement ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--bg-surface)]/95 px-4 py-1.5 text-center shadow-2xl"
            >
              <p className="font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)] sm:text-base">
                {casino.settlement.headline}
              </p>
              {viewerSettlement && (
                <p
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold ${
                    viewerSettlement.netDelta > 0
                      ? "border-[var(--status-success)]/50 bg-[var(--status-success)]/15 text-[var(--status-success)]"
                      : viewerSettlement.netDelta < 0
                        ? "border-[var(--status-danger)]/50 bg-[var(--status-danger)]/15 text-[var(--status-danger)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 text-[var(--text-primary)]"
                  }`}
                >
                  {viewerSettlement.netDelta > 0
                    ? `+${formatChips(viewerSettlement.netDelta)} chips`
                    : viewerSettlement.netDelta < 0
                      ? `${formatChips(viewerSettlement.netDelta)} chips`
                      : "Push — Bet Returned"}
                </p>
              )}
            </motion.div>
          ) : (
            !isSpectator &&
            (state.phase === "betting" || displayedCircleBet > 0) && (
              <div
                data-testid="bj-betting-circle"
                onDragOver={(e) => {
                  if (!canInteractBetCircle) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  if (!isDragOverBetCircle) setIsDragOverBetCircle(true);
                }}
                onDragLeave={() => setIsDragOverBetCircle(false)}
                onDrop={handleBetCircleDrop}
                className={`flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-dashed transition sm:h-24 sm:w-24 ${
                  isDragOverBetCircle
                    ? "scale-105 border-[var(--accent-hover)] bg-[var(--accent-primary)]/25 shadow-[0_0_28px_rgba(229,184,105,0.45)]"
                    : displayedCircleBet > 0
                      ? "border-[var(--accent-primary)]/70 bg-[var(--bg-canvas)]/45 shadow-[0_0_18px_rgba(229,184,105,0.2)]"
                      : "border-[var(--accent-primary)]/40 bg-[var(--bg-canvas)]/30"
                }`}
              >
                {displayedCircleBet > 0 ? (
                  <ChipStack amount={displayedCircleBet} size="sm" />
                ) : (
                  <span className="px-2 text-center text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]/85">
                    {isCoarsePointer ? "Tap Chips" : "Drop Chips"}
                  </span>
                )}
              </div>
            )
          )}

          {/* Viewer Hand(s) Zone */}
          {!isSpectator && (
            <div className="relative flex flex-col items-center gap-1.5">
              <SeatReactionBubble
                reaction={activeReactions[state.viewerPlayerId]}
                className="-top-4 right-0"
              />
              {viewerHands.length > 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-4">
                  {viewerHands.map((hand, idx) => {
                    const isActive = isViewerTurn && idx === activeHandIdx;
                    return (
                      <div
                        key={hand.handId}
                        className={`flex flex-col items-center gap-1 rounded-2xl border p-2 transition ${
                          isActive
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 shadow-[0_0_24px_rgba(229,184,105,0.22)]"
                            : "border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/35"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
                            {formatBjValue(hand.value)}
                          </span>
                          <ChipBadge amount={hand.bet} label="Bet" size="sm" />
                          {hand.isDoubled && (
                            <span className="rounded bg-[var(--accent-primary)]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--accent-primary)]">
                              2×
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-center -space-x-4 sm:-space-x-2">
                          {hand.cards.map((card, cIdx) => (
                            <motion.div
                              key={card.instanceId}
                              initial={{ opacity: 0, y: 18, scale: 0.9 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              transition={{ delay: cIdx * 0.06 }}
                            >
                              <PlayingCard
                                card={card}
                                size={otherPlayers.length > 0 ? "md" : "lg"}
                              />
                            </motion.div>
                          ))}
                        </div>

                        {hand.outcome && !isRevealingDealer && (
                          <span
                            className={`rounded-full border px-3 py-0.5 text-xs font-bold ${getOutcomeBadgeStyle(hand.outcome)}`}
                          >
                            {hand.outcome === "blackjack"
                              ? `Blackjack! +${formatChips(hand.netDelta ?? 0)}`
                              : hand.outcome === "win"
                                ? `Win +${formatChips(hand.netDelta ?? 0)}`
                                : hand.outcome === "push"
                                  ? "Push"
                                  : `-${formatChips(Math.abs(hand.netDelta ?? hand.bet))}`}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-[var(--accent-primary)]/30 bg-[var(--bg-canvas)]/35 px-6 py-3 text-center text-xs text-[var(--text-muted)]">
                  {viewerSeat?.isEliminated
                    ? "Not enough chips remaining for the minimum bet."
                    : state.phase === "betting"
                      ? isCoarsePointer
                        ? "Tap chips below to build your bet and deal."
                        : "Click or drag chips into the betting circle to deal."
                      : "Waiting for next hand…"}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Contextual Action / Betting Bar */}
      {isSpectator ? (
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--status-success)]/35 bg-[var(--bg-surface)]/95 px-4 py-2.5 text-xs shadow-xl">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--status-success)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
              Spectating Live
            </span>
            <span className="text-[var(--text-muted)]">
              Limits {formatChips(minBet)}–{formatChips(bj.maxBet)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {state.currentTurnPlayerId && (
              <span className="text-[var(--text-muted)]">
                Turn:{" "}
                <strong className="text-[var(--text-primary)]">
                  {state.players.find(
                    (p) => p.playerId === state.currentTurnPlayerId
                  )?.displayName ?? "Player"}
                </strong>
              </span>
            )}
            {turnDeadline && <TurnTimerBadge deadline={turnDeadline} />}
          </div>
        </div>
      ) : (
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-3 py-2.5 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-1.5">
            <div className="flex items-center gap-2.5">
              <ChipBadge
                amount={viewerSeat?.chips ?? 0}
                label="Stack"
                size="md"
                tone="gold"
              />
              <span className="text-xs text-[var(--text-muted)]">
                Limits {formatChips(minBet)}–{formatChips(bj.maxBet)}
              </span>
              {turnDeadline?.playerId === state.viewerPlayerId && (
                <TurnTimerBadge deadline={turnDeadline} variant="bar" />
              )}
            </div>
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {bjRules?.dealerHitsSoft17
                ? "Dealer hits soft 17"
                : "Dealer stands on soft 17"}
              {" · "}3:2 Blackjack
            </span>
          </div>

          {state.phase === "betting" && !viewerSeat?.isEliminated ? (
            viewerSeat && viewerSeat.currentBet > 0 ? (
              <div className="flex items-center justify-center gap-2 py-2 text-sm text-[var(--accent-primary)]">
                <Check className="h-4 w-4" />
                <span>
                  Bet placed ({formatChips(viewerSeat.currentBet)} chips) — waiting for table…
                </span>
              </div>
            ) : (
              <div className="flex flex-col gap-2.5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    {CHIP_DENOMS.map((val) => (
                      <ChipButton
                        key={val}
                        value={val}
                        draggable={!isCoarsePointer}
                        disabled={betAmount + val > maxBetAllowed}
                        onClick={() => handleAddChip(val)}
                      />
                    ))}

                    <div className="flex flex-wrap items-center gap-1.5">
                      <label className="sr-only" htmlFor="bj-custom-bet">
                        Custom bet amount
                      </label>
                      <input
                        id="bj-custom-bet"
                        type="number"
                        min={0}
                        max={maxBetAllowed}
                        step={1}
                        inputMode="numeric"
                        value={betInputText}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setBetInputText(raw);
                          if (raw === "") {
                            setBetAmount(0);
                            return;
                          }
                          const parsed = Number.parseInt(raw, 10);
                          if (Number.isFinite(parsed) && parsed >= 0) {
                            setBetAmount(parsed);
                          }
                        }}
                        aria-label="Custom bet amount"
                        placeholder="Bet"
                        className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                      />

                      {lastPlacedBet >= minBet &&
                        lastPlacedBet <= maxBetAllowed && (
                          <button
                            type="button"
                            onClick={() => {
                              playSoundEffect("chip", sound);
                              syncBetAmount(lastPlacedBet);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2.5 py-2 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>Rebet</span>
                          </button>
                        )}

                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect("chip", sound);
                          syncBetAmount(minBet);
                        }}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Min
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect("chip", sound);
                          syncBetAmount(maxBetAllowed);
                        }}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Max
                      </button>
                      <button
                        type="button"
                        onClick={() => syncBetAmount(0)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                        aria-label="Clear bet"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Clear</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col items-stretch gap-1 lg:items-end">
                    <button
                      type="button"
                      disabled={isSubmitting || !isBetValid}
                      onClick={handleDealHand}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-3 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <span>Deal · {formatChips(betAmount)}</span>
                      <ArrowRight className="h-4 w-4" />
                      <kbd
                        aria-hidden="true"
                        className="hidden rounded border border-black/25 bg-black/15 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-80 sm:inline-flex"
                      >
                        ↵
                      </kbd>
                    </button>
                    {betHelperText && (
                      <span
                        className="text-center text-[11px] font-medium text-[var(--accent-hover)] lg:text-right"
                        role="status"
                      >
                        {betHelperText}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          ) : state.phase === "hand_settlement" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[var(--text-muted)]">
                {viewerSeat &&
                !viewerSeat.hasCashedOut &&
                viewerSeat.chips < minBet &&
                bj?.rebuyEnabled
                  ? `Below minimum bet (${minBet}) — rebuy +${formatChips(bj.startingChips)} to keep playing.`
                  : waitingForOthersNextHand
                    ? "Confirmed — waiting for other players…"
                    : "Inspect the hand outcome above, then deal the next hand."}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {viewerSeat &&
                  !viewerSeat.hasCashedOut &&
                  viewerSeat.chips < minBet &&
                  bj?.rebuyEnabled &&
                  (bj.maxRebuys < 0 || viewerSeat.rebuysUsed < bj.maxRebuys) && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() =>
                        void onSubmitIntent({
                          type: "rebuy",
                          amount: bj.startingChips
                        })
                      }
                      className="rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 px-4 py-2.5 text-xs font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)] disabled:opacity-45"
                    >
                      Rebuy +{formatChips(bj.startingChips)}
                    </button>
                  )}
                {state.sessionEndMode === "unlimited" &&
                  viewerSeat &&
                  !viewerSeat.hasCashedOut && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void onSubmitIntent({ type: "cash_out" })}
                      className="rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3.5 py-2.5 text-xs font-semibold text-[#FCA5A5] hover:bg-[var(--status-danger)]/20 disabled:opacity-45"
                    >
                      Cash Out
                    </button>
                  )}
                {lastPlacedBet >= minBet &&
                  viewerSeat &&
                  !viewerSeat.isEliminated &&
                  !waitingForOthersNextHand &&
                  viewerSeat.chips >= lastPlacedBet && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => {
                        pendingAutoBetRef.current = lastPlacedBet;
                        void onSubmitIntent({ type: "next_hand" });
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 px-4 py-2.5 text-xs font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)] disabled:opacity-45"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Rebet &amp; Deal ({formatChips(lastPlacedBet)})</span>
                    </button>
                  )}
                <button
                  type="button"
                  disabled={
                    isSubmitting ||
                    waitingForOthersNextHand ||
                    (viewerSeat?.isEliminated ?? false)
                  }
                  onClick={() => void onSubmitIntent({ type: "next_hand" })}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-45"
                >
                  <span>Next Hand</span>
                  <ArrowRight className="h-4 w-4" />
                  <kbd
                    aria-hidden="true"
                    className="hidden rounded border border-black/25 bg-black/15 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-80 sm:inline-flex"
                  >
                    ↵
                  </kbd>
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:justify-end">
              <button
                type="button"
                disabled={!isViewerTurn || isSubmitting}
                onClick={() =>
                  void onSubmitIntent({
                    type: "blackjack_action",
                    action: "hit"
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Hit</span>
                <kbd
                  aria-hidden="true"
                  className="hidden rounded border border-black/25 bg-black/15 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-80 sm:inline-flex"
                >
                  H
                </kbd>
              </button>

              <button
                type="button"
                disabled={!isViewerTurn || isSubmitting}
                onClick={() =>
                  void onSubmitIntent({
                    type: "blackjack_action",
                    action: "stand"
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Hand className="h-4 w-4" />
                <span>Stand</span>
                <kbd
                  aria-hidden="true"
                  className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
                >
                  S
                </kbd>
              </button>

              <button
                type="button"
                disabled={!canDouble || isSubmitting}
                onClick={() =>
                  void onSubmitIntent({
                    type: "blackjack_action",
                    action: "double_down"
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <CopyPlus className="h-4 w-4" />
                <span>Double Down</span>
                <kbd
                  aria-hidden="true"
                  className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
                >
                  D
                </kbd>
              </button>

              <button
                type="button"
                disabled={!canSplit || isSubmitting}
                onClick={() =>
                  void onSubmitIntent({
                    type: "blackjack_action",
                    action: "split"
                  })
                }
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-4 py-2.5 text-sm font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Split className="h-4 w-4" />
                <span>Split</span>
                <kbd
                  aria-hidden="true"
                  className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
                >
                  X
                </kbd>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
