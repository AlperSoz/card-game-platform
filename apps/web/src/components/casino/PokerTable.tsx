import { evaluateBestPokerHand, type PlayerViewState } from "@talo/engine";
import { ArrowRight, Bot, FastForward, Info, Trophy, X } from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_AVATAR_CONFIG,
  type AvatarConfig,
  type ClientGameIntent,
  type RoomSnapshot,
  type TableReaction,
  type TurnDeadline
} from "@talo/protocol";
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
  getOpponentSeatPositions,
  getSeatAnchorStyle,
  getSeatChipOriginOffset,
  type SeatSlot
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

export function PokerTable({
  state,
  room,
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
}: PokerTableProps) {
  const sound = useAppStore((s) => s.sound);
  const isMatchFullscreen = useAppStore((s) => s.isMatchFullscreen);
  const { isMobileLandscape } = useEffectiveTableView();
  const prefersReducedMotion = usePrefersReducedMotion();
  const peekRetryTimerRef = useRef<number | null>(null);
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);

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
  const [showTableInfo, setShowTableInfo] = useState<boolean>(false);
  const [potHoveredOrTapped, setPotHoveredOrTapped] = useState<boolean>(false);

  useEffect(() => {
    if (!showTableInfo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setShowTableInfo(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [showTableInfo]);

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
  const prevChipStreetLenRef = useRef<number>(poker?.communityCards.length ?? 0);
  const prevChipPhaseRef = useRef<string>(state.phase);
  const prevRoundRef = useRef<string>(`${state.matchId}:${state.roundNumber}`);
  const hadRunoutThisRoundRef = useRef<boolean>(false);

  // Animated chip flights across the felt (DOM + 3D)
  const peekingPlayerIds = useAppStore((s) => s.peekingPlayerIds);
  const sendPeekState = useAppStore((s) => s.sendPeekState);
  const [chipTrickNonce, setChipTrickNonce] = useState<number>(0);
  const [botPeekingId, setBotPeekingId] = useState<string | null>(null);
  const botPeekTimerRef = useRef<number | null>(null);
  const lastSentPeekRef = useRef<boolean>(false);

  const [chipFlights, setChipFlights] = useState<ChipFlightItem[]>([]);
  const [chipAnims3d, setChipAnims3d] = useState<LoungeChipFlightRequest[]>([]);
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
      if (botPeekTimerRef.current !== null) {
        window.clearTimeout(botPeekTimerRef.current);
      }
      if (peekRetryTimerRef.current !== null) {
        window.clearTimeout(peekRetryTimerRef.current);
        peekRetryTimerRef.current = null;
      }
      if (lastSentPeekRef.current) {
        lastSentPeekRef.current = false;
        sendPeekState(false);
      }
    };
  }, [clearRunoutTimers, sendPeekState]);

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
    const roundKey = `${state.matchId}:${state.roundNumber}`;
    const isNewRound = prevRoundRef.current !== roundKey;

    if (isNewRound || state.phase === "playing") {
      clearRunoutTimers();
      setIsRunoutActive(false);
      setVisibleCommunityCount(totalCards);
      setShowdownReady(false);
      if (isNewRound) {
        payoutTriggeredRoundRef.current = null;
        hadRunoutThisRoundRef.current = false;
        prevSeatBetsRef.current = {};
        prevChipStreetLenRef.current = totalCards;
        prevChipPhaseRef.current = state.phase;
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
        hadRunoutThisRoundRef.current = true;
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
    prevRoundRef.current = `${state.matchId}:${state.roundNumber}`;
  }, [state.matchId, state.phase, state.roundNumber, poker, clearRunoutTimers]);

  // Trigger brief realistic bot peek animations when a Poker bot's turn starts
  useEffect(() => {
    if (!poker || state.phase !== "playing" || !state.currentTurnPlayerId) return;
    const lp = room?.players.find((p) => p.playerId === state.currentTurnPlayerId);
    if (!lp?.isBot) return;
    setBotPeekingId(lp.playerId);
    if (botPeekTimerRef.current !== null) {
      window.clearTimeout(botPeekTimerRef.current);
    }
    botPeekTimerRef.current = window.setTimeout(() => {
      botPeekTimerRef.current = null;
      setBotPeekingId(null);
    }, 950);
  }, [poker, state.phase, state.currentTurnPlayerId, room?.players]);

  // Trigger wager chip flights within a street (stack -> bet spot) & sweep into pot on next street!
  useEffect(() => {
    if (!casino || !poker) return;
    const new3d: LoungeChipFlightRequest[] = [];
    const currentLen = poker.communityCards.length;
    const streetAdvanced =
      (currentLen > prevChipStreetLenRef.current) ||
      (prevChipPhaseRef.current === "playing" && state.phase === "hand_settlement");
    prevChipStreetLenRef.current = currentLen;
    prevChipPhaseRef.current = state.phase;

    if (streetAdvanced) {
      for (const [playerId, prevAmt] of Object.entries(prevSeatBetsRef.current)) {
        if (prevAmt > 0) {
          new3d.push({
            id: `pk-collect-${playerId}-${currentLen}-${state.phase}-${Date.now()}`,
            amount: prevAmt,
            from:
              playerId === state.viewerPlayerId
                ? "viewer_bet"
                : { seatId: playerId, spot: "bet" },
            to: "pot",
            kind: "collect"
          });
        }
      }
    }

    if (state.phase === "playing") {
      for (const seat of casino.seats) {
        const prev = prevSeatBetsRef.current[seat.playerId] ?? 0;
        if (seat.currentBet > prev) {
          const delta = seat.currentBet - prev;
          const slot = slotByPlayerId.get(seat.playerId) ?? "top-center";
          const fid = `pk-bet-${seat.playerId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          enqueueFlight({
            id: fid,
            amount: delta,
            from: getSeatChipOriginOffset(slot),
            to: { x: 0, y: -12 },
            kind: "wager",
            label: formatChips(delta)
          });
          new3d.push({
            id: fid,
            amount: delta,
            from:
              seat.playerId === state.viewerPlayerId
                ? "viewer_stack"
                : { seatId: seat.playerId, spot: "stack" },
            to:
              seat.playerId === state.viewerPlayerId
                ? "viewer_bet"
                : { seatId: seat.playerId, spot: "bet" },
            kind: "wager"
          });
        }
        prevSeatBetsRef.current[seat.playerId] = seat.currentBet;
      }
    }
    if (tableViewMode === "lounge-3d" && new3d.length > 0) {
      setChipAnims3d((prev) => [...prev.slice(-18), ...new3d]);
    }
  }, [tableViewMode, casino, poker, state.phase, state.viewerPlayerId, slotByPlayerId, enqueueFlight]);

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
    const new3d: LoungeChipFlightRequest[] = [];
    winners.forEach((entry, idx) => {
      const slot = slotByPlayerId.get(entry.playerId) ?? "top-center";
      const fid = `pk-win-${state.matchId}-${entry.playerId}-${state.roundNumber}-${idx}`;
      enqueueFlight(
        {
          id: fid,
          amount: entry.netDelta,
          from: { x: 0, y: -12 },
          to: getSeatChipOriginOffset(slot),
          kind: "payout",
          label: `+${formatChips(entry.netDelta)}`
        },
        1500
      );
      new3d.push({
        id: fid,
        amount: entry.netDelta,
        from: "pot",
        to:
          entry.playerId === state.viewerPlayerId
            ? "viewer"
            : { seatId: entry.playerId },
        kind: "payout"
      });
    });
    if (tableViewMode === "lounge-3d" && new3d.length > 0) {
      setChipAnims3d((prev) => [...prev.slice(-18), ...new3d]);
    }
    if (winners.length > 0 && hadRunoutThisRoundRef.current) {
      hadRunoutThisRoundRef.current = false;
      const viewerWon = winners.some(
        (w) => w.playerId === state.viewerPlayerId
      );
      playSoundEffect(viewerWon ? "win" : "chip", soundRef.current);
    }
  }, [
    tableViewMode,
    state.phase,
    state.roundNumber,
    state.viewerPlayerId,
    showdownReady,
    casino?.settlement,
    slotByPlayerId,
    enqueueFlight,
    state.matchId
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
      if (lower === "v" && canPeekNow) {
        setPeekPinned((cur) => !cur);
        return true;
      }
      if (lower === "k" && tableViewMode === "lounge-3d" && !isSpectator && !isSelfView) {
        if (prefersReducedMotion) return true;
        playSoundEffect("chip", sound);
        setChipTrickNonce((n) => n + 1);
        return true;
      }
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

  const [peekPinned, setPeekPinned] = useState(false);
  const [peekHovered, setPeekHovered] = useState(false);
  const [seatActionNonces, setSeatActionNonces] = useState<Record<string, number>>({});
  const prevSeatSnapRef = useRef<Record<string, string>>({});

  const foldedSet = useMemo(
    () => new Set(poker?.foldedPlayerIds ?? []),
    [poker?.foldedPlayerIds]
  );
  const canPeekNow =
    !isSpectator &&
    !isSelfView &&
    tableViewMode === "lounge-3d" &&
    state.phase === "playing" &&
    state.viewerHand.length > 0 &&
    !foldedSet.has(state.viewerPlayerId);
  const isPeekingHand = canPeekNow && (peekPinned || peekHovered);

  useEffect(() => {
    if (!canPeekNow) {
      setPeekPinned(false);
      setPeekHovered(false);
    }
  }, [canPeekNow, state.roundNumber]);

  useEffect(() => {
    let cancelled = false;
    if (peekRetryTimerRef.current !== null) {
      window.clearTimeout(peekRetryTimerRef.current);
      peekRetryTimerRef.current = null;
    }
    if (lastSentPeekRef.current === isPeekingHand) {
      return () => {
        cancelled = true;
      };
    }
    lastSentPeekRef.current = isPeekingHand;
    sendPeekState(isPeekingHand, () => {
      if (cancelled) return;
      // Reconcile RATE_LIMITED peek=true by resetting & retrying once if still peeking
      lastSentPeekRef.current = false;
      if (isPeekingHand) {
        peekRetryTimerRef.current = window.setTimeout(() => {
          peekRetryTimerRef.current = null;
          if (cancelled) return;
          lastSentPeekRef.current = true;
          sendPeekState(true, () => {
            if (cancelled) return;
            lastSentPeekRef.current = false;
          });
        }, 200);
      }
    });
    return () => {
      cancelled = true;
      if (peekRetryTimerRef.current !== null) {
        window.clearTimeout(peekRetryTimerRef.current);
        peekRetryTimerRef.current = null;
      }
    };
  }, [isPeekingHand, sendPeekState]);
  const allInSet = useMemo(
    () => new Set(poker?.allInPlayerIds ?? []),
    [poker?.allInPlayerIds]
  );
  const dealerPlayerId = poker
    ? (state.players[poker.dealerButtonIndex]?.playerId ?? null)
    : null;

  useEffect(() => {
    if (!casino || !poker) return;
    const prevSnap = prevSeatSnapRef.current;
    const bumps: string[] = [];
    for (const seat of casino.seats) {
      const sig = `${state.roundNumber}|${seat.lastAction ?? ""}|${seat.currentBet}|${foldedSet.has(seat.playerId) ? 1 : 0}`;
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
  }, [casino, poker, state.roundNumber, foldedSet]);
  const viewerActionNonce = seatActionNonces[state.viewerPlayerId] ?? 0;

  const winningCardIds = useMemo(() => {
    const ids = new Set<string>();
    if (
      !casino ||
      !poker ||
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
  }, [casino, poker, state.phase, showdownReady]);
  const hasShowdownHighlight = winningCardIds.size > 0;

  const loungeSeats = useMemo<LoungeSeatViewModel[]>(() => {
    if (!casino || !poker || tableViewMode !== "lounge-3d") return [];
    return opponents.map<LoungeSeatViewModel>((player) => {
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
      const inlineTag = isFolded
        ? "FOLD"
        : isDealer
          ? "D"
          : isSb
            ? "SB"
            : isBb
              ? "BB"
              : isAllIn
                ? "ALL-IN"
                : undefined;

      const isOppPeeking =
        !isFolded &&
        !seat?.isEliminated &&
        Boolean(peekingPlayerIds[player.playerId] || botPeekingId === player.playerId);

      return {
        id: player.playerId,
        displayName: player.displayName,
        avatar: lobbyPlayer?.avatar ?? { ...DEFAULT_AVATAR_CONFIG },
        isCurrentTurn: isTurn,
        isBot: lobbyPlayer?.isBot ?? false,
        isBotTakeover: lobbyPlayer?.isBotTakeover ?? false,
        primaryMetric: formatChips(seat?.chips ?? 0),
        inlineTag,
        isFoldedOrPassed: isFolded || Boolean(seat?.isEliminated),
        isPeeking: isOppPeeking,
        restingHands: true,
        handCount: 0,
        chipBet: seat?.currentBet ?? 0,
        chipStack: seat?.chips ?? 0,
        lastActionNonce: seatActionNonces[player.playerId] ?? 0,
        secondarySummary: `Stack ${formatChips(seat?.chips ?? 0)}${seat?.lastAction ? ` · ${seat.lastAction}` : ""}${settlementEntry && state.phase === "hand_settlement" && showdownReady ? ` · ${settlementEntry.netDelta >= 0 ? "+" : ""}${formatChips(settlementEntry.netDelta)}` : ""}`,
        turnDeadline,
        reaction: activeReactions[player.playerId],
        revealedContent:
          revealed && showdownReady ? (
            <span className="rounded-full border border-[var(--accent-primary)]/45 bg-[#12141a]/90 px-2 py-0.5 text-[9px] font-semibold text-[var(--accent-hover)] backdrop-blur-sm">
              {revealed.evaluation.categoryName}
            </span>
          ) : undefined
      };
    });
  }, [
    casino,
    poker,
    tableViewMode,
    opponents,
    room?.players,
    dealerPlayerId,
    foldedSet,
    allInSet,
    peekingPlayerIds,
    botPeekingId,
    showdownReady,
    state.phase,
    state.currentTurnPlayerId,
    seatActionNonces,
    turnDeadline,
    activeReactions
  ]);

  const poker3dCards = useMemo(() => {
    if (!poker || tableViewMode !== "lounge-3d") return null;
    const revealedHands = opponents
      .filter((p) => Boolean(poker.revealedHands[p.playerId]) && showdownReady)
      .map((p) => ({
        seatId: p.playerId,
        cards: poker.revealedHands[p.playerId]!.cards
      }));
    const revealedIdSet = new Set(revealedHands.map((r) => r.seatId));
    const foldedSeats = opponents
      .filter((p) => foldedSet.has(p.playerId) && !revealedIdSet.has(p.playerId))
      .map((p) => ({ seatId: p.playerId }));
    if (
      !isSpectator &&
      foldedSet.has(state.viewerPlayerId) &&
      !revealedIdSet.has(state.viewerPlayerId)
    ) {
      foldedSeats.push({ seatId: "viewer" });
    }
    const activeHoleSeats = opponents
      .filter(
        (p) =>
          !foldedSet.has(p.playerId) &&
          !revealedIdSet.has(p.playerId) &&
          p.handCount > 0
      )
      .map((p) => ({
        seatId: p.playerId,
        isPeeking: Boolean(peekingPlayerIds[p.playerId] || botPeekingId === p.playerId)
      }));
    return {
      mode: "poker" as const,
      roundKey: `${state.matchId}:${state.roundNumber}`,
      communityCards: shownCommunityCards,
      winningCardIds,
      viewerHoleCards:
        !isSpectator &&
        !isPeekingHand &&
        !foldedSet.has(state.viewerPlayerId) &&
        state.viewerHand.length > 0
          ? state.viewerHand
          : [],
      viewerIsPeeking: isPeekingHand,
      activeHoleSeats,
      revealedHands,
      foldedSeats
    };
  }, [
    poker,
    tableViewMode,
    opponents,
    foldedSet,
    peekingPlayerIds,
    botPeekingId,
    isSpectator,
    isPeekingHand,
    state.matchId,
    state.roundNumber,
    state.viewerPlayerId,
    state.viewerHand,
    showdownReady,
    shownCommunityCards,
    winningCardIds
  ]);

  const streetBadgeText = !poker
    ? ""
    : state.phase === "hand_settlement"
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

  const srPokerSummary = useMemo(() => {
    if (!poker) return "";
    const fmt = (c: { rank: string; suit: string | null }) =>
      c.suit ? `${c.rank} of ${c.suit}` : c.rank;
    const board = shownCommunityCards.map(fmt).join(", ");
    const hole = state.viewerHand.map(fmt).join(", ");
    const revs = showdownReady
      ? opponents
          .filter((p) => Boolean(poker.revealedHands[p.playerId]))
          .map((p) => {
            const rev = poker.revealedHands[p.playerId]!;
            return `${p.displayName} shows ${rev.cards.map(fmt).join(", ")} (${rev.evaluation.categoryName})`;
          })
          .join(". ")
      : "";
    return `${streetBadgeText}, pot ${formatChips(poker.potTotal)}. Board: ${board || "none yet"}. Your hole cards: ${hole || "none"}.${revs ? ` ${revs}` : ""}`;
  }, [poker, shownCommunityCards, state.viewerHand, opponents, streetBadgeText, showdownReady]);

  if (!casino || !poker) return null;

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
            <div className="relative h-9 w-9 shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]">
              <AvatarPortrait
                avatar={lobbyPlayer?.avatar ?? null}
                variant="compact"
                isActiveTurn={isTurn}
                className="h-full w-full rounded-full"
              />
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

  const communityBoardContent = (
    <div className="flex flex-col items-center justify-center gap-3">
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
          {state.phase === "buy_in" ? "Buy-In" : streetBadgeText}
        </span>

        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
          {poker.format === "tournament"
            ? `Lvl ${poker.blindLevelIndex + 1} · ${poker.currentSmallBlind}/${poker.currentBigBlind}${poker.currentAnte > 0 ? ` (${poker.currentAnte})` : ""}${poker.handsUntilNextBlindLevel !== null ? ` · ↑${poker.handsUntilNextBlindLevel}h` : ""}`
            : `Blinds ${poker.currentSmallBlind}/${poker.currentBigBlind}`}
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

        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--accent-primary)]/45 bg-[var(--bg-canvas)]/75 px-3 py-1">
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
  );

  const is3d = tableViewMode === "lounge-3d";

  // Unobtrusive hover/tap hotspot anchored directly over the center pot chips in 3D view.
  // Permanent PRE-FLOP / Blinds / Pot pills are removed from center felt; see corner Info toggle instead!
  const blindsLabel =
    poker.format === "tournament"
      ? `Lvl ${poker.blindLevelIndex + 1} · ${poker.currentSmallBlind}/${poker.currentBigBlind}${poker.currentAnte > 0 ? ` (${poker.currentAnte})` : ""}${poker.handsUntilNextBlindLevel !== null ? ` · ↑${poker.handsUntilNextBlindLevel}h` : ""}`
      : `Blinds ${poker.currentSmallBlind}/${poker.currentBigBlind}`;

  const poker3dHudPills = (
    <div className="pointer-events-auto relative flex flex-col items-center justify-center">
      <button
        type="button"
        data-testid="poker-pot-hotspot"
        aria-label={`Pot ${formatChips(poker.potTotal)} chips. Hover or tap for details.`}
        aria-expanded={potHoveredOrTapped}
        onMouseEnter={() => setPotHoveredOrTapped(true)}
        onMouseLeave={() => setPotHoveredOrTapped(false)}
        onFocus={() => setPotHoveredOrTapped(true)}
        onBlur={() => setPotHoveredOrTapped(false)}
        onClick={() => setPotHoveredOrTapped((cur) => !cur)}
        className="h-14 w-28 cursor-pointer rounded-full bg-transparent transition hover:ring-1 hover:ring-[var(--accent-primary)]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
      />
      {(potHoveredOrTapped || isRunoutActive) && (
        <div className="pointer-events-auto absolute -top-8 left-1/2 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap">
          {potHoveredOrTapped && (
            <span
              data-testid="poker-pot-tooltip"
              className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)]/60 bg-[#101218]/95 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#F6D38B] shadow-xl backdrop-blur-md"
            >
              Pot {formatChips(poker.potTotal)}
            </span>
          )}
          {potHoveredOrTapped &&
            poker.allInPlayerIds.length > 0 &&
            poker.pots.length > 1 &&
            poker.pots.map((pot, idx) => (
              <span
                key={idx}
                className="rounded-full border border-[var(--border-subtle)] bg-[#101218]/95 px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)] shadow-lg backdrop-blur-md"
              >
                {idx === 0 ? "Main" : `Side ${idx}`}: {formatChips(pot.amount)}
              </span>
            ))}
          {isRunoutActive && (
            <>
              <span className="inline-flex animate-pulse items-center gap-1 rounded-full border border-[var(--status-danger)]/60 bg-[var(--status-danger)]/20 px-2 py-0.5 text-[9px] font-black uppercase tracking-widest text-[var(--status-danger)]">
                RUNOUT
              </span>
              <button
                type="button"
                onClick={handleSkipRunout}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[#101218]/92 px-2 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] backdrop-blur-md transition hover:border-[var(--accent-primary)]/60 hover:text-[var(--accent-primary)]"
              >
                <FastForward className="h-3 w-3" />
                <span>Skip</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );

  // Subtle corner Info button + popover displaying Street, Format, Blinds & Pot cleanly out of the felt center
  const poker3dInfoOverlay = (
    <div className="pointer-events-auto absolute left-2.5 top-2.5 z-[28] flex flex-col items-start gap-1.5">
      <button
        type="button"
        data-testid="poker-info-toggle"
        aria-expanded={showTableInfo}
        aria-label="Table blinds and pot info"
        onClick={() => setShowTableInfo((cur) => !cur)}
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold shadow-lg backdrop-blur-md transition ${
          showTableInfo
            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
            : "border-[var(--accent-primary)]/40 bg-[#101218]/88 text-[var(--accent-primary)] hover:border-[var(--accent-primary)]/80 hover:bg-[#141822]/95"
        }`}
      >
        {showTableInfo ? (
          <X className="h-3.5 w-3.5" />
        ) : (
          <Info className="h-3.5 w-3.5" />
        )}
        <span className="hidden sm:inline talo-landscape-hide">Info</span>
      </button>

      {showTableInfo && (
        <div
          data-testid="poker-info-popover"
          role="dialog"
          aria-label="Texas Hold'em table info"
          className="flex min-w-[184px] flex-col gap-1.5 rounded-xl border border-[var(--accent-primary)]/45 bg-[#101218]/95 p-3 text-left text-[11px] shadow-2xl backdrop-blur-md"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              {state.phase === "buy_in" ? "Buy-In" : streetBadgeText}
            </span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[var(--text-muted)]">
              {poker.format === "tournament" ? "Tournament" : "Cash Game"}
            </span>
          </div>
          <div className="font-mono text-xs font-semibold text-[var(--text-primary)]">
            {blindsLabel}
          </div>
          <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-1.5 font-mono">
            <span className="text-[var(--text-muted)]">Total Pot</span>
            <span className="font-bold text-[#F6D38B]">
              {formatChips(poker.potTotal)}
            </span>
          </div>
          {poker.allInPlayerIds.length > 0 &&
            poker.pots.length > 1 &&
            poker.pots.map((pot, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 font-mono text-[10px] text-[var(--text-muted)]"
              >
                <span>{idx === 0 ? "Main Pot" : `Side Pot ${idx}`}</span>
                <span className="text-[var(--text-primary)]">
                  {formatChips(pot.amount)}
                </span>
              </div>
            ))}
          {casino.endAfterCurrentHand && (
            <span className="mt-0.5 self-start rounded-full border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/18 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#FCA5A5]">
              Ending after hand
            </span>
          )}
        </div>
      )}
    </div>
  );

  // Surface overlay carries SR summary + showdown settlement banner cleanly clear of community cards
  const poker3dSurfaceOverlay = (
    <div className="flex h-full w-full flex-col items-center justify-end gap-1.5 pb-1">
      <div className="sr-only" aria-live="polite">
        {srPokerSummary}
      </div>
      {state.phase === "hand_settlement" &&
        showdownReady &&
        casino.settlement && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full border border-[var(--accent-primary)]/65 bg-[#101218]/95 px-4 py-1 text-center shadow-2xl backdrop-blur-md"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#F6D38B] sm:text-sm">
              <Trophy className="h-3.5 w-3.5" />
              <span>{casino.settlement.headline}</span>
            </div>
            {viewerSettlement && (
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-bold ${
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
  );

  // Hole cards are physically held in the 3D Left Hand — hover ONLY on the Peek button (never Chip Trick!)
  const poker3dViewerHand = !isSpectator ? (
    <div className="pointer-events-auto relative flex items-center justify-center gap-3 pb-1">
      <SeatReactionBubble
        reaction={activeReactions[state.viewerPlayerId]}
        className="-top-6 left-2"
      />
      {state.viewerHand.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[#12141a]/80 px-5 py-2 text-xs text-[var(--text-muted)] backdrop-blur-sm">
          {viewerSeat?.isEliminated ? "Eliminated" : "Sitting out"}
        </div>
      ) : (
        <div
          className={`inline-flex flex-wrap items-center gap-2 rounded-full border bg-[#12141a]/88 px-3.5 py-1.5 backdrop-blur-md transition ${
            isViewerTurn
              ? "border-[var(--accent-primary)]/70 shadow-[0_0_16px_rgba(229,184,105,0.22)]"
              : "border-[var(--border-subtle)]/85"
          }`}
        >
          {isViewerTurn && (
            <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
              Your Turn
            </span>
          )}
          <ChipBadge amount={viewerSeat?.chips ?? 0} label="Stack" size="sm" />
          {state.viewerPlayerId === dealerPlayerId && (
            <span className="rounded-full bg-[var(--accent-primary)] px-1.5 py-0.5 text-[9px] font-black text-[var(--accent-contrast)]">
              D
            </span>
          )}
          {state.viewerPlayerId === poker.smallBlindPlayerId && (
            <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--accent-primary)]">
              SB
            </span>
          )}
          {state.viewerPlayerId === poker.bigBlindPlayerId && (
            <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-1.5 py-0.5 text-[9px] font-bold text-[var(--accent-primary)]">
              BB
            </span>
          )}
          {viewerLiveHand && (
            <span className="border-l border-[var(--border-subtle)] pl-2 text-[11px] font-semibold text-[var(--accent-hover)]">
              {viewerLiveHand.label}
            </span>
          )}
          <button
            type="button"
            disabled={!canPeekNow}
            onPointerEnter={() => {
              if (canPeekNow) setPeekHovered(true);
            }}
            onPointerLeave={() => {
              setPeekHovered(false);
            }}
            onClick={() => setPeekPinned((cur) => !cur)}
            aria-pressed={peekPinned}
            title={
              peekPinned
                ? "Lower hole cards (V)"
                : peekHovered
                  ? "Pin hole cards open (V)"
                  : "Peek hole cards (V)"
            }
            aria-label={
              peekPinned
                ? "Lower hole cards (V)"
                : peekHovered
                  ? "Pin hole cards open (V)"
                  : "Peek hole cards (V)"
            }
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-65"
          >
            {peekPinned ? "Lower" : peekHovered ? "Pin" : "Peek"}
          </button>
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
            className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-2 py-0.5 text-[10px] font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:cursor-not-allowed disabled:opacity-65"
          >
            Chip Trick
          </button>
          {turnDeadline?.playerId === state.viewerPlayerId && (
            <TurnTimerBadge deadline={turnDeadline} variant="bar" />
          )}
        </div>
      )}
    </div>
  ) : undefined;

  const pokerActionDock = isSpectator ? (
    <div
      className={`mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs shadow-xl ${
        is3d
          ? "rounded-xl border border-[var(--status-success)]/40 bg-[#0f1117]/88 backdrop-blur-md"
          : "rounded-2xl border border-[var(--status-success)]/35 bg-[var(--bg-surface)]/95 py-3"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--status-success)]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
          Spectating Live
        </span>
        <span className="text-[var(--text-muted)]">
          Blinds {poker.currentSmallBlind}/{poker.currentBigBlind}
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
      className={`px-3 py-2 shadow-xl ${
        isMobileLandscape ? "max-h-[48dvh] overflow-y-auto" : ""
      } ${
        is3d
          ? "rounded-xl border border-[var(--border-subtle)]/70 bg-[#0f1117]/88 backdrop-blur-md"
          : "rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95"
      }`}
    >
      {state.phase === "buy_in" && viewerBounds ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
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
              Bought in for {formatChips(viewerSeat.chips)} — waiting for table…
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
                className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)]"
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
                className="rounded-xl bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-65"
              >
                Buy In {formatChips(buyInInput)}
              </button>
            </div>
          )}
        </div>
      ) : state.phase === "hand_settlement" ? (
        <div className="flex flex-col gap-2">
          {viewerSeat &&
            !viewerSeat.hasCashedOut &&
            viewerSeat.chips <= 0 &&
            viewerBounds?.canRebuy && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/10 px-3 py-1.5">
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
                    className="rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-xs font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-65"
                  >
                    Rebuy {formatChips(rebuyInput)}
                  </button>
                  {poker.format === "cash" && (
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void onSubmitIntent({ type: "cash_out" })}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Cash Out
                    </button>
                  )}
                </div>
              </div>
            )}

          {topUpOpen && viewerBounds?.canTopUp && viewerSeat && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5">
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
                  className="rounded-lg bg-[var(--accent-primary)] px-3 py-1 text-xs font-bold text-[var(--accent-contrast)] disabled:opacity-65"
                >
                  Add +{formatChips(topUpInput)}
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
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
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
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
                    onClick={() => void onSubmitIntent({ type: "cash_out" })}
                    className="rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-1.5 text-xs font-semibold text-[#FCA5A5] hover:bg-[var(--status-danger)]/20 disabled:opacity-65"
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
                className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14 px-4 py-1.5 text-xs font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)] disabled:opacity-65"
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
        <div className="flex flex-col gap-2 md:flex-row md:flex-nowrap md:items-center md:justify-between">
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              disabled={!isViewerTurn || isSubmitting || toCall === 0}
              onClick={() =>
                void onSubmitIntent({
                  type: "poker_action",
                  action: "fold"
                })
              }
              className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--status-danger)]/55 bg-[#2a151b]/80 px-3.5 py-2 text-xs font-bold text-[#FCA5A5] transition hover:bg-[var(--status-danger)]/25 disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0"
            >
              <span>Fold</span>
              <kbd
                aria-hidden="true"
                className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
              >
                F
              </kbd>
            </button>

            {canCheck || toCall === 0 ? (
              <button
                type="button"
                disabled={!canCheck || isSubmitting}
                onClick={() =>
                  void onSubmitIntent({
                    type: "poker_action",
                    action: "check"
                  })
                }
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-2 text-xs font-bold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60 disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0"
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
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 px-5 py-2 text-xs font-bold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/24 disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0"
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
            <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5 lg:flex-nowrap">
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
                value={Math.min(maxTotalBet, Math.max(minBetOrRaise, betTarget))}
                onChange={(e) => setBetTarget(Number(e.target.value))}
                aria-label="Bet or raise amount"
                className="w-14 accent-[var(--accent-primary)] xl:w-16"
              />

              <input
                type="number"
                min={minBetOrRaise}
                max={maxTotalBet}
                value={Math.min(maxTotalBet, Math.max(minBetOrRaise, betTarget))}
                onChange={(e) => {
                  const parsed = Number.parseInt(e.target.value, 10);
                  if (Number.isFinite(parsed)) {
                    setQuickSize(parsed);
                  }
                }}
                aria-label="Bet chip input"
                className="w-18 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)]"
              />

              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleBetOrRaise}
                className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-65 sm:min-h-0"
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
          feltSlotMode="poker"
          showPokerBoardSlots
          viewerAvatar={viewerAvatar}
          fpHandsMode={
            isSpectator
              ? "hidden"
              : isPeekingHand && state.viewerHand.length > 0
                ? "hold_cards"
                : "table_rest"
          }
          heldCards3d={isSpectator || !isPeekingHand ? [] : state.viewerHand}
          isPeekingHand={isPeekingHand}
          viewerActionNonce={viewerActionNonce}
          chipTrickNonce={chipTrickNonce}
          dealerSeatId={dealerPlayerId}
          isSelfView={isSelfView}
          onToggleSelfView={onToggleSelfView}
          tableCards={poker3dCards}
          potChips={Math.max(
            0,
            poker.potTotal -
              casino.seats.reduce((sum, s) => sum + Math.max(0, s.currentBet), 0)
          )}
          viewerBetChips={viewerSeat?.currentBet ?? 0}
          viewerStackChips={viewerSeat?.chips ?? 0}
          chipAnimations={chipAnims3d}
          onWebGLFallback={onWebGLFallback}
          seats={loungeSeats}
          pokerHudSlot={poker3dHudPills}
          overlaySlot={poker3dInfoOverlay}
          tableSurfaceSlot={poker3dSurfaceOverlay}
          bottomHandSlot={poker3dViewerHand}
          bottomDockSlot={pokerActionDock}
        />
      ) : (
        <>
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
              {communityBoardContent}
            </div>
          </div>
        </>
      )}

      {/* Viewer Hole Cards + Contextual No-Limit Betting Bar (Classic Top-Down only; embedded inside 3D stage!) */}
      {!is3d &&
        (isSpectator ? (
          pokerActionDock
        ) : (
          <div className="relative mx-auto flex w-full max-w-6xl flex-col gap-2">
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

            {pokerActionDock}
          </div>
        ))}
    </div>
  );
}
