import { z } from "zod";

export const CardEffectTypeSchema = z.enum([
  "wild",
  "choose_suit",
  "clear_pile",
  "skip_next",
  "reverse_direction",
  "force_draw",
  "burn_on_four_of_rank"
]);
export type CardEffectType = z.infer<typeof CardEffectTypeSchema>;

export const CardEffectSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("wild") }),
  z.object({
    type: z.literal("choose_suit"),
    target: z.enum(["suit", "color"])
  }),
  z.object({ type: z.literal("clear_pile") }),
  z.object({
    type: z.literal("skip_next"),
    count: z.number().int().min(1).default(1)
  }),
  z.object({
    type: z.literal("reverse_direction"),
    actsAsSkipInTwoPlayer: z.boolean().default(true)
  }),
  z.object({
    type: z.literal("force_draw"),
    count: z.number().int().min(1),
    stackable: z.boolean().default(false)
  }),
  z.object({ type: z.literal("burn_on_four_of_rank") })
]);

export type CardEffect = z.infer<typeof CardEffectSchema>;

export const CardArtIconSchema = z.enum([
  "auto",
  "skip",
  "reverse",
  "draw_two",
  "draw_four",
  "wild_prism",
  "wild_draw_four",
  "clear_flame",
  "burn_quad",
  "star",
  "shield",
  "crown"
]);

export type CardArtIcon = z.infer<typeof CardArtIconSchema>;

export const CardTemplateSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  rank: z.string().min(1).max(16),
  rankValue: z.number().int().min(-1000).max(1000),
  suit: z.string().min(1).max(32).nullable(),
  color: z.string().min(1).max(32).nullable(),
  count: z.number().int().min(1).max(20),
  effects: CardEffectSchema.array().max(10).default([]),
  tags: z.array(z.string().min(1).max(32)).max(20).default([]),
  artIcon: CardArtIconSchema.optional()
});

export type CardTemplate = z.infer<typeof CardTemplateSchema>;

export const ComboKindSchema = z.enum([
  "single",
  "pair",
  "triple",
  "four_of_a_kind",
  "flanked_triple",
  "straight",
  "straight_flush"
]);

export type ComboKind = z.infer<typeof ComboKindSchema>;

export const ComboRuleSchema = z.object({
  id: z.string().min(1),
  kind: ComboKindSchema,
  overrideTier: z.number().int().min(0).default(0),
  minLength: z.number().int().min(1).optional(),
  mustMatchLength: z.boolean().default(true),
  overrideComparison: z
    .enum(["strict_length_then_high", "length_then_high", "step_by_one"])
    .default("strict_length_then_high")
});

export type ComboRule = z.infer<typeof ComboRuleSchema>;

export const StraightRulesSchema = z.object({
  sequenceOrder: z.array(z.string().min(1)).min(3),
  minLength: z.number().int().min(2).default(5)
});

export type StraightRules = z.infer<typeof StraightRulesSchema>;

export const ClimbComboPlayRulesSchema = z.object({
  mode: z.literal("climb_combo"),
  combos: ComboRuleSchema.array().min(1),
  straightRules: StraightRulesSchema.optional(),
  passing: z.object({
    lockoutUntilTrickClear: z.boolean().default(true),
    clearTrickWhenAllOthersPass: z.boolean().default(true),
    drawOnPassCount: z.number().int().min(0).default(0)
  })
});

export type ClimbComboPlayRules = z.infer<typeof ClimbComboPlayRulesSchema>;

export const MatchTopPlayRulesSchema = z.object({
  mode: z.literal("match_top"),
  matchBy: z.array(z.enum(["suit", "rank", "color"])).min(1),
  allowMultiSameRank: z.boolean().default(false),
  drawWhenUnableCount: z.number().int().min(1).default(1),
  allowPlayDrawnCard: z.boolean().default(false),
  passAfterDraw: z.boolean().default(true),
  mustDeclareOnWild: z.enum(["suit", "color", "none"]).default("color")
});

export type MatchTopPlayRules = z.infer<typeof MatchTopPlayRulesSchema>;

export const PresetCategorySchema = z.enum(["classic", "casino"]);
export type PresetCategory = z.infer<typeof PresetCategorySchema>;

export const TeamRoundEndConditionSchema = z.enum([
  "all_members_of_one_team_out",
  "all_but_one_player"
]);
export type TeamRoundEndCondition = z.infer<typeof TeamRoundEndConditionSchema>;

export const TeamScoringModeSchema = z.enum(["combined_team_points"]);
export type TeamScoringMode = z.infer<typeof TeamScoringModeSchema>;

export const TeammateExchangeModeSchema = z.enum([
  "none",
  "losing_team_to_winning_team",
  "individual",
  "placement_order"
]);
export type TeammateExchangeMode = z.infer<typeof TeammateExchangeModeSchema>;

export const TeamRulesSchema = z.object({
  supported: z.boolean().default(false),
  allowedTeamCounts: z.array(z.number().int().min(2).max(4)).min(1).default([2]),
  playersPerTeam: z
    .object({
      min: z.number().int().min(2).max(4),
      max: z.number().int().min(2).max(4)
    })
    .default({ min: 2, max: 3 }),
  seatingArrangement: z.enum(["alternating"]).default("alternating"),
  roundEndCondition: TeamRoundEndConditionSchema.default(
    "all_members_of_one_team_out"
  ),
  scoringMode: TeamScoringModeSchema.default("combined_team_points"),
  sweepBonus: z.number().int().min(0).max(20).default(0),
  teammateExchangeMode: TeammateExchangeModeSchema.default(
    "losing_team_to_winning_team"
  ),
  trickControlWhenPartnerFinished: z.boolean().default(true)
});
export type TeamRules = z.infer<typeof TeamRulesSchema>;

export const DEFAULT_TEAM_RULES: TeamRules = {
  supported: false,
  allowedTeamCounts: [2],
  playersPerTeam: { min: 2, max: 3 },
  seatingArrangement: "alternating",
  roundEndCondition: "all_members_of_one_team_out",
  scoringMode: "combined_team_points",
  sweepBonus: 0,
  teammateExchangeMode: "losing_team_to_winning_team",
  trickControlWhenPartnerFinished: true
};

export const BlackjackRebuyRulesSchema = z.object({
  enabled: z.boolean().default(false),
  maxRebuys: z.number().int().min(-1).max(20).default(0)
});

export type BlackjackRebuyRules = z.infer<typeof BlackjackRebuyRulesSchema>;

export const BlackjackTablePlayRulesSchema = z.object({
  mode: z.literal("blackjack_table"),
  startingChips: z.number().int().min(10).default(1000),
  minBet: z.number().int().min(1).default(20),
  maxBet: z.number().int().min(1).default(500),
  blackjackPayoutRatio: z.number().positive().default(1.5),
  dealerHitsSoft17: z.boolean().default(false),
  allowDoubleDown: z.boolean().default(true),
  allowDoubleAfterSplit: z.boolean().default(true),
  allowSplit: z.boolean().default(true),
  maxHandsPerSeat: z.number().int().min(1).max(4).default(2),
  splitMatchingRule: z.enum(["same_value", "same_rank"]).default("same_value"),
  dealerPeeksForBlackjack: z.boolean().default(true),
  reshuffleThresholdRatio: z.number().min(0.05).max(0.75).default(0.25),
  rebuy: BlackjackRebuyRulesSchema.default({ enabled: false, maxRebuys: 0 })
});

export type BlackjackTablePlayRules = z.infer<
  typeof BlackjackTablePlayRulesSchema
>;

export const BettingShowdownStreetSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  dealCommunityCount: z.number().int().min(0).max(5)
});

export type BettingShowdownStreet = z.infer<
  typeof BettingShowdownStreetSchema
>;

export const PokerBuyInPolicySchema = z.enum([
  "fixed",
  "range",
  "match_leader",
  "match_second_highest",
  "match_average"
]);

export type PokerBuyInPolicy = z.infer<typeof PokerBuyInPolicySchema>;

export const BlindLevelSchema = z.object({
  smallBlind: z.number().int().min(1),
  bigBlind: z.number().int().min(2),
  ante: z.number().int().min(0).default(0)
});

export type BlindLevel = z.infer<typeof BlindLevelSchema>;

export const PokerBuyInRulesSchema = z.object({
  policy: PokerBuyInPolicySchema.default("fixed"),
  minBuyIn: z.number().int().min(10).optional(),
  maxBuyIn: z.number().int().min(10).optional()
});

export type PokerBuyInRules = z.infer<typeof PokerBuyInRulesSchema>;

export const PokerRebuyRulesSchema = z.object({
  enabled: z.boolean().default(false),
  maxRebuys: z.number().int().min(-1).max(20).default(0),
  allowTopUp: z.boolean().default(false),
  maxBlindLevel: z.number().int().min(1).max(20).optional()
});

export type PokerRebuyRules = z.infer<typeof PokerRebuyRulesSchema>;

export const BettingShowdownPlayRulesSchema = z.object({
  mode: z.literal("betting_showdown"),
  startingChips: z.number().int().min(10).default(1000),
  smallBlind: z.number().int().min(1).default(10),
  bigBlind: z.number().int().min(2).default(20),
  ante: z.number().int().min(0).default(0),
  holeCardsCount: z.number().int().min(1).max(5).default(2),
  streets: BettingShowdownStreetSchema.array().min(1),
  bettingStructure: z.enum(["no_limit"]).default("no_limit"),
  handEvaluator: z.enum(["poker_best_five"]).default("poker_best_five"),
  minRaiseMode: z.enum(["last_raise_or_bb"]).default("last_raise_or_bb"),
  headsUpDealerPostsSmallBlind: z.boolean().default(true),
  format: z.enum(["cash", "tournament"]).default("cash"),
  buyIn: PokerBuyInRulesSchema.default({ policy: "fixed" }),
  rebuy: PokerRebuyRulesSchema.default({
    enabled: false,
    maxRebuys: 0,
    allowTopUp: false
  }),
  blindSchedule: BlindLevelSchema.array().max(20).default([]),
  handsPerBlindLevel: z.number().int().min(0).max(50).default(0),
  antesStartLevel: z.number().int().min(0).max(20).default(0)
});

export type BettingShowdownPlayRules = z.infer<
  typeof BettingShowdownPlayRulesSchema
>;

export const PlayRulesSchema = z.discriminatedUnion("mode", [
  ClimbComboPlayRulesSchema,
  MatchTopPlayRulesSchema,
  BlackjackTablePlayRulesSchema,
  BettingShowdownPlayRulesSchema
]);

export type PlayRules = z.infer<typeof PlayRulesSchema>;

export const FirstRoundLeaderSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("card_holder"),
    cardTemplateId: z.string().min(1),
    mustIncludeCard: z.boolean()
  }),
  z.object({ mode: z.literal("seat_zero") }),
  z.object({ mode: z.literal("random") })
]);

export type FirstRoundLeader = z.infer<typeof FirstRoundLeaderSchema>;

export const ExchangeTierSchema = z.object({
  highPlacementIndex: z.number().int().min(0),
  lowPlacementIndex: z.number().int().max(-1),
  count: z.number().int().min(1),
  minPlayers: z.number().int().min(2).default(2),
  lowGives: z.literal("highest_rank").default("highest_rank"),
  highGives: z.literal("any").default("any"),
  highGivesMaxRankValue: z.number().int().min(-1000).max(1000).optional()
});

export type ExchangeTier = z.infer<typeof ExchangeTierSchema>;

export const ExchangeExemptionSchema = z.object({
  enabled: z.boolean().default(false),
  requiredTemplateIds: z.array(z.string().min(1)).min(1).max(10),
  leaderOnExempt: z.enum(["high_player", "default"]).default("high_player"),
  label: z.string().min(1).max(60).default("Special Immunity")
});

export type ExchangeExemption = z.infer<typeof ExchangeExemptionSchema>;

export const DeckCutRulesSchema = z.object({
  enabled: z.boolean().default(false),
  cutter: z
    .enum(["previous_loser_or_rotate", "rotate", "seat_zero"])
    .default("previous_loser_or_rotate")
});

export type DeckCutRules = z.infer<typeof DeckCutRulesSchema>;

export const HandArrangeRulesSchema = z.object({
  enabled: z.boolean().default(false),
  durationSeconds: z.number().int().min(1).max(30).default(7)
});

export type HandArrangeRules = z.infer<typeof HandArrangeRulesSchema>;

export const RoundSummaryRulesSchema = z.object({
  enabled: z.boolean().default(false),
  durationSeconds: z.number().min(1).max(15).default(3.5)
});

export type RoundSummaryRules = z.infer<typeof RoundSummaryRulesSchema>;

export const HouseRuleValueSchema = z.union([z.boolean(), z.number(), z.string()]);
export type HouseRuleValue = z.infer<typeof HouseRuleValueSchema>;

export const HouseRulePatchSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("set"),
    path: z.string().min(1),
    value: z.unknown(),
    whenValue: HouseRuleValueSchema.optional()
  }),
  z.object({
    op: z.literal("set_combo_tier"),
    comboKind: ComboKindSchema,
    overrideTier: z.number().int().min(0),
    whenValue: HouseRuleValueSchema.optional()
  }),
  z.object({
    op: z.literal("set_combo_min_length"),
    comboKind: ComboKindSchema,
    minLength: z.union([z.number().int().min(2), z.literal("$value")]),
    whenValue: HouseRuleValueSchema.optional()
  }),
  z.object({
    op: z.literal("exclude_cards_by_tag"),
    tag: z.string().min(1),
    whenValue: HouseRuleValueSchema.optional()
  }),
  z.object({
    op: z.literal("strip_effects_by_tag"),
    tag: z.string().min(1),
    effectType: CardEffectTypeSchema.optional(),
    whenValue: HouseRuleValueSchema.optional()
  })
]);

export type HouseRulePatch = z.infer<typeof HouseRulePatchSchema>;

export const HouseRuleVisibleWhenSchema = z.object({
  ruleId: z.string().min(1),
  equals: z.union([
    HouseRuleValueSchema,
    z.array(HouseRuleValueSchema).min(1)
  ])
});

export type HouseRuleVisibleWhen = z.infer<typeof HouseRuleVisibleWhenSchema>;

export const HouseRuleDefinitionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  controlType: z.enum(["boolean", "number", "select"]),
  defaultValue: HouseRuleValueSchema,
  options: z
    .array(
      z.object({
        label: z.string().min(1),
        value: HouseRuleValueSchema
      })
    )
    .optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  step: z.number().positive().optional(),
  applyWhen: HouseRuleValueSchema.optional(),
  visibleWhen: HouseRuleVisibleWhenSchema.optional(),
  patches: HouseRulePatchSchema.array().max(30)
});

export type HouseRuleDefinition = z.infer<typeof HouseRuleDefinitionSchema>;

export const GameDefinitionSchema = z
  .object({
    meta: z.object({
      id: z.string().min(1).max(64),
      name: z.string().min(1).max(80),
      description: z.string().min(1).max(500),
      version: z.string().min(1).max(24),
      category: PresetCategorySchema.default("classic"),
      minPlayers: z.number().int().min(1).max(12),
      maxPlayers: z.number().int().min(1).max(12)
    }),
    deck: z.object({
      decksCount: z.number().int().min(1).max(8),
      cards: CardTemplateSchema.array().min(1).max(200)
    }),
    zones: z.object({
      drawPile: z.object({
        enabled: z.boolean(),
        reshuffleDiscardWhenEmpty: z.boolean()
      }),
      playPile: z.object({
        trackHistory: z.boolean()
      }),
      discardPile: z.object({
        enabled: z.boolean()
      }),
      communityBoard: z
        .object({
          enabled: z.boolean(),
          maxCards: z.number().int().min(0).max(10)
        })
        .default({ enabled: false, maxCards: 0 }),
      dealerHand: z
        .object({
          enabled: z.boolean()
        })
        .default({ enabled: false })
    }),
    deal: z.object({
      mode: z.enum(["deal_all_evenly", "fixed_count"]),
      cardsPerPlayer: z.number().int().min(1).optional(),
      flipInitialPlayCard: z.boolean(),
      deckCut: DeckCutRulesSchema.optional()
    }),
    turnOrder: z.object({
      initialDirection: z.union([z.literal(1), z.literal(-1)]),
      firstRoundLeader: FirstRoundLeaderSchema,
      subsequentRoundLeader: z.enum([
        "previous_loser",
        "previous_winner",
        "card_holder",
        "seat_zero",
        "rotate_button"
      ])
    }),
    playRules: PlayRulesSchema,
    roundRules: z.object({
      totalRounds: z.number().int().min(1).max(50),
      sessionEndMode: z
        .enum(["fixed_rounds", "target_points", "unlimited", "elimination"])
        .default("fixed_rounds"),
      targetPoints: z.number().int().min(1).max(500).optional(),
      endCondition: z.enum([
        "until_one_remains",
        "single_winner",
        "hand_settlement"
      ]),
      betweenRoundsExchange: z.object({
        enabled: z.boolean(),
        publicReveal: z.boolean().optional(),
        tiers: ExchangeTierSchema.array().max(10),
        exemption: ExchangeExemptionSchema.optional()
      }),
      handArrange: HandArrangeRulesSchema.optional(),
      roundSummary: RoundSummaryRulesSchema.optional(),
      scoring: z.object({
        mode: z.enum([
          "placement_points",
          "hand_penalty_sum",
          "wins_only",
          "chip_stack",
          "net_profit"
        ])
      })
    }),
    houseRules: HouseRuleDefinitionSchema.array().max(40).default([]),
    teamRules: TeamRulesSchema.default(DEFAULT_TEAM_RULES)
  })
  .superRefine((def, ctx) => {
    if (def.teamRules.playersPerTeam.max < def.teamRules.playersPerTeam.min) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["teamRules", "playersPerTeam", "max"],
        message: "teamRules.playersPerTeam.max must be >= min"
      });
    }

    if (def.meta.maxPlayers < def.meta.minPlayers) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["meta", "maxPlayers"],
        message: "meta.maxPlayers must be >= meta.minPlayers"
      });
    }

    if (
      def.playRules.mode !== "blackjack_table" &&
      def.meta.minPlayers < 2
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["meta", "minPlayers"],
        message: "meta.minPlayers must be >= 2 for non-house-banked game modes"
      });
    }

    if (
      def.playRules.mode === "blackjack_table" &&
      def.playRules.maxBet < def.playRules.minBet
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["playRules", "maxBet"],
        message: "playRules.maxBet must be >= playRules.minBet"
      });
    }

    if (
      def.playRules.mode === "betting_showdown" &&
      def.playRules.bigBlind < def.playRules.smallBlind
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["playRules", "bigBlind"],
        message: "playRules.bigBlind must be >= playRules.smallBlind"
      });
    }

    if (def.deal.mode === "fixed_count" && def.deal.cardsPerPlayer === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deal", "cardsPerPlayer"],
        message: "deal.cardsPerPlayer is required when deal.mode is 'fixed_count'"
      });
    }

    const cardIds = new Set<string>();
    def.deck.cards.forEach((card, index) => {
      if (cardIds.has(card.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["deck", "cards", index, "id"],
          message: `Duplicate card template id '${card.id}'`
        });
      }
      cardIds.add(card.id);
    });

    const houseRuleIds = new Set<string>();
    def.houseRules.forEach((rule, index) => {
      if (houseRuleIds.has(rule.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["houseRules", index, "id"],
          message: `Duplicate house rule id '${rule.id}'`
        });
      }
      houseRuleIds.add(rule.id);
    });

    const totalCardInstances =
      def.deck.cards.reduce((sum, card) => sum + card.count, 0) *
      def.deck.decksCount;
    if (totalCardInstances > 500) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deck", "cards"],
        message: `Total expanded deck size (${totalCardInstances}) exceeds maximum of 500 cards`
      });
    }

    if (
      def.deal.mode === "deal_all_evenly" &&
      totalCardInstances < def.meta.minPlayers
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["deck", "cards"],
        message: `Deck has ${totalCardInstances} cards, which is fewer than minPlayers (${def.meta.minPlayers})`
      });
    }

    if (def.playRules.mode === "match_top") {
      if (!def.zones.drawPile.enabled) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["zones", "drawPile", "enabled"],
          message: "match_top mode requires zones.drawPile.enabled to be true"
        });
      }
      if (def.playRules.allowPlayDrawnCard && !def.playRules.passAfterDraw) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["playRules", "passAfterDraw"],
          message:
            "passAfterDraw must be true when allowPlayDrawnCard is enabled to avoid turn deadlocks"
        });
      }
    }

    if (def.playRules.mode === "climb_combo") {
      if (!def.playRules.passing.clearTrickWhenAllOthersPass) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["playRules", "passing", "clearTrickWhenAllOthersPass"],
          message:
            "climb_combo mode requires clearTrickWhenAllOthersPass to be true"
        });
      }
      const needsStraightRules = def.playRules.combos.every(
        (c) =>
          c.kind === "straight" ||
          c.kind === "straight_flush" ||
          c.kind === "flanked_triple"
      );
      if (needsStraightRules && !def.playRules.straightRules) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["playRules", "straightRules"],
          message:
            "straightRules is required when all combos are straight or straight_flush"
        });
      }
    }

    if (
      def.playRules.mode === "blackjack_table" &&
      def.playRules.startingChips < def.playRules.minBet
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["playRules", "startingChips"],
        message: "playRules.startingChips must be >= playRules.minBet"
      });
    }

    if (def.playRules.mode === "betting_showdown") {
      if (
        def.playRules.buyIn.minBuyIn !== undefined &&
        def.playRules.buyIn.maxBuyIn !== undefined &&
        def.playRules.buyIn.maxBuyIn < def.playRules.buyIn.minBuyIn
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["playRules", "buyIn", "maxBuyIn"],
          message: "playRules.buyIn.maxBuyIn must be >= minBuyIn"
        });
      }

      def.playRules.blindSchedule.forEach((level, idx) => {
        if (level.bigBlind < level.smallBlind) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["playRules", "blindSchedule", idx, "bigBlind"],
            message: `blindSchedule[${idx}].bigBlind must be >= smallBlind`
          });
        }
      });

      const totalCommunity = def.playRules.streets.reduce(
        (sum, s) => sum + s.dealCommunityCount,
        0
      );
      if (def.playRules.holeCardsCount + totalCommunity < 5) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["playRules", "streets"],
          message:
            "betting_showdown requires holeCardsCount + total street community cards >= 5"
        });
      }
    }
  });

export type GameDefinition = z.infer<typeof GameDefinitionSchema>;

export function validateGameDefinition(raw: unknown) {
  return GameDefinitionSchema.safeParse(raw);
}
