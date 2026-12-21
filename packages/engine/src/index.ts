export {
  BettingShowdownPlayRulesSchema,
  BettingShowdownStreetSchema,
  BlackjackTablePlayRulesSchema,
  CardEffectSchema,
  CardTemplateSchema,
  ClimbComboPlayRulesSchema,
  ComboKindSchema,
  ComboRuleSchema,
  DEFAULT_TEAM_RULES,
  ExchangeTierSchema,
  FirstRoundLeaderSchema,
  GameDefinitionSchema,
  HouseRuleDefinitionSchema,
  HouseRulePatchSchema,
  HouseRuleValueSchema,
  MatchTopPlayRulesSchema,
  PlayRulesSchema,
  PresetCategorySchema,
  StraightRulesSchema,
  TeamRoundEndConditionSchema,
  TeamRulesSchema,
  TeamScoringModeSchema,
  TeammateExchangeModeSchema,
  validateGameDefinition,
  type BettingShowdownPlayRules,
  type BettingShowdownStreet,
  type BlackjackTablePlayRules,
  type CardEffect,
  type CardTemplate,
  type ClimbComboPlayRules,
  type ComboKind,
  type ComboRule,
  type ExchangeTier,
  type FirstRoundLeader,
  type GameDefinition,
  type HouseRuleDefinition,
  type HouseRulePatch,
  type HouseRuleValue,
  type MatchTopPlayRules,
  type PlayRules,
  type PresetCategory,
  type StraightRules,
  type TeamRoundEndCondition,
  type TeamRules,
  type TeamScoringMode,
  type TeammateExchangeMode
} from "./schema.js";

export type {
  ActiveTrick,
  ApplyIntentResult,
  BlackjackHandValue,
  BlackjackMatchState,
  BlackjackSeatHand,
  BlackjackViewState,
  CardInstance,
  CasinoMatchState,
  CasinoSeatState,
  CasinoViewState,
  EngineEvent,
  EvaluatedCombo,
  HandSettlementSummary,
  MatchPhase,
  MatchState,
  MoveValidationResult,
  PendingExchange,
  PlayerInput,
  PlayerIntent,
  PlayerSettlementEntry,
  PlayerState,
  PlayerViewState,
  PokerHandEvaluation,
  PokerMatchState,
  PokerViewState,
  PotBreakdownEntry,
  PotSlice,
  PublicPlayerView,
  RevealedPokerHand,
  TeamState,
  TrickPlay,
  VisibleExchangeView
} from "./types.js";

export { createRandomSeedHex, nextRandom, normalizeSeed, shuffleCards, type RngState } from "./rng.js";
export { buildDeckInstances, buildStandard52Deck } from "./deck.js";
export { canBeatCombo, evaluateCombo } from "./combos.js";
export {
  cardHasEffect,
  cardsHaveEffect,
  extractEffects,
  topCardsFormFourOfRank
} from "./effects.js";
export { applyHouseRules } from "./house-rules.js";
export {
  buildMatchResult,
  MatchPlacementSchema,
  MatchResultSchema,
  TeamPlacementSchema,
  type MatchPlacement,
  type MatchResult,
  type TeamPlacement
} from "./match-result.js";
export { filterStateForPlayer } from "./visibility.js";
export {
  applyIntent,
  createMatch,
  validateIntent,
  type CreateMatchOptions
} from "./reducer.js";
export {
  chooseBotIntent,
  type BotDifficulty,
  type ChooseBotIntentOptions
} from "./bot.js";
export {
  evaluateBlackjackHand,
  getBlackjackCardPoints
} from "./blackjack-engine.js";
export {
  comparePokerHands,
  evaluateBestPokerHand,
  getPokerRankValue
} from "./poker-evaluator.js";
export { calculateSidePots, distributeSidePots } from "./side-pots.js";
export { MURLAN_PRESET } from "./presets/murlan.js";
export { COLOR_RUSH_PRESET } from "./presets/color-rush.js";
export { BLACKJACK_PRESET } from "./presets/blackjack.js";
export { TEXAS_HOLDEM_PRESET } from "./presets/texas-holdem.js";

import { MURLAN_PRESET } from "./presets/murlan.js";
import { COLOR_RUSH_PRESET } from "./presets/color-rush.js";
import { BLACKJACK_PRESET } from "./presets/blackjack.js";
import { TEXAS_HOLDEM_PRESET } from "./presets/texas-holdem.js";
import type { GameDefinition } from "./schema.js";

export const BUILTIN_PRESETS: Record<string, GameDefinition> = {
  [MURLAN_PRESET.meta.id]: MURLAN_PRESET,
  [COLOR_RUSH_PRESET.meta.id]: COLOR_RUSH_PRESET,
  [BLACKJACK_PRESET.meta.id]: BLACKJACK_PRESET,
  [TEXAS_HOLDEM_PRESET.meta.id]: TEXAS_HOLDEM_PRESET
};
