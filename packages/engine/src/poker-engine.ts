import { buildDeckInstances } from "./deck.js";
import { buildMatchResult } from "./match-result.js";
import { evaluateBestPokerHand } from "./poker-evaluator.js";
import { normalizeSeed, shuffleCards } from "./rng.js";
import type {
  BettingShowdownPlayRules,
  GameDefinition,
  HouseRuleValue
} from "./schema.js";
import { calculateSidePots, distributeSidePots } from "./side-pots.js";
import type {
  ApplyIntentResult,
  CardInstance,
  CasinoSeatState,
  EngineEvent,
  MatchState,
  MoveValidationResult,
  PlayerInput,
  PlayerIntent,
  PlayerSettlementEntry,
  PlayerState,
  PokerBuyInBounds,
  PokerHandEvaluation,
  RevealedPokerHand
} from "./types.js";

function getRules(state: MatchState): BettingShowdownPlayRules {
  if (state.definition.playRules.mode !== "betting_showdown") {
    throw new Error("Expected betting_showdown playRules");
  }
  return state.definition.playRules;
}

function resolveBlindLevel(
  rules: BettingShowdownPlayRules,
  roundNumber: number
): {
  levelIndex: number;
  smallBlind: number;
  bigBlind: number;
  ante: number;
  handsUntilNext: number | null;
} {
  if (rules.handsPerBlindLevel > 0 && rules.blindSchedule.length > 0) {
    const levelIndex = Math.min(
      rules.blindSchedule.length - 1,
      Math.floor(Math.max(0, roundNumber - 1) / rules.handsPerBlindLevel)
    );
    const level = rules.blindSchedule[levelIndex]!;
    const baseSb = rules.blindSchedule[0]!.smallBlind;
    const ratio = baseSb > 0 ? rules.smallBlind / baseSb : 1;
    const smallBlind =
      levelIndex === 0
        ? rules.smallBlind
        : Math.max(1, Math.round(level.smallBlind * ratio));
    const bigBlind =
      levelIndex === 0
        ? rules.bigBlind
        : Math.max(smallBlind, Math.round(level.bigBlind * ratio));
    const ante =
      rules.antesStartLevel > 0 && levelIndex + 1 < rules.antesStartLevel
        ? 0
        : Math.round(level.ante * ratio);
    const handsUntilNext =
      levelIndex < rules.blindSchedule.length - 1
        ? rules.handsPerBlindLevel -
          (Math.max(0, roundNumber - 1) % rules.handsPerBlindLevel)
        : null;
    return { levelIndex, smallBlind, bigBlind, ante, handsUntilNext };
  }

  return {
    levelIndex: 0,
    smallBlind: rules.smallBlind,
    bigBlind: rules.bigBlind,
    ante: rules.ante,
    handsUntilNext: null
  };
}

export function computePokerBuyInBounds(
  state: MatchState,
  playerId: string
): PokerBuyInBounds {
  const rules = getRules(state);
  const casino = state.casino!;
  const poker = casino.poker!;
  const seat = casino.seats.find((s) => s.playerId === playerId);
  const activeBigBlind = poker.currentBigBlind || rules.bigBlind;
  const derivedMin = Math.max(
    activeBigBlind,
    Math.round((rules.startingChips * 0.4) / 10) * 10
  );
  const baseMin = rules.buyIn.minBuyIn ?? derivedMin;
  const baseMax =
    rules.buyIn.maxBuyIn ?? Math.max(baseMin, rules.startingChips * 2);

  const otherStacks = casino.seats
    .filter((s) => s.playerId !== playerId && !s.hasCashedOut && s.chips > 0)
    .map((s) => s.chips)
    .sort((a, b) => b - a);

  let min = baseMin;
  let max = baseMax;

  switch (rules.buyIn.policy) {
    case "fixed":
      min = rules.startingChips;
      max = rules.startingChips;
      break;
    case "range":
      min = baseMin;
      max = Math.max(baseMin, baseMax);
      break;
    case "match_leader": {
      if (state.phase === "buy_in") {
        min = baseMin;
        max = Math.max(baseMin, baseMax);
        break;
      }
      const highest = otherStacks[0] ?? 0;
      min = baseMin;
      max = Math.max(baseMax, highest);
      break;
    }
    case "match_second_highest": {
      if (state.phase === "buy_in") {
        min = baseMin;
        max = Math.max(baseMin, baseMax);
        break;
      }
      min = baseMin;
      if (otherStacks.length >= 2) {
        max = Math.max(baseMin, otherStacks[1]!);
      } else {
        max = Math.max(baseMax, otherStacks[0] ?? 0);
      }
      break;
    }
    case "match_average": {
      if (state.phase === "buy_in") {
        min = baseMin;
        max = Math.max(baseMin, baseMax);
        break;
      }
      min = baseMin;
      if (otherStacks.length > 0) {
        const sum = otherStacks.reduce((acc, v) => acc + v, 0);
        max = Math.max(baseMin, Math.round(sum / otherStacks.length));
      } else {
        max = Math.max(baseMin, baseMax);
      }
      break;
    }
  }

  const rebuysUsed = seat?.rebuysUsed ?? 0;
  const rebuysRemaining =
    rules.rebuy.maxRebuys < 0
      ? null
      : Math.max(0, rules.rebuy.maxRebuys - rebuysUsed);
  const levelAllowed =
    rules.rebuy.maxBlindLevel === undefined ||
    poker.blindLevelIndex + 1 <= rules.rebuy.maxBlindLevel;
  const hasCashedOut = seat?.hasCashedOut ?? false;
  const chips = seat?.chips ?? 0;

  const canRebuy =
    rules.rebuy.enabled &&
    !hasCashedOut &&
    chips <= 0 &&
    levelAllowed &&
    (rebuysRemaining === null || rebuysRemaining > 0);
  const canTopUp =
    rules.rebuy.enabled &&
    rules.rebuy.allowTopUp &&
    !hasCashedOut &&
    chips > 0 &&
    chips < max &&
    levelAllowed &&
    (rebuysRemaining === null || rebuysRemaining > 0);

  return { min, max, canRebuy, canTopUp, rebuysRemaining };
}

function syncPokerScores(state: MatchState): void {
  const scoringMode = state.definition.roundRules.scoring.mode;
  for (const player of state.players) {
    const seat = getSeat(state, player.playerId);
    player.score =
      scoringMode === "net_profit"
        ? seat.chips - seat.totalBoughtIn
        : seat.chips;
  }
}

function countActiveAndRebuyEligible(state: MatchState): {
  activeCount: number;
  rebuyEligibleCount: number;
} {
  let activeCount = 0;
  let rebuyEligibleCount = 0;
  for (const seat of state.casino!.seats) {
    if (seat.hasCashedOut) continue;
    if (!seat.isEliminated && seat.chips > 0) {
      activeCount += 1;
    } else if (
      seat.chips <= 0 &&
      computePokerBuyInBounds(state, seat.playerId).canRebuy
    ) {
      rebuyEligibleCount += 1;
    }
  }
  return { activeCount, rebuyEligibleCount };
}

function getSeat(state: MatchState, playerId: string): CasinoSeatState {
  return state.casino!.seats.find((s) => s.playerId === playerId)!;
}

function findNextSeatIndex(
  players: readonly PlayerState[],
  fromIndex: number,
  predicate: (player: PlayerState, idx: number) => boolean
): number {
  const total = players.length;
  for (let step = 1; step <= total; step++) {
    const idx = (fromIndex + step) % total;
    if (predicate(players[idx]!, idx)) {
      return idx;
    }
  }
  return fromIndex;
}

function buildContributionsMap(state: MatchState): Record<string, number> {
  const contributions: Record<string, number> = {};
  for (const seat of state.casino!.seats) {
    if (seat.totalHandContribution > 0) {
      contributions[seat.playerId] = seat.totalHandContribution;
    }
  }
  return contributions;
}

function refreshPots(state: MatchState): void {
  const poker = state.casino!.poker!;
  const foldedSet = new Set(poker.foldedPlayerIds);
  const pots = calculateSidePots(buildContributionsMap(state), foldedSet);
  poker.pots = pots;
  poker.potTotal = pots.reduce((sum, p) => sum + p.amount, 0);
}

function buildOddChipOrder(state: MatchState): string[] {
  const poker = state.casino!.poker!;
  const order: string[] = [];
  const total = state.players.length;
  for (let step = 1; step <= total; step++) {
    const idx = (poker.dealerButtonIndex + step) % total;
    order.push(state.players[idx]!.playerId);
  }
  return order;
}

function getContenders(state: MatchState): PlayerState[] {
  const poker = state.casino!.poker!;
  const foldedSet = new Set(poker.foldedPlayerIds);
  return state.players.filter((p) => {
    const seat = getSeat(state, p.playerId);
    return !seat.isEliminated && p.hand.length > 0 && !foldedSet.has(p.playerId);
  });
}

function getActionablePlayers(state: MatchState): PlayerState[] {
  const poker = state.casino!.poker!;
  const foldedSet = new Set(poker.foldedPlayerIds);
  const allInSet = new Set(poker.allInPlayerIds);
  return state.players.filter((p) => {
    const seat = getSeat(state, p.playerId);
    return (
      !seat.isEliminated &&
      p.hand.length > 0 &&
      !foldedSet.has(p.playerId) &&
      !allInSet.has(p.playerId) &&
      seat.chips > 0
    );
  });
}

function finalizePokerHand(
  state: MatchState,
  events: EngineEvent[],
  nowIso: string,
  options: { earlyFoldWin: boolean }
): { finished: boolean } {
  const casino = state.casino!;
  const poker = casino.poker!;
  refreshPots(state);

  const contenders = getContenders(state);
  const entries: PlayerSettlementEntry[] = [];
  const payouts: Record<string, number> = {};
  let headline = "";
  let potBreakdown: Array<{
    potIndex: number;
    amount: number;
    winnerIds: string[];
    handLabel: string;
  }> = [];

  if (options.earlyFoldWin && contenders.length === 1) {
    const winner = contenders[0]!;
    payouts[winner.playerId] = poker.potTotal;
    poker.revealedHands = {};
    headline = `${winner.displayName} wins ${poker.potTotal} chips (all folded)`;
    potBreakdown = [
      {
        potIndex: 0,
        amount: poker.potTotal,
        winnerIds: [winner.playerId],
        handLabel: "Uncontested"
      }
    ];
  } else {
    const evaluations: Record<string, PokerHandEvaluation> = {};
    const revealed: Record<string, RevealedPokerHand> = {};

    for (const player of contenders) {
      const fullCards = [...player.hand, ...poker.communityCards];
      const evaluation = evaluateBestPokerHand(fullCards);
      evaluations[player.playerId] = evaluation;
      revealed[player.playerId] = {
        cards: player.hand.map((c) => ({ ...c })),
        evaluation
      };
    }

    poker.revealedHands = revealed;
    const result = distributeSidePots(
      poker.pots,
      evaluations,
      buildOddChipOrder(state)
    );
    Object.assign(payouts, result.payouts);
    potBreakdown = result.potBreakdown;

    const mainPot = potBreakdown[0];
    if (mainPot) {
      const winnerNames = mainPot.winnerIds
        .map((id) => state.players.find((p) => p.playerId === id)?.displayName ?? "Player")
        .join(" & ");
      headline =
        mainPot.winnerIds.length > 1
          ? `Split pot (${winnerNames}) · ${mainPot.handLabel}`
          : `${winnerNames} wins with ${mainPot.handLabel}`;
    } else {
      headline = "Hand complete";
    }
  }

  for (const player of state.players) {
    const seat = getSeat(state, player.playerId);
    const won = payouts[player.playerId] ?? 0;
    seat.chips += won;
    seat.hasConfirmedNextHand = false;

    const netDelta = won - seat.totalHandContribution;
    const placement = won > 0 ? 1 : 2;
    player.roundPlacements.push(placement);

    const revealed = poker.revealedHands[player.playerId];
    const isFolded = poker.foldedPlayerIds.includes(player.playerId);
    const entry: PlayerSettlementEntry = {
      playerId: player.playerId,
      displayName: player.displayName,
      netDelta,
      chipsAfter: seat.chips,
      outcomeLabel: seat.hasCashedOut
        ? "Cashed Out"
        : seat.isEliminated
          ? "Sitting Out"
          : won > 0
            ? `Won +${won}`
            : isFolded
              ? "Folded"
              : "Lost",
      wonAmount: won
    };
    if (revealed) {
      entry.handLabel = revealed.evaluation.label;
    }
    entries.push(entry);
  }

  // Apply deferred cash-outs and mark busted players (0 chips)
  for (const seat of casino.seats) {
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
    } else if (!seat.hasCashedOut && seat.chips <= 0) {
      seat.isEliminated = true;
      seat.eliminatedAtHand = seat.eliminatedAtHand ?? state.roundNumber;
    }
  }

  syncPokerScores(state);

  casino.settlement = {
    handNumber: state.roundNumber,
    headline,
    potBreakdown,
    entries
  };

  events.push({
    type: "hand_settled",
    handNumber: state.roundNumber,
    headline
  });

  const { activeCount, rebuyEligibleCount } = countActiveAndRebuyEligible(state);
  const { sessionEndMode, totalRounds } = state.definition.roundRules;
  const hitFixedRoundCap =
    sessionEndMode === "fixed_rounds" && state.roundNumber >= totalRounds;

  if (
    casino.endAfterCurrentHand ||
    hitFixedRoundCap ||
    activeCount + rebuyEligibleCount <= 1
  ) {
    state.phase = "finished";
    state.finishedAt = nowIso;
    return { finished: true };
  }

  state.phase = "hand_settlement";
  return { finished: false };
}

function dealStreetCards(
  state: MatchState,
  streetIndex: number,
  events: EngineEvent[]
): void {
  const rules = getRules(state);
  const poker = state.casino!.poker!;
  const street = rules.streets[streetIndex]!;

  poker.streetIndex = streetIndex;
  poker.streetId = street.id;
  poker.streetName = street.name;

  const dealt: CardInstance[] = [];
  for (let i = 0; i < street.dealCommunityCount; i++) {
    const card = state.drawPile.shift();
    if (card) {
      poker.communityCards.push(card);
      dealt.push(card);
    }
  }

  if (dealt.length > 0) {
    events.push({
      type: "poker_street_dealt",
      streetId: street.id,
      streetName: street.name,
      cards: dealt
    });
  }
}

function runOutToShowdown(
  state: MatchState,
  events: EngineEvent[],
  nowIso: string
): { finished: boolean } {
  const rules = getRules(state);
  const poker = state.casino!.poker!;
  while (poker.streetIndex < rules.streets.length - 1) {
    dealStreetCards(state, poker.streetIndex + 1, events);
  }
  return finalizePokerHand(state, events, nowIso, { earlyFoldWin: false });
}

function startPokerHand(
  state: MatchState,
  events: EngineEvent[],
  nowIso: string,
  options: { rotateDealer: boolean }
): { finished: boolean } {
  const rules = getRules(state);
  const casino = state.casino!;
  const poker = casino.poker!;

  const shuffled = shuffleCards(buildDeckInstances(state.definition), state.rngState);
  state.drawPile = shuffled.items;
  state.rngState = shuffled.nextState;

  const prevLevelIndex = poker.blindLevelIndex;
  const blindInfo = resolveBlindLevel(rules, state.roundNumber);
  poker.blindLevelIndex = blindInfo.levelIndex;
  poker.currentSmallBlind = blindInfo.smallBlind;
  poker.currentBigBlind = blindInfo.bigBlind;
  poker.currentAnte = blindInfo.ante;
  poker.handsUntilNextBlindLevel = blindInfo.handsUntilNext;

  if (options.rotateDealer && blindInfo.levelIndex > prevLevelIndex) {
    events.push({
      type: "blinds_escalated",
      levelIndex: blindInfo.levelIndex,
      smallBlind: blindInfo.smallBlind,
      bigBlind: blindInfo.bigBlind,
      ante: blindInfo.ante
    });
  }

  casino.settlement = null;
  poker.communityCards = [];
  poker.revealedHands = {};
  poker.foldedPlayerIds = [];
  poker.allInPlayerIds = [];
  poker.actedPlayerIdsThisStreet = [];
  poker.lastAggressorPlayerId = null;
  poker.pots = [];
  poker.potTotal = 0;
  poker.currentBetToMatch = 0;
  poker.minRaiseDelta = blindInfo.bigBlind;
  poker.lastFullBetToMatch = 0;
  poker.streetIndex = 0;
  poker.streetId = rules.streets[0]!.id;
  poker.streetName = rules.streets[0]!.name;

  for (const seat of casino.seats) {
    seat.currentBet = 0;
    seat.totalHandContribution = 0;
    seat.hasConfirmedNextHand = false;
    seat.lastAction = seat.hasCashedOut ? "Cashed Out" : null;
    seat.isEliminated = seat.hasCashedOut || seat.chips <= 0;
  }
  for (const p of state.players) {
    p.hand = [];
  }

  const activeIndices: number[] = [];
  state.players.forEach((p, idx) => {
    if (!getSeat(state, p.playerId).isEliminated) {
      activeIndices.push(idx);
    }
  });

  if (activeIndices.length <= 1) {
    syncPokerScores(state);
    state.phase = "finished";
    state.finishedAt = nowIso;
    return { finished: true };
  }

  if (options.rotateDealer) {
    poker.dealerButtonIndex = findNextSeatIndex(
      state.players,
      poker.dealerButtonIndex,
      (p) => !getSeat(state, p.playerId).isEliminated
    );
  } else if (getSeat(state, state.players[poker.dealerButtonIndex]!.playerId).isEliminated) {
    poker.dealerButtonIndex = activeIndices[0]!;
  }

  const isHeadsUp = activeIndices.length === 2;
  const sbIndex =
    isHeadsUp && rules.headsUpDealerPostsSmallBlind
      ? poker.dealerButtonIndex
      : findNextSeatIndex(
          state.players,
          poker.dealerButtonIndex,
          (p) => !getSeat(state, p.playerId).isEliminated
        );
  const bbIndex = findNextSeatIndex(
    state.players,
    sbIndex,
    (p) => !getSeat(state, p.playerId).isEliminated
  );

  const sbPlayer = state.players[sbIndex]!;
  const bbPlayer = state.players[bbIndex]!;
  const sbSeat = getSeat(state, sbPlayer.playerId);
  const bbSeat = getSeat(state, bbPlayer.playerId);

  poker.smallBlindPlayerId = sbPlayer.playerId;
  poker.bigBlindPlayerId = bbPlayer.playerId;

  // Collect optional antes from every active seat before posting blinds
  if (blindInfo.ante > 0) {
    for (const idx of activeIndices) {
      const player = state.players[idx]!;
      const seat = getSeat(state, player.playerId);
      const antePaid = Math.min(seat.chips, blindInfo.ante);
      if (antePaid > 0) {
        seat.chips -= antePaid;
        seat.totalHandContribution += antePaid;
        if (seat.chips === 0 && !poker.allInPlayerIds.includes(player.playerId)) {
          poker.allInPlayerIds.push(player.playerId);
        }
      }
    }
  }

  const postedSb = Math.min(sbSeat.chips, blindInfo.smallBlind);
  sbSeat.chips -= postedSb;
  sbSeat.currentBet = postedSb;
  sbSeat.totalHandContribution += postedSb;
  sbSeat.lastAction = `SB ${postedSb}`;
  if (sbSeat.chips === 0 && !poker.allInPlayerIds.includes(sbPlayer.playerId)) {
    poker.allInPlayerIds.push(sbPlayer.playerId);
  }

  const postedBb = Math.min(bbSeat.chips, blindInfo.bigBlind);
  bbSeat.chips -= postedBb;
  bbSeat.currentBet = postedBb;
  bbSeat.totalHandContribution += postedBb;
  bbSeat.lastAction = `BB ${postedBb}`;
  if (bbSeat.chips === 0 && !poker.allInPlayerIds.includes(bbPlayer.playerId)) {
    poker.allInPlayerIds.push(bbPlayer.playerId);
  }

  // Deal hole cards clockwise starting at SB
  for (let c = 0; c < rules.holeCardsCount; c++) {
    for (let offset = 0; offset < state.players.length; offset++) {
      const idx = (sbIndex + offset) % state.players.length;
      const player = state.players[idx]!;
      const seat = getSeat(state, player.playerId);
      if (seat.isEliminated) continue;
      const card = state.drawPile.shift();
      if (card) {
        player.hand.push(card);
      }
    }
  }

  // Keep full bigBlind as the bet to match even when BB is short all-in
  poker.currentBetToMatch = Math.max(blindInfo.bigBlind, postedSb, postedBb);
  poker.lastFullBetToMatch = poker.currentBetToMatch;
  poker.minRaiseDelta = blindInfo.bigBlind;
  refreshPots(state);

  events.push({
    type: "poker_blinds_posted",
    handNumber: state.roundNumber,
    smallBlindPlayerId: sbPlayer.playerId,
    bigBlindPlayerId: bbPlayer.playerId,
    smallBlindAmount: postedSb,
    bigBlindAmount: postedBb
  });

  state.phase = "playing";

  // Pre-flop action starts left of BB (in heads-up, that's SB/Dealer)
  const firstToAct = findNextSeatIndex(
    state.players,
    bbIndex,
    (p) => {
      const seat = getSeat(state, p.playerId);
      return (
        !seat.isEliminated &&
        p.hand.length > 0 &&
        !poker.allInPlayerIds.includes(p.playerId)
      );
    }
  );
  state.currentTurnIndex = firstToAct;

  events.push({
    type: "round_started",
    roundNumber: state.roundNumber,
    leaderPlayerId: state.players[firstToAct]!.playerId
  });

  if (getActionablePlayers(state).length <= 1) {
    const firstActionable = getActionablePlayers(state)[0];
    if (
      !firstActionable ||
      getSeat(state, firstActionable.playerId).currentBet >= poker.currentBetToMatch
    ) {
      return runOutToShowdown(state, events, nowIso);
    }
  }

  return { finished: false };
}

export function createPokerMatchState(
  definition: GameDefinition,
  playersInput: readonly PlayerInput[],
  options: {
    matchId: string;
    seed?: number | string | undefined;
    startedAt?: string;
    houseRulesApplied?: Record<string, HouseRuleValue>;
  }
): { state: MatchState; events: EngineEvent[] } {
  const rules = definition.playRules as BettingShowdownPlayRules;
  const needsBuyInPhase =
    rules.format === "cash" && rules.buyIn.policy !== "fixed";
  const scoringMode = definition.roundRules.scoring.mode;
  const initialBlind = resolveBlindLevel(rules, 1);

  const players: PlayerState[] = playersInput.map((input, seatIndex) => ({
    playerId: input.playerId,
    displayName: input.displayName,
    seatIndex,
    teamId: null,
    hand: [],
    hasPassed: false,
    finishedPlacement: null,
    score: scoringMode === "net_profit" ? 0 : needsBuyInPhase ? 0 : rules.startingChips,
    roundPlacements: []
  }));

  const seats: CasinoSeatState[] = players.map((p) => ({
    playerId: p.playerId,
    chips: needsBuyInPhase ? 0 : rules.startingChips,
    startingChips: needsBuyInPhase ? 0 : rules.startingChips,
    totalBoughtIn: needsBuyInPhase ? 0 : rules.startingChips,
    rebuysUsed: 0,
    hasConfirmedBuyIn: !needsBuyInPhase,
    hasCashedOut: false,
    cashOutAfterHand: false,
    eliminatedAtHand: null,
    currentBet: 0,
    totalHandContribution: 0,
    isEliminated: false,
    hasConfirmedNextHand: false,
    lastAction: null
  }));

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
    phase: needsBuyInPhase ? "buy_in" : "playing",
    roundNumber: 1,
    turnNumber: 0,
    roundTurnNumber: 0,
    players,
    teams: [],
    currentTurnIndex: 0,
    direction: 1,
    drawPile: [],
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
      mode: "betting_showdown",
      seats,
      settlement: null,
      endAfterCurrentHand: false,
      poker: {
        dealerButtonIndex: 0,
        smallBlindPlayerId: null,
        bigBlindPlayerId: null,
        streetIndex: 0,
        streetId: rules.streets[0]!.id,
        streetName: rules.streets[0]!.name,
        communityCards: [],
        potTotal: 0,
        pots: [],
        currentBetToMatch: 0,
        minRaiseDelta: initialBlind.bigBlind,
        lastFullBetToMatch: 0,
        lastAggressorPlayerId: null,
        actedPlayerIdsThisStreet: [],
        foldedPlayerIds: [],
        allInPlayerIds: [],
        revealedHands: {},
        blindLevelIndex: initialBlind.levelIndex,
        currentSmallBlind: initialBlind.smallBlind,
        currentBigBlind: initialBlind.bigBlind,
        currentAnte: initialBlind.ante,
        handsUntilNextBlindLevel: initialBlind.handsUntilNext
      }
    },
    rngState: normalizeSeed(options.seed)
  };

  const events: EngineEvent[] = [
    {
      type: "match_started",
      matchId: state.matchId,
      presetId: state.presetId,
      playerIds: players.map((p) => p.playerId)
    }
  ];

  if (!needsBuyInPhase) {
    const started = startPokerHand(state, events, state.startedAt, {
      rotateDealer: false
    });
    if (started.finished) {
      const matchResult = buildMatchResult(state);
      events.push({ type: "match_ended", matchResult });
    }
  }
  return { state, events };
}

export function validatePokerIntent(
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
  const poker = casino.poker!;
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
    if (
      rules.format !== "cash" &&
      state.definition.roundRules.sessionEndMode !== "unlimited"
    ) {
      return {
        valid: false,
        code: "CASH_OUT_NOT_ALLOWED",
        message: "Cash out is only available in Cash Games"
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
    if (state.phase !== "hand_settlement" && state.phase !== "playing") {
      return {
        valid: false,
        code: "INVALID_INTENT_FOR_PHASE",
        message: "Cannot cash out during this phase"
      };
    }
    return { valid: true };
  }

  if (state.phase === "buy_in") {
    if (intent.type !== "buy_in") {
      return {
        valid: false,
        code: "BUY_IN_REQUIRED",
        message: "Confirm your buy-in stack to start the game"
      };
    }
    if (seat.hasConfirmedBuyIn) {
      return {
        valid: false,
        code: "ALREADY_BOUGHT_IN",
        message: "Buy-in already confirmed"
      };
    }
    const bounds = computePokerBuyInBounds(state, intent.playerId);
    if (
      !Number.isInteger(intent.amount) ||
      intent.amount < bounds.min ||
      intent.amount > bounds.max
    ) {
      return {
        valid: false,
        code: "INVALID_BUY_IN_AMOUNT",
        message: `Buy-in must be between ${bounds.min} and ${bounds.max} chips`
      };
    }
    return { valid: true };
  }

  if (state.phase === "hand_settlement") {
    if (intent.type === "rebuy") {
      if (seat.hasCashedOut) {
        return {
          valid: false,
          code: "ALREADY_CASHED_OUT",
          message: "Cashed-out players cannot rebuy"
        };
      }
      const bounds = computePokerBuyInBounds(state, intent.playerId);
      if (seat.chips <= 0) {
        if (!bounds.canRebuy) {
          return {
            valid: false,
            code: "REBUY_NOT_ALLOWED",
            message: "Rebuys are not available right now"
          };
        }
        const amount =
          intent.amount ??
          Math.min(bounds.max, Math.max(bounds.min, rules.startingChips));
        if (
          !Number.isInteger(amount) ||
          amount < bounds.min ||
          amount > bounds.max
        ) {
          return {
            valid: false,
            code: "INVALID_REBUY_AMOUNT",
            message: `Rebuy must be between ${bounds.min} and ${bounds.max} chips`
          };
        }
        return { valid: true };
      }

      if (!bounds.canTopUp) {
        return {
          valid: false,
          code: "TOP_UP_NOT_ALLOWED",
          message: "Top-up is not available for your current stack"
        };
      }
      const maxAdd = bounds.max - seat.chips;
      const amount = intent.amount ?? maxAdd;
      if (!Number.isInteger(amount) || amount < 1 || amount > maxAdd) {
        return {
          valid: false,
          code: "INVALID_TOP_UP_AMOUNT",
          message: `Top-up must be between 1 and ${maxAdd} chips`
        };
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
        message: "Player has been eliminated"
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

  if (intent.type !== "poker_action") {
    return {
      valid: false,
      code: "INVALID_INTENT_FOR_PHASE",
      message: "Choose Fold, Check, Call, Bet, Raise, or All-In"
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

  if (
    seat.isEliminated ||
    poker.foldedPlayerIds.includes(intent.playerId) ||
    poker.allInPlayerIds.includes(intent.playerId)
  ) {
    return {
      valid: false,
      code: "PLAYER_CANNOT_ACT",
      message: "This player cannot act in the current street"
    };
  }

  const toCall = Math.max(0, poker.currentBetToMatch - seat.currentBet);
  const maxTotalBet = seat.currentBet + seat.chips;
  // Checking with no bet active (lastFullBetToMatch === 0) does NOT lock out raising
  // when facing a subsequent short all-in bet.
  const alreadyActedOnFullBet =
    poker.lastFullBetToMatch > 0 &&
    poker.actedPlayerIdsThisStreet.includes(intent.playerId) &&
    poker.currentBetToMatch > poker.lastFullBetToMatch;
  const activeBigBlind = poker.currentBigBlind || rules.bigBlind;
  const minRaiseTarget =
    poker.currentBetToMatch + Math.max(activeBigBlind, poker.minRaiseDelta);

  switch (intent.action) {
    case "fold":
      if (toCall === 0) {
        return {
          valid: false,
          code: "CANNOT_FOLD_FREE",
          message: "Cannot fold when there is nothing to call — check instead"
        };
      }
      return { valid: true };
    case "check":
      if (toCall > 0) {
        return {
          valid: false,
          code: "CANNOT_CHECK",
          message: `Cannot check; call ${toCall} chips or fold`
        };
      }
      return { valid: true };
    case "call":
      if (toCall === 0) {
        return {
          valid: false,
          code: "NOTHING_TO_CALL",
          message: "Nothing to call — check or bet instead"
        };
      }
      return { valid: true };
    case "bet": {
      if (poker.currentBetToMatch > 0) {
        return {
          valid: false,
          code: "BET_ALREADY_FACING",
          message: "A bet is already active — call or raise instead"
        };
      }
      const amount = intent.amount;
      if (amount === undefined || !Number.isInteger(amount) || amount <= 0) {
        return {
          valid: false,
          code: "INVALID_BET_AMOUNT",
          message: "Bet amount must be a positive whole number"
        };
      }
      if (amount > maxTotalBet) {
        return {
          valid: false,
          code: "INSUFFICIENT_CHIPS",
          message: `Maximum bet is ${maxTotalBet} chips`
        };
      }
      const minBet = Math.min(activeBigBlind, maxTotalBet);
      if (amount < minBet) {
        return {
          valid: false,
          code: "BET_TOO_SMALL",
          message: `Minimum bet is ${minBet} chips`
        };
      }
      return { valid: true };
    }
    case "raise": {
      if (poker.currentBetToMatch === 0) {
        return {
          valid: false,
          code: "NO_BET_TO_RAISE",
          message: "No bet to raise — bet instead"
        };
      }
      if (seat.chips <= toCall) {
        return {
          valid: false,
          code: "INSUFFICIENT_CHIPS_TO_RAISE",
          message: "Not enough chips to raise — call or go all-in"
        };
      }
      if (alreadyActedOnFullBet) {
        return {
          valid: false,
          code: "RAISE_NOT_REOPENED",
          message: "Short all-in does not reopen raising for players who already acted"
        };
      }
      const amount = intent.amount;
      if (amount === undefined || !Number.isInteger(amount) || amount <= 0) {
        return {
          valid: false,
          code: "INVALID_RAISE_AMOUNT",
          message: "Raise amount must be a positive whole number"
        };
      }
      if (amount > maxTotalBet) {
        return {
          valid: false,
          code: "INSUFFICIENT_CHIPS",
          message: `Maximum raise is ${maxTotalBet} chips`
        };
      }
      if (amount < minRaiseTarget && amount !== maxTotalBet) {
        return {
          valid: false,
          code: "RAISE_TOO_SMALL",
          message: `Minimum raise is to ${minRaiseTarget} chips`
        };
      }
      return { valid: true };
    }
    case "all_in": {
      if (seat.chips <= 0) {
        return {
          valid: false,
          code: "NO_CHIPS",
          message: "No chips remaining"
        };
      }
      if (alreadyActedOnFullBet && maxTotalBet > poker.currentBetToMatch) {
        return {
          valid: false,
          code: "RAISE_NOT_REOPENED",
          message: "Short all-in does not reopen raising; call or fold"
        };
      }
      return { valid: true };
    }
  }
}

export function applyPokerIntent(
  state: MatchState,
  intent: PlayerIntent,
  options: { now?: string } = {}
): ApplyIntentResult {
  const validation = validatePokerIntent(state, intent);
  if (!validation.valid) {
    return { ok: false, code: validation.code, message: validation.message };
  }

  const next = structuredClone(state);
  const events: EngineEvent[] = [];
  const nowIso = options.now ?? new Date().toISOString();
  const rules = getRules(next);
  const casino = next.casino!;
  const poker = casino.poker!;
  const seat = getSeat(next, intent.playerId);

  next.turnNumber += 1;

  if (intent.type === "end_session") {
    if (next.phase === "buy_in" || next.phase === "hand_settlement") {
      syncPokerScores(next);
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

  if (intent.type === "buy_in") {
    seat.chips = intent.amount;
    seat.startingChips = intent.amount;
    seat.totalBoughtIn = intent.amount;
    seat.hasConfirmedBuyIn = true;
    seat.lastAction = `Buy-In ${intent.amount}`;
    events.push({
      type: "player_bought_in",
      playerId: intent.playerId,
      amount: intent.amount
    });
    syncPokerScores(next);

    const allBoughtIn = casino.seats.every((s) => s.hasConfirmedBuyIn);
    if (allBoughtIn) {
      const started = startPokerHand(next, events, nowIso, {
        rotateDealer: false
      });
      if (started.finished) {
        const matchResult = buildMatchResult(next);
        events.push({ type: "match_ended", matchResult });
        return { ok: true, state: next, events, matchResult };
      }
    }
    return { ok: true, state: next, events };
  }

  if (intent.type === "rebuy") {
    const bounds = computePokerBuyInBounds(next, intent.playerId);
    const isTopUp = seat.chips > 0;
    const amount = isTopUp
      ? (intent.amount ?? bounds.max - seat.chips)
      : (intent.amount ??
        Math.min(bounds.max, Math.max(bounds.min, rules.startingChips)));

    seat.chips += amount;
    seat.totalBoughtIn += amount;
    seat.rebuysUsed += 1;
    seat.isEliminated = false;
    seat.eliminatedAtHand = null;
    seat.hasConfirmedNextHand = false;
    seat.lastAction = isTopUp ? `Top-Up +${amount}` : `Rebuy ${amount}`;
    syncPokerScores(next);

    events.push({
      type: "player_rebought",
      playerId: intent.playerId,
      amount,
      isTopUp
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
    syncPokerScores(next);

    events.push({
      type: "player_cashed_out",
      playerId: intent.playerId,
      chips: seat.chips,
      netProfit: seat.chips - seat.totalBoughtIn
    });

    const { activeCount, rebuyEligibleCount } = countActiveAndRebuyEligible(next);
    if (activeCount + rebuyEligibleCount <= 1) {
      next.phase = "finished";
      next.finishedAt = nowIso;
      const matchResult = buildMatchResult(next);
      events.push({ type: "match_ended", matchResult });
      return { ok: true, state: next, events, matchResult };
    }

    const allConfirmed = casino.seats.every(
      (s) => s.isEliminated || s.hasConfirmedNextHand
    );
    if (allConfirmed && activeCount >= 2) {
      next.roundNumber += 1;
      next.roundTurnNumber = 0;
      const started = startPokerHand(next, events, nowIso, {
        rotateDealer: true
      });
      if (started.finished) {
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
      const { activeCount } = countActiveAndRebuyEligible(next);
      if (activeCount <= 1) {
        syncPokerScores(next);
        next.phase = "finished";
        next.finishedAt = nowIso;
        const matchResult = buildMatchResult(next);
        events.push({ type: "match_ended", matchResult });
        return { ok: true, state: next, events, matchResult };
      }
      next.roundNumber += 1;
      next.roundTurnNumber = 0;
      const started = startPokerHand(next, events, nowIso, {
        rotateDealer: true
      });
      if (started.finished) {
        const matchResult = buildMatchResult(next);
        events.push({ type: "match_ended", matchResult });
        return { ok: true, state: next, events, matchResult };
      }
    }
    return { ok: true, state: next, events };
  }

  const pkIntent = intent as Extract<PlayerIntent, { type: "poker_action" }>;
  next.roundTurnNumber += 1;
  const oldBetToMatch = poker.currentBetToMatch;
  const toCall = Math.max(0, oldBetToMatch - seat.currentBet);
  const activeBigBlind = poker.currentBigBlind || rules.bigBlind;
  const requiredMinRaise = Math.max(activeBigBlind, poker.minRaiseDelta);
  let committedAmount = 0;

  if (pkIntent.action === "fold") {
    poker.foldedPlayerIds.push(pkIntent.playerId);
    seat.lastAction = "Fold";
    if (!poker.actedPlayerIdsThisStreet.includes(pkIntent.playerId)) {
      poker.actedPlayerIdsThisStreet.push(pkIntent.playerId);
    }
  } else if (pkIntent.action === "check") {
    seat.lastAction = "Check";
    if (!poker.actedPlayerIdsThisStreet.includes(pkIntent.playerId)) {
      poker.actedPlayerIdsThisStreet.push(pkIntent.playerId);
    }
  } else if (pkIntent.action === "call") {
    const pay = Math.min(seat.chips, toCall);
    seat.chips -= pay;
    seat.currentBet += pay;
    seat.totalHandContribution += pay;
    committedAmount = pay;
    if (seat.chips === 0) {
      poker.allInPlayerIds.push(pkIntent.playerId);
      seat.lastAction = "All-In";
    } else {
      seat.lastAction = `Call ${pay}`;
    }
    if (!poker.actedPlayerIdsThisStreet.includes(pkIntent.playerId)) {
      poker.actedPlayerIdsThisStreet.push(pkIntent.playerId);
    }
  } else {
    // bet / raise / all_in
    const targetBet =
      pkIntent.action === "all_in"
        ? seat.currentBet + seat.chips
        : pkIntent.amount!;
    const pay = targetBet - seat.currentBet;
    seat.chips -= pay;
    seat.currentBet = targetBet;
    seat.totalHandContribution += pay;
    committedAmount = pay;

    if (seat.chips === 0 && !poker.allInPlayerIds.includes(pkIntent.playerId)) {
      poker.allInPlayerIds.push(pkIntent.playerId);
    }

    if (targetBet > oldBetToMatch) {
      const cumulativeDelta = targetBet - poker.lastFullBetToMatch;
      poker.currentBetToMatch = targetBet;
      const isFullRaise = cumulativeDelta >= requiredMinRaise;
      if (isFullRaise) {
        poker.minRaiseDelta = cumulativeDelta;
        poker.lastFullBetToMatch = targetBet;
        poker.lastAggressorPlayerId = pkIntent.playerId;
        poker.actedPlayerIdsThisStreet = [pkIntent.playerId];
      } else {
        // Short all-in: does NOT reopen raising for players who already faced a full bet
        if (!poker.actedPlayerIdsThisStreet.includes(pkIntent.playerId)) {
          poker.actedPlayerIdsThisStreet.push(pkIntent.playerId);
        }
      }
      seat.lastAction =
        seat.chips === 0
          ? `All-In ${targetBet}`
          : pkIntent.action === "bet"
            ? `Bet ${targetBet}`
            : `Raise ${targetBet}`;
    } else {
      // Short all-in call
      seat.lastAction = `All-In ${targetBet}`;
      if (!poker.actedPlayerIdsThisStreet.includes(pkIntent.playerId)) {
        poker.actedPlayerIdsThisStreet.push(pkIntent.playerId);
      }
    }
  }

  refreshPots(next);

  events.push({
    type: "poker_action_taken",
    playerId: pkIntent.playerId,
    action: pkIntent.action,
    amount: committedAmount
  });

  // Early fold win check
  const contenders = getContenders(next);
  if (contenders.length === 1) {
    const res = finalizePokerHand(next, events, nowIso, {
      earlyFoldWin: true
    });
    if (res.finished) {
      const matchResult = buildMatchResult(next);
      events.push({ type: "match_ended", matchResult });
      return { ok: true, state: next, events, matchResult };
    }
    return { ok: true, state: next, events };
  }

  // Check if street betting is complete
  const actionable = getActionablePlayers(next);
  const allActedAndMatched = actionable.every(
    (p) =>
      poker.actedPlayerIdsThisStreet.includes(p.playerId) &&
      getSeat(next, p.playerId).currentBet === poker.currentBetToMatch
  );

  if (allActedAndMatched) {
    // Advance street or showdown
    for (const seatState of casino.seats) {
      seatState.currentBet = 0;
      if (
        !seatState.isEliminated &&
        !poker.foldedPlayerIds.includes(seatState.playerId) &&
        !poker.allInPlayerIds.includes(seatState.playerId)
      ) {
        seatState.lastAction = null;
      }
    }
    poker.currentBetToMatch = 0;
    poker.minRaiseDelta = activeBigBlind;
    poker.lastFullBetToMatch = 0;
    poker.actedPlayerIdsThisStreet = [];

    if (poker.streetIndex >= rules.streets.length - 1) {
      const res = finalizePokerHand(next, events, nowIso, {
        earlyFoldWin: false
      });
      if (res.finished) {
        const matchResult = buildMatchResult(next);
        events.push({ type: "match_ended", matchResult });
        return { ok: true, state: next, events, matchResult };
      }
      return { ok: true, state: next, events };
    }

    if (actionable.length <= 1) {
      const res = runOutToShowdown(next, events, nowIso);
      if (res.finished) {
        const matchResult = buildMatchResult(next);
        events.push({ type: "match_ended", matchResult });
        return { ok: true, state: next, events, matchResult };
      }
      return { ok: true, state: next, events };
    }

    dealStreetCards(next, poker.streetIndex + 1, events);
    const nextLead = findNextSeatIndex(
      next.players,
      poker.dealerButtonIndex,
      (p) => {
        const s = getSeat(next, p.playerId);
        return (
          !s.isEliminated &&
          p.hand.length > 0 &&
          !poker.foldedPlayerIds.includes(p.playerId) &&
          !poker.allInPlayerIds.includes(p.playerId)
        );
      }
    );
    next.currentTurnIndex = nextLead;
    return { ok: true, state: next, events };
  }

  // Next actionable player clockwise
  const nextTurnIdx = findNextSeatIndex(
    next.players,
    next.currentTurnIndex,
    (p) => {
      const s = getSeat(next, p.playerId);
      return (
        !s.isEliminated &&
        p.hand.length > 0 &&
        !poker.foldedPlayerIds.includes(p.playerId) &&
        !poker.allInPlayerIds.includes(p.playerId)
      );
    }
  );
  next.currentTurnIndex = nextTurnIdx;
  return { ok: true, state: next, events };
}
