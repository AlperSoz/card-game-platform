import { evaluateBestPokerHand, type PlayerViewState } from "@talo/engine";
import { ArrowRight, Bot, FastForward, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ClientGameIntent,
  RoomSnapshot,
  TableReaction,
  TurnDeadline
} from "@talo/protocol";
import { useTableShortcuts } from "../../hooks/useTableShortcuts.js";
import { playSoundEffect } from "../../lib/sound.js";
import {
  getOpponentSeatPositions,
  getSeatAnchorStyle,
  getSeatChipOriginOffset,
  type SeatSlot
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
  ChipStack,
  formatChips,
  type ChipFlightItem
} from "./ChipBadge.js";

interface PokerTableProps {
  state: PlayerViewState;
  room: RoomSnapshot | null;
  isSubmitting: boolean;
  shortcutsEnabled?: boolean | undefined;
  isSpectator?: boolean | undefined;
  turnDeadline?: TurnDeadline | null | undefined;
  activeReactions?: Readonly<Record<string, TableReaction>> | undefined;
  onSubmitIntent: (intent: ClientGameIntent) => Promise<boolean>;
}

export function PokerTable({
  state,
  room,
  isSubmitting,
  shortcutsEnabled = true,
  isSpectator = false,
  turnDeadline = null,
  activeReactions = {},
  onSubmitIntent
}: PokerTableProps) {
  const sound = useAppStore((s) => s.sound);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const casino = state.casino;
  const poker = casino?.poker;
  const viewerSeat = casino?.seats.find(
    (s) => s.playerId === state.viewerPlayerId
  );

  const toCall =
    poker && viewerSeat
      ? Math.max(0, poker.currentBetToMatch - viewerSeat.currentBet)
      : 0;
  const maxTotalBet = viewerSeat
    ? viewerSeat.currentBet + viewerSeat.chips
    : 0;
  const minBetOrRaise = poker
    ? poker.currentBetToMatch === 0
      ? Math.min(poker.bigBlind, maxTotalBet)
      : Math.min(
          maxTotalBet,
          poker.currentBetToMatch +
            Math.max(poker.bigBlind, poker.minRaiseDelta)
        )
    : 20;

  const [betTarget, setBetTarget] = useState<number>(minBetOrRaise);
  const [buyInInput, setBuyInInput] = useState<number>(
    poker?.startingChips ?? 1000
  );
  const [rebuyInput, setRebuyInput] = useState<number>(
    poker?.startingChips ?? 1000
  );
  const [topUpOpen, setTopUpOpen] = useState<boolean>(false);
  const [topUpInput, setTopUpInput] = useState<number>(0);

  // Dramatic all-in community card runout staging
  const [visibleCommunityCount, setVisibleCommunityCount] = useState<number>(
    poker?.communityCards.length ?? 0
  );
  const [isRunoutActive, setIsRunoutActive] = useState<boolean>(false);
  const [showdownReady, setShowdownReady] = useState<boolean>(
    state.phase === "hand_settlement"
  );
  const runoutTimersRef = useRef<number[]>([]);
  const prevPhaseRef = useRef<string>(state.phase);
  const prevCommunityLenRef = useRef<number>(poker?.communityCards.length ?? 0);
  const prevRoundRef = useRef<number>(state.roundNumber);

  // Animated chip flights across the felt
  const [chipFlights, setChipFlights] = useState<ChipFlightItem[]>([]);
  const flightTimersRef = useRef<number[]>([]);
  const prevSeatBetsRef = useRef<Record<string, number>>({});
  const payoutTriggeredRoundRef = useRef<number | null>(null);

  const clearRunoutTimers = useCallback(() => {
    for (const t of runoutTimersRef.current) {
      window.clearTimeout(t);
    }
    runoutTimersRef.current = [];
  }, []);

  const enqueueFlight = useCallback((flight: ChipFlightItem, ttlMs = 950) => {
    setChipFlights((prev) => [...prev.slice(-8), flight]);
    const t = window.setTimeout(() => {
      flightTimersRef.current = flightTimersRef.current.filter((id) => id !== t);
      setChipFlights((prev) => prev.filter((f) => f.id !== flight.id));
    }, ttlMs);
    flightTimersRef.current.push(t);
  }, []);

  useEffect(() => {
    return () => {
      clearRunoutTimers();
      for (const t of flightTimersRef.current) {
        window.clearTimeout(t);
      }
      flightTimersRef.current = [];
    };
  }, [clearRunoutTimers]);

  useEffect(() => {
    setBetTarget(minBetOrRaise);
  }, [minBetOrRaise, state.turnNumber]);

  const viewerBounds = poker?.buyInBoundsByPlayer[state.viewerPlayerId];
  useEffect(() => {
    if (!poker || !viewerBounds) return;
    if (state.phase === "buy_in") {
      setBuyInInput(
        Math.min(
          viewerBounds.max,
          Math.max(viewerBounds.min, poker.startingChips)
        )
      );
    } else if (state.phase === "hand_settlement") {
      if (viewerBounds.canRebuy) {
        setRebuyInput(
          Math.min(
            viewerBounds.max,
            Math.max(viewerBounds.min, poker.startingChips)
          )
        );
      }
      if (viewerBounds.canTopUp && viewerSeat) {
        setTopUpInput(Math.max(1, viewerBounds.max - viewerSeat.chips));
      } else {
        setTopUpOpen(false);
      }
    }
  }, [state.phase, state.roundNumber, poker?.startingChips, viewerBounds, viewerSeat]);

  const opponents = useMemo(
    () => state.players.filter((p) => p.playerId !== state.viewerPlayerId),
    [state.players, state.viewerPlayerId]
  );

  const seatPositions = useMemo(
    () => getOpponentSeatPositions(opponents.length),
    [opponents.length]
  );

  const slotByPlayerId = useMemo(() => {
    const map = new Map<string, SeatSlot | "viewer">();
    map.set(state.viewerPlayerId, "viewer");
    opponents.forEach((opp, idx) => {
      const coord = seatPositions[idx];
      if (coord) {
        map.set(opp.playerId, coord.slot);
      }
    });
    return map;
  }, [opponents, seatPositions, state.viewerPlayerId]);

  // Detect dramatic all-in runout transition & manage visible community cards
  useEffect(() => {
    if (!poker) return;
    const totalCards = poker.communityCards.length;
    const prevPhase = prevPhaseRef.current;
    const prevLen = prevCommunityLenRef.current;
    const isNewRound = prevRoundRef.current !== state.roundNumber;

    if (isNewRound || state.phase === "playing") {
      clearRunoutTimers();
      setIsRunoutActive(false);
      setVisibleCommunityCount(totalCards);
      setShowdownReady(false);
      if (isNewRound) {
        payoutTriggeredRoundRef.current = null;
        prevSeatBetsRef.current = {};
      }
    } else if (
      prevPhase === "playing" &&
      state.phase === "hand_settlement"
    ) {
      const revealedCount = Object.keys(poker.revealedHands).length;
      const shouldStageRunout =
        poker.allInPlayerIds.length > 0 &&
        revealedCount >= 2 &&
        totalCards > prevLen;

      if (shouldStageRunout) {
        clearRunoutTimers();
        setIsRunoutActive(true);
        setShowdownReady(false);
        setVisibleCommunityCount(prevLen);

        const steps: Array<{ delayMs: number; count: number }> = [];
        let elapsed = 0;
        if (prevLen < 3 && totalCards >= 3) {
          elapsed += 450;
          steps.push({ delayMs: elapsed, count: 3 });
        }
        if (prevLen < 4 && totalCards >= 4) {
          elapsed += steps.length > 0 ? 900 : 650;
          steps.push({ delayMs: elapsed, count: 4 });
        }
        if (prevLen < 5 && totalCards >= 5) {
          elapsed += steps.length > 0 ? 900 : 700;
          steps.push({ delayMs: elapsed, count: 5 });
        }
        const finishDelay = elapsed + 700;

        for (const step of steps) {
          const timer = window.setTimeout(() => {
            setVisibleCommunityCount(step.count);
            playSoundEffect("card_draw", soundRef.current);
          }, step.delayMs);
          runoutTimersRef.current.push(timer);
        }

        const finishTimer = window.setTimeout(() => {
          setVisibleCommunityCount(totalCards);
          setIsRunoutActive(false);
          setShowdownReady(true);
        }, finishDelay);
        runoutTimersRef.current.push(finishTimer);
      } else {
        clearRunoutTimers();
        setIsRunoutActive(false);
        setVisibleCommunityCount(totalCards);
        setShowdownReady(true);
      }
    } else if (state.phase === "hand_settlement" && !isRunoutActive) {
      setVisibleCommunityCount(totalCards);
      setShowdownReady(true);
    }

    prevPhaseRef.current = state.phase;
    prevCommunityLenRef.current = totalCards;
    prevRoundRef.current = state.roundNumber;
  }, [state.phase, state.roundNumber, poker, isRunoutActive, clearRunoutTimers]);

  // Trigger wager chip flights whenever a player's street bet rises
  useEffect(() => {
    if (!casino || state.phase !== "playing") return;
    for (const seat of casino.seats) {
      const prev = prevSeatBetsRef.current[seat.playerId] ?? 0;
      if (seat.currentBet > prev) {
        const delta = seat.currentBet - prev;
        const slot = slotByPlayerId.get(seat.playerId) ?? "top-center";
        enqueueFlight({
          id: `pk-bet-${seat.playerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          amount: delta,
          from: getSeatChipOriginOffset(slot),
          to: { x: 0, y: -12 },
          kind: "wager",
          label: formatChips(delta)
        });
      }
      prevSeatBetsRef.current[seat.playerId] = seat.currentBet;
    }
  }, [casino, state.phase, slotByPlayerId, enqueueFlight]);

  // Trigger payout chip flights once showdown is revealed
  useEffect(() => {
    if (
      state.phase !== "hand_settlement" ||
      !showdownReady ||
      !casino?.settlement
    ) {
      return;
    }
    if (payoutTriggeredRoundRef.current === state.roundNumber) return;
    payoutTriggeredRoundRef.current = state.roundNumber;

    const winners = casino.settlement.entries.filter((e) => e.netDelta > 0);
    winners.forEach((entry, idx) => {
      const slot = slotByPlayerId.get(entry.playerId) ?? "top-center";
      enqueueFlight(
        {
          id: `pk-win-${entry.playerId}-${state.roundNumber}-${idx}`,
          amount: entry.netDelta,
          from: { x: 0, y: -12 },
          to: getSeatChipOriginOffset(slot),
          kind: "payout",
          label: `+${formatChips(entry.netDelta)}`
        },
        1500
      );
    });
    if (winners.length > 0 && isRunoutActive) {
      const viewerWon = winners.some(
        (w) => w.playerId === state.viewerPlayerId
      );
      playSoundEffect(viewerWon ? "win" : "chip", soundRef.current);
    }
  }, [
    state.phase,
    state.roundNumber,
    state.viewerPlayerId,
    showdownReady,
    casino?.settlement,
    slotByPlayerId,
    enqueueFlight
  ]);

  const handleSkipRunout = () => {
    if (!poker) return;
    clearRunoutTimers();
    setVisibleCommunityCount(poker.communityCards.length);
    setIsRunoutActive(false);
    setShowdownReady(true);
  };

  const shownCommunityCards = useMemo(
    () =>
      poker
        ? poker.communityCards.slice(0, visibleCommunityCount)
        : [],
    [poker, visibleCommunityCount]
  );

  const viewerLiveHand = useMemo(() => {
    if (!poker) return null;
    const all = [...state.viewerHand, ...shownCommunityCards];
    if (all.length < 5) return null;
    return evaluateBestPokerHand(all);
  }, [state.viewerHand, poker, shownCommunityCards]);

  const isViewerTurn =
    Boolean(casino && poker) &&
    state.phase === "playing" &&
    state.currentTurnPlayerId === state.viewerPlayerId;

  const alreadyActedOnFullBet = poker
    ? poker.actedPlayerIdsThisStreet.includes(state.viewerPlayerId) &&
      poker.currentBetToMatch > poker.lastFullBetToMatch
    : false;

  const canCheck = isViewerTurn && toCall === 0;
  const canCall = isViewerTurn && toCall > 0;
  const canRaiseOrBet =
    Boolean(poker) &&
    isViewerTurn &&
    (viewerSeat?.chips ?? 0) > toCall &&
    !(poker!.currentBetToMatch > 0 && alreadyActedOnFullBet);

  const waitingForNextHand =
    state.phase === "hand_settlement" &&
    (viewerSeat?.hasConfirmedNextHand ?? false);

  const setQuickSize = (target: number) => {
    const clamped = Math.max(
      minBetOrRaise,
      Math.min(maxTotalBet, Math.trunc(target))
    );
    setBetTarget(clamped);
  };

  const handleBetOrRaise = () => {
    if (!poker) return;
    if (betTarget >= maxTotalBet) {
      void onSubmitIntent({ type: "poker_action", action: "all_in" });
      return;
    }
    if (poker.currentBetToMatch === 0) {
      void onSubmitIntent({
        type: "poker_action",
        action: "bet",
        amount: betTarget
      });
    } else {
      void onSubmitIntent({
        type: "poker_action",
        action: "raise",
        amount: betTarget
      });
    }
  };

  useTableShortcuts({
    disabled: !casino || !poker || !shortcutsEnabled || isSubmitting || isSpectator,
    onConfirm: () => {
      if (
        state.phase === "hand_settlement" &&
        !waitingForNextHand &&
        !(viewerSeat?.isEliminated ?? false)
      ) {
        void onSubmitIntent({ type: "next_hand" });
      }
    },
    onKey: (lower) => {
      if (!isViewerTurn) return false;
      if (lower === "f" && toCall > 0) {
        void onSubmitIntent({ type: "poker_action", action: "fold" });
        return true;
      }
      if (lower === "c") {
        if (canCheck) {
          void onSubmitIntent({ type: "poker_action", action: "check" });
          return true;
        }
        if (canCall) {
          void onSubmitIntent({ type: "poker_action", action: "call" });
          return true;
        }
      }
      if (lower === "r" && canRaiseOrBet && maxTotalBet >= minBetOrRaise) {
        handleBetOrRaise();
        return true;
      }
      if (lower === "a" && canRaiseOrBet && maxTotalBet >= minBetOrRaise) {
        setQuickSize(maxTotalBet);
        return true;
      }
      return false;
    }
  });

  if (!casino || !poker) return null;

  const foldedSet = new Set(poker.foldedPlayerIds);
  const allInSet = new Set(poker.allInPlayerIds);
  const dealerPlayerId =
    state.players[poker.dealerButtonIndex]?.playerId ?? null;

  const winningCardIds = useMemo(() => {
    const ids = new Set<string>();
    if (
      state.phase !== "hand_settlement" ||
      !showdownReady ||
      !casino.settlement?.potBreakdown
    ) {
      return ids;
    }
    for (const pot of casino.settlement.potBreakdown) {
      for (const winnerId of pot.winnerIds) {
        const rev = poker.revealedHands[winnerId];
        if (rev) {
          for (const cid of rev.evaluation.bestFiveCardIds) {
            ids.add(cid);
          }
        }
      }
    }
    return ids;
  }, [state.phase, showdownReady, casino.settlement, poker.revealedHands]);
  const hasShowdownHighlight = winningCardIds.size > 0;

  const buyInPolicyLabel =
    poker.buyInPolicy === "match_leader"
      ? "Match Chip Leader"
      : poker.buyInPolicy === "match_second_highest"
        ? "Match 2nd Highest"
        : poker.buyInPolicy === "match_average"
          ? "Match Table Average"
          : poker.buyInPolicy === "range"
            ? "Buy-In Range"
            : "Fixed Buy-In";

  const viewerSettlement = casino.settlement?.entries.find(
    (e) => e.playerId === state.viewerPlayerId
  );

  const hasTopPerimeterSeat = seatPositions.some(
    (p) =>
      p.slot === "top-center" ||
      p.slot === "upper-left" ||
      p.slot === "upper-right"
  );
  const hasSidePerimeterSeat = seatPositions.some(
    (p) => p.slot !== "top-center"
  );

  const renderOpponentCard = (player: (typeof opponents)[number]) => {
    const seat = casino.seats.find((s) => s.playerId === player.playerId);
    const lobbyPlayer = room?.players.find(
      (p) => p.playerId === player.playerId
    );
    const isTurn =
      state.phase === "playing" &&
      state.currentTurnPlayerId === player.playerId;
    const isDealer = player.playerId === dealerPlayerId;
    const isSb = player.playerId === poker.smallBlindPlayerId;
    const isBb = player.playerId === poker.bigBlindPlayerId;
    const isFolded = foldedSet.has(player.playerId);
    const isAllIn = allInSet.has(player.playerId);
    const revealed = poker.revealedHands[player.playerId];
    const settlementEntry = casino.settlement?.entries.find(
      (e) => e.playerId === player.playerId
    );

    return (
      <div
        key={player.playerId}
        className={`relative flex min-w-[162px] max-w-[208px] flex-col gap-1.5 rounded-2xl border px-3 py-2 transition ${
          isTurn
            ? "border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-[0_0_22px_rgba(229,184,105,0.25)]"
            : isFolded
              ? "border-[var(--border-subtle)]/60 bg-[var(--bg-surface)]/55 opacity-60"
              : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/92"
        }`}
      >
        <SeatReactionBubble reaction={activeReactions[player.playerId]} />
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-xs font-bold text-[var(--text-primary)]">
              {getDisplayInitials(player.displayName)}
              {isDealer && (
                <span
                  className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[9px] font-black text-[var(--accent-contrast)] shadow"
                  title="Dealer Button"
                >
                  D
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
                  {player.displayName}
                </span>
                {lobbyPlayer?.isBot && (
                  <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-1 py-0.5 text-[9px] font-bold uppercase text-[var(--accent-primary)]">
                    <Bot className="mr-0.5 h-2.5 w-2.5" />
                    Bot
                  </span>
                )}
              </div>
              <div className="mt-0.5 flex items-center gap-1">
                <ChipBadge amount={seat?.chips ?? 0} size="sm" tone="muted" />
                {isSb && (
                  <span className="rounded bg-[var(--bg-elevated)] px-1 text-[9px] font-bold text-[var(--accent-primary)]">
                    SB
                  </span>
                )}
                {isBb && (
                  <span className="rounded bg-[var(--bg-elevated)] px-1 text-[9px] font-bold text-[var(--accent-primary)]">
                    BB
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Cards (face down during active streets, revealed immediately on showdown/all-in runout) */}
        <div className="flex items-center justify-between gap-2">
          {revealed ? (
            <div className="flex items-center gap-1.5">
              <div className="flex -space-x-3">
                {revealed.cards.map((card) => {
                  const isWinCard = winningCardIds.has(card.instanceId);
                  return (
                    <div
                      key={card.instanceId}
                      className={`transition-all duration-300 ${
                        hasShowdownHighlight
                          ? isWinCard
                            ? "z-10 -translate-y-1 drop-shadow-[0_0_12px_rgba(229,184,105,0.65)]"
                            : "opacity-45"
                          : ""
                      }`}
                    >
                      <PlayingCard
                        card={card}
                        size="sm"
                        highlighted={isWinCard}
                      />
                    </div>
                  );
                })}
              </div>
              {showdownReady && (
                <span className="text-[10px] font-semibold leading-tight text-[var(--accent-hover)]">
                  {revealed.evaluation.categoryName}
                </span>
              )}
            </div>
          ) : (
            <div className="flex items-center gap-1">
              {!seat?.isEliminated && !isFolded && player.handCount > 0 ? (
                <div className="flex -space-x-4">
                  <CardBack size="sm" />
                  <CardBack size="sm" />
                </div>
              ) : (
                <span className="text-[11px] text-[var(--text-muted)]">
                  {seat?.isEliminated ? "Busted" : "Folded"}
                </span>
              )}
            </div>
          )}

          <div className="text-right">
            {seat && seat.currentBet > 0 && state.phase === "playing" && (
              <ChipStack amount={seat.currentBet} size="xs" />
            )}
            {isAllIn && (
              <span className="mt-0.5 inline-block rounded bg-[var(--status-danger)]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[var(--status-danger)]">
                All-In
              </span>
            )}
            {settlementEntry &&
              state.phase === "hand_settlement" &&
              showdownReady && (
                <span
                  className={`mt-0.5 inline-block font-mono text-[11px] font-bold ${
                    settlementEntry.netDelta > 0
                      ? "text-[var(--status-success)]"
                      : "text-[var(--text-muted)]"
                  }`}
                >
                  {settlementEntry.netDelta > 0
                    ? `+${formatChips(settlementEntry.netDelta)}`
                    : settlementEntry.netDelta < 0
                      ? formatChips(settlementEntry.netDelta)
                      : "0"}
                </span>
              )}
          </div>
        </div>

        <div className="flex h-4 items-center justify-between gap-1.5 text-[10px]">
          {isTurn && lobbyPlayer?.isBot ? (
            <span className="animate-pulse font-medium text-[var(--accent-hover)]">
              Thinking…
            </span>
          ) : seat?.lastAction ? (
            <span className="text-[var(--text-muted)]">{seat.lastAction}</span>
          ) : (
            <span aria-hidden="true">&nbsp;</span>
          )}
          {turnDeadline?.playerId === player.playerId && (
            <TurnTimerBadge deadline={turnDeadline} compact />
          )}
        </div>
      </div>
    );
  };

  const streetBadgeText =
    state.phase === "hand_settlement"
      ? isRunoutActive
        ? visibleCommunityCount < 3
          ? "All-In Runout"
          : visibleCommunityCount === 3
            ? "Flop"
            : visibleCommunityCount === 4
              ? "Turn"
              : "River"
        : "Showdown"
      : poker.streetName;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-3 py-1">
      {/* Mobile / Tablet compact opponents row (< lg avoids 768px overlaps) */}
      <div className="flex flex-wrap items-center justify-center gap-2 lg:hidden">
        {opponents.map((player) => renderOpponentCard(player))}
      </div>

      {/* Desktop Perimeter Oval Stage (lg+) */}
      <div
        className={`relative mx-auto flex w-full max-w-6xl flex-1 items-center justify-center ${
          hasTopPerimeterSeat ? "lg:pt-28" : "lg:pt-6"
        } ${
          hasSidePerimeterSeat ? "lg:px-52" : "lg:px-8"
        } lg:pb-6`}
      >
        {opponents.map((player, idx) => {
          const coord = seatPositions[idx];
          if (!coord) return null;
          return (
            <div
              key={player.playerId}
              data-seat-slot={coord.slot}
              style={getSeatAnchorStyle(coord)}
              className="absolute z-20 hidden lg:block"
            >
              {renderOpponentCard(player)}
            </div>
          );
        })}

        {/* Center Felt: Pot Stack, Side Pots, Community Cards & Runout / Showdown Banner */}
        <div className="table-felt table-felt-rim relative mx-auto flex min-h-[210px] w-full max-w-4xl flex-col items-center justify-center gap-3 rounded-[36px] px-3 py-4 sm:min-h-[260px] sm:rounded-[108px] sm:px-5">
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]">
            <AnimatedChipFlight flights={chipFlights} />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {state.phase === "buy_in" ? "Buy-In" : streetBadgeText}
            </span>

            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/65 px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
              {poker.format === "tournament"
                ? `Lvl ${poker.blindLevelIndex + 1} · ${poker.currentSmallBlind}/${poker.currentBigBlind}${poker.currentAnte > 0 ? ` (${poker.currentAnte})` : ""}${poker.handsUntilNextBlindLevel !== null ? ` · ↑${poker.handsUntilNextBlindLevel}h` : ""}`
                : `Cash · ${poker.currentSmallBlind}/${poker.currentBigBlind}`}
            </span>

            {casino.endAfterCurrentHand && (
              <span className="rounded-full border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/18 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FCA5A5]">
                Ending After Hand
              </span>
            )}

            {isRunoutActive && (
              <span className="inline-flex animate-pulse items-center gap-1 rounded-full border border-[var(--status-danger)]/60 bg-[var(--status-danger)]/20 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest text-[var(--status-danger)]">
                ALL-IN RUNOUT
              </span>
            )}

            <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-primary)]/45 bg-[var(--bg-canvas)]/65 px-3 py-1">
              {poker.potTotal > 0 && (
                <ChipStack amount={poker.potTotal} size="xs" showLabel={false} />
              )}
              <span className="font-mono text-xs font-bold text-[var(--accent-primary)]">
                Pot {formatChips(poker.potTotal)}
              </span>
            </div>

            {poker.allInPlayerIds.length > 0 &&
              poker.pots.length > 1 &&
              poker.pots.map((pot, idx) => (
                <span
                  key={idx}
                  className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]"
                >
                  {idx === 0 ? "Main" : `Side ${idx}`}: {formatChips(pot.amount)}
                </span>
              ))}

            {isRunoutActive && (
              <button
                type="button"
                onClick={handleSkipRunout}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-[10px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60 hover:text-[var(--accent-primary)]"
              >
                <FastForward className="h-3 w-3" />
                <span>Skip</span>
              </button>
            )}
          </div>

          {/* 5-Slot Community Board Rail — fits 5 cards on 390px without clipping */}
          <div className="grid w-full max-w-[330px] grid-cols-5 place-items-center gap-1 sm:flex sm:max-w-full sm:justify-center sm:gap-2.5">
            {Array.from({ length: 5 }).map((_, idx) => {
              const card = shownCommunityCards[idx];
              if (!card) {
                return (
                  <div
                    key={`slot-${idx}`}
                    className="h-20 w-14 rounded-lg border border-dashed border-[var(--accent-primary)]/25 bg-[var(--bg-canvas)]/30 sm:h-28 sm:w-20 sm:rounded-xl"
                    aria-hidden="true"
                  />
                );
              }
              return (
                <motion.div
                  key={card.instanceId}
                  initial={{ opacity: 0, scale: 0.8, y: -14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  transition={{ delay: idx >= 3 ? 0 : idx * 0.05 }}
                  className={`shrink-0 transition-all duration-300 ${
                    hasShowdownHighlight
                      ? winningCardIds.has(card.instanceId)
                        ? "z-10 -translate-y-1.5 drop-shadow-[0_0_14px_rgba(229,184,105,0.7)]"
                        : "opacity-45"
                      : ""
                  }`}
                >
                  <PlayingCard
                    card={card}
                    size="md"
                    highlighted={winningCardIds.has(card.instanceId)}
                  />
                </motion.div>
              );
            })}
          </div>

          {state.phase === "hand_settlement" &&
            showdownReady &&
            casino.settlement && (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-2xl border border-[var(--accent-primary)]/50 bg-[var(--bg-surface)]/95 px-4 py-2 text-center shadow-2xl"
              >
                <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--accent-primary)]">
                  <Trophy className="h-4 w-4" />
                  <span>{casino.settlement.headline}</span>
                </div>
                {viewerSettlement && (
                  <span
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
                      : `${formatChips(viewerSettlement.netDelta)} chips`}
                  </span>
                )}
              </motion.div>
            )}
        </div>
      </div>

      {/* Viewer Hole Cards + Contextual No-Limit Betting Bar (or Spectator Bar) */}
      {isSpectator ? (
        <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--status-success)]/35 bg-[var(--bg-surface)]/95 px-4 py-3 text-xs shadow-xl">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--status-success)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
              Spectating Live
            </span>
            <span className="text-[var(--text-muted)]">
              Blinds {poker.smallBlind}/{poker.bigBlind}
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
        <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-2.5">
          <SeatReactionBubble
            reaction={activeReactions[state.viewerPlayerId]}
            className="-top-4 left-4"
          />
          <div className="flex flex-wrap items-center justify-center gap-4">
            <div className="flex items-center gap-2">
              {state.viewerHand.length > 0 ? (
                state.viewerHand.map((card) => {
                  const isWinCard = winningCardIds.has(card.instanceId);
                  return (
                    <motion.div
                      key={card.instanceId}
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`transition-all duration-300 ${
                        hasShowdownHighlight
                          ? isWinCard
                            ? "z-10 -translate-y-1.5 drop-shadow-[0_0_16px_rgba(229,184,105,0.75)]"
                            : "opacity-50"
                          : ""
                      }`}
                    >
                      <PlayingCard
                        card={card}
                        size="lg"
                        highlighted={isWinCard}
                      />
                    </motion.div>
                  );
                })
              ) : (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-6 py-4 text-xs text-[var(--text-muted)]">
                  {viewerSeat?.isEliminated ? "Eliminated" : "Sitting out"}
                </div>
              )}
            </div>

            <div className="flex flex-col items-start gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <ChipBadge
                  amount={viewerSeat?.chips ?? 0}
                  label="Stack"
                  size="md"
                />
                {turnDeadline?.playerId === state.viewerPlayerId && (
                  <TurnTimerBadge deadline={turnDeadline} variant="bar" />
                )}
                {state.viewerPlayerId === dealerPlayerId && (
                  <span className="rounded-full bg-[var(--accent-primary)] px-2 py-0.5 text-[10px] font-black text-[var(--accent-contrast)]">
                    D
                  </span>
                )}
                {state.viewerPlayerId === poker.smallBlindPlayerId && (
                  <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
                    SB {poker.smallBlind}
                  </span>
                )}
                {state.viewerPlayerId === poker.bigBlindPlayerId && (
                  <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-bold text-[var(--accent-primary)]">
                    BB {poker.bigBlind}
                  </span>
                )}
              </div>
              {viewerLiveHand && (
                <span className="rounded-lg border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-2.5 py-1 text-xs font-semibold text-[var(--accent-hover)]">
                  {viewerLiveHand.label}
                </span>
              )}
              {viewerSeat &&
                viewerSeat.currentBet > 0 &&
                state.phase === "playing" && (
                  <ChipStack
                    amount={viewerSeat.currentBet}
                    size="xs"
                    label="Committed"
                  />
                )}
            </div>
          </div>

          {/* Action / Betting Bar */}
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-3 shadow-xl sm:p-3.5">
            {state.phase === "buy_in" && viewerBounds ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/14 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                      {buyInPolicyLabel}
                    </span>
                    <span className="font-mono text-xs text-[var(--text-muted)]">
                      Min {formatChips(viewerBounds.min)} · Max{" "}
                      {formatChips(viewerBounds.max)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] text-[var(--text-muted)]">
                    {state.players.map((p) => {
                      const ps = casino.seats.find((s) => s.playerId === p.playerId);
                      return (
                        <span
                          key={p.playerId}
                          className={`rounded-md border px-2 py-0.5 ${
                            ps?.hasConfirmedBuyIn
                              ? "border-[var(--status-success)]/45 bg-[var(--status-success)]/12 text-[var(--status-success)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60"
                          }`}
                        >
                          {p.displayName}:{" "}
                          {ps?.hasConfirmedBuyIn
                            ? formatChips(ps.chips)
                            : "Choosing…"}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {viewerSeat?.hasConfirmedBuyIn ? (
                  <span className="text-xs font-semibold text-[var(--status-success)]">
                    Bought in for {formatChips(viewerSeat.chips)} — waiting for
                    table…
                  </span>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setBuyInInput(viewerBounds.min)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Min
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setBuyInInput(
                            Math.min(
                              viewerBounds.max,
                              Math.max(viewerBounds.min, poker.startingChips)
                            )
                          )
                        }
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Std
                      </button>
                      <button
                        type="button"
                        onClick={() => setBuyInInput(viewerBounds.max)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Max
                      </button>
                    </div>
                    <input
                      type="range"
                      min={viewerBounds.min}
                      max={viewerBounds.max}
                      step={Math.max(1, poker.smallBlind)}
                      value={Math.min(
                        viewerBounds.max,
                        Math.max(viewerBounds.min, buyInInput)
                      )}
                      onChange={(e) => setBuyInInput(Number(e.target.value))}
                      aria-label="Buy-in amount"
                      className="w-28 accent-[var(--accent-primary)]"
                    />
                    <input
                      type="number"
                      min={viewerBounds.min}
                      max={viewerBounds.max}
                      value={buyInInput}
                      onChange={(e) => {
                        const parsed = Number.parseInt(e.target.value, 10);
                        if (Number.isFinite(parsed)) setBuyInInput(parsed);
                      }}
                      aria-label="Buy-in chips"
                      className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={
                        isSubmitting ||
                        buyInInput < viewerBounds.min ||
                        buyInInput > viewerBounds.max
                      }
                      onClick={() =>
                        void onSubmitIntent({
                          type: "buy_in",
                          amount: Math.trunc(buyInInput)
                        })
                      }
                      className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-45"
                    >
                      Buy In {formatChips(buyInInput)}
                    </button>
                  </div>
                )}
              </div>
            ) : state.phase === "hand_settlement" ? (
              <div className="flex flex-col gap-2.5">
                {viewerSeat &&
                  !viewerSeat.hasCashedOut &&
                  viewerSeat.chips <= 0 &&
                  viewerBounds?.canRebuy && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/10 px-3 py-2">
                      <span className="text-xs font-semibold text-[var(--accent-hover)]">
                        Out of chips! Rebuy to stay in the game
                        {viewerBounds.rebuysRemaining !== null
                          ? ` (${viewerBounds.rebuysRemaining} left)`
                          : " (unlimited)"}
                        .
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={viewerBounds.min}
                          max={viewerBounds.max}
                          value={rebuyInput}
                          onChange={(e) => {
                            const parsed = Number.parseInt(e.target.value, 10);
                            if (Number.isFinite(parsed)) setRebuyInput(parsed);
                          }}
                          aria-label="Rebuy chips"
                          className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs font-bold text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          disabled={
                            isSubmitting ||
                            rebuyInput < viewerBounds.min ||
                            rebuyInput > viewerBounds.max
                          }
                          onClick={() =>
                            void onSubmitIntent({
                              type: "rebuy",
                              amount: Math.trunc(rebuyInput)
                            })
                          }
                          className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
                        >
                          Rebuy {formatChips(rebuyInput)}
                        </button>
                        {poker.format === "cash" && (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() =>
                              void onSubmitIntent({ type: "cash_out" })
                            }
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          >
                            Cash Out
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                {topUpOpen && viewerBounds?.canTopUp && viewerSeat && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2">
                    <span className="text-xs text-[var(--text-muted)]">
                      Add up to{" "}
                      <strong className="font-mono text-[var(--text-primary)]">
                        {formatChips(viewerBounds.max - viewerSeat.chips)}
                      </strong>{" "}
                      chips (max stack {formatChips(viewerBounds.max)})
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={viewerBounds.max - viewerSeat.chips}
                        value={topUpInput}
                        onChange={(e) => {
                          const parsed = Number.parseInt(e.target.value, 10);
                          if (Number.isFinite(parsed)) setTopUpInput(parsed);
                        }}
                        aria-label="Top-up amount"
                        className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs font-bold text-[var(--text-primary)]"
                      />
                      <button
                        type="button"
                        disabled={
                          isSubmitting ||
                          topUpInput < 1 ||
                          topUpInput > viewerBounds.max - viewerSeat.chips
                        }
                        onClick={async () => {
                          const ok = await onSubmitIntent({
                            type: "rebuy",
                            amount: Math.trunc(topUpInput)
                          });
                          if (ok) setTopUpOpen(false);
                        }}
                        className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-[var(--accent-contrast)] disabled:opacity-45"
                      >
                        Add +{formatChips(topUpInput)}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[var(--text-muted)]">
                    {isRunoutActive
                      ? "Running out the community board…"
                      : viewerSeat?.hasCashedOut
                        ? "You cashed out — watching the table finish."
                        : viewerSeat?.chips === 0 && viewerBounds?.canRebuy
                          ? "Auto-deal paused while you choose Rebuy or Cash Out."
                          : waitingForNextHand
                            ? "Confirmed — dealing next hand…"
                            : "Next hand dealing automatically… · Open Log for full hand review"}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {viewerBounds?.canTopUp && !viewerSeat?.hasCashedOut && (
                      <button
                        type="button"
                        onClick={() => setTopUpOpen((o) => !o)}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
                      >
                        Top Up
                      </button>
                    )}
                    {poker.format === "cash" &&
                      viewerSeat &&
                      !viewerSeat.hasCashedOut &&
                      viewerSeat.chips > 0 && (
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() =>
                            void onSubmitIntent({ type: "cash_out" })
                          }
                          className="rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[var(--status-danger)]/20 disabled:opacity-45"
                        >
                          Cash Out
                        </button>
                      )}
                    <button
                      type="button"
                      disabled={
                        isSubmitting ||
                        waitingForNextHand ||
                        (viewerSeat?.isEliminated ?? false)
                      }
                      onClick={() => void onSubmitIntent({ type: "next_hand" })}
                      className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14 px-4 py-2 text-xs font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)] disabled:opacity-45"
                    >
                      <span>Deal Now</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                      <kbd
                        aria-hidden="true"
                        className="hidden rounded border border-current/25 bg-black/15 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-80 sm:inline-flex"
                      >
                        ↵
                      </kbd>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!isViewerTurn || isSubmitting || toCall === 0}
                    onClick={() =>
                      void onSubmitIntent({
                        type: "poker_action",
                        action: "fold"
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/45 bg-[var(--status-danger)]/10 px-4 py-2.5 text-xs font-bold text-[var(--status-danger)] transition hover:bg-[var(--status-danger)]/20 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <span>Fold</span>
                    <kbd
                      aria-hidden="true"
                      className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
                    >
                      F
                    </kbd>
                  </button>

                  {canCheck ? (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() =>
                        void onSubmitIntent({
                          type: "poker_action",
                          action: "check"
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-2.5 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60 disabled:opacity-40"
                    >
                      <span>Check</span>
                      <kbd
                        aria-hidden="true"
                        className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
                      >
                        C
                      </kbd>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canCall || isSubmitting}
                      onClick={() =>
                        void onSubmitIntent({
                          type: "poker_action",
                          action: "call"
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 px-5 py-2.5 text-xs font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/24 disabled:cursor-not-allowed disabled:opacity-35"
                    >
                      <span>
                        {toCall >= (viewerSeat?.chips ?? 0) && toCall > 0
                          ? `Call All-In (${formatChips(viewerSeat?.chips ?? 0)})`
                          : `Call ${formatChips(toCall)}`}
                      </span>
                      <kbd
                        aria-hidden="true"
                        className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
                      >
                        C
                      </kbd>
                    </button>
                  )}
                </div>

                {canRaiseOrBet && maxTotalBet >= minBetOrRaise && (
                  <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setQuickSize(minBetOrRaise)}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Min
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setQuickSize(
                            poker.currentBetToMatch +
                              Math.round((poker.potTotal + toCall) / 3)
                          )
                        }
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        ⅓ Pot
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setQuickSize(
                            poker.currentBetToMatch +
                              Math.round((poker.potTotal + toCall) * 0.5)
                          )
                        }
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        ½ Pot
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setQuickSize(
                            poker.currentBetToMatch + poker.potTotal + toCall
                          )
                        }
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Pot
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickSize(maxTotalBet)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-2 py-1 text-[11px] font-semibold text-[var(--status-danger)] hover:bg-[var(--status-danger)]/20"
                      >
                        <span>All-In</span>
                        <kbd
                          aria-hidden="true"
                          className="hidden rounded border border-current/25 px-1 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
                        >
                          A
                        </kbd>
                      </button>
                    </div>

                    <input
                      type="range"
                      min={minBetOrRaise}
                      max={maxTotalBet}
                      step={Math.max(1, poker.smallBlind)}
                      value={Math.min(
                        maxTotalBet,
                        Math.max(minBetOrRaise, betTarget)
                      )}
                      onChange={(e) => setBetTarget(Number(e.target.value))}
                      aria-label="Bet or raise amount"
                      className="w-24 accent-[var(--accent-primary)] sm:w-32"
                    />

                    <input
                      type="number"
                      min={minBetOrRaise}
                      max={maxTotalBet}
                      value={Math.min(
                        maxTotalBet,
                        Math.max(minBetOrRaise, betTarget)
                      )}
                      onChange={(e) => {
                        const parsed = Number.parseInt(e.target.value, 10);
                        if (Number.isFinite(parsed)) {
                          setQuickSize(parsed);
                        }
                      }}
                      aria-label="Bet chip input"
                      className="w-18 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />

                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={handleBetOrRaise}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-40"
                    >
                      <span>
                        {betTarget >= maxTotalBet
                          ? `All-In ${formatChips(maxTotalBet)}`
                          : poker.currentBetToMatch === 0
                            ? `Bet ${formatChips(betTarget)}`
                            : `Raise to ${formatChips(betTarget)}`}
                      </span>
                      <kbd
                        aria-hidden="true"
                        className="hidden rounded border border-black/25 bg-black/15 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-80 sm:inline-flex"
                      >
                        R
                      </kbd>
                    </button>
                  </div>
                )}

                {!isViewerTurn && state.phase === "playing" && (
                  <span className="text-center text-xs text-[var(--text-muted)] lg:text-right">
                    Waiting for{" "}
                    {state.players.find(
                      (p) => p.playerId === state.currentTurnPlayerId
                    )?.displayName ?? "opponent"}
                    …
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
