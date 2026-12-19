import {
  HouseRuleDefinitionSchema,
  HouseRuleValueSchema,
  MatchResultSchema,
  PresetCategorySchema
} from "@talo/engine";
import { z } from "zod";
import { DisplayNameSchema } from "./auth.js";

export const RoomVisibilitySchema = z.enum(["public", "private"]);
export type RoomVisibility = z.infer<typeof RoomVisibilitySchema>;

export const RoomStatusSchema = z.enum(["lobby", "in_match"]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

export const BotDifficultySchema = z.enum(["casual", "standard"]);
export type BotDifficulty = z.infer<typeof BotDifficultySchema>;

export const LobbyPlayerSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  seatIndex: z.number().int().min(0),
  isHost: z.boolean(),
  isReady: z.boolean(),
  isConnected: z.boolean(),
  disconnectedAt: z.string().min(1).nullable(),
  isBot: z.boolean().default(false),
  botDifficulty: BotDifficultySchema.nullable().default(null)
});
export type LobbyPlayer = z.infer<typeof LobbyPlayerSchema>;

export const PublicLobbySummarySchema = z.object({
  roomId: z.string().min(1),
  name: z.string().min(1),
  presetId: z.string().min(1),
  presetName: z.string().min(1),
  category: PresetCategorySchema.default("classic"),
  visibility: RoomVisibilitySchema,
  status: RoomStatusSchema,
  playerCount: z.number().int().min(0),
  minPlayers: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
  hostDisplayName: DisplayNameSchema,
  createdAt: z.string().min(1)
});
export type PublicLobbySummary = z.infer<typeof PublicLobbySummarySchema>;

export const RoomSnapshotSchema = z.object({
  roomId: z.string().min(1),
  inviteCode: z.string().min(1),
  name: z.string().min(1),
  visibility: RoomVisibilitySchema,
  status: RoomStatusSchema,
  hostPlayerId: z.string().min(1),
  presetId: z.string().min(1),
  presetName: z.string().min(1),
  presetVersion: z.string().min(1),
  category: PresetCategorySchema.default("classic"),
  minPlayers: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
  houseRuleDefinitions: HouseRuleDefinitionSchema.array(),
  houseRuleOverrides: z.record(HouseRuleValueSchema),
  houseRulesApplied: z.record(HouseRuleValueSchema),
  players: LobbyPlayerSchema.array(),
  activeMatchId: z.string().min(1).nullable(),
  lastMatchResult: MatchResultSchema.nullable(),
  createdAt: z.string().min(1)
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

export const ListLobbiesResponseSchema = z.object({
  lobbies: PublicLobbySummarySchema.array()
});
export type ListLobbiesResponse = z.infer<typeof ListLobbiesResponseSchema>;
