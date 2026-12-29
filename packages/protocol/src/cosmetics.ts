import { z } from "zod";

export const CosmeticCategorySchema = z.enum([
  "table_felt",
  "card_back",
  "card_face",
  "avatar_base",
  "avatar_outfit",
  "avatar_hair",
  "avatar_eyewear",
  "avatar_jewelry"
]);
export type CosmeticCategory = z.infer<typeof CosmeticCategorySchema>;

export const DEFAULT_AVATAR_CONFIG = {
  base: "base-warm-ivory",
  outfit: "outfit-charcoal-blazer",
  hair: "hair-slicked-back",
  eyewear: "eyewear-none",
  jewelry: "jewelry-none"
} as const;

export const AvatarConfigSchema = z.object({
  base: z.string().min(1).max(64).default(DEFAULT_AVATAR_CONFIG.base),
  outfit: z.string().min(1).max(64).default(DEFAULT_AVATAR_CONFIG.outfit),
  hair: z.string().min(1).max(64).default(DEFAULT_AVATAR_CONFIG.hair),
  eyewear: z.string().min(1).max(64).default(DEFAULT_AVATAR_CONFIG.eyewear),
  jewelry: z.string().min(1).max(64).default(DEFAULT_AVATAR_CONFIG.jewelry)
});
export type AvatarConfig = z.infer<typeof AvatarConfigSchema>;

export const AvatarConfigPatchSchema = z.object({
  base: z.string().min(1).max(64).optional(),
  outfit: z.string().min(1).max(64).optional(),
  hair: z.string().min(1).max(64).optional(),
  eyewear: z.string().min(1).max(64).optional(),
  jewelry: z.string().min(1).max(64).optional()
});
export type AvatarConfigPatch = z.infer<typeof AvatarConfigPatchSchema>;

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
