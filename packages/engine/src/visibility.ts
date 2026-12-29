import { evaluateBlackjackHand } from "./blackjack-engine.js";
import { computePokerBuyInBounds } from "./poker-engine.js";
import type {
  BlackjackSeatHand,
  CasinoViewState,
  MatchState,
  PlayerViewState,
  PokerBuyInBounds,
  PublicPlayerView,
  RevealedPokerHand,
  VisibleExchangeView
} from "./types.js";

function cloneSeatHands(
  seatHands: Readonly<Record<string, BlackjackSeatHand[]>>
): Record<string, BlackjackSeatHand[]> {
  const out: Record<string, BlackjackSeatHand[]> = {};
  for (const [playerId, hands] of Object.entries(seatHands)) {
    out[playerId] = hands.map((h) => ({
      ...h,
      cards: h.cards.map((c) => ({ ...c })),
      value: { ...h.value }
    }));
  }
  return out;
}

function buildCasinoViewState(state: MatchState): CasinoViewState | undefined {
  const casino = state.casino;
  if (!casino) return undefined;

  const view: CasinoViewState = {
    mode: casino.mode,
    seats: casino.seats.map((s) => ({ ...s })),
    endAfterCurrentHand: casino.endAfterCurrentHand,
    settlement: casino.settlement
      ? {
          handNumber: casino.settlement.handNumber,
          headline: casino.settlement.headline,
          entries: casino.settlement.entries.map((e) => ({ ...e })),
          ...(casino.settlement.potBreakdown
            ? {
                potBreakdown: casino.settlement.potBreakdown.map((p) => ({
                  ...p,
                  winnerIds: [...p.winnerIds]
                }))
              }
            : {})
        }
      : null
  };

  if (
    casino.blackjack &&
    state.definition.playRules.mode === "blackjack_table"
  ) {
    const bj = casino.blackjack;
    const rules = state.definition.playRules;
    const dealerVisibleCards = bj.dealerHoleCardHidden
      ? bj.dealerHand.slice(0, 1).map((c) => ({ ...c }))
      : bj.dealerHand.map((c) => ({ ...c }));

    view.blackjack = {
      dealerVisibleCards,
      dealerCardCount: bj.dealerHand.length,
      dealerHoleCardHidden: bj.dealerHoleCardHidden,
      dealerVisibleValue: evaluateBlackjackHand(dealerVisibleCards, false),
      seatHands: cloneSeatHands(bj.seatHands),
      activeHandIndexByPlayer: { ...bj.activeHandIndexByPlayer },
      shoeRemaining: state.drawPile.length,
      shoeTotal: bj.shoeTotal,
      minBet: rules.minBet,
      maxBet: rules.maxBet,
      startingChips: rules.startingChips,
      rebuyEnabled: rules.rebuy.enabled,
      maxRebuys: rules.rebuy.maxRebuys
    };
  }

  if (
    casino.poker &&
    state.definition.playRules.mode === "betting_showdown"
  ) {
    const pk = casino.poker;
    const rules = state.definition.playRules;
    const canReveal =
      state.phase === "hand_settlement" || state.phase === "finished";

    const revealedHands: Record<string, RevealedPokerHand> = {};
    if (canReveal) {
      const foldedSet = new Set(pk.foldedPlayerIds);
      for (const [playerId, entry] of Object.entries(pk.revealedHands)) {
        if (foldedSet.has(playerId)) continue;
        revealedHands[playerId] = {
          cards: entry.cards.map((c) => ({ ...c })),
          evaluation: {
            ...entry.evaluation,
            tiebreakers: [...entry.evaluation.tiebreakers],
            bestFiveCardIds: [...entry.evaluation.bestFiveCardIds]
          }
        };
      }
    }

    const buyInBoundsByPlayer: Record<string, PokerBuyInBounds> = {};
    for (const seat of casino.seats) {
      buyInBoundsByPlayer[seat.playerId] = computePokerBuyInBounds(
        state,
        seat.playerId
      );
    }

    view.poker = {
      dealerButtonIndex: pk.dealerButtonIndex,
      smallBlindPlayerId: pk.smallBlindPlayerId,
      bigBlindPlayerId: pk.bigBlindPlayerId,
      streetIndex: pk.streetIndex,
      streetId: pk.streetId,
      streetName: pk.streetName,
      communityCards: pk.communityCards.map((c) => ({ ...c })),
      potTotal: pk.potTotal,
      pots: pk.pots.map((pot) => ({
        amount: pot.amount,
        eligiblePlayerIds: [...pot.eligiblePlayerIds]
      })),
      currentBetToMatch: pk.currentBetToMatch,
      minRaiseDelta: pk.minRaiseDelta,
      lastFullBetToMatch: pk.lastFullBetToMatch,
      lastAggressorPlayerId: pk.lastAggressorPlayerId,
      actedPlayerIdsThisStreet: [...pk.actedPlayerIdsThisStreet],
      foldedPlayerIds: [...pk.foldedPlayerIds],
      allInPlayerIds: [...pk.allInPlayerIds],
      revealedHands,
      blindLevelIndex: pk.blindLevelIndex,
      currentSmallBlind: pk.currentSmallBlind,
      currentBigBlind: pk.currentBigBlind,
      currentAnte: pk.currentAnte,
      handsUntilNextBlindLevel: pk.handsUntilNextBlindLevel,
      smallBlind: pk.currentSmallBlind,
      bigBlind: pk.currentBigBlind,
      format: rules.format,
      buyInPolicy: rules.buyIn.policy,
      startingChips: rules.startingChips,
      rebuyEnabled: rules.rebuy.enabled,
      maxRebuys: rules.rebuy.maxRebuys,
      allowTopUp: rules.rebuy.allowTopUp,
      maxRebuyLevel: rules.rebuy.maxBlindLevel ?? null,
      buyInBoundsByPlayer
    };
  }

  return view;
}

export function filterStateForPlayer(
  state: MatchState,
  viewerPlayerId: string
): PlayerViewState {
  const viewer = state.players.find((p) => p.playerId === viewerPlayerId);
  const viewerHand = viewer ? viewer.hand.map((c) => ({ ...c })) : [];

  const players: PublicPlayerView[] = state.players.map((player) => ({
    playerId: player.playerId,
    displayName: player.displayName,
    seatIndex: player.seatIndex,
    teamId: player.teamId ?? null,
    handCount: player.hand.length,
    hasPassed: player.hasPassed,
    finishedPlacement: player.finishedPlacement,
    score: player.score,
    roundPlacements: [...player.roundPlacements]
  }));

  const publicReveal =
    state.definition.roundRules.betweenRoundsExchange.publicReveal ?? false;
  const pendingExchanges: VisibleExchangeView[] = state.pendingExchanges.map(
    (ex) => {
      const canSeeCards =
        publicReveal ||
        ex.highPlayerId === viewerPlayerId ||
        ex.lowPlayerId === viewerPlayerId;
      return {
        id: ex.id,
        highPlayerId: ex.highPlayerId,
        lowPlayerId: ex.lowPlayerId,
        count: ex.count,
        highGivesMaxRankValue: ex.highGivesMaxRankValue ?? null,
        step: ex.step,
        transferredToHigh: canSeeCards
          ? ex.transferredToHigh.map((c) => ({ ...c }))
          : null,
        returnedToLow: canSeeCards
          ? ex.returnedToLow.map((c) => ({ ...c }))
          : null
      };
    }
  );

  const currentTurnPlayer =
    state.phase === "playing"
      ? (state.players[state.currentTurnIndex]?.playerId ?? null)
      : null;

  const topPlayCard =
    state.playPile.length > 0
      ? { ...state.playPile[state.playPile.length - 1]! }
      : null;

  const view: PlayerViewState = {
    matchId: state.matchId,
    presetId: state.presetId,
    presetName: state.presetName,
    presetVersion: state.presetVersion,
    houseRulesApplied: { ...state.houseRulesApplied },
    phase: state.phase,
    roundNumber: state.roundNumber,
    totalRounds: state.definition.roundRules.totalRounds,
    sessionEndMode: state.definition.roundRules.sessionEndMode,
    targetPoints: state.definition.roundRules.targetPoints ?? 21,
    publicExchangeReveal: publicReveal,
    scoringMode: state.definition.roundRules.scoring.mode,
    turnNumber: state.turnNumber,
    roundTurnNumber: state.roundTurnNumber,
    viewerPlayerId,
    viewerHand,
    players,
    teams: (state.teams ?? []).map((team) => ({
      teamId: team.teamId,
      name: team.name,
      playerIds: [...team.playerIds],
      score: team.score,
      roundPlacements: [...team.roundPlacements]
    })),
    currentTurnPlayerId: currentTurnPlayer,
    direction: state.direction,
    drawPileCount: state.drawPile.length,
    playPile: state.definition.zones.playPile.trackHistory
      ? state.playPile.map((c) => ({ ...c }))
      : state.playPile.length > 0
        ? [{ ...state.playPile[state.playPile.length - 1]! }]
        : [],
    topPlayCard,
    discardPileCount: state.discardPile.length,
    activeTrick: {
      combo: state.activeTrick.combo ? { ...state.activeTrick.combo } : null,
      lastPlayedBy: state.activeTrick.lastPlayedBy,
      passedPlayerIds: [...state.activeTrick.passedPlayerIds],
      plays: state.activeTrick.plays.map((play) => ({
        playerId: play.playerId,
        cards: play.cards.map((c) => ({ ...c })),
        combo: { ...play.combo }
      }))
    },
    activeSuit: state.activeSuit,
    activeColor: state.activeColor,
    pendingDrawPenalty: state.pendingDrawPenalty,
    hasDrawnThisTurn: state.hasDrawnThisTurn,
    pendingExchanges,
    deckCut: state.deckCut ? { ...state.deckCut } : null,
    handArrange: state.handArrange
      ? {
          readyPlayerIds: [...state.handArrange.readyPlayerIds],
          durationSeconds: state.handArrange.durationSeconds
        }
      : null,
    roundSummary: state.roundSummary
      ? {
          roundNumber: state.roundSummary.roundNumber,
          durationSeconds: state.roundSummary.durationSeconds,
          readyPlayerIds: [...state.roundSummary.readyPlayerIds],
          entries: state.roundSummary.entries.map((e) => ({ ...e })),
          ...(state.roundSummary.teamEntries
            ? {
                teamEntries: state.roundSummary.teamEntries.map((t) => ({
                  ...t
                }))
              }
            : {})
        }
      : null,
    lastExchangeReveals: (state.lastExchangeReveals ?? []).map((rev) => ({
      exchangeId: rev.exchangeId,
      roundNumber: rev.roundNumber,
      lowPlayerId: rev.lowPlayerId,
      highPlayerId: rev.highPlayerId,
      transferredToHigh: rev.transferredToHigh.map((c) => ({ ...c })),
      returnedToLow: rev.returnedToLow.map((c) => ({ ...c }))
    })),
    exchangeExemptions: (state.exchangeExemptions ?? []).map((ex) => ({
      roundNumber: ex.roundNumber,
      lowPlayerId: ex.lowPlayerId,
      highPlayerId: ex.highPlayerId,
      label: ex.label,
      requiredTemplateIds: [...ex.requiredTemplateIds]
    })),
    startedAt: state.startedAt,
    finishedAt: state.finishedAt
  };

  const casinoView = buildCasinoViewState(state);
  if (casinoView) {
    view.casino = casinoView;
  }

  return view;
}
