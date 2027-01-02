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
import {
  DEFAULT_AVATAR_CONFIG,
  type AvatarConfig,
  type ClientGameIntent,
  type RoomSnapshot,
  type TableReaction,
  type TurnDeadline
} from "@talo/protocol";
import { HOUSE_DEALER_AVATAR } from "../../config/avatars.js";
import type {
  CardBackId,
  CardFaceId,
  TableFeltId,
  TableViewMode
} from "../../config/themes.js";
import { useEffectiveTableView } from "../../hooks/useEffectiveTableView.js";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion.js";
import { useTableShortcuts } from "../../hooks/useTableShortcuts.js";
import { playSoundEffect } from "../../lib/sound.js";
import {
  getBlackjackTablematePositions,
  getSeatAnchorStyle,
  getSeatChipOriginOffset
} from "../../lib/table-layout.js";
import { useAppStore } from "../../store/useAppStore.js";
import { AvatarPortrait } from "../avatar/AvatarPortrait.js";
import { CardBack } from "../cards/CardBack.js";
import { PlayingCard } from "../cards/PlayingCard.js";
import { SeatReactionBubble } from "../social/SeatReactionBubble.js";
import { TurnTimerBadge } from "../social/TurnTimerBadge.js";
import type { LoungeChipFlightRequest } from "../lounge3d/Lounge3DCanvas.js";
import type { LoungeSeatViewModel } from "../table/LoungeSeatOverlay.js";
import { LoungeTableStage } from "../table/LoungeTableStage.js";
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
  tableViewMode?: TableViewMode | undefined;
  feltId?: TableFeltId | undefined;
  cardBackId?: CardBackId | undefined;
  cardFaceId?: CardFaceId | undefined;
  viewerAvatar?: AvatarConfig | undefined;
  isSelfView?: boolean | undefined;
  onToggleSelfView?: (() => void) | undefined;
  onWebGLFallback?: (() => void) | undefined;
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
  tableViewMode = "classic",
  feltId = "obsidian-gold",
  cardBackId = "talo-gold-filigree",
  cardFaceId = "classic-ivory",
  viewerAvatar,
  isSelfView = false,
  onToggleSelfView,
  onWebGLFallback,
  turnDeadline = null,
  activeReactions = {},
  onSubmitIntent
}: BlackjackTableProps) {
  const sound = useAppStore((s) => s.sound);
  const isMatchFullscreen = useAppStore((s) => s.isMatchFullscreen);
  const { isMobileLandscape } = useEffectiveTableView();
  const prefersReducedMotion = usePrefersReducedMotion();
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
  const [chipAnims3d, setChipAnims3d] = useState<LoungeChipFlightRequest[]>([]);
  const [chipTrickNonce, setChipTrickNonce] = useState<number>(0);
  const [revealedDealerCount, setRevealedDealerCount] = useState<number>(99);
  const [revealedMateBetId, setRevealedMateBetId] = useState<string | null>(null);
  const pendingAutoBetRef = useRef<number | null>(null);
  const revealTimersRef = useRef<number[]>([]);
  const flightTimersRef = useRef<number[]>([]);
  const prevPhaseRef = useRef<string>(state.phase);
  const prevBetRef = useRef<number>(viewerSeat?.currentBet ?? 0);
  const prevMateBetsRef = useRef<Record<string, number>>({});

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
      if (prefersReducedMotion) {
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
  }, [state.phase, bj?.dealerVisibleCards.length, clearRevealTimers, prefersReducedMotion]);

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

  // Trigger animated chip flights for wagers and settlement payouts (DOM + 3D)
  useEffect(() => {
    const new3d: LoungeChipFlightRequest[] = [];
    const curBet = viewerSeat?.currentBet ?? 0;
    if (curBet > prevBetRef.current && prevBetRef.current === 0) {
      const fid = `bj-bet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      enqueueFlight({
        id: fid,
        amount: curBet,
        from: getSeatChipOriginOffset("viewer"),
        to: { x: 0, y: 8 },
        kind: "wager",
        label: formatChips(curBet)
      });
      new3d.push({
        id: fid,
        amount: curBet,
        from: "viewer",
        to: "viewer_bet",
        kind: "wager"
      });
    }
    prevBetRef.current = curBet;

    if (casino) {
      for (const seat of casino.seats) {
        if (seat.playerId === state.viewerPlayerId) continue;
        const prevMate = prevMateBetsRef.current[seat.playerId] ?? 0;
        if (seat.currentBet > prevMate && seat.currentBet > 0) {
          new3d.push({
            id: `bj-mate-${seat.playerId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            amount: seat.currentBet - prevMate,
            from: { seatId: seat.playerId },
            to: { seatId: seat.playerId },
            kind: "wager"
          });
        }
        prevMateBetsRef.current[seat.playerId] = seat.currentBet;
      }
    }

    if (
      prevPhaseRef.current !== "hand_settlement" &&
      state.phase === "hand_settlement"
    ) {
      if (viewerSettlement) {
        if (viewerSettlement.netDelta > 0) {
          const fid = `bj-win-${state.matchId}-${state.roundNumber}-${Date.now()}`;
          enqueueFlight(
            {
              id: fid,
              amount: viewerSettlement.netDelta,
              from: getSeatChipOriginOffset("dealer"),
              to: getSeatChipOriginOffset("viewer"),
              kind: "payout",
              label: `+${formatChips(viewerSettlement.netDelta)}`
            },
            1350
          );
          new3d.push({
            id: fid,
            amount: viewerSettlement.netDelta,
            from: "dealer",
            to: "viewer",
            kind: "payout"
          });
        } else if (viewerSettlement.netDelta < 0) {
          const fid = `bj-loss-${state.matchId}-${state.roundNumber}-${Date.now()}`;
          enqueueFlight(
            {
              id: fid,
              amount: Math.abs(viewerSettlement.netDelta),
              from: { x: 0, y: 8 },
              to: getSeatChipOriginOffset("dealer"),
              kind: "wager",
              label: `${formatChips(viewerSettlement.netDelta)}`
            },
            1100
          );
          new3d.push({
            id: fid,
            amount: Math.abs(viewerSettlement.netDelta),
            from: "viewer_bet",
            to: "dealer",
            kind: "collect"
          });
        }
      }
      if (casino?.settlement) {
        for (const entry of casino.settlement.entries) {
          if (entry.playerId === state.viewerPlayerId) continue;
          if (entry.netDelta > 0) {
            new3d.push({
              id: `bj-mwin-${state.matchId}-${entry.playerId}-${state.roundNumber}`,
              amount: entry.netDelta,
              from: "dealer",
              to: { seatId: entry.playerId },
              kind: "payout"
            });
          } else if (entry.netDelta < 0) {
            new3d.push({
              id: `bj-mloss-${state.matchId}-${entry.playerId}-${state.roundNumber}`,
              amount: Math.abs(entry.netDelta),
              from: { seatId: entry.playerId },
              to: "dealer",
              kind: "collect"
            });
          }
        }
      }
    }

    if (tableViewMode === "lounge-3d" && new3d.length > 0) {
      setChipAnims3d((prev) => [...prev.slice(-16), ...new3d]);
    }
    prevPhaseRef.current = state.phase;
  }, [
    tableViewMode,
    state.phase,
    state.roundNumber,
    state.viewerPlayerId,
    state.matchId,
    casino,
    viewerSeat?.currentBet,
    viewerSettlement,
    enqueueFlight
  ]);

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
      if (lower === "k" && tableViewMode === "lounge-3d" && !isSpectator && !isSelfView) {
        if (prefersReducedMotion) return true;
        playSoundEffect("chip", sound);
        setChipTrickNonce((n) => n + 1);
        return true;
      }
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

  const isRevealingDealer =
    Boolean(bj) &&
    state.phase === "hand_settlement" &&
    revealedDealerCount < (bj?.dealerVisibleCards.length ?? 0);

  const dealerValueText = !bj
    ? "—"
    : bj.dealerHoleCardHidden
      ? bj.dealerVisibleCards.length > 0
        ? `${bj.dealerVisibleValue.total} + ?`
        : "—"
      : isRevealingDealer
        ? "…"
        : formatBjValue(bj.dealerVisibleValue);

  const [seatActionNonces, setSeatActionNonces] = useState<Record<string, number>>({});
  const prevSeatSnapRef = useRef<Record<string, string>>({});
  useEffect(() => {
    if (!casino || !bj) return;
    const prevSnap = prevSeatSnapRef.current;
    const bumps: string[] = [];
    for (const seat of casino.seats) {
      const cardCount = (bj.seatHands[seat.playerId] ?? []).reduce(
        (sum, h) => sum + h.cards.length,
        0
      );
      const sig = `${state.roundNumber}|${seat.lastAction ?? ""}|${seat.currentBet}|${cardCount}`;
      if (prevSnap[seat.playerId] !== undefined && prevSnap[seat.playerId] !== sig) {
        bumps.push(seat.playerId);
      }
      prevSnap[seat.playerId] = sig;
    }
    if (bumps.length > 0) {
      setSeatActionNonces((cur) => {
        const next = { ...cur };
        for (const id of bumps) next[id] = (next[id] ?? 0) + 1;
        return next;
      });
    }
  }, [casino, bj, state.roundNumber]);
  const viewerActionNonce = seatActionNonces[state.viewerPlayerId] ?? 0;

  const loungeSeats = useMemo<LoungeSeatViewModel[]>(() => {
    if (!casino || !bj || tableViewMode !== "lounge-3d") return [];
    const dealerSeat: LoungeSeatViewModel = {
      id: "house-dealer",
      displayName: "House Dealer",
      avatar: HOUSE_DEALER_AVATAR,
      isDealer: true,
      isCurrentTurn: state.phase === "hand_settlement" && isRevealingDealer,
      primaryMetric: dealerValueText,
      inlineTag: `Shoe ${bj.shoeRemaining}`,
      handCount: 0,
      restingHands: true,
      lastActionNonce: state.roundNumber
    };
    const mateSeats = otherPlayers.map<LoungeSeatViewModel>((player) => {
      const seat = casino.seats.find((s) => s.playerId === player.playerId);
      const hands = bj.seatHands[player.playerId] ?? [];
      const settlementEntry = casino.settlement?.entries.find(
        (e) => e.playerId === player.playerId
      );
      const lobbyPlayer = room?.players.find(
        (p) => p.playerId === player.playerId
      );
      const isTurn =
        state.phase === "playing" &&
        state.currentTurnPlayerId === player.playerId;
      return {
        id: player.playerId,
        displayName: player.displayName,
        avatar: lobbyPlayer?.avatar ?? { ...DEFAULT_AVATAR_CONFIG },
        isCurrentTurn: isTurn,
        isBot: lobbyPlayer?.isBot ?? false,
        isBotTakeover: lobbyPlayer?.isBotTakeover ?? false,
        primaryMetric: formatChips(seat?.chips ?? 0),
        // Blackjack hands are dealt flat on the 3D felt — never hold phantom card fans!
        handCount: 0,
        restingHands: true,
        chipBet: seat?.currentBet ?? 0,
        chipStack: seat?.chips ?? 0,
        lastActionNonce: seatActionNonces[player.playerId] ?? 0,
        secondarySummary: `Stack ${formatChips(seat?.chips ?? 0)}${seat?.lastAction ? ` · ${seat.lastAction}` : ""}`,
        turnDeadline,
        reaction: activeReactions[player.playerId],
        revealContentOnHoverOnly: true,
        revealedContent:
          hands.length > 0 ? (
            <div className="mt-0.5 flex flex-wrap justify-center gap-1">
              {hands.map((hand) => (
                <span
                  key={hand.handId}
                  className="rounded border border-[var(--border-subtle)] bg-[#12141a]/88 px-1.5 py-0 font-mono text-[9px] font-semibold leading-tight text-[var(--text-primary)] backdrop-blur-sm"
                >
                  {formatBjValue(hand.value)} · {formatChips(hand.bet)}
                </span>
              ))}
              {state.phase === "hand_settlement" &&
                !isRevealingDealer &&
                settlementEntry && (
                  <span
                    className={`rounded border px-1.5 py-0 font-mono text-[9px] font-bold leading-tight backdrop-blur-sm ${
                      settlementEntry.netDelta > 0
                        ? "border-[var(--status-success)]/50 bg-[var(--status-success)]/20 text-[var(--status-success)]"
                        : settlementEntry.netDelta < 0
                          ? "border-[var(--status-danger)]/50 bg-[var(--status-danger)]/20 text-[#FCA5A5]"
                          : "border-[var(--border-subtle)] bg-[#12141a]/90 text-[var(--text-primary)]"
                    }`}
                  >
                    {settlementEntry.netDelta > 0
                      ? `+${formatChips(settlementEntry.netDelta)}`
                      : settlementEntry.netDelta < 0
                        ? formatChips(settlementEntry.netDelta)
                        : "PUSH"}
                  </span>
                )}
            </div>
          ) : state.phase === "betting" && seat && seat.currentBet > 0 ? (
            <div className="mt-0.5 flex flex-wrap justify-center gap-1">
              <span className="rounded border border-[var(--accent-primary)]/45 bg-[#12141a]/92 px-1.5 py-0 font-mono text-[9px] font-semibold leading-tight text-[var(--accent-primary)] backdrop-blur-sm">
                Bet {formatChips(seat.currentBet)}
              </span>
            </div>
          ) : undefined
      };
    });
    return [dealerSeat, ...mateSeats];
  }, [
    casino,
    bj,
    tableViewMode,
    otherPlayers,
    room?.players,
    state.phase,
    state.currentTurnPlayerId,
    state.roundNumber,
    seatActionNonces,
    isRevealingDealer,
    turnDeadline,
    activeReactions,
    dealerValueText
  ]);

  const blackjack3dCards = useMemo(() => {
    if (!bj || tableViewMode !== "lounge-3d") return null;
    const visibleDealer = bj.dealerVisibleCards.slice(
      0,
      state.phase === "hand_settlement"
        ? Math.min(bj.dealerVisibleCards.length, revealedDealerCount)
        : bj.dealerVisibleCards.length
    );
    const holeHidden =
      bj.dealerHoleCardHidden ||
      (state.phase === "hand_settlement" &&
        revealedDealerCount < 2 &&
        bj.dealerVisibleCards.length >= 2);
    return {
      mode: "blackjack" as const,
      dealerCards: visibleDealer,
      dealerCardCount: bj.dealerCardCount,
      dealerHoleHidden: holeHidden,
      seatHands: otherPlayers.map((p) => {
        const hands = bj.seatHands[p.playerId] ?? [];
        return {
          seatId: p.playerId,
          hands: hands.map((h) => ({
            handId: h.handId,
            cards: h.cards,
            isActive:
              state.phase === "playing" &&
              state.currentTurnPlayerId === p.playerId
          }))
        };
      }),
      viewerHands: viewerHands.map((h, idx) => ({
        handId: h.handId,
        cards: h.cards,
        isActive: isViewerTurn && idx === activeHandIdx
      }))
    };
  }, [
    bj,
    tableViewMode,
    state.phase,
    state.currentTurnPlayerId,
    revealedDealerCount,
    otherPlayers,
    viewerHands,
    isViewerTurn,
    activeHandIdx
  ]);

  const srBlackjackSummary = useMemo(() => {
    if (!bj) return "";
    const fmt = (c: { rank: string; suit: string | null }) =>
      c.suit ? `${c.rank} of ${c.suit}` : c.rank;
    const dealerStr = bj.dealerVisibleCards
      .slice(0, state.phase === "hand_settlement" ? revealedDealerCount : bj.dealerVisibleCards.length)
      .map(fmt)
      .join(", ");
    const holePart = bj.dealerHoleCardHidden && bj.dealerCardCount > 1 ? " plus hidden hole card" : "";
    const viewerStr = viewerHands
      .map(
        (h, i) =>
          `Hand ${i + 1}: ${h.cards.map(fmt).join(", ")} (${formatBjValue(h.value)})`
      )
      .join(". ");
    return `Dealer: ${dealerStr || "waiting"}${holePart} (${dealerValueText}). ${viewerStr}`;
  }, [bj, state.phase, revealedDealerCount, dealerValueText, viewerHands]);

  if (!casino || !bj) return null;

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

    const isBetRevealed = revealedMateBetId === player.playerId;

    return (
      <div
        key={player.playerId}
        onMouseEnter={() => setRevealedMateBetId(player.playerId)}
        onMouseLeave={() =>
          setRevealedMateBetId((c) => (c === player.playerId ? null : c))
        }
        onClick={() =>
          setRevealedMateBetId((c) =>
            c === player.playerId ? null : player.playerId
          )
        }
        className={`group relative flex min-w-[172px] max-w-[216px] flex-col items-center gap-1 rounded-2xl border px-3 py-1.5 transition ${
          isTurn
            ? "border-[var(--accent-primary)] bg-[var(--bg-surface)]/95 shadow-[0_0_20px_rgba(229,184,105,0.22)]"
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/88"
        }`}
      >
        <SeatReactionBubble reaction={activeReactions[player.playerId]} />
        <div className="flex w-full flex-col gap-1">
          <div className="flex w-full items-center gap-1.5">
            <div className="h-7 w-7 shrink-0 overflow-hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <AvatarPortrait
                avatar={lobbyPlayer?.avatar ?? null}
                variant="compact"
                isActiveTurn={isTurn}
                className="h-full w-full"
              />
            </div>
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
                  <span
                    className={
                      isBetRevealed
                        ? "inline text-[var(--accent-primary)]"
                        : "hidden text-[var(--accent-primary)] group-hover:inline"
                    }
                  >
                    <span className="mr-1 text-[var(--text-primary)] opacity-50">
                      ·
                    </span>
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
                <>
                  <span
                    className={
                      isBetRevealed ? "hidden" : "inline group-hover:hidden"
                    }
                  >
                    Bet placed
                  </span>
                  <span
                    className={
                      isBetRevealed
                        ? "inline-flex"
                        : "hidden group-hover:inline-flex"
                    }
                  >
                    <ChipStack amount={seat.currentBet} size="xs" />
                  </span>
                </>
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

  const renderDealerCards = () => (
    <div className="flex flex-col items-center gap-1">
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="rounded-full border border-[var(--accent-primary)]/45 bg-[var(--bg-canvas)]/80 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
          Dealer
        </span>
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-0.5 font-mono text-xs font-bold text-[var(--text-primary)]">
          {dealerValueText}
        </span>
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
          Shoe {bj.shoeRemaining}/{bj.shoeTotal}
        </span>
      </div>

      <div className="flex min-h-[96px] items-center justify-center gap-2">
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
                  transition={{
                    delay: state.phase === "hand_settlement" ? 0 : idx * 0.08
                  }}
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
  );

  const centerAndViewerContent = (
    <>
      {renderDealerCards()}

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
    </>
  );

  const is3d = tableViewMode === "lounge-3d";
  const isCompact3dDock = is3d && isMobileLandscape;

  const renderViewerHandStatus = (compact: boolean) => (
    <>
      {state.phase === "hand_settlement" &&
      casino.settlement &&
      isRevealingDealer ? (
        <button
          type="button"
          onClick={() => {
            clearRevealTimers();
            setRevealedDealerCount(bj.dealerVisibleCards.length);
          }}
          className={`pointer-events-auto rounded-full border border-[var(--accent-primary)]/45 bg-[#12141a]/92 font-semibold text-[var(--accent-hover)] shadow-xl backdrop-blur-md transition hover:border-[var(--accent-primary)] ${
            compact ? "px-2.5 py-0.5 text-[10px]" : "px-4 py-1 text-xs"
          }`}
        >
          Dealer drawing… (Skip)
        </button>
      ) : state.phase === "hand_settlement" && casino.settlement ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`pointer-events-auto flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 rounded-full border border-[var(--accent-primary)]/65 bg-[#101218]/95 text-center shadow-2xl backdrop-blur-md ${
            compact ? "px-2.5 py-0.5" : "px-4 py-1"
          }`}
        >
          <p
            className={`font-['Space_Grotesk'] font-bold text-[#F6D38B] ${
              compact ? "text-[11px]" : "text-xs sm:text-sm"
            }`}
          >
            {casino.settlement.headline}
          </p>
          {viewerSettlement && viewerHands.length === 0 && (
            <p
              className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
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
                  : "Push"}
            </p>
          )}
        </motion.div>
      ) : null}

      {!isSpectator && (
        <div
          className={`pointer-events-auto relative flex flex-wrap items-center justify-center ${
            compact ? "gap-1.5" : "gap-2"
          }`}
        >
          <SeatReactionBubble
            reaction={activeReactions[state.viewerPlayerId]}
            className="-top-8 right-0"
          />
          {viewerHands.length > 0 ? (
            viewerHands.map((hand, idx) => {
              const isActive = isViewerTurn && idx === activeHandIdx;
              return (
                <div
                  key={hand.handId}
                  className={`inline-flex items-center gap-1.5 rounded-full border backdrop-blur-md transition ${
                    compact ? "px-2 py-0.5" : "px-3 py-1"
                  } ${
                    isActive
                      ? "border-[var(--accent-primary)] bg-[#14171f]/95 shadow-[0_0_16px_rgba(229,184,105,0.28)]"
                      : "border-[var(--border-subtle)]/80 bg-[#12141a]/92"
                  }`}
                >
                  <span
                    className={`font-mono font-bold text-[var(--text-primary)] ${
                      compact ? "text-[11px]" : "text-xs"
                    }`}
                  >
                    {formatBjValue(hand.value)}
                  </span>
                  <span className="opacity-35" aria-hidden="true">
                    ·
                  </span>
                  <ChipBadge amount={hand.bet} size="sm" />
                  {hand.isDoubled && (
                    <span className="rounded bg-[var(--accent-primary)]/20 px-1 py-0.5 text-[9px] font-bold uppercase text-[var(--accent-primary)]">
                      2×
                    </span>
                  )}
                  {hand.outcome && !isRevealingDealer && (
                    <span
                      className={`rounded-full border px-1.5 py-0.5 text-[10px] font-bold ${getOutcomeBadgeStyle(hand.outcome)}`}
                    >
                      {hand.outcome === "blackjack"
                        ? `BJ +${formatChips(hand.netDelta ?? 0)}`
                        : hand.outcome === "win"
                          ? `Win +${formatChips(hand.netDelta ?? 0)}`
                          : hand.outcome === "push"
                            ? "Push"
                            : `-${formatChips(Math.abs(hand.netDelta ?? hand.bet))}`}
                    </span>
                  )}
                </div>
              );
            })
          ) : compact ? null : (
            <span className="rounded-full bg-black/68 px-3 py-1 text-[11px] text-[var(--text-muted)] backdrop-blur-sm">
              {viewerSeat?.isEliminated
                ? "Not enough chips remaining for the minimum bet."
                : state.phase === "betting"
                  ? isCoarsePointer
                    ? "Tap chips below to build your bet and deal."
                    : "Click or drag chips onto the felt in front of you to deal."
                  : "Waiting for next hand…"}
            </span>
          )}
        </div>
      )}
    </>
  );

  const renderChipTrickButton = () => (
    <button
      type="button"
      disabled={isSelfView || prefersReducedMotion}
      onClick={() => {
        if (prefersReducedMotion || isSelfView) return;
        playSoundEffect("chip", sound);
        setChipTrickNonce((n) => n + 1);
      }}
      title={
        prefersReducedMotion
          ? "Reduced motion active"
          : isSelfView
            ? "Return to table to perform chip trick"
            : "Chip trick (K)"
      }
      aria-label={
        prefersReducedMotion
          ? "Chip trick disabled (reduced motion active)"
          : isSelfView
            ? "Chip trick disabled in Self View"
            : "Perform chip trick (K)"
      }
      className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[#12141a]/88 px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] backdrop-blur-md transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-65"
    >
      Chip Trick
    </button>
  );

  const blackjackActionDock = isSpectator ? (
    <div
      className={`mx-auto flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs shadow-xl ${
        is3d
          ? "max-w-2xl rounded-xl border border-[var(--status-success)]/40 bg-[#0f1117]/88 py-1.5 backdrop-blur-md"
          : "max-w-4xl rounded-2xl border border-[var(--status-success)]/35 bg-[var(--bg-surface)]/95 py-2.5"
      }`}
    >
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
    <div
      className={`mx-auto flex w-full flex-col gap-1.5 px-3 shadow-xl ${
        isMobileLandscape ? "max-h-[48dvh] overflow-y-auto" : ""
      } ${
        is3d
          ? `${
              state.phase === "betting" ? "max-w-3xl" : "max-w-2xl"
            } rounded-xl border border-[var(--border-subtle)]/70 bg-[#0f1117]/88 py-1.5 backdrop-blur-md`
          : "max-w-4xl rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 py-2.5"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-1">
        <div className="flex items-center gap-2">
          <ChipBadge
            amount={viewerSeat?.chips ?? 0}
            label="Stack"
            size={isCompact3dDock ? "sm" : "md"}
            tone="gold"
          />
          {(!isCompact3dDock || state.phase === "betting") && (
            <span className="text-xs text-[var(--text-muted)]">
              Limits {formatChips(minBet)}–{formatChips(bj.maxBet)}
            </span>
          )}
          {turnDeadline?.playerId === state.viewerPlayerId && (
            <TurnTimerBadge deadline={turnDeadline} variant="bar" />
          )}
        </div>
        {isCompact3dDock ? (
          <>
            <div
              data-testid="bj-dock-hand-status"
              className="flex flex-wrap items-center justify-center gap-1.5"
            >
              {renderViewerHandStatus(true)}
            </div>
            {renderChipTrickButton()}
          </>
        ) : (
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {bjRules?.dealerHitsSoft17
              ? "Dealer hits soft 17"
              : "Dealer stands on soft 17"}
            {" · "}3:2 Blackjack
          </span>
        )}
      </div>

      {state.phase === "betting" && !viewerSeat?.isEliminated ? (
        viewerSeat && viewerSeat.currentBet > 0 ? (
          <div className="flex items-center justify-center gap-2 py-1.5 text-sm text-[var(--accent-primary)]">
            <Check className="h-4 w-4" />
            <span>
              Bet placed ({formatChips(viewerSeat.currentBet)} chips) — waiting for table…
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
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
                    className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)]"
                  />

                  {lastPlacedBet >= minBet &&
                    lastPlacedBet <= maxBetAllowed && (
                      <button
                        type="button"
                        onClick={() => {
                          playSoundEffect("chip", sound);
                          syncBetAmount(lastPlacedBet);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20"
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
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Min
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect("chip", sound);
                      syncBetAmount(maxBetAllowed);
                    }}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Max
                  </button>
                  <button
                    type="button"
                    onClick={() => syncBetAmount(0)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--status-danger)]"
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
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-65"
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
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-[var(--text-muted)]">
            {viewerSeat &&
            !viewerSeat.hasCashedOut &&
            viewerSeat.chips < minBet &&
            bj?.rebuyEnabled
              ? `Below minimum bet (${minBet}) — rebuy +${formatChips(bj.startingChips)} to keep playing.`
              : waitingForOthersNextHand
                ? "Confirmed — waiting for other players…"
                : "Deal the next hand when ready."}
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
                  className="rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 px-4 py-2 text-xs font-bold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)] disabled:opacity-65"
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
                  className="rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3.5 py-2 text-xs font-semibold text-[#FCA5A5] hover:bg-[var(--status-danger)]/20 disabled:opacity-65"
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
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 px-4 py-2 text-xs font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)] disabled:opacity-65"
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
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-65 sm:min-h-0"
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
        <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
          <button
            type="button"
            disabled={!isViewerTurn || isSubmitting}
            onClick={() =>
              void onSubmitIntent({
                type: "blackjack_action",
                action: "hit"
              })
            }
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0 sm:flex-none sm:px-5"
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
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60 disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0 sm:flex-none sm:px-5"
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
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-4 py-2 text-sm font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 disabled:cursor-not-allowed disabled:opacity-65"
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
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-4 py-2 text-sm font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 disabled:cursor-not-allowed disabled:opacity-65"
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
  );

  return (
    <div
      className={`mx-auto flex w-full min-h-0 flex-1 flex-col justify-start ${
        isMatchFullscreen
          ? "max-w-none py-0"
          : isMobileLandscape
            ? "mt-1 max-w-6xl py-0"
            : "max-w-6xl gap-2 py-0.5"
      }`}
    >
      {is3d ? (
        <LoungeTableStage
          feltId={feltId}
          cardBackId={cardBackId}
          cardFaceId={cardFaceId}
          isCasino
          tableLayoutMode="blackjack"
          feltSlotMode="blackjack"
          reserveTopCenterForDealer
          showDealerTray
          showBlackjackBetInlay={
            !isSpectator &&
            state.phase !== "hand_settlement" &&
            (state.phase === "betting" || displayedCircleBet > 0)
          }
          isBlackjackBetDragOver={isDragOverBetCircle}
          viewerAvatar={viewerAvatar}
          fpHandsMode={isSpectator ? "hidden" : "table_rest"}
          viewerActionNonce={viewerActionNonce}
          chipTrickNonce={chipTrickNonce}
          isSelfView={isSelfView}
          onToggleSelfView={onToggleSelfView}
          tableCards={blackjack3dCards}
          viewerBetChips={displayedCircleBet}
          viewerStackChips={viewerSeat?.chips ?? 0}
          chipAnimations={chipAnims3d}
          onWebGLFallback={onWebGLFallback}
          seats={loungeSeats}
          overlaySlot={
            !isSpectator &&
            (state.phase === "betting" || displayedCircleBet > 0) &&
            state.phase !== "hand_settlement" ? (
              <div
                data-testid="bj-betting-circle"
                role="region"
                aria-label={
                  isCoarsePointer
                    ? "Betting area — tap chips below to wager"
                    : "Betting area — drag or click chips below to wager"
                }
                onDragOver={(e) => {
                  if (!canInteractBetCircle) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "copy";
                  if (!isDragOverBetCircle) setIsDragOverBetCircle(true);
                }}
                onDragLeave={() => setIsDragOverBetCircle(false)}
                onDrop={handleBetCircleDrop}
                className={`${canInteractBetCircle ? "pointer-events-auto" : "pointer-events-none"} absolute inset-x-[14%] bottom-[132px] h-52 rounded-[48%] transition-opacity duration-200 ${
                  isDragOverBetCircle
                    ? "bg-[radial-gradient(ellipse_at_center,rgba(229,184,105,0.24)_0%,rgba(229,184,105,0.06)_55%,transparent_80%)] opacity-100"
                    : "bg-transparent opacity-100"
                }`}
              />
            ) : undefined
          }
          tableSurfaceSlot={
            <div className="sr-only" aria-live="polite">
              {srBlackjackSummary}
            </div>
          }
          bottomHandSlot={
            isMobileLandscape ? undefined : (
              <div className="pointer-events-none flex flex-row flex-wrap items-center justify-center gap-2 pb-0.5">
                {renderViewerHandStatus(false)}
                {!isSpectator && (
                  <div className="pointer-events-auto">
                    {renderChipTrickButton()}
                  </div>
                )}
              </div>
            )
          }
          bottomDockSlot={blackjackActionDock}
        />
      ) : (
        <>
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
              {centerAndViewerContent}
            </div>
          </div>
        </>
      )}

      {/* Bottom Contextual Action / Betting Bar (Classic Top-Down only; embedded inside 3D stage!) */}
      {!is3d && blackjackActionDock}
    </div>
  );
}
