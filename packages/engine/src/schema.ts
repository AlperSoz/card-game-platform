import { z } from "zod";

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

export const CardTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  rank: z.string().min(1),
  rankValue: z.number().int(),
  suit: z.string().min(1).nullable(),
  color: z.string().min(1).nullable(),
  count: z.number().int().min(1),
  effects: CardEffectSchema.array().default([]),
  tags: z.array(z.string().min(1)).default([])
});

export type CardTemplate = z.infer<typeof CardTemplateSchema>;

export const ComboKindSchema = z.enum([
  "single",
  "pair",
  "triple",
  "four_of_a_kind",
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
    .enum(["strict_length_then_high", "length_then_high"])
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

export const PlayRulesSchema = z.discriminatedUnion("mode", [
  ClimbComboPlayRulesSchema,
  MatchTopPlayRulesSchema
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
  highGives: z.literal("any").default("any")
});

export type ExchangeTier = z.infer<typeof ExchangeTierSchema>;

export const HouseRuleValueSchema = z.union([z.boolean(), z.number(), z.string()]);
export type HouseRuleValue = z.infer<typeof HouseRuleValueSchema>;

export const HouseRulePatchSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("set"),
    path: z.string().min(1),
    value: z.unknown()
  }),
  z.object({
    op: z.literal("set_combo_tier"),
    comboKind: ComboKindSchema,
    overrideTier: z.number().int().min(0)
  }),
  z.object({
    op: z.literal("set_combo_min_length"),
    comboKind: ComboKindSchema,
    minLength: z.union([z.number().int().min(2), z.literal("$value")])
  }),
  z.object({
    op: z.literal("exclude_cards_by_tag"),
    tag: z.string().min(1)
  })
]);

export type HouseRulePatch = z.infer<typeof HouseRulePatchSchema>;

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
  applyWhen: HouseRuleValueSchema.optional(),
  patches: HouseRulePatchSchema.array()
});

export type HouseRuleDefinition = z.infer<typeof HouseRuleDefinitionSchema>;

export const GameDefinitionSchema = z
  .object({
    meta: z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      description: z.string().min(1),
      version: z.string().min(1),
      minPlayers: z.number().int().min(2),
      maxPlayers: z.number().int().min(2)
    }),
    deck: z.object({
      decksCount: z.number().int().min(1).max(4),
      cards: CardTemplateSchema.array().min(1)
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
      })
    }),
    deal: z.object({
      mode: z.enum(["deal_all_evenly", "fixed_count"]),
      cardsPerPlayer: z.number().int().min(1).optional(),
      flipInitialPlayCard: z.boolean()
    }),
    turnOrder: z.object({
      initialDirection: z.union([z.literal(1), z.literal(-1)]),
      firstRoundLeader: FirstRoundLeaderSchema,
      subsequentRoundLeader: z.enum([
        "previous_loser",
        "previous_winner",
        "card_holder",
        "seat_zero"
      ])
    }),
    playRules: PlayRulesSchema,
    roundRules: z.object({
      totalRounds: z.number().int().min(1),
      endCondition: z.enum(["until_one_remains", "single_winner"]),
      betweenRoundsExchange: z.object({
        enabled: z.boolean(),
        tiers: ExchangeTierSchema.array()
      }),
      scoring: z.object({
        mode: z.enum(["placement_points", "hand_penalty_sum", "wins_only"])
      })
    }),
    houseRules: HouseRuleDefinitionSchema.array().default([])
  })
  .superRefine((def, ctx) => {
    if (def.meta.maxPlayers < def.meta.minPlayers) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["meta", "maxPlayers"],
        message: "meta.maxPlayers must be >= meta.minPlayers"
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
  });

export type GameDefinition = z.infer<typeof GameDefinitionSchema>;

export function validateGameDefinition(raw: unknown) {
  return GameDefinitionSchema.safeParse(raw);
}
