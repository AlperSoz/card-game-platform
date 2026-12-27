import {
  GameDefinitionSchema,
  HouseRuleDefinitionSchema,
  MatchResultSchema,
  PresetCategorySchema
} from "@talo/engine";
import { z } from "zod";

export const PresetSourceSchema = z.enum(["builtin", "custom"]);
export type PresetSource = z.infer<typeof PresetSourceSchema>;

export const PresetSummarySchema = z.object({
  id: z.string().min(1),
  shareCode: z.string().min(1).nullable(),
  source: PresetSourceSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  version: z.string().min(1),
  category: PresetCategorySchema.default("classic"),
  minPlayers: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
  houseRules: HouseRuleDefinitionSchema.array(),
  createdAt: z.string().min(1).nullable(),
  updatedAt: z.string().min(1).nullable(),
  authorPlayerId: z.string().nullable().default(null),
  authorDisplayName: z.string().nullable().default(null),
  authorUsername: z.string().nullable().default(null),
  likeCount: z.number().int().nonnegative().default(0),
  likedByMe: z.boolean().default(false),
  playCount: z.number().int().nonnegative().default(0)
});
export type PresetSummary = z.infer<typeof PresetSummarySchema>;

export const PresetRecordSchema = PresetSummarySchema.extend({
  definition: GameDefinitionSchema
});
export type PresetRecord = z.infer<typeof PresetRecordSchema>;

export const CreatePresetRequestSchema = z.object({
  definition: GameDefinitionSchema
});
export type CreatePresetRequest = z.infer<typeof CreatePresetRequestSchema>;

export const UpdatePresetRequestSchema = z.object({
  definition: GameDefinitionSchema
});
export type UpdatePresetRequest = z.infer<typeof UpdatePresetRequestSchema>;

export const ListPresetsResponseSchema = z.object({
  presets: PresetSummarySchema.array()
});
export type ListPresetsResponse = z.infer<typeof ListPresetsResponseSchema>;

export const MatchResultRecordSchema = z.object({
  matchId: z.string().min(1),
  roomId: z.string().min(1),
  recordedAt: z.string().min(1),
  matchResult: MatchResultSchema
});
export type MatchResultRecord = z.infer<typeof MatchResultRecordSchema>;

export const ListMatchResultsResponseSchema = z.object({
  results: MatchResultRecordSchema.array()
});
export type ListMatchResultsResponse = z.infer<
  typeof ListMatchResultsResponseSchema
>;

export const TogglePresetLikeResponseSchema = z.object({
  presetId: z.string().min(1),
  liked: z.boolean(),
  likeCount: z.number().int().nonnegative()
});
export type TogglePresetLikeResponse = z.infer<
  typeof TogglePresetLikeResponseSchema
>;
