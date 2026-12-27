import { buildDeckInstances } from "./deck.js";
import { buildMatchResult } from "./match-result.js";
import { normalizeSeed, shuffleCards } from "./rng.js";
import type { BlackjackTablePlayRules, GameDefinition, HouseRuleValue } from "./schema.js";
import type {
  ApplyIntentResult,
  BlackjackHandValue,
  BlackjackSeatHand,
  CardInstance,
  CasinoSeatState,
  EngineEvent,
  MatchState,
  MoveValidationResult,
  PlayerInput,
  PlayerIntent,
  PlayerSettlementEntry,
  PlayerState
} from "./types.js";

export function getBlackjackCardPoints(card: Pick<CardInstance, "rank" | "rankValue">): number {
  const rank = card.rank.toUpperCase();
  if (rank === "A") return 11;
  if (rank === "K" || rank === "Q" || rank === "J" || rank === "10" || rank === "T") {
    return 10;
  }
  const parsed = Number(rank);
  if (Number.isInteger(parsed) && parsed >= 2 && parsed <= 10) {
    return parsed;
  }
  return Math.min(10, Math.max(1, card.rankValue));
}

export function evaluateBlackjackHand(
  cards: readonly CardInstance[],
  isSplitHand = false
): BlackjackHandValue {
  let total = 0;
  let aces = 0;

  for (const card of cards) {
    const pts = getBlackjackCardPoints(card);
    total += pts;
    if (card.rank.toUpperCase() === "A") {
      aces += 1;
    }
  }

  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }

  const isSoft = aces > 0 && total <= 21;
  const isBust = total > 21;
  const isBlackjack = !isSplitHand && cards.length === 2 && total === 21;

  return { total, isSoft, isBlackjack, isBust };
}

function getRules(state: MatchState): BlackjackTablePlayRules {
  if (state.definition.playRules.mode !== "blackjack_table") {
    throw new Error("Expected blackjack_table playRules");
  }
  return state.definition.playRules;
}

function buildActiveTableCardIds(state: MatchState): Set<string> {
  const active = new Set<string>();
  const bj = state.casino?.blackjack;
  if (!bj) return active;
  for (const card of bj.dealerHand) {
    active.add(card.instanceId);
  }
  for (const hands of Object.values(bj.seatHands)) {
    for (const hand of hands) {
      for (const card of hand.cards) {
        active.add(card.instanceId);
      }
    }
  }
  return active;
}

function drawFromShoe(
  state: MatchState,
  events: EngineEvent[]
): CardInstance {
  if (state.drawPile.length === 0) {
    const activeIds = buildActiveTableCardIds(state);
    const fullShoe = buildDeckInstances(state.definition);
    const available = fullShoe.filter((card) => !activeIds.has(card.instanceId));
    const pool = available.length > 0 ? available : fullShoe;
    const shuffled = shuffleCards(pool, state.rngState);
    state.drawPile = shuffled.items;
    state.rngState = shuffled.nextState;
    if (state.casino?.blackjack) {
      state.casino.blackjack.shoeTotal = fullShoe.length;
      state.casino.blackjack.needsReshuffle = false;
    }
    events.push({
      type: "pile_reshuffled",
      cardCount: state.drawPile.length
    });
  }
  return state.drawPile.shift()!;
}

function syncPlayerHandsFromSeats(state: MatchState): void {
  const bj = state.casino?.blackjack;
  if (!bj) return;
  for (const player of state.players) {
    const hands = bj.seatHands[player.playerId] ?? [];
    player.hand = hands.flatMap((h) => h.cards);
  }
}

function canSplitHand(
  hand: BlackjackSeatHand,
  totalSeatHands: number,
  seatChips: number,
  rules: BlackjackTablePlayRules
): boolean {
  if (!rules.allowSplit) return false;
  if (hand.status !== "playing") return false;
  if (hand.cards.length !== 2) return false;
  if (totalSeatHands >= rules.maxHandsPerSeat) return false;
  if (seatChips < hand.bet) return false;

  const c0 = hand.cards[0]!;
  const c1 = hand.cards[1]!;
  if (rules.splitMatchingRule === "same_rank") {
    return c0.rank === c1.rank;
  }
  return getBlackjackCardPoints(c0) === getBlackjackCardPoints(c1);
}

function findNextPlayableHand(
  state: MatchState,
  startSeatIndex: number,
  startHandIndex: number
): { seatIndex: number; handIndex: number } | null {
  const bj = state.casino?.blackjack;
  if (!bj) return null;

  for (let sIdx = startSeatIndex; sIdx < state.players.length; sIdx++) {
    const player = state.players[sIdx]!;
    const hands = bj.seatHands[player.playerId] ?? [];
    const hStart = sIdx === startSeatIndex ? startHandIndex : 0;
    for (let hIdx = hStart; hIdx < hands.length; hIdx++) {
      if (hands[hIdx]!.status === "playing") {
        return { seatIndex: sIdx, handIndex: hIdx };
      }
    }
  }
  return null;
}

function canBlackjackSeatRebuy(
  state: MatchState,
  seat: CasinoSeatState
): boolean {
  const rules = getRules(state);
  if (!rules.rebuy.enabled || seat.hasCashedOut) return false;
  if (seat.chips >= rules.minBet) return false;
  return rules.rebuy.maxRebuys < 0 || seat.rebuysUsed < rules.rebuy.maxRebuys;
}

function syncBlackjackScores(state: MatchState): void {
  const scoringMode = state.definition.roundRules.scoring.mode;
  for (const player of state.players) {
    const seat = state.casino!.seats.find((s) => s.playerId === player.playerId)!;
    player.score =
      scoringMode === "net_profit"
        ? seat.chips - seat.totalBoughtIn
        : seat.chips;
  }
}

function formatOutcomeLabel(outcome: "blackjack" | "win" | "loss" | "push"): string {
  switch (outcome) {
    case "blackjack":
      return "Blackjack!";
    case "win":
      return "Win";
    case "push":
      return "Push";
    case "loss":
      return "Loss";
  }
}

function settleBlackjackHand(
  state: MatchState,
  events: EngineEvent[],
  nowIso: string,
  options: { dealerNaturalBlackjack: boolean }
): { finished: boolean } {
  const rules = getRules(state);
  const bj = state.casino!.blackjack!;
  bj.dealerHoleCardHidden = false;

  const anyStandingHand = state.players.some((player) =>
    (bj.seatHands[player.playerId] ?? []).some((h) => h.status === "stood")
  );

  let dealerValue = evaluateBlackjackHand(bj.dealerHand, false);
  const effectiveDealerBlackjack =
    options.dealerNaturalBlackjack || dealerValue.isBlackjack;
  if (!effectiveDealerBlackjack && anyStandingHand) {
    while (
      dealerValue.total < 17 ||
      (dealerValue.total === 17 && dealerValue.isSoft && rules.dealerHitsSoft17)
    ) {
      bj.dealerHand.push(drawFromShoe(state, events));
      dealerValue = evaluateBlackjackHand(bj.dealerHand, false);
    }
  }

  events.push({
    type: "dealer_revealed",
    dealerTotal: dealerValue.total,
    isBlackjack: dealerValue.isBlackjack,
    isBust: dealerValue.isBust
  });

  const entries: PlayerSettlementEntry[] = [];
  let winnerCount = 0;

  for (const player of state.players) {
    const seat = state.casino!.seats.find((s) => s.playerId === player.playerId)!;
    const hands = bj.seatHands[player.playerId] ?? [];

    if (hands.length === 0) {
      entries.push({
        playerId: player.playerId,
        displayName: player.displayName,
        netDelta: 0,
        chipsAfter: seat.chips,
        outcomeLabel: seat.isEliminated ? "Sitting Out" : "No Bet",
        wonAmount: 0
      });
      continue;
    }

    let totalPayout = 0;
    let totalWagered = 0;
    const outcomes: Array<"blackjack" | "win" | "loss" | "push"> = [];

    for (const hand of hands) {
      const hv = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
      hand.value = hv;
      totalWagered += hand.bet;

      let outcome: "blackjack" | "win" | "loss" | "push";
      let payout = 0;

      if (hv.isBust) {
        outcome = "loss";
        payout = 0;
      } else if (effectiveDealerBlackjack) {
        if (hv.isBlackjack) {
          outcome = "push";
          payout = hand.bet;
        } else {
          outcome = "loss";
          payout = 0;
        }
      } else if (hv.isBlackjack) {
        outcome = "blackjack";
        payout = hand.bet + Math.floor(hand.bet * rules.blackjackPayoutRatio);
      } else if (dealerValue.isBust || hv.total > dealerValue.total) {
        outcome = "win";
        payout = hand.bet * 2;
      } else if (hv.total === dealerValue.total) {
        outcome = "push";
        payout = hand.bet;
      } else {
        outcome = "loss";
        payout = 0;
      }

      hand.status = "settled";
      hand.outcome = outcome;
      hand.payout = payout;
      hand.netDelta = payout - hand.bet;
      totalPayout += payout;
      outcomes.push(outcome);
    }

    seat.chips += totalPayout;
    seat.lastAction = null;
    seat.hasConfirmedNextHand = false;

    const netDelta = totalPayout - totalWagered;
    if (netDelta > 0) winnerCount += 1;

    const primaryOutcome =
      outcomes.includes("blackjack")
        ? "blackjack"
        : outcomes.includes("win")
          ? "win"
          : outcomes.includes("push") && !outcomes.includes("loss")
            ? "push"
            : "loss";

    const handLabel = hands
      .map((h) => (h.value.isBlackjack ? "Blackjack" : h.value.isBust ? "Bust" : String(h.value.total)))
      .join(" / ");

    const placement = netDelta > 0 ? 1 : 2;
    player.roundPlacements.push(placement);

    entries.push({
      playerId: player.playerId,
      displayName: player.displayName,
      netDelta,
      chipsAfter: seat.chips,
      outcomeLabel:
        hands.length > 1
          ? outcomes.map(formatOutcomeLabel).join(" / ")
          : formatOutcomeLabel(primaryOutcome),
      handLabel,
      wonAmount: totalPayout
    });
  }

  for (const seat of state.casino!.seats) {
    if (seat.cashOutAfterHand && !seat.hasCashedOut) {
      seat.hasCashedOut = true;
      seat.cashOutAfterHand = false;
      seat.isEliminated = true;
      seat.eliminatedAtHand = seat.eliminatedAtHand ?? state.roundNumber;
      seat.lastAction = "Cashed Out";
      events.push({
        type: "player_cashed_out",
        playerId: seat.playerId,
        chips: seat.chips,
        netProfit: seat.chips - seat.totalBoughtIn
      });
    } else if (!seat.hasCashedOut && seat.chips < rules.minBet) {
      seat.isEliminated = true;
      seat.eliminatedAtHand = seat.eliminatedAtHand ?? state.roundNumber;
    }
  }

  syncBlackjackScores(state);

  const dealerText = dealerValue.isBlackjack
    ? "Dealer has Blackjack"
    : dealerValue.isBust
      ? `Dealer Busts (${dealerValue.total})`
      : `Dealer stands on ${dealerValue.total}`;

  const headline =
    entries.length === 1
      ? `${entries[0]!.outcomeLabel} · ${dealerText}`
      : winnerCount > 0
        ? `${dealerText} · ${winnerCount} winning seat${winnerCount === 1 ? "" : "s"}`
        : dealerText;

  state.casino!.settlement = {
    handNumber: state.roundNumber,
    headline,
    entries
  };

  events.push({
    type: "hand_settled",
    handNumber: state.roundNumber,
    headline
  });

  bj.needsReshuffle =
    state.drawPile.length / Math.max(1, bj.shoeTotal) <
    rules.reshuffleThresholdRatio;

  syncPlayerHandsFromSeats(state);

  const anyCanPlay = state.casino!.seats.some(
    (s) => !s.hasCashedOut && (!s.isEliminated || canBlackjackSeatRebuy(state, s))
  );
  const { sessionEndMode, totalRounds } = state.definition.roundRules;
  const hitFixedCap =
    sessionEndMode === "fixed_rounds" && state.roundNumber >= totalRounds;
  if (state.casino!.endAfterCurrentHand || hitFixedCap || !anyCanPlay) {
    state.phase = "finished";
    state.finishedAt = nowIso;
    return { finished: true };
  }

  state.phase = "hand_settlement";
  return { finished: false };
}

function advanceTurnOrSettle(
  state: MatchState,
  events: EngineEvent[],
  nowIso: string,
  fromSeatIndex: number,
  fromHandIndex: number
): { finished: boolean } {
  const bj = state.casino!.blackjack!;
  const nextSlot = findNextPlayableHand(state, fromSeatIndex, fromHandIndex);
  if (nextSlot) {
    state.currentTurnIndex = nextSlot.seatIndex;
    const player = state.players[nextSlot.seatIndex]!;
    bj.activeHandIndexByPlayer[player.playerId] = nextSlot.handIndex;
    return { finished: false };
  }

  return settleBlackjackHand(state, events, nowIso, {
    dealerNaturalBlackjack: false
  });
}

function dealInitialBlackjackCards(
  state: MatchState,
  events: EngineEvent[],
  nowIso: string
): { finished: boolean } {
  const rules = getRules(state);
  const bj = state.casino!.blackjack!;

  bj.dealerHand = [];
  bj.dealerHoleCardHidden = true;
  bj.seatHands = {};
  bj.activeHandIndexByPlayer = {};

  for (const player of state.players) {
    const seat = state.casino!.seats.find((s) => s.playerId === player.playerId)!;
    if (seat.isEliminated || seat.currentBet <= 0) {
      bj.seatHands[player.playerId] = [];
      bj.activeHandIndexByPlayer[player.playerId] = 0;
      continue;
    }

    const cards = [drawFromShoe(state, events), drawFromShoe(state, events)];
    const value = evaluateBlackjackHand(cards, false);
    const hand: BlackjackSeatHand = {
      handId: `${player.playerId}-h0`,
      cards,
      bet: seat.currentBet,
      status: value.isBlackjack ? "blackjack" : "playing",
      isSplitHand: false,
      isDoubled: false,
      value
    };
    bj.seatHands[player.playerId] = [hand];
    bj.activeHandIndexByPlayer[player.playerId] = 0;
  }

  bj.dealerHand = [drawFromShoe(state, events), drawFromShoe(state, events)];
  syncPlayerHandsFromSeats(state);
  state.phase = "playing";

  events.push({
    type: "blackjack_cards_dealt",
    handNumber: state.roundNumber
  });

  // Check Dealer Peek on Ace or 10-value upcard
  const upcardPoints = getBlackjackCardPoints(bj.dealerHand[0]!);
  const dealerValue = evaluateBlackjackHand(bj.dealerHand, false);
  if (
    rules.dealerPeeksForBlackjack &&
    (upcardPoints === 11 || upcardPoints === 10) &&
    dealerValue.isBlackjack
  ) {
    return settleBlackjackHand(state, events, nowIso, {
      dealerNaturalBlackjack: true
    });
  }

  return advanceTurnOrSettle(state, events, nowIso, 0, 0);
}

export function createBlackjackMatchState(
  definition: GameDefinition,
  playersInput: readonly PlayerInput[],
  options: {
    matchId: string;
    seed?: number | string | undefined;
    startedAt?: string;
    houseRulesApplied?: Record<string, HouseRuleValue>;
  }
): { state: MatchState; events: EngineEvent[] } {
  const rules = definition.playRules as BlackjackTablePlayRules;
  const scoringMode = definition.roundRules.scoring.mode;
  const players: PlayerState[] = playersInput.map((input, seatIndex) => ({
    playerId: input.playerId,
    displayName: input.displayName,
    seatIndex,
    teamId: null,
    hand: [],
    hasPassed: false,
    finishedPlacement: null,
    score: scoringMode === "net_profit" ? 0 : rules.startingChips,
    roundPlacements: []
  }));

  const seats: CasinoSeatState[] = players.map((p) => ({
    playerId: p.playerId,
    chips: rules.startingChips,
    startingChips: rules.startingChips,
    totalBoughtIn: rules.startingChips,
    rebuysUsed: 0,
    hasConfirmedBuyIn: true,
    hasCashedOut: false,
    cashOutAfterHand: false,
    eliminatedAtHand: null,
    currentBet: 0,
    totalHandContribution: 0,
    isEliminated: rules.startingChips < rules.minBet,
    hasConfirmedNextHand: false,
    lastAction: null
  }));

  const rawShoe = buildDeckInstances(definition);
  const shuffled = shuffleCards(rawShoe, normalizeSeed(options.seed));

  const state: MatchState = {
    matchId: options.matchId,
    presetId: definition.meta.id,
    presetName: definition.meta.name,
    presetVersion: definition.meta.version,
    definition,
    houseRulesApplied: options.houseRulesApplied
      ? { ...options.houseRulesApplied }
      : {},
    startedAt: options.startedAt ?? new Date().toISOString(),
    finishedAt: null,
    phase: "betting",
    roundNumber: 1,
    turnNumber: 0,
    roundTurnNumber: 0,
    players,
    teams: [],
    currentTurnIndex: 0,
    direction: 1,
    drawPile: shuffled.items,
    playPile: [],
    discardPile: [],
    activeTrick: {
      combo: null,
      lastPlayedBy: null,
      passedPlayerIds: [],
      plays: []
    },
    activeSuit: null,
    activeColor: null,
    pendingDrawPenalty: 0,
    hasDrawnThisTurn: false,
    roundFinishedOrder: [],
    previousRoundFinishedOrder: [],
    pendingExchanges: [],
    casino: {
      mode: "blackjack_table",
      seats,
      settlement: null,
      endAfterCurrentHand: false,
      blackjack: {
        dealerHand: [],
        dealerHoleCardHidden: true,
        seatHands: {},
        activeHandIndexByPlayer: {},
        shoeTotal: rawShoe.length,
        needsReshuffle: false
      }
    },
    rngState: shuffled.nextState
  };

  const events: EngineEvent[] = [
    {
      type: "match_started",
      matchId: state.matchId,
      presetId: state.presetId,
      playerIds: players.map((p) => p.playerId)
    },
    {
      type: "round_started",
      roundNumber: 1,
      leaderPlayerId: players[0]!.playerId
    }
  ];

  return { state, events };
}

export function validateBlackjackIntent(
  state: MatchState,
  intent: PlayerIntent
): MoveValidationResult {
  if (state.phase === "finished") {
    return {
      valid: false,
      code: "MATCH_FINISHED",
      message: "Match has already finished"
    };
  }

  const rules = getRules(state);
  const casino = state.casino!;
  const bj = casino.blackjack!;
  const seat = casino.seats.find((s) => s.playerId === intent.playerId);
  if (!seat) {
    return {
      valid: false,
      code: "UNKNOWN_PLAYER",
      message: "Player is not seated at this table"
    };
  }

  if (intent.type === "end_session") {
    return { valid: true };
  }

  if (intent.type === "cash_out") {
    if (state.definition.roundRules.sessionEndMode !== "unlimited") {
      return {
        valid: false,
        code: "CASH_OUT_NOT_ALLOWED",
        message: "Cash out is only available in unlimited sessions"
      };
    }
    if (seat.hasCashedOut) {
      return {
        valid: false,
        code: "ALREADY_CASHED_OUT",
        message: "You have already cashed out"
      };
    }
    if (state.phase === "playing" && seat.cashOutAfterHand) {
      return {
        valid: false,
        code: "CASH_OUT_ALREADY_SCHEDULED",
        message: "Already scheduled to cash out after this hand"
      };
    }
    if (
      state.phase !== "hand_settlement" &&
      state.phase !== "betting" &&
      state.phase !== "playing"
    ) {
      return {
        valid: false,
        code: "INVALID_INTENT_FOR_PHASE",
        message: "Cannot cash out during this phase"
      };
    }
    return { valid: true };
  }

  if (state.phase === "betting") {
    if (intent.type !== "place_bet") {
      return {
        valid: false,
        code: "BETTING_PHASE_ACTIVE",
        message: "Place your bet before the hand is dealt"
      };
    }
    if (seat.isEliminated) {
      return {
        valid: false,
        code: "PLAYER_ELIMINATED",
        message: "Not enough chips remaining to meet the minimum bet"
      };
    }
    if (seat.currentBet > 0) {
      return {
        valid: false,
        code: "BET_ALREADY_PLACED",
        message: "You have already placed a bet for this hand"
      };
    }
    if (!Number.isInteger(intent.amount) || intent.amount < rules.minBet) {
      return {
        valid: false,
        code: "BET_TOO_LOW",
        message: `Minimum bet is ${rules.minBet} chips`
      };
    }
    const effectiveMax = Math.min(rules.maxBet, seat.chips);
    if (intent.amount > effectiveMax) {
      return {
        valid: false,
        code: "BET_TOO_HIGH",
        message: `Maximum bet is ${effectiveMax} chips`
      };
    }
    return { valid: true };
  }

  if (state.phase === "hand_settlement") {
    if (intent.type === "rebuy") {
      if (!canBlackjackSeatRebuy(state, seat)) {
        return {
          valid: false,
          code: "REBUY_NOT_ALLOWED",
          message: "Rebuy is not available right now"
        };
      }
      if (intent.amount !== undefined) {
        if (
          !Number.isInteger(intent.amount) ||
          intent.amount < rules.minBet ||
          intent.amount > rules.startingChips
        ) {
          return {
            valid: false,
            code: "INVALID_REBUY_AMOUNT",
            message: `Rebuy amount must be between ${rules.minBet} and ${rules.startingChips} chips`
          };
        }
      }
      return { valid: true };
    }
    if (intent.type !== "next_hand") {
      return {
        valid: false,
        code: "SETTLEMENT_IN_PROGRESS",
        message: "Confirm Next Hand to continue"
      };
    }
    if (seat.isEliminated) {
      return {
        valid: false,
        code: "PLAYER_ELIMINATED",
        message: "Player is sitting out"
      };
    }
    if (seat.hasConfirmedNextHand) {
      return {
        valid: false,
        code: "ALREADY_CONFIRMED",
        message: "Already ready for the next hand"
      };
    }
    return { valid: true };
  }

  // phase === "playing"
  if (intent.type !== "blackjack_action") {
    return {
      valid: false,
      code: "INVALID_INTENT_FOR_PHASE",
      message: "Choose Hit, Stand, Double Down, or Split"
    };
  }

  const currentPlayer = state.players[state.currentTurnIndex];
  if (!currentPlayer || currentPlayer.playerId !== intent.playerId) {
    return {
      valid: false,
      code: "NOT_YOUR_TURN",
      message: "It is not your turn"
    };
  }

  const hands = bj.seatHands[intent.playerId] ?? [];
  const activeIdx = bj.activeHandIndexByPlayer[intent.playerId] ?? 0;
  const hand = hands[activeIdx];
  if (!hand || hand.status !== "playing") {
    return {
      valid: false,
      code: "NO_ACTIVE_HAND",
      message: "No active hand awaiting action"
    };
  }

  if (intent.action === "double_down") {
    if (!rules.allowDoubleDown) {
      return {
        valid: false,
        code: "DOUBLE_DISABLED",
        message: "Double Down is disabled at this table"
      };
    }
    if (hand.cards.length !== 2) {
      return {
        valid: false,
        code: "DOUBLE_NOT_ALLOWED",
        message: "Double Down is only allowed on your initial 2 cards"
      };
    }
    if (hand.isSplitHand && !rules.allowDoubleAfterSplit) {
      return {
        valid: false,
        code: "DOUBLE_AFTER_SPLIT_DISABLED",
        message: "Double Down after split is disabled"
      };
    }
    if (seat.chips < hand.bet) {
      return {
        valid: false,
        code: "INSUFFICIENT_CHIPS",
        message: "Not enough chips to double your bet"
      };
    }
  }

  if (intent.action === "split") {
    if (!canSplitHand(hand, hands.length, seat.chips, rules)) {
      return {
        valid: false,
        code: "SPLIT_NOT_ALLOWED",
        message: "Cannot split this hand"
      };
    }
  }

  return { valid: true };
}

export function applyBlackjackIntent(
  state: MatchState,
  intent: PlayerIntent,
  options: { now?: string } = {}
): ApplyIntentResult {
  const validation = validateBlackjackIntent(state, intent);
  if (!validation.valid) {
    return { ok: false, code: validation.code, message: validation.message };
  }

  const next = structuredClone(state);
  const events: EngineEvent[] = [];
  const nowIso = options.now ?? new Date().toISOString();
  const rules = getRules(next);
  const casino = next.casino!;
  const bj = casino.blackjack!;
  const seat = casino.seats.find((s) => s.playerId === intent.playerId)!;

  next.turnNumber += 1;

  if (intent.type === "end_session") {
    if (next.phase === "betting" || next.phase === "hand_settlement") {
      syncBlackjackScores(next);
      next.phase = "finished";
      next.finishedAt = nowIso;
      const matchResult = buildMatchResult(next);
      events.push({ type: "match_ended", matchResult });
      return { ok: true, state: next, events, matchResult };
    }
    casino.endAfterCurrentHand = true;
    events.push({
      type: "session_end_scheduled",
      requestedByPlayerId: intent.playerId
    });
    return { ok: true, state: next, events };
  }

  if (intent.type === "rebuy") {
    const amount = intent.amount ?? rules.startingChips;
    seat.chips += amount;
    seat.totalBoughtIn += amount;
    seat.rebuysUsed += 1;
    seat.isEliminated = seat.chips < rules.minBet;
    seat.eliminatedAtHand = null;
    seat.hasConfirmedNextHand = false;
    seat.lastAction = `Rebuy +${amount}`;
    syncBlackjackScores(next);
    events.push({
      type: "player_rebought",
      playerId: intent.playerId,
      amount,
      isTopUp: false
    });
    return { ok: true, state: next, events };
  }

  if (intent.type === "cash_out") {
    if (next.phase === "playing") {
      seat.cashOutAfterHand = true;
      seat.lastAction = "Cash Out Pending";
      return { ok: true, state: next, events };
    }
    seat.hasCashedOut = true;
    seat.cashOutAfterHand = false;
    seat.isEliminated = true;
    seat.eliminatedAtHand = seat.eliminatedAtHand ?? next.roundNumber;
    seat.lastAction = "Cashed Out";
    syncBlackjackScores(next);
    events.push({
      type: "player_cashed_out",
      playerId: intent.playerId,
      chips: seat.chips,
      netProfit: seat.chips - seat.totalBoughtIn
    });
    const anyLeft = casino.seats.some(
      (s) => !s.hasCashedOut && (!s.isEliminated || canBlackjackSeatRebuy(next, s))
    );
    if (!anyLeft) {
      next.phase = "finished";
      next.finishedAt = nowIso;
      const matchResult = buildMatchResult(next);
      events.push({ type: "match_ended", matchResult });
      return { ok: true, state: next, events, matchResult };
    }
    if (next.phase === "betting") {
      const allPlaced = casino.seats.every(
        (s) => s.isEliminated || s.currentBet > 0
      );
      if (allPlaced) {
        const dealResult = dealInitialBlackjackCards(next, events, nowIso);
        if (dealResult.finished) {
          const matchResult = buildMatchResult(next);
          events.push({ type: "match_ended", matchResult });
          return { ok: true, state: next, events, matchResult };
        }
      }
    } else if (next.phase === "hand_settlement") {
      const allConfirmed = casino.seats.every(
        (s) => s.isEliminated || s.hasConfirmedNextHand
      );
      if (allConfirmed) {
        advanceToNextBlackjackHand(next, events);
      }
    }
    return { ok: true, state: next, events };
  }

  if (intent.type === "place_bet") {
    seat.chips -= intent.amount;
    seat.currentBet = intent.amount;
    seat.totalHandContribution = intent.amount;
    seat.lastAction = `Bet ${intent.amount}`;

    events.push({
      type: "bet_placed",
      playerId: intent.playerId,
      amount: intent.amount
    });

    const allPlaced = casino.seats.every(
      (s) => s.isEliminated || s.currentBet > 0
    );
    if (allPlaced) {
      const dealResult = dealInitialBlackjackCards(next, events, nowIso);
      if (dealResult.finished) {
        const matchResult = buildMatchResult(next);
        events.push({ type: "match_ended", matchResult });
        return { ok: true, state: next, events, matchResult };
      }
    }

    return { ok: true, state: next, events };
  }

  if (intent.type === "next_hand") {
    seat.hasConfirmedNextHand = true;
    const allConfirmed = casino.seats.every(
      (s) => s.isEliminated || s.hasConfirmedNextHand
    );
    if (allConfirmed) {
      advanceToNextBlackjackHand(next, events);
    }
    return { ok: true, state: next, events };
  }

  // blackjack_action
  const bjIntent = intent as Extract<PlayerIntent, { type: "blackjack_action" }>;
  const seatIndex = next.currentTurnIndex;
  const hands = bj.seatHands[bjIntent.playerId]!;
  const handIndex = bj.activeHandIndexByPlayer[bjIntent.playerId] ?? 0;
  const hand = hands[handIndex]!;

  next.roundTurnNumber += 1;

  events.push({
    type: "blackjack_action_taken",
    playerId: bjIntent.playerId,
    action: bjIntent.action,
    handIndex
  });

  if (bjIntent.action === "hit") {
    hand.cards.push(drawFromShoe(next, events));
    hand.value = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
    seat.lastAction = "Hit";

    if (hand.value.isBust) {
      hand.status = "busted";
    } else if (hand.value.total === 21) {
      hand.status = "stood";
    }
  } else if (bjIntent.action === "stand") {
    hand.status = "stood";
    seat.lastAction = "Stand";
  } else if (bjIntent.action === "double_down") {
    seat.chips -= hand.bet;
    seat.totalHandContribution += hand.bet;
    hand.bet *= 2;
    hand.isDoubled = true;
    hand.cards.push(drawFromShoe(next, events));
    hand.value = evaluateBlackjackHand(hand.cards, hand.isSplitHand);
    hand.status = hand.value.isBust ? "busted" : "stood";
    seat.lastAction = "Double Down";
  } else if (bjIntent.action === "split") {
    const splitBet = hand.bet;
    seat.chips -= splitBet;
    seat.totalHandContribution += splitBet;
    const secondCard = hand.cards.pop()!;
    const isSplitAces = hand.cards[0]!.rank.toUpperCase() === "A";

    hand.isSplitHand = true;
    hand.cards.push(drawFromShoe(next, events));
    hand.value = evaluateBlackjackHand(hand.cards, true);
    hand.status = isSplitAces || hand.value.total === 21 ? "stood" : "playing";

    const newCards = [secondCard, drawFromShoe(next, events)];
    const newValue = evaluateBlackjackHand(newCards, true);
    const secondHand: BlackjackSeatHand = {
      handId: `${bjIntent.playerId}-h${hands.length}`,
      cards: newCards,
      bet: splitBet,
      status: isSplitAces || newValue.total === 21 ? "stood" : "playing",
      isSplitHand: true,
      isDoubled: false,
      value: newValue
    };
    hands.splice(handIndex + 1, 0, secondHand);
    seat.lastAction = "Split";
  }

  syncPlayerHandsFromSeats(next);

  if (hand.status !== "playing") {
    const result = advanceTurnOrSettle(
      next,
      events,
      nowIso,
      seatIndex,
      handIndex
    );
    if (result.finished) {
      const matchResult = buildMatchResult(next);
      events.push({ type: "match_ended", matchResult });
      return { ok: true, state: next, events, matchResult };
    }
  }

  return { ok: true, state: next, events };
}

export { rulesCanSplit };

function advanceToNextBlackjackHand(
  next: MatchState,
  events: EngineEvent[]
): void {
  const casino = next.casino!;
  const bj = casino.blackjack!;
  next.roundNumber += 1;
  next.roundTurnNumber = 0;
  casino.settlement = null;
  bj.dealerHand = [];
  bj.dealerHoleCardHidden = true;
  bj.seatHands = {};
  bj.activeHandIndexByPlayer = {};

  for (const s of casino.seats) {
    s.currentBet = 0;
    s.totalHandContribution = 0;
    s.hasConfirmedNextHand = false;
    s.lastAction = null;
  }
  for (const p of next.players) {
    p.hand = [];
  }

  const activeCount = casino.seats.filter((s) => !s.isEliminated).length;
  if (bj.needsReshuffle || next.drawPile.length < activeCount * 6 + 6) {
    const rawShoe = buildDeckInstances(next.definition);
    const shuffled = shuffleCards(rawShoe, next.rngState);
    next.drawPile = shuffled.items;
    next.rngState = shuffled.nextState;
    bj.shoeTotal = rawShoe.length;
    bj.needsReshuffle = false;
    events.push({
      type: "pile_reshuffled",
      cardCount: next.drawPile.length
    });
  }

  next.phase = "betting";
  events.push({
    type: "round_started",
    roundNumber: next.roundNumber,
    leaderPlayerId: next.players[0]!.playerId
  });
}

function rulesCanSplit(
  hand: BlackjackSeatHand,
  totalSeatHands: number,
  seatChips: number,
  rules: BlackjackTablePlayRules
): boolean {
  return canSplitHand(hand, totalSeatHands, seatChips, rules);
}
