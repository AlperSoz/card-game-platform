export {
  CardEffectSchema,
  CardTemplateSchema,
  ClimbComboPlayRulesSchema,
  ComboKindSchema,
  ComboRuleSchema,
  ExchangeTierSchema,
  FirstRoundLeaderSchema,
  GameDefinitionSchema,
  HouseRuleDefinitionSchema,
  HouseRulePatchSchema,
  HouseRuleValueSchema,
  MatchTopPlayRulesSchema,
  PlayRulesSchema,
  StraightRulesSchema,
  validateGameDefinition,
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
  type StraightRules
} from "./schema.js";

export type {
  ActiveTrick,
  ApplyIntentResult,
  CardInstance,
  EngineEvent,
  EvaluatedCombo,
  MatchPhase,
  MatchState,
  MoveValidationResult,
  PendingExchange,
  PlayerInput,
  PlayerIntent,
  PlayerState,
  PlayerViewState,
  PublicPlayerView,
  TrickPlay,
  VisibleExchangeView
} from "./types.js";

export { nextRandom, normalizeSeed, shuffleCards } from "./rng.js";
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
  type MatchPlacement,
  type MatchResult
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
export { MURLAN_PRESET } from "./presets/murlan.js";
export { COLOR_RUSH_PRESET } from "./presets/color-rush.js";

import { MURLAN_PRESET } from "./presets/murlan.js";
import { COLOR_RUSH_PRESET } from "./presets/color-rush.js";
import type { GameDefinition } from "./schema.js";

export const BUILTIN_PRESETS: Record<string, GameDefinition> = {
  [MURLAN_PRESET.meta.id]: MURLAN_PRESET,
  [COLOR_RUSH_PRESET.meta.id]: COLOR_RUSH_PRESET
};
