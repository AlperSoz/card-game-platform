import {
  applyBlackjackIntent,
  createBlackjackMatchState,
  validateBlackjackIntent
} from "./blackjack-engine.js";
import { canBeatCombo, evaluateCombo, orderComboCards } from "./combos.js";
import { buildDeckInstances } from "./deck.js";
import {
  cardHasEffect,
  extractEffects,
  topCardsFormFourOfRank
} from "./effects.js";
import { buildMatchResult } from "./match-result.js";
import {
  applyPokerIntent,
  createPokerMatchState,
  validatePokerIntent
} from "./poker-engine.js";
import { nextRandom, normalizeSeed, shuffleCards, type RngState } from "./rng.js";
import {
  GameDefinitionSchema,
  type CardTemplate,
  type GameDefinition,
  type HouseRuleValue
} from "./schema.js";
import type {
  ActiveTrick,
  ApplyIntentResult,
  CardInstance,
  EngineEvent,
  EvaluatedCombo,
  ExchangeExemptionNotice,
  MatchState,
  MoveValidationResult,
  PendingExchange,
  PlayerInput,
  PlayerIntent,
  PlayerState,
  RoundSummaryEntry,
  RoundSummaryTeamEntry,
  TeamState
} from "./types.js";

function resolveTeamDisplayName(teamId: string): string {
  switch (teamId) {
    case "team_a":
      return "Team Gold";
    case "team_b":
      return "Team Sapphire";
    case "team_c":
      return "Team Emerald";
    default:
      return teamId
        .replace(/_/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
}

function getCanonicalTeamOrder(teamIds: Iterable<string>): string[] {
  const rank = (id: string) => {
    if (id === "team_a") return 0;
    if (id === "team_b") return 1;
    if (id === "team_c") return 2;
    return 10;
  };
  return Array.from(new Set(teamIds)).sort((a, b) => {
    const diff = rank(a) - rank(b);
    return diff !== 0 ? diff : a.localeCompare(b);
  });
}

function hasActiveTeams(state: MatchState): boolean {
  return (state.teams?.length ?? 0) >= 2;
}

function findTrickClearNextLeaderIndex(
  state: MatchState,
  lastPlayedIdx: number,
  fallbackFromIdx: number
): number {
  if (lastPlayedIdx >= 0) {
    const lastPlayer = state.players[lastPlayedIdx];
    if (lastPlayer && lastPlayer.finishedPlacement === null) {
      return lastPlayedIdx;
    }

    if (
      lastPlayer &&
      lastPlayer.teamId &&
      hasActiveTeams(state) &&
      state.definition.teamRules.trickControlWhenPartnerFinished
    ) {
      const hasActiveTeammate = state.players.some(
        (p) =>
          p.finishedPlacement === null &&
          p.playerId !== lastPlayer.playerId &&
          p.teamId === lastPlayer.teamId
      );
      if (hasActiveTeammate) {
        return findNextPlayerIndex(
          state.players,
          lastPlayedIdx,
          state.direction,
          (p) =>
            p.finishedPlacement === null && p.teamId === lastPlayer.teamId
        );
      }
    }
  }

  const fromIdx = lastPlayedIdx >= 0 ? lastPlayedIdx : fallbackFromIdx;
  return findNextPlayerIndex(
    state.players,
    fromIdx,
    state.direction,
    (p) => p.finishedPlacement === null
  );
}

function createEmptyTrick(): ActiveTrick {
  return {
    combo: null,
    lastPlayedBy: null,
    passedPlayerIds: [],
    plays: []
  };
}

function findNextPlayerIndex(
  players: readonly PlayerState[],
  fromIndex: number,
  direction: 1 | -1,
  predicate: (player: PlayerState) => boolean,
  steps = 1
): number {
  const total = players.length;
  if (total === 0) return 0;

  let current = fromIndex;
  let remainingSteps = steps;
  let guard = 0;
  const maxIterations = total * (steps + 2);

  while (remainingSteps > 0 && guard < maxIterations) {
    current = (current + direction + total) % total;
    guard++;
    const candidate = players[current];
    if (candidate && predicate(candidate)) {
      remainingSteps--;
    }
  }

  return current;
}

function findCardHolderIndex(
  players: readonly PlayerState[],
  cardTemplateId: string,
  rngState?: RngState
): { index: number | null; rngState?: RngState } {
  const holders: number[] = [];
  for (let i = 0; i < players.length; i++) {
    if (players[i]!.hand.some((card) => card.templateId === cardTemplateId)) {
      holders.push(i);
    }
  }
  if (holders.length === 0) return { index: null };
  if (holders.length === 1 || rngState === undefined) {
    return { index: holders[0]! };
  }
  const step = nextRandom(rngState);
  return {
    index: holders[Math.floor(step.value * holders.length)]!,
    rngState: step.nextState
  };
}

function prepareShuffledDeck(
  definition: GameDefinition,
  rngState: RngState
): { deck: CardInstance[]; rngState: RngState } {
  const rawDeck = buildDeckInstances(definition);
  const shuffled = shuffleCards(rawDeck, rngState);
  return { deck: shuffled.items, rngState: shuffled.nextState };
}

function dealFromDeck(
  definition: GameDefinition,
  players: PlayerState[],
  deck: readonly CardInstance[],
  roundNumber = 1
): {
  drawPile: CardInstance[];
  playPile: CardInstance[];
  activeSuit: string | null;
  activeColor: string | null;
} {
  for (const player of players) {
    player.hand = [];
    player.hasPassed = false;
    player.finishedPlacement = null;
  }

  let drawPile: CardInstance[] = [];
  if (definition.deal.mode === "deal_all_evenly") {
    const startOffset = players.length > 0 ? (roundNumber - 1) % players.length : 0;
    for (let i = 0; i < deck.length; i++) {
      const seat = (startOffset + i) % players.length;
      players[seat]!.hand.push(deck[i]!);
    }
  } else {
    const cardsPerPlayer = definition.deal.cardsPerPlayer ?? 1;
    const needed = cardsPerPlayer * players.length;
    if (deck.length < needed) {
      throw new Error(
        `Deck has ${deck.length} cards, cannot deal ${cardsPerPlayer} cards to ${players.length} players`
      );
    }
    let cursor = 0;
    for (let c = 0; c < cardsPerPlayer; c++) {
      for (let p = 0; p < players.length; p++) {
        players[p]!.hand.push(deck[cursor]!);
        cursor++;
      }
    }
    drawPile = deck.slice(cursor);
  }

  const playPile: CardInstance[] = [];
  let activeSuit: string | null = null;
  let activeColor: string | null = null;

  if (definition.deal.flipInitialPlayCard && drawPile.length > 0) {
    let flipIndex = drawPile.findIndex((card) => !cardHasEffect(card, "wild"));
    if (flipIndex === -1) {
      flipIndex = 0;
    }
    const [flipped] = drawPile.splice(flipIndex, 1);
    if (flipped) {
      playPile.push(flipped);
      activeSuit = flipped.suit;
      activeColor = flipped.color;
    }
  }

  return {
    drawPile,
    playPile,
    activeSuit,
    activeColor
  };
}

function determineDeckCutterPlayerId(
  definition: GameDefinition,
  players: readonly PlayerState[],
  roundNumber: number,
  previousRoundFinishedOrder: readonly string[]
): string {
  if (players.length === 0) return "";
  const rule = definition.deal.deckCut?.cutter ?? "previous_loser_or_rotate";
  if (rule === "seat_zero" || roundNumber <= 1) {
    return players[0]!.playerId;
  }
  if (rule === "previous_loser_or_rotate") {
    const loserId =
      previousRoundFinishedOrder[previousRoundFinishedOrder.length - 1];
    if (loserId && players.some((p) => p.playerId === loserId)) {
      return loserId;
    }
  }
  return players[(roundNumber - 1) % players.length]!.playerId;
}

export function getEligibleHighReturnCards(
  hand: readonly CardInstance[],
  count: number,
  maxRankValue?: number | null | undefined
): CardInstance[] {
  if (maxRankValue === null || maxRankValue === undefined) {
    return [...hand];
  }
  const underCap = hand.filter((c) => c.rankValue <= maxRankValue);
  if (underCap.length >= count) {
    return underCap;
  }
  const needed = count - underCap.length;
  const aboveCapSorted = hand
    .filter((c) => c.rankValue > maxRankValue)
    .sort((a, b) => a.rankValue - b.rankValue);
  if (aboveCapSorted.length === 0) {
    return underCap;
  }
  const cutoffIdx = Math.min(aboveCapSorted.length - 1, Math.max(0, needed - 1));
  const cutoffRank = aboveCapSorted[cutoffIdx]!.rankValue;
  return [
    ...underCap,
    ...aboveCapSorted.filter((c) => c.rankValue <= cutoffRank)
  ];
}

function determineLeaderIndex(
  definition: GameDefinition,
  players: readonly PlayerState[],
  roundNumber: number,
  previousRoundFinishedOrder: readonly string[],
  rngState: RngState
): { leaderIndex: number; rngState: RngState } {
  if (roundNumber === 1) {
    const rule = definition.turnOrder.firstRoundLeader;
    if (rule.mode === "card_holder") {
      const holder = findCardHolderIndex(players, rule.cardTemplateId, rngState);
      return { leaderIndex: holder.index ?? 0, rngState: holder.rngState ?? rngState };
    }
    if (rule.mode === "random") {
      const step = nextRandom(rngState);
      return {
        leaderIndex: Math.floor(step.value * players.length),
        rngState: step.nextState
      };
    }
    return { leaderIndex: 0, rngState };
  }

  switch (definition.turnOrder.subsequentRoundLeader) {
    case "previous_loser": {
      const loserId =
        previousRoundFinishedOrder[previousRoundFinishedOrder.length - 1];
      const idx = players.findIndex((p) => p.playerId === loserId);
      return { leaderIndex: idx >= 0 ? idx : 0, rngState };
    }
    case "previous_winner": {
      const winnerId = previousRoundFinishedOrder[0];
      const idx = players.findIndex((p) => p.playerId === winnerId);
      return { leaderIndex: idx >= 0 ? idx : 0, rngState };
    }
    case "card_holder": {
      if (definition.turnOrder.firstRoundLeader.mode === "card_holder") {
        const holder = findCardHolderIndex(
          players,
          definition.turnOrder.firstRoundLeader.cardTemplateId,
          rngState
        );
        if (holder.index !== null) {
          return { leaderIndex: holder.index, rngState: holder.rngState ?? rngState };
        }
      }
      return { leaderIndex: 0, rngState };
    }
    case "seat_zero":
      return { leaderIndex: 0, rngState };
    case "rotate_button":
      return {
        leaderIndex: players.length > 0 ? (roundNumber - 1) % players.length : 0,
        rngState
      };
  }
}

function buildPendingExchanges(
  definition: GameDefinition,
  players: readonly PlayerState[],
  roundNumber: number,
  previousRoundFinishedOrder: readonly string[],
  teams?: readonly TeamState[]
): {
  exchanges: PendingExchange[];
  exemptions: ExchangeExemptionNotice[];
  exemptLeaderOverrideId: string | null;
} {
  if (
    roundNumber <= 1 ||
    !definition.roundRules.betweenRoundsExchange.enabled ||
    previousRoundFinishedOrder.length < 2
  ) {
    return { exchanges: [], exemptions: [], exemptLeaderOverrideId: null };
  }

  const exemptionRule = definition.roundRules.betweenRoundsExchange.exemption;
  const checkExemption = (
    highPlayer: PlayerState,
    lowPlayer: PlayerState
  ): ExchangeExemptionNotice | null => {
    if (!exemptionRule?.enabled) return null;
    const hasAllRequired = exemptionRule.requiredTemplateIds.every((tplId) =>
      lowPlayer.hand.some((c) => c.templateId === tplId)
    );
    if (!hasAllRequired) return null;
    return {
      roundNumber,
      lowPlayerId: lowPlayer.playerId,
      highPlayerId: highPlayer.playerId,
      label: exemptionRule.label,
      requiredTemplateIds: [...exemptionRule.requiredTemplateIds]
    };
  };

  const exemptions: ExchangeExemptionNotice[] = [];
  let exemptLeaderOverrideId: string | null = null;

  const isTeamMatch = (teams?.length ?? 0) >= 2;
  if (isTeamMatch && teams) {
    const exchangeMode = definition.teamRules.teammateExchangeMode;
    if (exchangeMode === "none") {
      return { exchanges: [], exemptions: [], exemptLeaderOverrideId: null };
    }
    if (exchangeMode === "losing_team_to_winning_team") {
      const rankedTeams = [...teams].sort((a, b) => {
        const aLast = a.roundPlacements[a.roundPlacements.length - 1] ?? 999;
        const bLast = b.roundPlacements[b.roundPlacements.length - 1] ?? 999;
        return aLast - bLast;
      });
      const winningTeam = rankedTeams[0];
      const losingTeam = rankedTeams[rankedTeams.length - 1];
      if (!winningTeam || !losingTeam || winningTeam.teamId === losingTeam.teamId) {
        return { exchanges: [], exemptions: [], exemptLeaderOverrideId: null };
      }

      const orderIndex = new Map(
        previousRoundFinishedOrder.map((id, idx) => [id, idx])
      );
      const winners = [...winningTeam.playerIds].sort(
        (a, b) => (orderIndex.get(a) ?? 999) - (orderIndex.get(b) ?? 999)
      );
      const losers = [...losingTeam.playerIds].sort(
        (a, b) => (orderIndex.get(b) ?? -1) - (orderIndex.get(a) ?? -1)
      );

      const exchanges: PendingExchange[] = [];
      const tiers = definition.roundRules.betweenRoundsExchange.tiers;
      for (let i = 0; i < tiers.length; i++) {
        const tier = tiers[i]!;
        if (players.length < tier.minPlayers) continue;
        const highPlayerId = winners[i];
        const lowPlayerId = losers[i];
        if (!highPlayerId || !lowPlayerId || highPlayerId === lowPlayerId) {
          continue;
        }
        const highPlayer = players.find((p) => p.playerId === highPlayerId);
        const lowPlayer = players.find((p) => p.playerId === lowPlayerId);
        if (!highPlayer || !lowPlayer) continue;
        if (
          highPlayer.hand.length < tier.count ||
          lowPlayer.hand.length < tier.count
        ) {
          continue;
        }
        const exemptionNotice = checkExemption(highPlayer, lowPlayer);
        if (exemptionNotice) {
          exemptions.push(exemptionNotice);
          if (
            i === 0 &&
            exemptionRule?.leaderOnExempt === "high_player"
          ) {
            exemptLeaderOverrideId = highPlayer.playerId;
          }
          continue;
        }
        exchanges.push({
          id: `ex-r${roundNumber}-${i}`,
          highPlayerId,
          lowPlayerId,
          count: tier.count,
          highGivesMaxRankValue: tier.highGivesMaxRankValue ?? null,
          step: "low_gives_highest",
          transferredToHigh: [],
          returnedToLow: []
        });
      }
      return { exchanges, exemptions, exemptLeaderOverrideId };
    }
    // "placement_order" and "individual" both fall through to exact placement pairing
  }

  const exchanges: PendingExchange[] = [];
  const tiers = definition.roundRules.betweenRoundsExchange.tiers;

  for (let i = 0; i < tiers.length; i++) {
    const tier = tiers[i]!;
    if (players.length < tier.minPlayers) {
      continue;
    }
    const highIdx = tier.highPlacementIndex;
    const lowIdx = previousRoundFinishedOrder.length + tier.lowPlacementIndex;
    if (
      highIdx < 0 ||
      lowIdx < 0 ||
      highIdx >= lowIdx ||
      lowIdx >= previousRoundFinishedOrder.length
    ) {
      continue;
    }

    const highPlayerId = previousRoundFinishedOrder[highIdx];
    const lowPlayerId = previousRoundFinishedOrder[lowIdx];
    if (!highPlayerId || !lowPlayerId) continue;

    const highPlayer = players.find((p) => p.playerId === highPlayerId);
    const lowPlayer = players.find((p) => p.playerId === lowPlayerId);
    if (!highPlayer || !lowPlayer) continue;
    if (
      highPlayer.hand.length < tier.count ||
      lowPlayer.hand.length < tier.count
    ) {
      continue;
    }

    const exemptionNotice = checkExemption(highPlayer, lowPlayer);
    if (exemptionNotice) {
      exemptions.push(exemptionNotice);
      if (i === 0 && exemptionRule?.leaderOnExempt === "high_player") {
        exemptLeaderOverrideId = highPlayer.playerId;
      }
      continue;
    }

    exchanges.push({
      id: `ex-r${roundNumber}-${i}`,
      highPlayerId,
      lowPlayerId,
      count: tier.count,
      highGivesMaxRankValue: tier.highGivesMaxRankValue ?? null,
      step: "low_gives_highest",
      transferredToHigh: [],
      returnedToLow: []
    });
  }

  return { exchanges, exemptions, exemptLeaderOverrideId };
}

function enterArrangeOrPlaying(state: MatchState, events: EngineEvent[]): void {
  const def = state.definition;
  if (def.roundRules.handArrange?.enabled) {
    state.phase = "hand_arrange";
    state.handArrange = {
      readyPlayerIds: [],
      durationSeconds: def.roundRules.handArrange.durationSeconds
    };
    events.push({
      type: "hand_arrange_started",
      roundNumber: state.roundNumber,
      durationSeconds: def.roundRules.handArrange.durationSeconds
    });
    return;
  }
  enterPlayingPhase(state, events);
}

function enterPlayingPhase(state: MatchState, events: EngineEvent[]): void {
  state.handArrange = null;
  state.phase = "playing";
  const overrideLeaderId = state.exemptLeaderOverrideId;
  state.exemptLeaderOverrideId = null;

  if (overrideLeaderId) {
    const idx = state.players.findIndex((p) => p.playerId === overrideLeaderId);
    if (idx >= 0) {
      state.currentTurnIndex = idx;
      events.push({
        type: "round_started",
        roundNumber: state.roundNumber,
        leaderPlayerId: overrideLeaderId
      });
      return;
    }
  }

  const leader = determineLeaderIndex(
    state.definition,
    state.players,
    state.roundNumber,
    state.previousRoundFinishedOrder,
    state.rngState
  );
  state.currentTurnIndex = leader.leaderIndex;
  state.rngState = leader.rngState;
  events.push({
    type: "round_started",
    roundNumber: state.roundNumber,
    leaderPlayerId: state.players[state.currentTurnIndex]!.playerId
  });
}

function afterDealTransition(state: MatchState, events: EngineEvent[]): void {
  const built = buildPendingExchanges(
    state.definition,
    state.players,
    state.roundNumber,
    state.previousRoundFinishedOrder,
    state.teams
  );
  state.exchangeExemptions = built.exemptions;
  state.exemptLeaderOverrideId = built.exemptLeaderOverrideId;
  state.lastExchangeReveals = [];

  for (const notice of built.exemptions) {
    events.push({
      type: "exchange_exempted",
      roundNumber: notice.roundNumber,
      lowPlayerId: notice.lowPlayerId,
      highPlayerId: notice.highPlayerId,
      label: notice.label,
      requiredTemplateIds: [...notice.requiredTemplateIds],
      leaderPlayerId: built.exemptLeaderOverrideId
    });
  }

  if (built.exchanges.length > 0) {
    state.pendingExchanges = built.exchanges;
    state.phase = "card_exchange";
    events.push({
      type: "exchange_started",
      roundNumber: state.roundNumber,
      exchanges: built.exchanges.map((ex) => ({
        exchangeId: ex.id,
        highPlayerId: ex.highPlayerId,
        lowPlayerId: ex.lowPlayerId,
        count: ex.count
      }))
    });
    return;
  }

  state.pendingExchanges = [];
  enterArrangeOrPlaying(state, events);
}

function beginRoundSetup(state: MatchState, events: EngineEvent[]): void {
  const prepared = prepareShuffledDeck(state.definition, state.rngState);
  state.rngState = prepared.rngState;
  state.pendingExchanges = [];
  state.handArrange = null;
  state.roundSummary = null;
  state.lastExchangeReveals = [];
  state.exchangeExemptions = [];
  state.exemptLeaderOverrideId = null;

  if (state.definition.deal.deckCut?.enabled && prepared.deck.length >= 2) {
    for (const player of state.players) {
      player.hand = [];
      player.hasPassed = false;
      player.finishedPlacement = null;
    }
    state.drawPile = [];
    state.playPile = [];
    state.activeSuit = null;
    state.activeColor = null;

    const cutterPlayerId = determineDeckCutterPlayerId(
      state.definition,
      state.players,
      state.roundNumber,
      state.previousRoundFinishedOrder
    );
    state.pendingCutDeck = prepared.deck;
    state.deckCut = {
      cutterPlayerId,
      deckSize: prepared.deck.length,
      completedCutIndex: null
    };
    state.phase = "deck_cut";
    events.push({
      type: "deck_cut_started",
      roundNumber: state.roundNumber,
      cutterPlayerId,
      deckSize: prepared.deck.length
    });
    return;
  }

  state.pendingCutDeck = undefined;
  state.deckCut = null;
  const dealt = dealFromDeck(
    state.definition,
    state.players,
    prepared.deck,
    state.roundNumber
  );
  state.drawPile = dealt.drawPile;
  state.playPile = dealt.playPile;
  state.activeSuit = dealt.activeSuit;
  state.activeColor = dealt.activeColor;
  afterDealTransition(state, events);
}

function advanceToNextRound(state: MatchState, events: EngineEvent[]): void {
  state.previousRoundFinishedOrder = [...state.roundFinishedOrder];
  state.roundFinishedOrder = [];
  state.roundNumber += 1;
  state.roundTurnNumber = 0;
  state.direction = state.definition.turnOrder.initialDirection;
  state.activeTrick = createEmptyTrick();
  state.discardPile = [];
  state.pendingDrawPenalty = 0;
  state.hasDrawnThisTurn = false;
  state.roundSummary = null;
  beginRoundSetup(state, events);
}

export interface CreateMatchOptions {
  matchId: string;
  seed?: number | string | undefined;
  startedAt?: string;
  houseRulesApplied?: Record<string, HouseRuleValue>;
  teamAssignments?: Record<string, string> | undefined;
}

export function createMatch(
  rawDefinition: GameDefinition,
  playersInput: readonly PlayerInput[],
  options: CreateMatchOptions
): { state: MatchState; events: EngineEvent[] } {
  const definition = GameDefinitionSchema.parse(rawDefinition);

  if (
    playersInput.length < definition.meta.minPlayers ||
    playersInput.length > definition.meta.maxPlayers
  ) {
    throw new Error(
      `Player count ${playersInput.length} is outside allowed range [${definition.meta.minPlayers}, ${definition.meta.maxPlayers}]`
    );
  }

  const hasTeamAssignments =
    (options.teamAssignments !== undefined &&
      Object.keys(options.teamAssignments).length > 0) ||
    playersInput.some((p) => p.teamId !== undefined && p.teamId !== null);

  if (hasTeamAssignments && !definition.teamRules.supported) {
    throw new Error(
      `Team play is not supported for '${definition.meta.name}'`
    );
  }

  if (definition.playRules.mode === "blackjack_table") {
    return createBlackjackMatchState(definition, playersInput, options);
  }

  if (definition.playRules.mode === "betting_showdown") {
    return createPokerMatchState(definition, playersInput, options);
  }

  const seenInputIds = new Set<string>();
  for (const input of playersInput) {
    if (seenInputIds.has(input.playerId)) {
      throw new Error(`Duplicate playerId '${input.playerId}'`);
    }
    seenInputIds.add(input.playerId);
  }

  let orderedInputs: Array<{
    playerId: string;
    displayName: string;
    teamId: string | null;
  }>;
  const teams: TeamState[] = [];

  if (hasTeamAssignments) {
    if (!definition.teamRules.supported) {
      throw new Error(
        `Team play is not supported by '${definition.meta.name}'`
      );
    }

    const grouped = new Map<
      string,
      Array<{ playerId: string; displayName: string; teamId: string }>
    >();

    for (const input of playersInput) {
      const assigned =
        options.teamAssignments?.[input.playerId] ?? input.teamId ?? null;
      if (!assigned) {
        throw new Error(
          `Player '${input.displayName}' is missing a team assignment`
        );
      }
      const bucket = grouped.get(assigned) ?? [];
      bucket.push({
        playerId: input.playerId,
        displayName: input.displayName,
        teamId: assigned
      });
      grouped.set(assigned, bucket);
    }

    const teamOrder = getCanonicalTeamOrder(grouped.keys());
    if (
      teamOrder.length < 2 ||
      !definition.teamRules.allowedTeamCounts.includes(teamOrder.length)
    ) {
      throw new Error(
        `Team count ${teamOrder.length} is not allowed (expected: ${definition.teamRules.allowedTeamCounts.join(", ")})`
      );
    }

    const expectedSize = grouped.get(teamOrder[0]!)?.length ?? 0;
    if (
      expectedSize < definition.teamRules.playersPerTeam.min ||
      expectedSize > definition.teamRules.playersPerTeam.max
    ) {
      throw new Error(
        `Each team must have ${definition.teamRules.playersPerTeam.min}-${definition.teamRules.playersPerTeam.max} players`
      );
    }

    for (const teamId of teamOrder) {
      const members = grouped.get(teamId) ?? [];
      if (members.length !== expectedSize) {
        throw new Error("Teams must have an equal number of players");
      }
    }

    orderedInputs = [];
    for (let slot = 0; slot < expectedSize; slot++) {
      for (const teamId of teamOrder) {
        const member = grouped.get(teamId)![slot]!;
        orderedInputs.push(member);
      }
    }

    for (const teamId of teamOrder) {
      teams.push({
        teamId,
        name: resolveTeamDisplayName(teamId),
        playerIds: grouped.get(teamId)!.map((m) => m.playerId),
        score: 0,
        roundPlacements: []
      });
    }
  } else {
    orderedInputs = playersInput.map((input) => ({
      playerId: input.playerId,
      displayName: input.displayName,
      teamId: null
    }));
  }

  const players: PlayerState[] = orderedInputs.map((input, seatIndex) => ({
    playerId: input.playerId,
    displayName: input.displayName,
    seatIndex,
    teamId: input.teamId,
    hand: [],
    hasPassed: false,
    finishedPlacement: null,
    score: 0,
    roundPlacements: []
  }));

  const initialRng = normalizeSeed(options.seed);
  const startedAt = options.startedAt ?? new Date().toISOString();
  const state: MatchState = {
    matchId: options.matchId,
    presetId: definition.meta.id,
    presetName: definition.meta.name,
    presetVersion: definition.meta.version,
    definition,
    houseRulesApplied: options.houseRulesApplied
      ? { ...options.houseRulesApplied }
      : {},
    startedAt,
    finishedAt: null,
    phase: "playing",
    roundNumber: 1,
    turnNumber: 0,
    roundTurnNumber: 0,
    players,
    teams,
    currentTurnIndex: 0,
    direction: definition.turnOrder.initialDirection,
    drawPile: [],
    playPile: [],
    discardPile: [],
    activeTrick: createEmptyTrick(),
    activeSuit: null,
    activeColor: null,
    pendingDrawPenalty: 0,
    hasDrawnThisTurn: false,
    roundFinishedOrder: [],
    previousRoundFinishedOrder: [],
    pendingExchanges: [],
    deckCut: null,
    handArrange: null,
    roundSummary: null,
    lastExchangeReveals: [],
    exchangeExemptions: [],
    exemptLeaderOverrideId: null,
    rngState: initialRng
  };

  const events: EngineEvent[] = [
    {
      type: "match_started",
      matchId: state.matchId,
      presetId: state.presetId,
      playerIds: players.map((p) => p.playerId)
    }
  ];

  beginRoundSetup(state, events);

  return { state, events };
}

function resolveOwnedCards(
  hand: readonly CardInstance[],
  cardIds: readonly string[]
): CardInstance[] | null {
  if (cardIds.length === 0) return null;
  const seen = new Set<string>();
  const resolved: CardInstance[] = [];
  for (const id of cardIds) {
    if (seen.has(id)) return null;
    seen.add(id);
    const card = hand.find((c) => c.instanceId === id);
    if (!card) return null;
    resolved.push(card);
  }
  return resolved;
}

function isTopRankSelection(
  hand: readonly CardInstance[],
  chosen: readonly CardInstance[]
): boolean {
  const handRanksDesc = hand
    .map((c) => c.rankValue)
    .sort((a, b) => b - a)
    .slice(0, chosen.length);
  const chosenRanksDesc = chosen
    .map((c) => c.rankValue)
    .sort((a, b) => b - a);

  if (handRanksDesc.length !== chosenRanksDesc.length) {
    return false;
  }
  for (let i = 0; i < handRanksDesc.length; i++) {
    if (handRanksDesc[i] !== chosenRanksDesc[i]) {
      return false;
    }
  }
  return true;
}

export function validateIntent(
  state: MatchState,
  intent: PlayerIntent
): MoveValidationResult {
  if (state.definition.playRules.mode === "blackjack_table") {
    return validateBlackjackIntent(state, intent);
  }

  if (state.definition.playRules.mode === "betting_showdown") {
    return validatePokerIntent(state, intent);
  }

  if (state.phase === "finished") {
    return {
      valid: false,
      code: "MATCH_FINISHED",
      message: "Match has already finished"
    };
  }

  if (state.phase === "deck_cut") {
    if (intent.type !== "cut_deck") {
      return {
        valid: false,
        code: "DECK_CUT_IN_PROGRESS",
        message: "Waiting for the deck to be cut before dealing"
      };
    }
    if (!state.deckCut || !state.pendingCutDeck) {
      return {
        valid: false,
        code: "NO_DECK_TO_CUT",
        message: "No deck cut is pending"
      };
    }
    if (intent.playerId !== state.deckCut.cutterPlayerId) {
      return {
        valid: false,
        code: "NOT_YOUR_TURN",
        message: "Another player is cutting the deck"
      };
    }
    if (
      !Number.isInteger(intent.cutIndex) ||
      intent.cutIndex < 1 ||
      intent.cutIndex >= state.pendingCutDeck.length
    ) {
      return {
        valid: false,
        code: "INVALID_CUT_INDEX",
        message: `Cut index must be between 1 and ${state.pendingCutDeck.length - 1}`
      };
    }
    return { valid: true };
  }

  if (state.phase === "hand_arrange") {
    if (intent.type !== "ready_hand") {
      return {
        valid: false,
        code: "HAND_ARRANGE_IN_PROGRESS",
        message: "Players are arranging their hands before Round play starts"
      };
    }
    if (!state.players.some((p) => p.playerId === intent.playerId)) {
      return {
        valid: false,
        code: "UNKNOWN_PLAYER",
        message: `Unknown player '${intent.playerId}'`
      };
    }
    return { valid: true };
  }

  if (state.phase === "round_summary") {
    if (intent.type !== "continue_round") {
      return {
        valid: false,
        code: "ROUND_SUMMARY_IN_PROGRESS",
        message: "Reviewing round summary before next round starts"
      };
    }
    if (!state.players.some((p) => p.playerId === intent.playerId)) {
      return {
        valid: false,
        code: "UNKNOWN_PLAYER",
        message: `Unknown player '${intent.playerId}'`
      };
    }
    return { valid: true };
  }

  if (state.phase === "card_exchange") {
    if (intent.type !== "exchange_cards") {
      return {
        valid: false,
        code: "EXCHANGE_IN_PROGRESS",
        message: "Only card exchange intents are allowed during card exchange"
      };
    }

    const player = state.players.find((p) => p.playerId === intent.playerId);
    if (!player) {
      return {
        valid: false,
        code: "UNKNOWN_PLAYER",
        message: `Unknown player '${intent.playerId}'`
      };
    }

    const exchange = state.pendingExchanges.find(
      (ex) =>
        (ex.step === "low_gives_highest" &&
          ex.lowPlayerId === intent.playerId) ||
        (ex.step === "high_returns_any" && ex.highPlayerId === intent.playerId)
    );

    if (!exchange) {
      return {
        valid: false,
        code: "NO_PENDING_EXCHANGE",
        message: "No pending card exchange awaits this player"
      };
    }

    if (intent.cardIds.length !== exchange.count) {
      return {
        valid: false,
        code: "INVALID_EXCHANGE_COUNT",
        message: `Expected ${exchange.count} card(s) for exchange, received ${intent.cardIds.length}`
      };
    }

    const cards = resolveOwnedCards(player.hand, intent.cardIds);
    if (!cards) {
      return {
        valid: false,
        code: "INVALID_CARD_SELECTION",
        message: "Selected cards must be unique and present in player's hand"
      };
    }

    if (
      exchange.step === "low_gives_highest" &&
      !isTopRankSelection(player.hand, cards)
    ) {
      return {
        valid: false,
        code: "MUST_GIVE_HIGHEST_CARD",
        message: "Low-ranked player must give their highest-ranked card(s)"
      };
    }

    if (
      exchange.step === "high_returns_any" &&
      exchange.highGivesMaxRankValue !== null &&
      exchange.highGivesMaxRankValue !== undefined
    ) {
      const eligible = getEligibleHighReturnCards(
        player.hand,
        exchange.count,
        exchange.highGivesMaxRankValue
      );
      const eligibleIds = new Set(eligible.map((c) => c.instanceId));
      if (!cards.every((c) => eligibleIds.has(c.instanceId))) {
        return {
          valid: false,
          code: "EXCHANGE_CARD_TOO_HIGH",
          message: `You must return a card ranked ${exchange.highGivesMaxRankValue} or lower`
        };
      }
    }

    return { valid: true };
  }

  // phase === "playing"
  if (intent.type === "exchange_cards") {
    return {
      valid: false,
      code: "NOT_IN_EXCHANGE_PHASE",
      message: "Card exchange is not active"
    };
  }

  const currentPlayer = state.players[state.currentTurnIndex];
  if (!currentPlayer || currentPlayer.playerId !== intent.playerId) {
    return {
      valid: false,
      code: "NOT_YOUR_TURN",
      message: "It is not this player's turn"
    };
  }

  if (currentPlayer.finishedPlacement !== null) {
    return {
      valid: false,
      code: "PLAYER_ALREADY_FINISHED",
      message: "Player has already finished this round"
    };
  }

  const playRules = state.definition.playRules;

  if (
    intent.type !== "play_cards" &&
    intent.type !== "pass" &&
    intent.type !== "draw_card"
  ) {
    return {
      valid: false,
      code: "INVALID_INTENT_FOR_PHASE",
      message: "This action is not available in the current game mode"
    };
  }

  if (intent.type === "play_cards") {
    const cards = resolveOwnedCards(currentPlayer.hand, intent.cardIds);
    if (!cards) {
      return {
        valid: false,
        code: "INVALID_CARD_SELECTION",
        message: "Selected cards must be unique and present in player's hand"
      };
    }

    const firstLeaderRule = state.definition.turnOrder.firstRoundLeader;
    if (
      state.roundNumber === 1 &&
      state.roundTurnNumber === 0 &&
      firstLeaderRule.mode === "card_holder" &&
      firstLeaderRule.mustIncludeCard
    ) {
      const holdsOpeningCard = currentPlayer.hand.some(
        (c) => c.templateId === firstLeaderRule.cardTemplateId
      );
      const playedOpeningCard = cards.some(
        (c) => c.templateId === firstLeaderRule.cardTemplateId
      );
      if (holdsOpeningCard && !playedOpeningCard) {
        const openingCard = currentPlayer.hand.find(
          (c) => c.templateId === firstLeaderRule.cardTemplateId
        );
        const displayLabel = openingCard
          ? formatShortCardLabel(openingCard)
          : firstLeaderRule.cardTemplateId;
        return {
          valid: false,
          code: "MUST_INCLUDE_OPENING_CARD",
          message: `Opening play must include ${displayLabel}`
        };
      }
    }

    if (playRules.mode === "climb_combo") {
      if (
        playRules.passing.lockoutUntilTrickClear &&
        currentPlayer.hasPassed
      ) {
        return {
          valid: false,
          code: "PLAYER_LOCKED_OUT",
          message: "Passed players cannot play until the trick clears"
        };
      }

      const candidate = evaluateCombo(cards, playRules);
      if (!candidate) {
        return {
          valid: false,
          code: "INVALID_COMBO",
          message: "Selected cards do not form a valid combination"
        };
      }

      if (
        state.activeTrick.combo !== null &&
        !canBeatCombo(candidate, state.activeTrick.combo, playRules)
      ) {
        return {
          valid: false,
          code: "COMBO_TOO_WEAK",
          message: "Combination does not beat the current play"
        };
      }

      return { valid: true };
    }

    // playRules.mode === "match_top"
    if (state.pendingDrawPenalty > 0) {
      const topCardForPenalty =
        state.playPile.length > 0
          ? state.playPile[state.playPile.length - 1]!
          : null;
      const topPenaltyCount =
        topCardForPenalty?.effects
          .filter((e) => e.type === "force_draw" && e.stackable)
          .reduce((max, e) => (e.type === "force_draw" ? Math.max(max, e.count) : max), 0) ?? 0;
      const allStackableDraw = cards.every((card) =>
        card.effects.some(
          (e) => e.type === "force_draw" && e.stackable && e.count >= topPenaltyCount
        )
      );
      if (!allStackableDraw) {
        return {
          valid: false,
          code: "MUST_DRAW_PENALTY",
          message:
            topPenaltyCount > 0
              ? `Must draw ${state.pendingDrawPenalty} penalty card(s) or play a stackable +${topPenaltyCount} or higher card`
              : `Must draw ${state.pendingDrawPenalty} penalty card(s) or play a stackable draw card`
        };
      }
    }

    if (cards.length > 1) {
      if (!playRules.allowMultiSameRank) {
        return {
          valid: false,
          code: "MULTI_CARD_NOT_ALLOWED",
          message: "Only a single card may be played per turn"
        };
      }
      const firstRank = cards[0]!.rank;
      if (!cards.every((c) => c.rank === firstRank)) {
        return {
          valid: false,
          code: "MULTI_CARDS_MUST_MATCH_RANK",
          message: "Multi-card plays must share the same rank"
        };
      }
    }

    const leadCard = cards[0]!;
    const topCard =
      state.playPile.length > 0
        ? state.playPile[state.playPile.length - 1]!
        : null;

    if (state.pendingDrawPenalty === 0 && topCard !== null) {
      const isWild = cardHasEffect(leadCard, "wild");
      if (!isWild) {
        const effectiveSuit = state.activeSuit ?? topCard.suit;
        const effectiveColor = state.activeColor ?? topCard.color;
        const matches = playRules.matchBy.some((criterion) => {
          if (criterion === "suit") {
            return effectiveSuit !== null && leadCard.suit === effectiveSuit;
          }
          if (criterion === "color") {
            return (
              effectiveColor !== null && leadCard.color === effectiveColor
            );
          }
          return leadCard.rank === topCard.rank;
        });

        if (!matches) {
          return {
            valid: false,
            code: "CARD_DOES_NOT_MATCH",
            message: "Played card does not match the top card's suit, color, or rank"
          };
        }
      }
    }

    const chooseEffect = cards
      .flatMap((c) => c.effects)
      .find((e) => e.type === "choose_suit");
    const needsWildDeclaration =
      cards.some((c) => cardHasEffect(c, "wild")) &&
      playRules.mustDeclareOnWild !== "none";
    const declareTarget =
      chooseEffect?.type === "choose_suit"
        ? chooseEffect.target
        : needsWildDeclaration
          ? playRules.mustDeclareOnWild
          : null;

    if (intent.declaredColor !== undefined) {
      if (declareTarget !== "color") {
        return {
          valid: false,
          code: "UNEXPECTED_COLOR_DECLARATION",
          message: "Color can only be declared on wild or color-choice cards"
        };
      }
      const allowedColors = new Set(
        state.definition.deck.cards
          .map((c) => c.color)
          .filter((c): c is string => typeof c === "string" && c.length > 0)
      );
      if (allowedColors.size > 0 && !allowedColors.has(intent.declaredColor)) {
        return {
          valid: false,
          code: "INVALID_DECLARED_COLOR",
          message: `'${intent.declaredColor}' is not a valid color in this deck`
        };
      }
    }

    if (intent.declaredSuit !== undefined) {
      if (declareTarget !== "suit") {
        return {
          valid: false,
          code: "UNEXPECTED_SUIT_DECLARATION",
          message: "Suit can only be declared on wild or suit-choice cards"
        };
      }
      const allowedSuits = new Set(
        state.definition.deck.cards
          .map((c) => c.suit)
          .filter((s): s is string => typeof s === "string" && s.length > 0)
      );
      if (allowedSuits.size > 0 && !allowedSuits.has(intent.declaredSuit)) {
        return {
          valid: false,
          code: "INVALID_DECLARED_SUIT",
          message: `'${intent.declaredSuit}' is not a valid suit in this deck`
        };
      }
    }

    if (declareTarget === "color" && !intent.declaredColor) {
      return {
        valid: false,
        code: "MUST_DECLARE_COLOR",
        message: "Must declare a color when playing a wild/choose card"
      };
    }
    if (declareTarget === "suit" && !intent.declaredSuit) {
      return {
        valid: false,
        code: "MUST_DECLARE_SUIT",
        message: "Must declare a suit when playing a wild/choose card"
      };
    }

    return { valid: true };
  }

  if (intent.type === "pass") {
    if (playRules.mode === "climb_combo") {
      if (state.activeTrick.combo === null) {
        return {
          valid: false,
          code: "CANNOT_PASS_ON_EMPTY_TRICK",
          message: "Trick leader cannot pass on an empty trick"
        };
      }
      if (
        playRules.passing.lockoutUntilTrickClear &&
        currentPlayer.hasPassed
      ) {
        return {
          valid: false,
          code: "PLAYER_LOCKED_OUT",
          message: "Player has already passed in this trick"
        };
      }
      return { valid: true };
    }

    // match_top
    if (state.pendingDrawPenalty > 0) {
      return {
        valid: false,
        code: "MUST_DRAW_PENALTY",
        message: "Must draw penalty cards before passing"
      };
    }
    if (!playRules.passAfterDraw || !state.hasDrawnThisTurn) {
      return {
        valid: false,
        code: "CANNOT_PASS",
        message: "Cannot pass without drawing first"
      };
    }
    return { valid: true };
  }

  if (intent.type === "draw_card") {
    if (!state.definition.zones.drawPile.enabled) {
      return {
        valid: false,
        code: "DRAW_PILE_DISABLED",
        message: "Drawing is not enabled in this game"
      };
    }
    if (playRules.mode === "climb_combo") {
      return {
        valid: false,
        code: "DRAW_NOT_ALLOWED",
        message: "Manual draw is not available in climb_combo mode"
      };
    }
    if (state.pendingDrawPenalty === 0 && state.hasDrawnThisTurn) {
      return {
        valid: false,
        code: "ALREADY_DRAWN_THIS_TURN",
        message: "Already drew a card this turn; play a card or pass"
      };
    }
    return { valid: true };
  }

  return {
    valid: false,
    code: "INVALID_INTENT_FOR_PHASE",
    message: "This action is not available in the current game mode"
  };
}

function drawCardsIntoHand(
  state: MatchState,
  player: PlayerState,
  count: number,
  events: EngineEvent[]
): number {
  let drawn = 0;

  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (!state.definition.zones.drawPile.reshuffleDiscardWhenEmpty) {
        break;
      }
      const recyclePool: CardInstance[] = [...state.discardPile];
      state.discardPile = [];

      if (recyclePool.length === 0 && state.playPile.length > 1) {
        const top = state.playPile[state.playPile.length - 1]!;
        const under = state.playPile.slice(0, -1);
        recyclePool.push(...under);
        state.playPile = [top];
      }

      if (recyclePool.length === 0) {
        break;
      }

      const reshuffled = shuffleCards(recyclePool, state.rngState);
      state.drawPile = reshuffled.items;
      state.rngState = reshuffled.nextState;
      events.push({
        type: "pile_reshuffled",
        cardCount: state.drawPile.length
      });
    }

    const nextCard = state.drawPile.shift();
    if (!nextCard) break;
    player.hand.push(nextCard);
    drawn++;
  }

  return drawn;
}

function finalizeRoundAndAdvance(
  state: MatchState,
  events: EngineEvent[],
  nowIso: string
): { finished: boolean } {
  const def = state.definition;
  const totalPlayers = state.players.length;

  // Assign remaining unfinished players if needed
  const unfinished = state.players.filter((p) => p.finishedPlacement === null);
  if (unfinished.length > 0) {
    unfinished.sort((a, b) => {
      if (a.hand.length !== b.hand.length) {
        return a.hand.length - b.hand.length;
      }
      const sumA = a.hand.reduce((acc, c) => acc + c.rankValue, 0);
      const sumB = b.hand.reduce((acc, c) => acc + c.rankValue, 0);
      if (sumA !== sumB) return sumA - sumB;
      return a.seatIndex - b.seatIndex;
    });

    for (const player of unfinished) {
      const placement = state.roundFinishedOrder.length + 1;
      player.finishedPlacement = placement;
      state.roundFinishedOrder.push(player.playerId);
      events.push({
        type: "player_finished_round",
        playerId: player.playerId,
        placement
      });
    }
  }

  // Apply scoring and record placements
  const scoringMode = def.roundRules.scoring.mode;
  const previousPlayerScores = new Map(
    state.players.map((p) => [p.playerId, p.score])
  );
  const previousTeamScores = new Map(
    (state.teams ?? []).map((t) => [t.teamId, t.score])
  );
  const roundPointsByPlayer = new Map<string, number>();
  for (const player of state.players) {
    const placement = player.finishedPlacement ?? totalPlayers;
    player.roundPlacements.push(placement);
    let roundPoints = 0;
    if (scoringMode === "placement_points") {
      roundPoints = Math.max(0, totalPlayers - placement);
    } else if (scoringMode === "wins_only") {
      roundPoints = placement === 1 ? 1 : 0;
    } else if (scoringMode === "hand_penalty_sum") {
      roundPoints = player.hand.reduce((acc, c) => acc + c.rankValue, 0);
    } else {
      // chip_stack / net_profit belong to casino modes; fall back to positive placement points
      roundPoints = Math.max(0, totalPlayers - placement);
    }
    player.score += roundPoints;
    roundPointsByPlayer.set(player.playerId, roundPoints);
  }

  const teamSweepByTeam = new Map<string, { swept: boolean; sweepBonus: number; roundPoints: number }>();
  if (state.teams && state.teams.length >= 2) {
    const roundTeamScores: Array<{ team: TeamState; roundPoints: number; swept: boolean }> = [];
    for (const team of state.teams) {
      const members = state.players.filter((p) => p.teamId === team.teamId);
      let teamRoundPoints = members.reduce(
        (sum, member) => sum + (roundPointsByPlayer.get(member.playerId) ?? 0),
        0
      );
      const teamSize = members.length;
      const swept =
        scoringMode !== "hand_penalty_sum" &&
        teamSize > 0 &&
        members.every(
          (m) => (m.finishedPlacement ?? totalPlayers) <= teamSize
        );
      const sweepBonus = swept ? def.teamRules.sweepBonus : 0;
      if (sweepBonus > 0) {
        teamRoundPoints += sweepBonus;
      }
      team.score += teamRoundPoints;
      teamSweepByTeam.set(team.teamId, { swept, sweepBonus, roundPoints: teamRoundPoints });
      roundTeamScores.push({ team, roundPoints: teamRoundPoints, swept });
    }

    roundTeamScores.sort((a, b) => {
      if (scoringMode === "hand_penalty_sum") {
        if (a.roundPoints !== b.roundPoints) return a.roundPoints - b.roundPoints;
      } else {
        if (b.roundPoints !== a.roundPoints) return b.roundPoints - a.roundPoints;
      }
      if (a.swept !== b.swept) return a.swept ? -1 : 1;

      const bestIndividual = (playerIds: readonly string[]): number => {
        let best = totalPlayers + 1;
        for (const id of playerIds) {
          const member = state.players.find((p) => p.playerId === id);
          if (member?.finishedPlacement !== null && member?.finishedPlacement !== undefined) {
            if (member.finishedPlacement < best) best = member.finishedPlacement;
          }
        }
        return best;
      };
      const aBest = bestIndividual(a.team.playerIds);
      const bBest = bestIndividual(b.team.playerIds);
      if (aBest !== bBest) return aBest - bBest;

      return a.team.teamId.localeCompare(b.team.teamId);
    });

    roundTeamScores.forEach((entry, idx) => {
      entry.team.roundPlacements.push(idx + 1);
    });
  }

  events.push({
    type: "round_ended",
    roundNumber: state.roundNumber,
    placements: [...state.roundFinishedOrder]
  });

  const endMode = def.roundRules.sessionEndMode;
  const targetPointsGoal = def.roundRules.targetPoints ?? 21;
  const reachedTargetPoints =
    endMode === "target_points" &&
    (state.teams && state.teams.length >= 2
      ? state.teams.some((t) => t.score >= targetPointsGoal)
      : state.players.some((p) => p.score >= targetPointsGoal));
  const reachedFixedRounds =
    endMode === "fixed_rounds" && state.roundNumber >= def.roundRules.totalRounds;

  if (reachedTargetPoints || reachedFixedRounds) {
    state.roundSummary = null;
    state.phase = "finished";
    state.finishedAt = nowIso;
    return { finished: true };
  }

  if (def.roundRules.roundSummary?.enabled) {
    const entries: RoundSummaryEntry[] = [...state.players]
      .sort(
        (a, b) =>
          (a.finishedPlacement ?? totalPlayers) -
          (b.finishedPlacement ?? totalPlayers)
      )
      .map((p) => ({
        playerId: p.playerId,
        displayName: p.displayName,
        teamId: p.teamId ?? null,
        placement: p.finishedPlacement ?? totalPlayers,
        previousScore: previousPlayerScores.get(p.playerId) ?? p.score,
        roundPoints: roundPointsByPlayer.get(p.playerId) ?? 0,
        newScore: p.score
      }));

    let teamEntries: RoundSummaryTeamEntry[] | undefined;
    if (state.teams && state.teams.length >= 2) {
      teamEntries = [...state.teams]
        .map((t) => {
          const meta = teamSweepByTeam.get(t.teamId) ?? {
            swept: false,
            sweepBonus: 0,
            roundPoints: 0
          };
          return {
            teamId: t.teamId,
            name: t.name,
            placement: t.roundPlacements[t.roundPlacements.length - 1] ?? 1,
            previousScore: previousTeamScores.get(t.teamId) ?? t.score,
            roundPoints: meta.roundPoints,
            newScore: t.score,
            swept: meta.swept,
            sweepBonus: meta.sweepBonus
          };
        })
        .sort((a, b) => a.placement - b.placement);
    }

    state.roundSummary = {
      roundNumber: state.roundNumber,
      entries,
      ...(teamEntries ? { teamEntries } : {}),
      readyPlayerIds: [],
      durationSeconds: def.roundRules.roundSummary.durationSeconds
    };
    state.phase = "round_summary";
    events.push({
      type: "round_summary_started",
      roundNumber: state.roundNumber,
      durationSeconds: def.roundRules.roundSummary.durationSeconds
    });
    return { finished: false };
  }

  advanceToNextRound(state, events);
  return { finished: false };
}

function movePileToDiscard(state: MatchState): void {
  if (state.playPile.length > 0) {
    if (state.definition.zones.discardPile.enabled) {
      state.discardPile.push(...state.playPile);
    }
    state.playPile = [];
  }
  state.activeSuit = null;
  state.activeColor = null;
  state.activeTrick = createEmptyTrick();
  for (const player of state.players) {
    player.hasPassed = false;
  }
}

export function applyIntent(
  state: MatchState,
  intent: PlayerIntent,
  options: { now?: string } = {}
): ApplyIntentResult {
  if (state.definition.playRules.mode === "blackjack_table") {
    return applyBlackjackIntent(state, intent, options);
  }

  if (state.definition.playRules.mode === "betting_showdown") {
    return applyPokerIntent(state, intent, options);
  }

  const validation = validateIntent(state, intent);
  if (!validation.valid) {
    return {
      ok: false,
      code: validation.code,
      message: validation.message
    };
  }

  const next = structuredClone(state);
  const events: EngineEvent[] = [];
  const nowIso = options.now ?? new Date().toISOString();

  if (next.phase === "deck_cut" && intent.type === "cut_deck") {
    const deck = next.pendingCutDeck!;
    const cutIdx = intent.cutIndex;
    const rotated = [...deck.slice(cutIdx), ...deck.slice(0, cutIdx)];
    next.pendingCutDeck = undefined;
    next.deckCut = {
      cutterPlayerId: intent.playerId,
      deckSize: rotated.length,
      completedCutIndex: cutIdx
    };

    const dealt = dealFromDeck(
      next.definition,
      next.players,
      rotated,
      next.roundNumber
    );
    next.drawPile = dealt.drawPile;
    next.playPile = dealt.playPile;
    next.activeSuit = dealt.activeSuit;
    next.activeColor = dealt.activeColor;

    events.push({
      type: "deck_cut",
      roundNumber: next.roundNumber,
      cutterPlayerId: intent.playerId,
      cutIndex: cutIdx,
      deckSize: rotated.length
    });

    afterDealTransition(next, events);
    return { ok: true, state: next, events };
  }

  if (next.phase === "hand_arrange" && intent.type === "ready_hand") {
    if (!next.handArrange) {
      enterPlayingPhase(next, events);
      return { ok: true, state: next, events };
    }
    if (!next.handArrange.readyPlayerIds.includes(intent.playerId)) {
      next.handArrange.readyPlayerIds.push(intent.playerId);
    }
    const allReady = next.players.every((p) =>
      next.handArrange!.readyPlayerIds.includes(p.playerId)
    );
    if (allReady) {
      enterPlayingPhase(next, events);
    }
    return { ok: true, state: next, events };
  }

  if (next.phase === "round_summary" && intent.type === "continue_round") {
    if (!next.roundSummary) {
      advanceToNextRound(next, events);
      return { ok: true, state: next, events };
    }
    if (!next.roundSummary.readyPlayerIds.includes(intent.playerId)) {
      next.roundSummary.readyPlayerIds.push(intent.playerId);
    }
    const allReady = next.players.every((p) =>
      next.roundSummary!.readyPlayerIds.includes(p.playerId)
    );
    if (allReady) {
      advanceToNextRound(next, events);
    }
    return { ok: true, state: next, events };
  }

  if (next.phase === "card_exchange" && intent.type === "exchange_cards") {
    const exchange = next.pendingExchanges.find(
      (ex) =>
        (ex.step === "low_gives_highest" &&
          ex.lowPlayerId === intent.playerId) ||
        (ex.step === "high_returns_any" && ex.highPlayerId === intent.playerId)
    )!;

    const fromPlayer = next.players.find(
      (p) => p.playerId === intent.playerId
    )!;
    const toPlayerId =
      exchange.step === "low_gives_highest"
        ? exchange.highPlayerId
        : exchange.lowPlayerId;
    const toPlayer = next.players.find((p) => p.playerId === toPlayerId)!;

    const chosenSet = new Set(intent.cardIds);
    const movedCards = fromPlayer.hand.filter((c) =>
      chosenSet.has(c.instanceId)
    );
    fromPlayer.hand = fromPlayer.hand.filter(
      (c) => !chosenSet.has(c.instanceId)
    );
    toPlayer.hand.push(...movedCards);

    const completedStep = exchange.step as "low_gives_highest" | "high_returns_any";
    if (exchange.step === "low_gives_highest") {
      exchange.transferredToHigh = movedCards;
      exchange.step = "high_returns_any";
    } else {
      exchange.returnedToLow = movedCards;
      exchange.step = "done";
      const reveals = next.lastExchangeReveals ?? [];
      reveals.push({
        exchangeId: exchange.id,
        roundNumber: next.roundNumber,
        lowPlayerId: exchange.lowPlayerId,
        highPlayerId: exchange.highPlayerId,
        transferredToHigh: exchange.transferredToHigh.map((c) => ({ ...c })),
        returnedToLow: movedCards.map((c) => ({ ...c }))
      });
      next.lastExchangeReveals = reveals;
    }

    events.push({
      type: "cards_exchanged",
      exchangeId: exchange.id,
      fromPlayerId: fromPlayer.playerId,
      toPlayerId: toPlayer.playerId,
      step: completedStep,
      count: movedCards.length,
      cards: movedCards.map((c) => ({ ...c }))
    });

    if (next.pendingExchanges.every((ex) => ex.step === "done")) {
      next.pendingExchanges = [];
      enterArrangeOrPlaying(next, events);
    }

    return { ok: true, state: next, events };
  }

  // phase === "playing"
  const currentIndex = next.currentTurnIndex;
  const currentPlayer = next.players[currentIndex]!;
  const playRules = next.definition.playRules;
  next.turnNumber += 1;
  next.roundTurnNumber += 1;

  if (
    intent.type !== "play_cards" &&
    intent.type !== "pass" &&
    intent.type !== "draw_card"
  ) {
    return {
      ok: false,
      code: "INVALID_INTENT_FOR_PHASE",
      message: "This action is not available in the current game mode"
    };
  }

  if (intent.type === "play_cards") {
    const chosenSet = new Set(intent.cardIds);
    let playedCards = intent.cardIds.map(
      (id) => currentPlayer.hand.find((c) => c.instanceId === id)!
    );
    currentPlayer.hand = currentPlayer.hand.filter(
      (c) => !chosenSet.has(c.instanceId)
    );

    let evaluatedCombo: EvaluatedCombo | null = null;
    if (playRules.mode === "climb_combo") {
      evaluatedCombo = evaluateCombo(playedCards, playRules)!;
      playedCards = orderComboCards(playedCards, evaluatedCombo, playRules);
      next.activeTrick.combo = evaluatedCombo;
      next.activeTrick.lastPlayedBy = currentPlayer.playerId;
      next.activeTrick.plays.push({
        playerId: currentPlayer.playerId,
        cards: playedCards,
        combo: evaluatedCombo
      });

      if (!playRules.passing.lockoutUntilTrickClear) {
        next.activeTrick.passedPlayerIds = [];
        for (const player of next.players) {
          player.hasPassed = false;
        }
      }
    }

    next.playPile.push(...playedCards);
    next.hasDrawnThisTurn = false;
    if (playRules.mode === "match_top") {
      next.activeTrick.passedPlayerIds = [];
    }

    const lastPlayedCard = playedCards[playedCards.length - 1]!;
    next.activeSuit = intent.declaredSuit ?? lastPlayedCard.suit;
    next.activeColor = intent.declaredColor ?? lastPlayedCard.color;

    const clampedSlam =
      typeof intent.slamIntensity === "number" &&
      Number.isFinite(intent.slamIntensity)
        ? Math.max(0, Math.min(1, intent.slamIntensity))
        : undefined;

    events.push({
      type: "cards_played",
      playerId: currentPlayer.playerId,
      cards: playedCards,
      combo: evaluatedCombo,
      declaredSuit: intent.declaredSuit ?? null,
      declaredColor: intent.declaredColor ?? null,
      ...(clampedSlam !== undefined && clampedSlam > 0
        ? { slamIntensity: clampedSlam }
        : {})
    });

    // Process declarative card effects
    let skipSteps = 0;
    let clearPileTriggered = false;
    const activePlayersCount = next.players.filter(
      (p) => p.finishedPlacement === null
    ).length;

    for (const effect of extractEffects(playedCards)) {
      if (effect.type === "clear_pile") {
        clearPileTriggered = true;
        events.push({
          type: "effect_triggered",
          playerId: currentPlayer.playerId,
          effectType: "clear_pile"
        });
      } else if (effect.type === "burn_on_four_of_rank") {
        if (topCardsFormFourOfRank(next.playPile)) {
          clearPileTriggered = true;
          events.push({
            type: "effect_triggered",
            playerId: currentPlayer.playerId,
            effectType: "burn_on_four_of_rank"
          });
        }
      } else if (effect.type === "skip_next") {
        skipSteps += effect.count;
        events.push({
          type: "effect_triggered",
          playerId: currentPlayer.playerId,
          effectType: "skip_next"
        });
      } else if (effect.type === "reverse_direction") {
        next.direction = next.direction === 1 ? -1 : 1;
        if (activePlayersCount === 2 && effect.actsAsSkipInTwoPlayer) {
          skipSteps += 1;
        }
        events.push({
          type: "effect_triggered",
          playerId: currentPlayer.playerId,
          effectType: "reverse_direction"
        });
      } else if (effect.type === "force_draw") {
        next.pendingDrawPenalty += effect.count;
        events.push({
          type: "effect_triggered",
          playerId: currentPlayer.playerId,
          effectType: "force_draw"
        });
      } else if (effect.type === "wild" || effect.type === "choose_suit") {
        events.push({
          type: "effect_triggered",
          playerId: currentPlayer.playerId,
          effectType: effect.type
        });
      }
    }

    // Check if player emptied their hand
    if (currentPlayer.hand.length === 0) {
      const placement = next.roundFinishedOrder.length + 1;
      currentPlayer.finishedPlacement = placement;
      next.roundFinishedOrder.push(currentPlayer.playerId);
      events.push({
        type: "player_finished_round",
        playerId: currentPlayer.playerId,
        placement
      });

      const remainingActive = next.players.filter(
        (p) => p.finishedPlacement === null
      );

      const isTeamMatch = hasActiveTeams(next);
      const oneTeamCompletelyOut =
        isTeamMatch &&
        next.definition.teamRules.roundEndCondition ===
          "all_members_of_one_team_out" &&
        next.teams!.some((team) =>
          team.playerIds.every((id) => {
            const member = next.players.find((p) => p.playerId === id);
            return member !== undefined && member.finishedPlacement !== null;
          })
        );

      const roundShouldEnd = isTeamMatch
        ? next.definition.teamRules.roundEndCondition ===
          "all_members_of_one_team_out"
          ? oneTeamCompletelyOut || remainingActive.length <= 1
          : remainingActive.length <= 1
        : next.definition.roundRules.endCondition === "single_winner" ||
          remainingActive.length <= 1;

      if (roundShouldEnd) {
        const result = finalizeRoundAndAdvance(next, events, nowIso);
        if (result.finished) {
          const matchResult = buildMatchResult(next);
          events.push({ type: "match_ended", matchResult });
          return { ok: true, state: next, events, matchResult };
        }
        return { ok: true, state: next, events };
      }
    }

    // Handle trick clear or next turn
    if (clearPileTriggered) {
      movePileToDiscard(next);
      const nextLeaderIdx =
        currentPlayer.finishedPlacement === null
          ? currentIndex
          : findTrickClearNextLeaderIndex(next, currentIndex, currentIndex);
      next.currentTurnIndex = nextLeaderIdx;
      events.push({
        type: "trick_cleared",
        nextLeaderPlayerId: next.players[nextLeaderIdx]!.playerId,
        reason: "effect"
      });
      return { ok: true, state: next, events };
    }

    if (playRules.mode === "climb_combo") {
      // Check if currentPlayer just emptied hand AND everyone else active already passed
      const eligibleOthers = next.players.filter(
        (p) =>
          p.finishedPlacement === null &&
          p.playerId !== currentPlayer.playerId &&
          (!playRules.passing.lockoutUntilTrickClear || !p.hasPassed)
      );

      if (eligibleOthers.length === 0) {
        movePileToDiscard(next);
        const nextLeaderIdx = findTrickClearNextLeaderIndex(
          next,
          currentIndex,
          currentIndex
        );
        next.currentTurnIndex = nextLeaderIdx;
        events.push({
          type: "trick_cleared",
          nextLeaderPlayerId: next.players[nextLeaderIdx]!.playerId,
          reason: "winner_emptied_hand"
        });
        return { ok: true, state: next, events };
      }

      next.currentTurnIndex = findNextPlayerIndex(
        next.players,
        currentIndex,
        next.direction,
        (p) =>
          p.finishedPlacement === null &&
          (!playRules.passing.lockoutUntilTrickClear || !p.hasPassed),
        1 + skipSteps
      );
      return { ok: true, state: next, events };
    }

    // match_top turn advance
    next.currentTurnIndex = findNextPlayerIndex(
      next.players,
      currentIndex,
      next.direction,
      (p) => p.finishedPlacement === null,
      1 + skipSteps
    );
    return { ok: true, state: next, events };
  }

  if (intent.type === "pass") {
    events.push({
      type: "player_passed",
      playerId: currentPlayer.playerId
    });

    if (playRules.mode === "climb_combo") {
      if (!next.activeTrick.passedPlayerIds.includes(currentPlayer.playerId)) {
        next.activeTrick.passedPlayerIds.push(currentPlayer.playerId);
      }
      if (playRules.passing.lockoutUntilTrickClear) {
        currentPlayer.hasPassed = true;
      }

      if (
        playRules.passing.drawOnPassCount > 0 &&
        next.definition.zones.drawPile.enabled
      ) {
        const drawn = drawCardsIntoHand(
          next,
          currentPlayer,
          playRules.passing.drawOnPassCount,
          events
        );
        if (drawn > 0) {
          events.push({
            type: "card_drawn",
            playerId: currentPlayer.playerId,
            count: drawn,
            fromPenalty: false
          });
        }
      }

      const unpassedOthers = next.players.filter(
        (p) =>
          p.finishedPlacement === null &&
          p.playerId !== next.activeTrick.lastPlayedBy &&
          !next.activeTrick.passedPlayerIds.includes(p.playerId)
      );

      if (
        unpassedOthers.length === 0 &&
        playRules.passing.clearTrickWhenAllOthersPass
      ) {
        const lastPlayedBy = next.activeTrick.lastPlayedBy;
        const lastPlayedIdx = next.players.findIndex(
          (p) => p.playerId === lastPlayedBy
        );
        movePileToDiscard(next);

        const nextLeaderIdx = findTrickClearNextLeaderIndex(
          next,
          lastPlayedIdx,
          currentIndex
        );

        next.currentTurnIndex = nextLeaderIdx;
        events.push({
          type: "trick_cleared",
          nextLeaderPlayerId: next.players[nextLeaderIdx]!.playerId,
          reason: "all_passed"
        });
        return { ok: true, state: next, events };
      }

      next.currentTurnIndex = findNextPlayerIndex(
        next.players,
        currentIndex,
        next.direction,
        (p) =>
          p.finishedPlacement === null &&
          (!playRules.passing.lockoutUntilTrickClear || !p.hasPassed)
      );
      return { ok: true, state: next, events };
    }

    // match_top pass after draw
    next.hasDrawnThisTurn = false;
    if (!next.activeTrick.passedPlayerIds.includes(currentPlayer.playerId)) {
      next.activeTrick.passedPlayerIds.push(currentPlayer.playerId);
    }
    const drawExhausted =
      next.drawPile.length === 0 &&
      (!next.definition.zones.drawPile.reshuffleDiscardWhenEmpty ||
        (next.discardPile.length === 0 && next.playPile.length <= 1));
    if (drawExhausted) {
      const activePlayers = next.players.filter((p) => p.finishedPlacement === null);
      const everyonePassed = activePlayers.every((p) =>
        next.activeTrick.passedPlayerIds.includes(p.playerId)
      );
      if (everyonePassed) {
        const result = finalizeRoundAndAdvance(next, events, nowIso);
        if (result.finished) {
          const matchResult = buildMatchResult(next);
          events.push({ type: "match_ended", matchResult });
          return { ok: true, state: next, events, matchResult };
        }
        return { ok: true, state: next, events };
      }
    }
    next.currentTurnIndex = findNextPlayerIndex(
      next.players,
      currentIndex,
      next.direction,
      (p) => p.finishedPlacement === null
    );
    return { ok: true, state: next, events };
  }

  // intent.type === "draw_card" (match_top)
  if (playRules.mode !== "match_top") {
    return {
      ok: false,
      code: "DRAW_NOT_ALLOWED",
      message: "Drawing is only supported in match_top mode"
    };
  }

  const fromPenalty = next.pendingDrawPenalty > 0;
  const drawCount = fromPenalty
    ? next.pendingDrawPenalty
    : playRules.drawWhenUnableCount;
  const actualDrawn = drawCardsIntoHand(next, currentPlayer, drawCount, events);

  events.push({
    type: "card_drawn",
    playerId: currentPlayer.playerId,
    count: actualDrawn,
    fromPenalty
  });

  if (fromPenalty) {
    next.pendingDrawPenalty = 0;
    next.hasDrawnThisTurn = false;
    next.currentTurnIndex = findNextPlayerIndex(
      next.players,
      currentIndex,
      next.direction,
      (p) => p.finishedPlacement === null
    );
    return { ok: true, state: next, events };
  }

  if (playRules.allowPlayDrawnCard) {
    next.hasDrawnThisTurn = true;
    return { ok: true, state: next, events };
  }

  next.hasDrawnThisTurn = false;
  next.currentTurnIndex = findNextPlayerIndex(
    next.players,
    currentIndex,
    next.direction,
    (p) => p.finishedPlacement === null
  );
  return { ok: true, state: next, events };
}

export function serializeCardTemplateSummary(template: CardTemplate): string {
  return `${template.rank}${template.suit ? `-${template.suit}` : ""}`;
}

function formatShortCardLabel(card: CardInstance): string {
  const suitSymbol =
    card.suit === "spades"
      ? "♠"
      : card.suit === "hearts"
        ? "♥"
        : card.suit === "diamonds"
          ? "♦"
          : card.suit === "clubs"
            ? "♣"
            : null;
  if (suitSymbol) {
    return `${card.rank}${suitSymbol}`;
  }
  return card.name;
}

/**
 * Pure data-driven helper that swaps a seated player identity (e.g. replacing
 * a bot seat with an approved human spectator at a round/hand boundary) across
 * every classic and casino reference without altering cards or RNG integrity.
 */
export function replaceSeatPlayerInMatch(
  state: MatchState,
  oldPlayerId: string,
  newPlayer: { playerId: string; displayName: string }
): MatchState {
  if (oldPlayerId === newPlayer.playerId) return state;
  const next = structuredClone(state);
  const swapId = (id: string) => (id === oldPlayerId ? newPlayer.playerId : id);

  for (const player of next.players) {
    if (player.playerId === oldPlayerId) {
      player.playerId = newPlayer.playerId;
      player.displayName = newPlayer.displayName;
    }
  }

  if (next.teams) {
    for (const team of next.teams) {
      team.playerIds = team.playerIds.map(swapId);
    }
  }

  if (next.activeTrick.lastPlayedBy === oldPlayerId) {
    next.activeTrick.lastPlayedBy = newPlayer.playerId;
  }
  next.activeTrick.passedPlayerIds =
    next.activeTrick.passedPlayerIds.map(swapId);
  next.roundFinishedOrder = next.roundFinishedOrder.map(swapId);
  next.previousRoundFinishedOrder = next.previousRoundFinishedOrder.map(swapId);

  for (const ex of next.pendingExchanges) {
    if (ex.lowPlayerId === oldPlayerId) ex.lowPlayerId = newPlayer.playerId;
    if (ex.highPlayerId === oldPlayerId) ex.highPlayerId = newPlayer.playerId;
  }

  if (next.deckCut && next.deckCut.cutterPlayerId === oldPlayerId) {
    next.deckCut.cutterPlayerId = newPlayer.playerId;
  }
  if (next.handArrange) {
    next.handArrange.readyPlayerIds = next.handArrange.readyPlayerIds.map(swapId);
  }
  if (next.roundSummary) {
    next.roundSummary.readyPlayerIds = next.roundSummary.readyPlayerIds.map(swapId);
    for (const entry of next.roundSummary.entries) {
      if (entry.playerId === oldPlayerId) {
        entry.playerId = newPlayer.playerId;
        entry.displayName = newPlayer.displayName;
      }
    }
  }
  if (next.lastExchangeReveals) {
    for (const rev of next.lastExchangeReveals) {
      if (rev.lowPlayerId === oldPlayerId) rev.lowPlayerId = newPlayer.playerId;
      if (rev.highPlayerId === oldPlayerId) rev.highPlayerId = newPlayer.playerId;
    }
  }
  if (next.exchangeExemptions) {
    for (const ex of next.exchangeExemptions) {
      if (ex.lowPlayerId === oldPlayerId) ex.lowPlayerId = newPlayer.playerId;
      if (ex.highPlayerId === oldPlayerId) ex.highPlayerId = newPlayer.playerId;
    }
  }
  if (next.exemptLeaderOverrideId === oldPlayerId) {
    next.exemptLeaderOverrideId = newPlayer.playerId;
  }

  if (next.casino) {
    for (const seat of next.casino.seats) {
      if (seat.playerId === oldPlayerId) {
        seat.playerId = newPlayer.playerId;
      }
    }

    if (next.casino.settlement) {
      for (const entry of next.casino.settlement.entries) {
        if (entry.playerId === oldPlayerId) {
          entry.playerId = newPlayer.playerId;
          entry.displayName = newPlayer.displayName;
        }
      }
      if (next.casino.settlement.potBreakdown) {
        for (const pb of next.casino.settlement.potBreakdown) {
          pb.winnerIds = pb.winnerIds.map(swapId);
        }
      }
    }

    if (next.casino.blackjack) {
      const bj = next.casino.blackjack;
      if (bj.seatHands[oldPlayerId]) {
        bj.seatHands[newPlayer.playerId] = bj.seatHands[oldPlayerId]!;
        delete bj.seatHands[oldPlayerId];
      }
      if (bj.activeHandIndexByPlayer[oldPlayerId] !== undefined) {
        bj.activeHandIndexByPlayer[newPlayer.playerId] =
          bj.activeHandIndexByPlayer[oldPlayerId]!;
        delete bj.activeHandIndexByPlayer[oldPlayerId];
      }
    }

    if (next.casino.poker) {
      const poker = next.casino.poker;
      if (poker.smallBlindPlayerId === oldPlayerId) {
        poker.smallBlindPlayerId = newPlayer.playerId;
      }
      if (poker.bigBlindPlayerId === oldPlayerId) {
        poker.bigBlindPlayerId = newPlayer.playerId;
      }
      if (poker.lastAggressorPlayerId === oldPlayerId) {
        poker.lastAggressorPlayerId = newPlayer.playerId;
      }
      poker.actedPlayerIdsThisStreet =
        poker.actedPlayerIdsThisStreet.map(swapId);
      poker.foldedPlayerIds = poker.foldedPlayerIds.map(swapId);
      poker.allInPlayerIds = poker.allInPlayerIds.map(swapId);
      if (poker.revealedHands[oldPlayerId]) {
        poker.revealedHands[newPlayer.playerId] =
          poker.revealedHands[oldPlayerId]!;
        delete poker.revealedHands[oldPlayerId];
      }
      for (const pot of poker.pots) {
        pot.eligiblePlayerIds = pot.eligiblePlayerIds.map(swapId);
      }
    }
  }

  return next;
}
