import type {
  MatchState,
  PlayerViewState,
  PublicPlayerView,
  VisibleExchangeView
} from "./types.js";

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
    handCount: player.hand.length,
    hasPassed: player.hasPassed,
    finishedPlacement: player.finishedPlacement,
    score: player.score,
    roundPlacements: [...player.roundPlacements]
  }));

  const pendingExchanges: VisibleExchangeView[] = state.pendingExchanges.map(
    (ex) => {
      const isParticipant =
        ex.highPlayerId === viewerPlayerId ||
        ex.lowPlayerId === viewerPlayerId;
      return {
        id: ex.id,
        highPlayerId: ex.highPlayerId,
        lowPlayerId: ex.lowPlayerId,
        count: ex.count,
        step: ex.step,
        transferredToHigh: isParticipant
          ? ex.transferredToHigh.map((c) => ({ ...c }))
          : null,
        returnedToLow: isParticipant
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

  return {
    matchId: state.matchId,
    presetId: state.presetId,
    presetName: state.presetName,
    presetVersion: state.presetVersion,
    houseRulesApplied: { ...state.houseRulesApplied },
    phase: state.phase,
    roundNumber: state.roundNumber,
    totalRounds: state.definition.roundRules.totalRounds,
    turnNumber: state.turnNumber,
    roundTurnNumber: state.roundTurnNumber,
    viewerPlayerId,
    viewerHand,
    players,
    currentTurnPlayerId: currentTurnPlayer,
    direction: state.direction,
    drawPileCount: state.drawPile.length,
    playPile: state.playPile.map((c) => ({ ...c })),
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
    startedAt: state.startedAt,
    finishedAt: state.finishedAt
  };
}
