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
}

export interface PlayerState {
  playerId: string;
  displayName: string;
  seatIndex: number;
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

export type MatchPhase = "playing" | "card_exchange" | "finished";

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
  startedAt: string;
  finishedAt: string | null;
}
