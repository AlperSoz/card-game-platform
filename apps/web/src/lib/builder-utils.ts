import {
  applyHouseRules,
  buildStandard52Deck,
  BUILTIN_PRESETS,
  COLOR_RUSH_PRESET,
  DEFAULT_TEAM_RULES,
  MURLAN_PRESET,
  validateGameDefinition,
  type CardInstance,
  type CardTemplate,
  type GameDefinition,
  type HouseRuleDefinition,
  type HouseRuleValue,
  type PlayRules
} from "@talo/engine";

export type BuilderTabId =
  | "basics"
  | "deck"
  | "zones"
  | "play"
  | "rounds"
  | "house_rules"
  | "json";

export interface BuilderDiagnostic {
  severity: "error" | "warning";
  tab: BuilderTabId;
  path: string;
  message: string;
}

export interface BuilderDiagnosticsResult {
  isValid: boolean;
  errors: BuilderDiagnostic[];
  warnings: BuilderDiagnostic[];
  totalCards: number;
}

export interface HouseRuleSetPathSuggestion {
  path: string;
  label: string;
  mode?: "climb_combo" | "match_top" | "blackjack_table" | "betting_showdown";
}

export const HOUSE_RULE_SET_PATH_SUGGESTIONS: readonly HouseRuleSetPathSuggestion[] =
  [
    { path: "roundRules.totalRounds", label: "Total Rounds" },
    { path: "roundRules.sessionEndMode", label: "Session End Mode" },
    { path: "roundRules.targetPoints", label: "Target Points" },
    { path: "deal.deckCut.enabled", label: "Deck Cut Enabled" },
    {
      path: "roundRules.betweenRoundsExchange.exemption.enabled",
      label: "Exchange Exemption Enabled"
    },
    { path: "deck.decksCount", label: "Deck Count" },
    {
      path: "roundRules.betweenRoundsExchange.enabled",
      label: "Between-Rounds Exchange Enabled"
    },
    { path: "deal.cardsPerPlayer", label: "Cards Per Player (Fixed Deal)" },
    { path: "deal.flipInitialPlayCard", label: "Flip Initial Play Card" },
    { path: "zones.drawPile.enabled", label: "Draw Pile Enabled" },
    {
      path: "zones.drawPile.reshuffleDiscardWhenEmpty",
      label: "Reshuffle Discard When Empty"
    },
    {
      path: "turnOrder.firstRoundLeader.mustIncludeCard",
      label: "Must Include Opening Card"
    },
    {
      path: "playRules.passing.lockoutUntilTrickClear",
      label: "Lock Out on Pass",
      mode: "climb_combo"
    },
    {
      path: "playRules.passing.drawOnPassCount",
      label: "Draw Cards on Pass",
      mode: "climb_combo"
    },
    {
      path: "playRules.straightRules.minLength",
      label: "Min Straight Length",
      mode: "climb_combo"
    },
    {
      path: "playRules.drawWhenUnableCount",
      label: "Draw Count When Unable",
      mode: "match_top"
    },
    {
      path: "playRules.allowPlayDrawnCard",
      label: "Allow Playing Drawn Card",
      mode: "match_top"
    },
    {
      path: "playRules.passAfterDraw",
      label: "Allow Pass After Draw",
      mode: "match_top"
    },
    {
      path: "playRules.allowMultiSameRank",
      label: "Allow Multi Same Rank",
      mode: "match_top"
    },
    {
      path: "playRules.startingChips",
      label: "Starting Chips",
      mode: "blackjack_table"
    },
    {
      path: "playRules.minBet",
      label: "Minimum Bet",
      mode: "blackjack_table"
    },
    {
      path: "playRules.maxBet",
      label: "Maximum Bet",
      mode: "blackjack_table"
    },
    {
      path: "playRules.dealerHitsSoft17",
      label: "Dealer Hits Soft 17",
      mode: "blackjack_table"
    },
    {
      path: "playRules.startingChips",
      label: "Starting Chips",
      mode: "betting_showdown"
    },
    {
      path: "playRules.smallBlind",
      label: "Small Blind",
      mode: "betting_showdown"
    },
    {
      path: "playRules.bigBlind",
      label: "Big Blind",
      mode: "betting_showdown"
    }
  ];

export function slugifyPresetId(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48)
    .replace(/_+$/g, "");
  return cleaned.length > 0 ? cleaned : "custom_game";
}

export function ensureUniquePresetId(
  baseSlug: string,
  existingIds: ReadonlySet<string>
): string {
  const reserved = new Set<string>([
    ...Object.keys(BUILTIN_PRESETS),
    ...existingIds
  ]);
  const normalized = slugifyPresetId(baseSlug);
  if (!reserved.has(normalized)) {
    return normalized;
  }

  let suffix = 2;
  while (reserved.has(`${normalized}_${suffix}`)) {
    suffix += 1;
  }
  return `${normalized}_${suffix}`;
}

export function generateStandard54Cards(): CardTemplate[] {
  return structuredClone(MURLAN_PRESET.deck.cards);
}

export function generateStandard52Cards(): CardTemplate[] {
  return buildStandard52Deck();
}

export function generateColorRushCards(): CardTemplate[] {
  return structuredClone(COLOR_RUSH_PRESET.deck.cards);
}

export function generateMinimalStarterCards(): CardTemplate[] {
  const colors = ["red", "blue", "green", "gold"] as const;
  const cards: CardTemplate[] = [];
  for (const color of colors) {
    const cap = color.charAt(0).toUpperCase() + color.slice(1);
    for (let n = 1; n <= 5; n++) {
      cards.push({
        id: `${color}_${n}`,
        name: `${cap} ${n}`,
        rank: String(n),
        rankValue: n,
        suit: null,
        color,
        count: 1,
        effects: [],
        tags: ["number"]
      });
    }
  }
  return cards;
}

export function createDefaultPlayRules(
  mode: "climb_combo" | "match_top" | "blackjack_table" | "betting_showdown"
): PlayRules {
  if (mode === "blackjack_table") {
    return {
      mode: "blackjack_table",
      startingChips: 1000,
      minBet: 20,
      maxBet: 500,
      blackjackPayoutRatio: 1.5,
      dealerHitsSoft17: false,
      allowDoubleDown: true,
      allowDoubleAfterSplit: true,
      allowSplit: true,
      maxHandsPerSeat: 2,
      splitMatchingRule: "same_value",
      dealerPeeksForBlackjack: true,
      reshuffleThresholdRatio: 0.25,
      rebuy: {
        enabled: false,
        maxRebuys: 0
      }
    };
  }

  if (mode === "betting_showdown") {
    return {
      mode: "betting_showdown",
      startingChips: 1000,
      smallBlind: 10,
      bigBlind: 20,
      ante: 0,
      holeCardsCount: 2,
      streets: [
        { id: "preflop", name: "Pre-Flop", dealCommunityCount: 0 },
        { id: "flop", name: "Flop", dealCommunityCount: 3 },
        { id: "turn", name: "Turn", dealCommunityCount: 1 },
        { id: "river", name: "River", dealCommunityCount: 1 }
      ],
      bettingStructure: "no_limit",
      handEvaluator: "poker_best_five",
      minRaiseMode: "last_raise_or_bb",
      headsUpDealerPostsSmallBlind: true,
      format: "cash",
      buyIn: {
        policy: "fixed"
      },
      rebuy: {
        enabled: false,
        maxRebuys: 0,
        allowTopUp: false
      },
      blindSchedule: [],
      handsPerBlindLevel: 0,
      antesStartLevel: 0
    };
  }

  if (mode === "match_top") {
    return {
      mode: "match_top",
      matchBy: ["color", "rank"],
      allowMultiSameRank: false,
      drawWhenUnableCount: 1,
      allowPlayDrawnCard: true,
      passAfterDraw: true,
      mustDeclareOnWild: "color"
    };
  }

  return {
    mode: "climb_combo",
    combos: [
      {
        id: "single",
        kind: "single",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "pair",
        kind: "pair",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "triple",
        kind: "triple",
        overrideTier: 0,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "four_of_a_kind",
        kind: "four_of_a_kind",
        overrideTier: 1,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "straight",
        kind: "straight",
        overrideTier: 0,
        minLength: 5,
        mustMatchLength: true,
        overrideComparison: "strict_length_then_high"
      },
      {
        id: "straight_flush",
        kind: "straight_flush",
        overrideTier: 2,
        minLength: 5,
        mustMatchLength: false,
        overrideComparison: "length_then_high"
      }
    ],
    straightRules: {
      sequenceOrder: [
        "A",
        "2",
        "3",
        "4",
        "5",
        "6",
        "7",
        "8",
        "9",
        "10",
        "J",
        "Q",
        "K",
        "A"
      ],
      minLength: 5
    },
    passing: {
      lockoutUntilTrickClear: true,
      clearTrickWhenAllOthersPass: true,
      drawOnPassCount: 0
    }
  };
}

export function createScratchGameDefinition(
  existingIds: ReadonlySet<string>
): GameDefinition {
  const name = "My Custom Game";
  return {
    meta: {
      id: ensureUniquePresetId(slugifyPresetId(name), existingIds),
      name,
      description:
        "A custom card game built in Talo Game Studio.",
      version: "1.0.0",
      category: "classic",
      minPlayers: 2,
      maxPlayers: 6
    },
    deck: {
      decksCount: 1,
      cards: generateStandard52Cards()
    },
    zones: {
      drawPile: {
        enabled: false,
        reshuffleDiscardWhenEmpty: false
      },
      playPile: {
        trackHistory: true
      },
      discardPile: {
        enabled: true
      },
      communityBoard: {
        enabled: false,
        maxCards: 0
      },
      dealerHand: {
        enabled: false
      }
    },
    deal: {
      mode: "deal_all_evenly",
      flipInitialPlayCard: false
    },
    turnOrder: {
      initialDirection: 1,
      firstRoundLeader: {
        mode: "seat_zero"
      },
      subsequentRoundLeader: "previous_loser"
    },
    playRules: createDefaultPlayRules("climb_combo"),
    roundRules: {
      totalRounds: 3,
      sessionEndMode: "fixed_rounds",
      endCondition: "until_one_remains",
      betweenRoundsExchange: {
        enabled: false,
        tiers: []
      },
      scoring: {
        mode: "placement_points"
      }
    },
    houseRules: [],
    teamRules: { ...DEFAULT_TEAM_RULES, supported: false }
  };
}

export function cloneGameDefinition(
  source: GameDefinition,
  existingIds: ReadonlySet<string>
): GameDefinition {
  const cloned = structuredClone(source);
  const nextName = `${source.meta.name} Remix`;
  cloned.meta.name = nextName;
  cloned.meta.id = ensureUniquePresetId(slugifyPresetId(nextName), existingIds);
  cloned.meta.version = "1.0.0";
  return cloned;
}

export function createBlankCardTemplate(
  existingCardIds: ReadonlySet<string>
): CardTemplate {
  let index = 1;
  while (existingCardIds.has(`custom_card_${index}`)) {
    index += 1;
  }
  return {
    id: `custom_card_${index}`,
    name: `Custom Card ${index}`,
    rank: "C",
    rankValue: 10,
    suit: null,
    color: "gold",
    count: 1,
    effects: [],
    tags: ["custom"]
  };
}

export function createDefaultHouseRule(
  existingRuleIds: ReadonlySet<string>,
  playMode: "climb_combo" | "match_top" | "blackjack_table" | "betting_showdown"
): HouseRuleDefinition {
  let index = 1;
  while (existingRuleIds.has(`custom_rule_${index}`)) {
    index += 1;
  }
  return {
    id: `custom_rule_${index}`,
    label: `Quick Match ${index}`,
    description:
      playMode === "match_top"
        ? "Optional house rule toggle for lobby hosts."
        : "Play a single quick round instead of multiple rounds.",
    controlType: "boolean",
    defaultValue: false,
    applyWhen: true,
    patches: [
      {
        op: "set",
        path: "roundRules.totalRounds",
        value: 1
      }
    ]
  };
}

export function cardTemplateToPreviewInstance(card: CardTemplate): CardInstance {
  return {
    instanceId: `${card.id}#preview`,
    templateId: card.id,
    name: card.name,
    rank: card.rank,
    rankValue: card.rankValue,
    suit: card.suit,
    color: card.color,
    effects: card.effects.map((e) => ({ ...e })),
    tags: [...card.tags]
  };
}

export function countTotalDeckCards(definition: GameDefinition): number {
  const perDeck = definition.deck.cards.reduce(
    (sum, card) => sum + (Number.isFinite(card.count) ? Math.max(0, card.count) : 0),
    0
  );
  return perDeck * Math.max(1, definition.deck.decksCount);
}

function mapPathToTab(pathSegments: readonly (string | number)[]): BuilderTabId {
  const root = String(pathSegments[0] ?? "");
  switch (root) {
    case "meta":
      return "basics";
    case "deck":
      return "deck";
    case "zones":
    case "deal":
    case "turnOrder":
      return "zones";
    case "playRules":
      return "play";
    case "roundRules":
    case "teamRules":
      return "rounds";
    case "houseRules":
      return "house_rules";
    default:
      return "basics";
  }
}

function collectRuleTestValues(rule: HouseRuleDefinition): HouseRuleValue[] {
  const values: HouseRuleValue[] = [rule.defaultValue];
  if (rule.controlType === "boolean") {
    values.push(!Boolean(rule.defaultValue));
  } else if (rule.controlType === "select" && rule.options) {
    for (const opt of rule.options) {
      values.push(opt.value);
    }
  } else if (rule.controlType === "number") {
    if (rule.min !== undefined) values.push(rule.min);
    if (rule.max !== undefined) values.push(rule.max);
  }
  return Array.from(new Set(values));
}

export function diagnoseGameDefinition(
  draft: GameDefinition,
  options: {
    mode: "create" | "edit";
    existingIds: ReadonlySet<string>;
  }
): BuilderDiagnosticsResult {
  const errors: BuilderDiagnostic[] = [];
  const warnings: BuilderDiagnostic[] = [];
  const totalCards = countTotalDeckCards(draft);

  const schemaResult = validateGameDefinition(draft);
  if (!schemaResult.success) {
    for (const issue of schemaResult.error.issues) {
      const pathStr = issue.path.join(".") || "definition";
      errors.push({
        severity: "error",
        tab: mapPathToTab(issue.path),
        path: pathStr,
        message: issue.message
      });
    }
  }

  if (options.mode === "create") {
    if (draft.meta.id in BUILTIN_PRESETS) {
      errors.push({
        severity: "error",
        tab: "basics",
        path: "meta.id",
        message: `Preset ID '${draft.meta.id}' is reserved by a built-in game.`
      });
    } else if (options.existingIds.has(draft.meta.id)) {
      errors.push({
        severity: "error",
        tab: "basics",
        path: "meta.id",
        message: `Preset ID '${draft.meta.id}' already exists.`
      });
    }
  }

  if (schemaResult.success) {
    try {
      applyHouseRules(schemaResult.data, {});
    } catch (error) {
      errors.push({
        severity: "error",
        tab: "house_rules",
        path: "houseRules",
        message:
          error instanceof Error
            ? error.message
            : "House rule defaults failed validation."
      });
    }

    for (const rule of schemaResult.data.houseRules) {
      const testValues = collectRuleTestValues(rule);
      for (const val of testValues) {
        try {
          applyHouseRules(schemaResult.data, { [rule.id]: val });
        } catch (error) {
          errors.push({
            severity: "error",
            tab: "house_rules",
            path: `houseRules.${rule.id}`,
            message:
              error instanceof Error
                ? `House rule '${rule.label}' (${String(val)}): ${error.message}`
                : `House rule '${rule.label}' failed dry-run.`
          });
          break;
        }
      }
    }
  }

  const hasErrorAtPath = (path: string) =>
    errors.some((e) => e.path === path || e.path.startsWith(`${path}.`));

  if (draft.deal.mode === "fixed_count") {
    const perPlayer = draft.deal.cardsPerPlayer ?? 0;
    const minNeeded = perPlayer * draft.meta.minPlayers;
    const maxNeeded = perPlayer * draft.meta.maxPlayers;
    if (perPlayer > 0 && minNeeded > totalCards && !hasErrorAtPath("deal.cardsPerPlayer")) {
      errors.push({
        severity: "error",
        tab: "zones",
        path: "deal.cardsPerPlayer",
        message: `Fixed deal requires at least ${minNeeded} cards for ${draft.meta.minPlayers} players, but deck only has ${totalCards}.`
      });
    } else if (perPlayer > 0 && maxNeeded > totalCards) {
      warnings.push({
        severity: "warning",
        tab: "zones",
        path: "deal.cardsPerPlayer",
        message: `A full ${draft.meta.maxPlayers}-player table needs ${maxNeeded} cards, but deck only has ${totalCards}.`
      });
    }
  } else if (totalCards < draft.meta.minPlayers && !hasErrorAtPath("deck.cards")) {
    errors.push({
      severity: "error",
      tab: "deck",
      path: "deck.cards",
      message: `Deck has ${totalCards} card(s), fewer than minPlayers (${draft.meta.minPlayers}).`
    });
  }

  if (draft.turnOrder.firstRoundLeader.mode === "card_holder") {
    const targetId = draft.turnOrder.firstRoundLeader.cardTemplateId;
    const exists = draft.deck.cards.some((c) => c.id === targetId);
    if (!exists) {
      warnings.push({
        severity: "warning",
        tab: "zones",
        path: "turnOrder.firstRoundLeader.cardTemplateId",
        message: `Opening card template '${targetId}' is not in the deck; Round 1 will fall back to Seat 1.`
      });
    }
  }

  if (draft.playRules.mode === "match_top") {
    if (!draft.zones.drawPile.enabled && !hasErrorAtPath("zones.drawPile.enabled")) {
      errors.push({
        severity: "error",
        tab: "zones",
        path: "zones.drawPile.enabled",
        message:
          "Match Top games require the Draw Pile to be enabled so players never deadlock."
      });
    }
    if (
      draft.playRules.allowPlayDrawnCard &&
      !draft.playRules.passAfterDraw &&
      !hasErrorAtPath("playRules.passAfterDraw")
    ) {
      errors.push({
        severity: "error",
        tab: "play",
        path: "playRules.passAfterDraw",
        message:
          "Allow Pass After Draw must be enabled when Allow Playing Drawn Card is on."
      });
    }
  } else if (draft.playRules.mode === "climb_combo") {
    if (
      !draft.playRules.passing.clearTrickWhenAllOthersPass &&
      !hasErrorAtPath("playRules.passing.clearTrickWhenAllOthersPass")
    ) {
      errors.push({
        severity: "error",
        tab: "play",
        path: "playRules.passing.clearTrickWhenAllOthersPass",
        message:
          "Clear Trick When All Others Pass must be enabled in Climb & Combo mode."
      });
    }
  } else if (draft.playRules.mode === "blackjack_table") {
    if (draft.playRules.startingChips < draft.playRules.minBet && !hasErrorAtPath("playRules.startingChips")) {
      errors.push({
        severity: "error",
        tab: "play",
        path: "playRules.startingChips",
        message: "Starting Chips must be at least Minimum Bet."
      });
    }
    if (draft.playRules.minBet > draft.playRules.maxBet && !hasErrorAtPath("playRules.maxBet")) {
      errors.push({
        severity: "error",
        tab: "play",
        path: "playRules.maxBet",
        message: "Maximum Bet must be greater than or equal to Minimum Bet."
      });
    }
    if (!draft.zones.dealerHand?.enabled && !hasErrorAtPath("zones.dealerHand")) {
      warnings.push({
        severity: "warning",
        tab: "zones",
        path: "zones.dealerHand.enabled",
        message: "Blackjack tables should enable the Dealer Hand zone."
      });
    }
    if (
      draft.roundRules.scoring.mode !== "chip_stack" &&
      draft.roundRules.scoring.mode !== "net_profit"
    ) {
      warnings.push({
        severity: "warning",
        tab: "rounds",
        path: "roundRules.scoring.mode",
        message: "Casino Blackjack tables should use chip_stack or net_profit scoring."
      });
    }
    if (draft.roundRules.endCondition !== "hand_settlement") {
      warnings.push({
        severity: "warning",
        tab: "rounds",
        path: "roundRules.endCondition",
        message: "Casino Blackjack tables should use hand_settlement end condition."
      });
    }
  } else if (draft.playRules.mode === "betting_showdown") {
    if (draft.playRules.bigBlind < draft.playRules.smallBlind && !hasErrorAtPath("playRules.bigBlind")) {
      errors.push({
        severity: "error",
        tab: "play",
        path: "playRules.bigBlind",
        message: "Big Blind must be greater than or equal to Small Blind."
      });
    }
    const streetCards = draft.playRules.streets.reduce(
      (sum, s) => sum + s.dealCommunityCount,
      0
    );
    if (
      draft.playRules.holeCardsCount + streetCards < 5 &&
      !hasErrorAtPath("playRules.streets")
    ) {
      errors.push({
        severity: "error",
        tab: "play",
        path: "playRules.streets",
        message:
          "Total hole cards plus community street cards must be at least 5."
      });
    }
    if (!draft.zones.communityBoard?.enabled && !hasErrorAtPath("zones.communityBoard")) {
      warnings.push({
        severity: "warning",
        tab: "zones",
        path: "zones.communityBoard.enabled",
        message: "Poker Showdown tables should enable the Community Board zone."
      });
    }
    if (
      draft.roundRules.scoring.mode !== "chip_stack" &&
      draft.roundRules.scoring.mode !== "net_profit"
    ) {
      warnings.push({
        severity: "warning",
        tab: "rounds",
        path: "roundRules.scoring.mode",
        message: "Poker Showdown tables should use chip_stack or net_profit scoring."
      });
    }
    if (draft.roundRules.endCondition !== "hand_settlement") {
      warnings.push({
        severity: "warning",
        tab: "rounds",
        path: "roundRules.endCondition",
        message: "Poker Showdown tables should use hand_settlement end condition."
      });
    }
  }

  if (
    draft.roundRules.betweenRoundsExchange.enabled &&
    draft.roundRules.betweenRoundsExchange.tiers.length === 0
  ) {
    warnings.push({
      severity: "warning",
      tab: "rounds",
      path: "roundRules.betweenRoundsExchange.tiers",
      message:
        "Card exchange is enabled, but no exchange tiers are configured yet."
    });
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    totalCards
  };
}

export function serializeGameDefinition(definition: GameDefinition): string {
  return JSON.stringify(definition, null, 2);
}

export function parseGameDefinitionJson(
  rawText: string
): { ok: true; definition: GameDefinition } | { ok: false; errors: string[] } {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (error) {
    return {
      ok: false,
      errors: [
        error instanceof Error ? `Invalid JSON: ${error.message}` : "Invalid JSON"
      ]
    };
  }

  const result = validateGameDefinition(parsedJson);
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map(
        (issue) => `${issue.path.join(".") || "root"}: ${issue.message}`
      )
    };
  }

  return { ok: true, definition: result.data };
}
