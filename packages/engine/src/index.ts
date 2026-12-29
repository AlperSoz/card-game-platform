export {
  BettingShowdownPlayRulesSchema,
  BettingShowdownStreetSchema,
  BlackjackRebuyRulesSchema,
  BlackjackTablePlayRulesSchema,
  BlindLevelSchema,
  CardArtIconSchema,
  CardEffectSchema,
  CardEffectTypeSchema,
  CardTemplateSchema,
  ClimbComboPlayRulesSchema,
  ComboKindSchema,
  ComboRuleSchema,
  DEFAULT_TEAM_RULES,
  DeckCutRulesSchema,
  ExchangeExemptionSchema,
  ExchangeTierSchema,
  FirstRoundLeaderSchema,
  GameDefinitionSchema,
  HandArrangeRulesSchema,
  HouseRuleDefinitionSchema,
  HouseRulePatchSchema,
  HouseRuleValueSchema,
  HouseRuleVisibleWhenSchema,
  MatchTopPlayRulesSchema,
  PlayRulesSchema,
  PokerBuyInPolicySchema,
  PokerBuyInRulesSchema,
  PokerRebuyRulesSchema,
  PresetCategorySchema,
  RoundSummaryRulesSchema,
  StraightRulesSchema,
  TeamRoundEndConditionSchema,
  TeamRulesSchema,
  TeamScoringModeSchema,
  TeammateExchangeModeSchema,
  validateGameDefinition,
  type BettingShowdownPlayRules,
  type BettingShowdownStreet,
  type BlackjackRebuyRules,
  type BlackjackTablePlayRules,
  type BlindLevel,
  type CardArtIcon,
  type CardEffect,
  type CardEffectType,
  type CardTemplate,
  type ClimbComboPlayRules,
  type ComboKind,
  type ComboRule,
  type DeckCutRules,
  type ExchangeExemption,
  type ExchangeTier,
  type FirstRoundLeader,
  type GameDefinition,
  type HandArrangeRules,
  type HouseRuleDefinition,
  type HouseRulePatch,
  type HouseRuleValue,
  type HouseRuleVisibleWhen,
  type MatchTopPlayRules,
  type PlayRules,
  type PokerBuyInPolicy,
  type PokerBuyInRules,
  type PokerRebuyRules,
  type PresetCategory,
  type RoundSummaryRules,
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
  DeckCutViewState,
  EngineEvent,
  EvaluatedCombo,
  ExchangeExemptionNotice,
  HandArrangeState,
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
  PokerBuyInBounds,
  PokerHandEvaluation,
  PokerMatchState,
  PokerViewState,
  PotBreakdownEntry,
  PotSlice,
  PublicExchangeReveal,
  PublicPlayerView,
  RevealedPokerHand,
  RoundSummaryEntry,
  RoundSummaryState,
  RoundSummaryTeamEntry,
  TeamState,
  TrickPlay,
  VisibleExchangeView
} from "./types.js";

export { createRandomSeedHex, nextRandom, normalizeSeed, shuffleCards, type RngState } from "./rng.js";
export { buildDeckInstances, buildStandard52Deck } from "./deck.js";
export { canBeatCombo, evaluateCombo, orderComboCards } from "./combos.js";
export {
  cardHasEffect,
  cardsHaveEffect,
  extractEffects,
  topCardsFormFourOfRank
} from "./effects.js";
export { applyHouseRules, isHouseRuleVisible } from "./house-rules.js";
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
  getEligibleHighReturnCards,
  replaceSeatPlayerInMatch,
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
export { computePokerBuyInBounds } from "./poker-engine.js";
export { MURLAN_PRESET } from "./presets/murlan.js";
export { COLOR_RUSH_PRESET } from "./presets/color-rush.js";
export { CRAZY_EIGHTS_PRESET } from "./presets/crazy-eights.js";
export { PRESIDENT_PRESET } from "./presets/president.js";
export { BLACKJACK_PRESET } from "./presets/blackjack.js";
export { TEXAS_HOLDEM_PRESET } from "./presets/texas-holdem.js";

import { MURLAN_PRESET } from "./presets/murlan.js";
import { COLOR_RUSH_PRESET } from "./presets/color-rush.js";
import { CRAZY_EIGHTS_PRESET } from "./presets/crazy-eights.js";
import { PRESIDENT_PRESET } from "./presets/president.js";
import { BLACKJACK_PRESET } from "./presets/blackjack.js";
import { TEXAS_HOLDEM_PRESET } from "./presets/texas-holdem.js";
import type { GameDefinition } from "./schema.js";

export const BUILTIN_PRESETS: Record<string, GameDefinition> = {
  [MURLAN_PRESET.meta.id]: MURLAN_PRESET,
  [COLOR_RUSH_PRESET.meta.id]: COLOR_RUSH_PRESET,
  [CRAZY_EIGHTS_PRESET.meta.id]: CRAZY_EIGHTS_PRESET,
  [PRESIDENT_PRESET.meta.id]: PRESIDENT_PRESET,
  [BLACKJACK_PRESET.meta.id]: BLACKJACK_PRESET,
  [TEXAS_HOLDEM_PRESET.meta.id]: TEXAS_HOLDEM_PRESET
};
