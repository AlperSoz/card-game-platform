import { evaluateBestPokerHand, type PlayerViewState } from "@talo/engine";
import { ArrowRight, Bot, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import type {
  ClientGameIntent,
  RoomSnapshot,
  TableReaction,
  TurnDeadline
} from "@talo/protocol";
import { useTableShortcuts } from "../../hooks/useTableShortcuts.js";
import { CardBack } from "../cards/CardBack.js";
import { PlayingCard } from "../cards/PlayingCard.js";
import { SeatReactionBubble } from "../social/SeatReactionBubble.js";
import { TurnTimerBadge } from "../social/TurnTimerBadge.js";
import { getDisplayInitials } from "../table/OpponentSeat.js";
import { ChipBadge, formatChips } from "./ChipBadge.js";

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

  useEffect(() => {
    setBetTarget(minBetOrRaise);
  }, [minBetOrRaise, state.turnNumber]);

  const viewerLiveHand = useMemo(() => {
    if (!poker) return null;
    const all = [...state.viewerHand, ...poker.communityCards];
    if (all.length < 5) return null;
    return evaluateBestPokerHand(all);
  }, [state.viewerHand, poker]);

  if (!casino || !poker) return null;

  const isViewerTurn =
    state.phase === "playing" &&
    state.currentTurnPlayerId === state.viewerPlayerId;

  const foldedSet = new Set(poker.foldedPlayerIds);
  const allInSet = new Set(poker.allInPlayerIds);
  const dealerPlayerId =
    state.players[poker.dealerButtonIndex]?.playerId ?? null;

  const alreadyActedOnFullBet =
    poker.actedPlayerIdsThisStreet.includes(state.viewerPlayerId) &&
    poker.currentBetToMatch > poker.lastFullBetToMatch;

  const canCheck = isViewerTurn && toCall === 0;
  const canCall = isViewerTurn && toCall > 0;
  const canRaiseOrBet =
    isViewerTurn &&
    (viewerSeat?.chips ?? 0) > toCall &&
    !(poker.currentBetToMatch > 0 && alreadyActedOnFullBet);

  const opponents = state.players.filter(
    (p) => p.playerId !== state.viewerPlayerId
  );

  const viewerSettlement = casino.settlement?.entries.find(
    (e) => e.playerId === state.viewerPlayerId
  );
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
    disabled: !shortcutsEnabled || isSubmitting || isSpectator,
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
      if (lower === "f") {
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

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-between gap-4 py-2">
      {/* Opponents Ring */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {opponents.map((player) => {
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
              className={`relative flex min-w-[168px] max-w-[220px] flex-col gap-2 rounded-2xl border px-3.5 py-2.5 transition ${
                isTurn
                  ? "border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-[0_0_22px_rgba(229,184,105,0.25)]"
                  : isFolded
                    ? "border-[var(--border-subtle)]/60 bg-[var(--bg-surface)]/55 opacity-60"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/90"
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

              {/* Cards (face down during active streets, revealed on showdown) */}
              <div className="flex items-center justify-between gap-2">
                {revealed ? (
                  <div className="flex items-center gap-1.5">
                    <div className="flex -space-x-3">
                      {revealed.cards.map((card) => (
                        <PlayingCard key={card.instanceId} card={card} size="sm" />
                      ))}
                    </div>
                    <span className="text-[10px] font-semibold leading-tight text-[var(--accent-hover)]">
                      {revealed.evaluation.categoryName}
                    </span>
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
                    <span className="block rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-primary)]">
                      Bet {seat.currentBet}
                    </span>
                  )}
                  {isAllIn && (
                    <span className="mt-0.5 inline-block rounded bg-[var(--status-danger)]/20 px-1.5 py-0.5 text-[9px] font-bold uppercase text-[var(--status-danger)]">
                      All-In
                    </span>
                  )}
                  {settlementEntry && state.phase === "hand_settlement" && (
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
                  <span className="text-[var(--text-muted)]">
                    {seat.lastAction}
                  </span>
                ) : (
                  <span aria-hidden="true">&nbsp;</span>
                )}
                {turnDeadline?.playerId === player.playerId && (
                  <TurnTimerBadge deadline={turnDeadline} compact />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Center Felt: Pot, Side Pots, Community Cards & Showdown Banner */}
      <div className="table-felt table-felt-rim relative mx-auto flex min-h-[210px] w-full max-w-4xl flex-col items-center justify-center gap-4 rounded-[44px] px-4 py-6 sm:min-h-[240px] sm:rounded-[96px]">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
            {state.phase === "hand_settlement" ? "Showdown" : poker.streetName}
          </span>
          <ChipBadge
            amount={poker.potTotal}
            label="Pot"
            size="md"
            tone="gold"
          />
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
        </div>

        {/* 5-Slot Community Board Rail */}
        <div className="flex max-w-full items-center justify-center gap-1.5 overflow-x-auto px-2 sm:gap-2.5">
          {Array.from({ length: 5 }).map((_, idx) => {
            const card = poker.communityCards[idx];
            if (!card) {
              return (
                <div
                  key={`slot-${idx}`}
                  className="h-20 w-14 shrink-0 rounded-lg border border-dashed border-[var(--accent-primary)]/25 bg-[var(--bg-canvas)]/30 sm:h-28 sm:w-20 sm:rounded-xl"
                  aria-hidden="true"
                />
              );
            }
            return (
              <motion.div
                key={card.instanceId}
                initial={{ opacity: 0, scale: 0.85, y: -12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
                className="shrink-0"
              >
                <PlayingCard card={card} size="md" />
              </motion.div>
            );
          })}
        </div>

        {state.phase === "hand_settlement" && casino.settlement && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center gap-1 rounded-2xl border border-[var(--accent-primary)]/50 bg-[var(--bg-surface)]/95 px-5 py-3 text-center shadow-2xl"
          >
            <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--accent-primary)]">
              <Trophy className="h-4 w-4" />
              <span>{casino.settlement.headline}</span>
            </div>
            {viewerSettlement && (
              <span className="font-mono text-xs text-[var(--text-primary)]">
                Your result:{" "}
                {viewerSettlement.netDelta > 0
                  ? `+${formatChips(viewerSettlement.netDelta)} chips`
                  : `${formatChips(viewerSettlement.netDelta)} chips`}
              </span>
            )}
          </motion.div>
        )}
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
      <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-3">
        <SeatReactionBubble
          reaction={activeReactions[state.viewerPlayerId]}
          className="-top-4 left-4"
        />
        <div className="flex flex-wrap items-center justify-center gap-4">
          <div className="flex items-center gap-2">
            {state.viewerHand.length > 0 ? (
              state.viewerHand.map((card) => (
                <motion.div
                  key={card.instanceId}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <PlayingCard card={card} size="lg" />
                </motion.div>
              ))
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
            {viewerSeat && viewerSeat.currentBet > 0 && state.phase === "playing" && (
              <span className="text-[11px] text-[var(--text-muted)]">
                Committed this street:{" "}
                <strong className="font-mono text-[var(--text-primary)]">
                  {formatChips(viewerSeat.currentBet)}
                </strong>
              </span>
            )}
          </div>
        </div>

        {/* Action / Betting Bar */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-3.5 shadow-xl sm:p-4">
          {state.phase === "hand_settlement" ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[var(--text-muted)]">
                {waitingForNextHand
                  ? "Confirmed — waiting for other players…"
                  : "Review the showdown hands above, then deal the next hand."}
              </span>
              <button
                type="button"
                disabled={
                  isSubmitting ||
                  waitingForNextHand ||
                  (viewerSeat?.isEliminated ?? false)
                }
                onClick={() => void onSubmitIntent({ type: "next_hand" })}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-6 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-45"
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
          ) : (
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!isViewerTurn || isSubmitting}
                  onClick={() =>
                    void onSubmitIntent({ type: "poker_action", action: "fold" })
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
                    value={Math.min(maxTotalBet, Math.max(minBetOrRaise, betTarget))}
                    onChange={(e) => setBetTarget(Number(e.target.value))}
                    aria-label="Bet or raise amount"
                    className="w-28 accent-[var(--accent-primary)] sm:w-36"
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
