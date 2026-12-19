import { z } from "zod";

export const CosmeticCategorySchema = z.enum([
  "table_felt",
  "card_back",
  "card_face"
]);
export type CosmeticCategory = z.infer<typeof CosmeticCategorySchema>;

export const CosmeticMilestoneMetricSchema = z.enum([
  "matches_played",
  "wins",
  "custom_presets_created"
]);
export type CosmeticMilestoneMetric = z.infer<
  typeof CosmeticMilestoneMetricSchema
>;

export const CosmeticUnlockRuleSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("free")
  }),
  z.object({
    type: z.literal("milestone"),
    metric: CosmeticMilestoneMetricSchema,
    threshold: z.number().int().min(1),
    label: z.string().min(1)
  }),
  z.object({
    type: z.literal("registered_account"),
    label: z.string().min(1)
  })
]);
export type CosmeticUnlockRule = z.infer<typeof CosmeticUnlockRuleSchema>;

export const CosmeticUnlockProgressSchema = z.object({
  current: z.number().int().nonnegative(),
  target: z.number().int().min(1)
});
export type CosmeticUnlockProgress = z.infer<
  typeof CosmeticUnlockProgressSchema
>;

export const CosmeticCatalogItemSchema = z.object({
  id: z.string().min(1),
  category: CosmeticCategorySchema,
  name: z.string().min(1),
  subtitle: z.string().min(1),
  unlockRule: CosmeticUnlockRuleSchema,
  isUnlocked: z.boolean().optional(),
  progress: CosmeticUnlockProgressSchema.nullable().optional()
});
export type CosmeticCatalogItem = z.infer<typeof CosmeticCatalogItemSchema>;
