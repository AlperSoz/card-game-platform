import type {
  CardArtIcon,
  CardEffect,
  ComboKind,
  GameDefinition,
  HouseRuleValue,
  PokerBuyInPolicy
} from "./schema.js";
import type { MatchResult } from "./match-result.js";

export interface CardInstance {
  instanceId: string;
  templateId: string;
  name: string;
  rank: string;
  rankValue: number;
  suit: string | null;
  color: string | null;
  effects: CardEffect[];
  tags: string[];
  artIcon?: CardArtIcon | undefined;
}

export interface PlayerInput {
  playerId: string;
  displayName: string;
  teamId?: string | null | undefined;
}

export interface TeamState {
  teamId: string;
  name: string;
  playerIds: string[];
  score: number;
  roundPlacements: number[];
}

export interface PlayerState {
  playerId: string;
  displayName: string;
  seatIndex: number;
  teamId?: string | null | undefined;
  hand: CardInstance[];
  hasPassed: boolean;
  finishedPlacement: number | null;
  score: number;
  roundPlacements: number[];
}

export interface EvaluatedCombo {
  ruleId: string;
  kind: ComboKind;
  overrideTier: number;
  length: number;
  compareValue: number;
  rank: string | null;
  suit: string | null;
}

export interface TrickPlay {
  playerId: string;
  cards: CardInstance[];
  combo: EvaluatedCombo;
}

export interface ActiveTrick {
  combo: EvaluatedCombo | null;
  lastPlayedBy: string | null;
  passedPlayerIds: string[];
  plays: TrickPlay[];
}

export interface PendingExchange {
  id: string;
  highPlayerId: string;
  lowPlayerId: string;
  count: number;
  highGivesMaxRankValue?: number | null | undefined;
  step: "low_gives_highest" | "high_returns_any" | "done";
  transferredToHigh: CardInstance[];
  returnedToLow: CardInstance[];
}

export interface DeckCutViewState {
  cutterPlayerId: string;
  deckSize: number;
  completedCutIndex: number | null;
}

export interface HandArrangeState {
  readyPlayerIds: string[];
  durationSeconds: number;
}

export interface RoundSummaryEntry {
  playerId: string;
  displayName: string;
  teamId: string | null;
  placement: number;
  previousScore: number;
  roundPoints: number;
  newScore: number;
}

export interface RoundSummaryTeamEntry {
  teamId: string;
  name: string;
  placement: number;
  previousScore: number;
  roundPoints: number;
  newScore: number;
  swept: boolean;
  sweepBonus: number;
}

export interface RoundSummaryState {
  roundNumber: number;
  entries: RoundSummaryEntry[];
  teamEntries?: RoundSummaryTeamEntry[] | undefined;
  readyPlayerIds: string[];
  durationSeconds: number;
}

export interface ExchangeExemptionNotice {
  roundNumber: number;
  lowPlayerId: string;
  highPlayerId: string;
  label: string;
  requiredTemplateIds: string[];
}

export interface PublicExchangeReveal {
  exchangeId: string;
  roundNumber: number;
  lowPlayerId: string;
  highPlayerId: string;
  transferredToHigh: CardInstance[];
  returnedToLow: CardInstance[];
}

export type MatchPhase =
  | "deck_cut"
  | "hand_arrange"
  | "playing"
  | "card_exchange"
  | "round_summary"
  | "buy_in"
  | "betting"
  | "hand_settlement"
  | "finished";

export interface PokerHandEvaluation {
  category: number;
  categoryName: string;
  label: string;
  tiebreakers: number[];
  bestFiveCardIds: string[];
}

export interface PotSlice {
  amount: number;
  eligiblePlayerIds: string[];
}

export interface BlackjackHandValue {
  total: number;
  isSoft: boolean;
  isBlackjack: boolean;
  isBust: boolean;
}

export interface BlackjackSeatHand {
  handId: string;
  cards: CardInstance[];
  bet: number;
  status: "playing" | "stood" | "busted" | "blackjack" | "settled";
  isSplitHand: boolean;
  isDoubled: boolean;
  value: BlackjackHandValue;
  outcome?: "blackjack" | "win" | "loss" | "push";
  payout?: number;
  netDelta?: number;
}

export interface CasinoSeatState {
  playerId: string;
  chips: number;
  startingChips: number;
  totalBoughtIn: number;
  rebuysUsed: number;
  hasConfirmedBuyIn: boolean;
  hasCashedOut: boolean;
  cashOutAfterHand: boolean;
  eliminatedAtHand: number | null;
  currentBet: number;
  totalHandContribution: number;
  isEliminated: boolean;
  hasConfirmedNextHand: boolean;
  lastAction: string | null;
}

export interface PlayerSettlementEntry {
  playerId: string;
  displayName: string;
  netDelta: number;
  chipsAfter: number;
  outcomeLabel: string;
  handLabel?: string;
  wonAmount: number;
}

export interface PotBreakdownEntry {
  potIndex: number;
  amount: number;
  winnerIds: string[];
  handLabel: string;
}

export interface HandSettlementSummary {
  handNumber: number;
  headline: string;
  potBreakdown?: PotBreakdownEntry[];
  entries: PlayerSettlementEntry[];
}

export interface BlackjackMatchState {
  dealerHand: CardInstance[];
  dealerHoleCardHidden: boolean;
  seatHands: Record<string, BlackjackSeatHand[]>;
  activeHandIndexByPlayer: Record<string, number>;
  shoeTotal: number;
  needsReshuffle: boolean;
}

export interface BlackjackViewState {
  dealerVisibleCards: CardInstance[];
  dealerCardCount: number;
  dealerHoleCardHidden: boolean;
  dealerVisibleValue: BlackjackHandValue;
  seatHands: Record<string, BlackjackSeatHand[]>;
  activeHandIndexByPlayer: Record<string, number>;
  shoeRemaining: number;
  shoeTotal: number;
  minBet: number;
  maxBet: number;
  startingChips: number;
  rebuyEnabled: boolean;
  maxRebuys: number;
}

export interface PokerBuyInBounds {
  min: number;
  max: number;
  canRebuy: boolean;
  canTopUp: boolean;
  rebuysRemaining: number | null;
}

export interface RevealedPokerHand {
  cards: CardInstance[];
  evaluation: PokerHandEvaluation;
}

export interface PokerMatchState {
  dealerButtonIndex: number;
  smallBlindPlayerId: string | null;
  bigBlindPlayerId: string | null;
  streetIndex: number;
  streetId: string;
  streetName: string;
  communityCards: CardInstance[];
  potTotal: number;
  pots: PotSlice[];
  currentBetToMatch: number;
  minRaiseDelta: number;
  lastFullBetToMatch: number;
  lastAggressorPlayerId: string | null;
  actedPlayerIdsThisStreet: string[];
  foldedPlayerIds: string[];
  allInPlayerIds: string[];
  revealedHands: Record<string, RevealedPokerHand>;
  blindLevelIndex: number;
  currentSmallBlind: number;
  currentBigBlind: number;
  currentAnte: number;
  handsUntilNextBlindLevel: number | null;
}

export interface PokerViewState extends PokerMatchState {
  smallBlind: number;
  bigBlind: number;
  format: "cash" | "tournament";
  buyInPolicy: PokerBuyInPolicy;
  startingChips: number;
  rebuyEnabled: boolean;
  maxRebuys: number;
  allowTopUp: boolean;
  maxRebuyLevel: number | null;
  buyInBoundsByPlayer: Record<string, PokerBuyInBounds>;
}

export interface CasinoMatchState {
  mode: "blackjack_table" | "betting_showdown";
  seats: CasinoSeatState[];
  settlement: HandSettlementSummary | null;
  endAfterCurrentHand: boolean;
  blackjack?: BlackjackMatchState;
  poker?: PokerMatchState;
}

export interface CasinoViewState {
  mode: "blackjack_table" | "betting_showdown";
  seats: CasinoSeatState[];
  settlement: HandSettlementSummary | null;
  endAfterCurrentHand: boolean;
  blackjack?: BlackjackViewState;
  poker?: PokerViewState;
}

export interface MatchState {
  matchId: string;
  presetId: string;
  presetName: string;
  presetVersion: string;
  definition: GameDefinition;
  houseRulesApplied: Record<string, HouseRuleValue>;
  startedAt: string;
  finishedAt: string | null;
  phase: MatchPhase;
  roundNumber: number;
  turnNumber: number;
  roundTurnNumber: number;
  players: PlayerState[];
  teams?: TeamState[] | undefined;
  currentTurnIndex: number;
  direction: 1 | -1;
  drawPile: CardInstance[];
  playPile: CardInstance[];
  discardPile: CardInstance[];
  activeTrick: ActiveTrick;
  activeSuit: string | null;
  activeColor: string | null;
  pendingDrawPenalty: number;
  hasDrawnThisTurn: boolean;
  roundFinishedOrder: string[];
  previousRoundFinishedOrder: string[];
  pendingExchanges: PendingExchange[];
  pendingCutDeck?: CardInstance[] | undefined;
  deckCut?: DeckCutViewState | null | undefined;
  handArrange?: HandArrangeState | null | undefined;
  roundSummary?: RoundSummaryState | null | undefined;
  lastExchangeReveals?: PublicExchangeReveal[] | undefined;
  exchangeExemptions?: ExchangeExemptionNotice[] | undefined;
  exemptLeaderOverrideId?: string | null | undefined;
  casino?: CasinoMatchState;
  rngState: string;
}

export type PlayerIntent =
  | {
      type: "play_cards";
      playerId: string;
      cardIds: string[];
      declaredSuit?: string;
      declaredColor?: string;
      slamIntensity?: number | undefined;
    }
  | {
      type: "cut_deck";
      playerId: string;
      cutIndex: number;
    }
  | {
      type: "ready_hand";
      playerId: string;
    }
  | {
      type: "continue_round";
      playerId: string;
    }
  | {
      type: "pass";
      playerId: string;
    }
  | {
      type: "draw_card";
      playerId: string;
    }
  | {
      type: "exchange_cards";
      playerId: string;
      cardIds: string[];
    }
  | {
      type: "place_bet";
      playerId: string;
      amount: number;
    }
  | {
      type: "blackjack_action";
      playerId: string;
      action: "hit" | "stand" | "double_down" | "split";
    }
  | {
      type: "poker_action";
      playerId: string;
      action: "fold" | "check" | "call" | "bet" | "raise" | "all_in";
      amount?: number;
    }
  | {
      type: "next_hand";
      playerId: string;
    }
  | {
      type: "buy_in";
      playerId: string;
      amount: number;
    }
  | {
      type: "rebuy";
      playerId: string;
      amount?: number;
    }
  | {
      type: "cash_out";
      playerId: string;
    }
  | {
      type: "end_session";
      playerId: string;
    };

export type MoveValidationResult =
  | { valid: true }
  | { valid: false; code: string; message: string };

export type EngineEvent =
  | {
      type: "match_started";
      matchId: string;
      presetId: string;
      playerIds: string[];
    }
  | {
      type: "round_started";
      roundNumber: number;
      leaderPlayerId: string;
    }
  | {
      type: "deck_cut_started";
      roundNumber: number;
      cutterPlayerId: string;
      deckSize: number;
    }
  | {
      type: "deck_cut";
      roundNumber: number;
      cutterPlayerId: string;
      cutIndex: number;
      deckSize: number;
    }
  | {
      type: "hand_arrange_started";
      roundNumber: number;
      durationSeconds: number;
    }
  | {
      type: "exchange_exempted";
      roundNumber: number;
      lowPlayerId: string;
      highPlayerId: string;
      label: string;
      requiredTemplateIds: string[];
      leaderPlayerId: string | null;
    }
  | {
      type: "round_summary_started";
      roundNumber: number;
      durationSeconds: number;
    }
  | {
      type: "cards_played";
      playerId: string;
      cards: CardInstance[];
      combo: EvaluatedCombo | null;
      declaredSuit: string | null;
      declaredColor: string | null;
      slamIntensity?: number | undefined;
    }
  | {
      type: "player_passed";
      playerId: string;
    }
  | {
      type: "card_drawn";
      playerId: string;
      count: number;
      fromPenalty: boolean;
    }
  | {
      type: "trick_cleared";
      nextLeaderPlayerId: string;
      reason: "all_passed" | "effect" | "winner_emptied_hand";
    }
  | {
      type: "pile_reshuffled";
      cardCount: number;
    }
  | {
      type: "effect_triggered";
      playerId: string;
      effectType: CardEffect["type"];
    }
  | {
      type: "exchange_started";
      roundNumber: number;
      exchanges: Array<{
        exchangeId: string;
        highPlayerId: string;
        lowPlayerId: string;
        count: number;
      }>;
    }
  | {
      type: "cards_exchanged";
      exchangeId: string;
      fromPlayerId: string;
      toPlayerId: string;
      step: "low_gives_highest" | "high_returns_any";
      count: number;
      cards?: CardInstance[] | undefined;
    }
  | {
      type: "player_finished_round";
      playerId: string;
      placement: number;
    }
  | {
      type: "round_ended";
      roundNumber: number;
      placements: string[];
    }
  | {
      type: "bet_placed";
      playerId: string;
      amount: number;
    }
  | {
      type: "blackjack_cards_dealt";
      handNumber: number;
    }
  | {
      type: "blackjack_action_taken";
      playerId: string;
      action: "hit" | "stand" | "double_down" | "split";
      handIndex: number;
    }
  | {
      type: "dealer_revealed";
      dealerTotal: number;
      isBlackjack: boolean;
      isBust: boolean;
    }
  | {
      type: "poker_blinds_posted";
      handNumber: number;
      smallBlindPlayerId: string | null;
      bigBlindPlayerId: string | null;
      smallBlindAmount: number;
      bigBlindAmount: number;
    }
  | {
      type: "poker_street_dealt";
      streetId: string;
      streetName: string;
      cards: CardInstance[];
    }
  | {
      type: "poker_action_taken";
      playerId: string;
      action: "fold" | "check" | "call" | "bet" | "raise" | "all_in";
      amount: number;
    }
  | {
      type: "hand_settled";
      handNumber: number;
      headline: string;
    }
  | {
      type: "player_bought_in";
      playerId: string;
      amount: number;
    }
  | {
      type: "player_rebought";
      playerId: string;
      amount: number;
      isTopUp: boolean;
    }
  | {
      type: "player_cashed_out";
      playerId: string;
      chips: number;
      netProfit: number;
    }
  | {
      type: "blinds_escalated";
      levelIndex: number;
      smallBlind: number;
      bigBlind: number;
      ante: number;
    }
  | {
      type: "session_end_scheduled";
      requestedByPlayerId: string;
    }
  | {
      type: "match_ended";
      matchResult: MatchResult;
    };

export type ApplyIntentResult =
  | {
      ok: true;
      state: MatchState;
      events: EngineEvent[];
      matchResult?: MatchResult;
    }
  | {
      ok: false;
      code: string;
      message: string;
    };

export interface PublicPlayerView {
  playerId: string;
  displayName: string;
  seatIndex: number;
  teamId?: string | null | undefined;
  handCount: number;
  hasPassed: boolean;
  finishedPlacement: number | null;
  score: number;
  roundPlacements: number[];
}

export interface VisibleExchangeView {
  id: string;
  highPlayerId: string;
  lowPlayerId: string;
  count: number;
  highGivesMaxRankValue?: number | null | undefined;
  step: "low_gives_highest" | "high_returns_any" | "done";
  transferredToHigh: CardInstance[] | null;
  returnedToLow: CardInstance[] | null;
}

export interface PlayerViewState {
  matchId: string;
  presetId: string;
  presetName: string;
  presetVersion: string;
  houseRulesApplied: Record<string, HouseRuleValue>;
  phase: MatchPhase;
  roundNumber: number;
  totalRounds: number;
  sessionEndMode: "fixed_rounds" | "target_points" | "unlimited" | "elimination";
  targetPoints: number;
  publicExchangeReveal: boolean;
  scoringMode: "placement_points" | "hand_penalty_sum" | "wins_only" | "chip_stack" | "net_profit";
  turnNumber: number;
  roundTurnNumber: number;
  viewerPlayerId: string;
  viewerHand: CardInstance[];
  players: PublicPlayerView[];
  teams?: TeamState[] | undefined;
  currentTurnPlayerId: string | null;
  direction: 1 | -1;
  drawPileCount: number;
  playPile: CardInstance[];
  topPlayCard: CardInstance | null;
  discardPileCount: number;
  activeTrick: ActiveTrick;
  activeSuit: string | null;
  activeColor: string | null;
  pendingDrawPenalty: number;
  hasDrawnThisTurn: boolean;
  pendingExchanges: VisibleExchangeView[];
  deckCut: DeckCutViewState | null;
  handArrange: HandArrangeState | null;
  roundSummary: RoundSummaryState | null;
  lastExchangeReveals: PublicExchangeReveal[];
  exchangeExemptions: ExchangeExemptionNotice[];
  casino?: CasinoViewState;
  startedAt: string;
  finishedAt: string | null;
}
