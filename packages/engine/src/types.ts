import type {
  CardEffect,
  ComboKind,
  GameDefinition,
  HouseRuleValue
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
  step: "low_gives_highest" | "high_returns_any" | "done";
  transferredToHigh: CardInstance[];
  returnedToLow: CardInstance[];
}

export type MatchPhase =
  | "playing"
  | "card_exchange"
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
}

export interface PokerViewState extends PokerMatchState {
  smallBlind: number;
  bigBlind: number;
}

export interface CasinoMatchState {
  mode: "blackjack_table" | "betting_showdown";
  seats: CasinoSeatState[];
  settlement: HandSettlementSummary | null;
  blackjack?: BlackjackMatchState;
  poker?: PokerMatchState;
}

export interface CasinoViewState {
  mode: "blackjack_table" | "betting_showdown";
  seats: CasinoSeatState[];
  settlement: HandSettlementSummary | null;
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
  casino?: CasinoMatchState;
  rngState: number;
}

export type PlayerIntent =
  | {
      type: "play_cards";
      playerId: string;
      cardIds: string[];
      declaredSuit?: string;
      declaredColor?: string;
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
      type: "cards_played";
      playerId: string;
      cards: CardInstance[];
      combo: EvaluatedCombo | null;
      declaredSuit: string | null;
      declaredColor: string | null;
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
  casino?: CasinoViewState;
  startedAt: string;
  finishedAt: string | null;
}
