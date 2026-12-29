import {
  HouseRuleDefinitionSchema,
  HouseRuleValueSchema,
  MatchResultSchema,
  PresetCategorySchema
} from "@talo/engine";
import { z } from "zod";
import { DisplayNameSchema } from "./auth.js";
import { AvatarConfigSchema, DEFAULT_AVATAR_CONFIG } from "./cosmetics.js";

export const RoomVisibilitySchema = z.enum(["public", "private"]);
export type RoomVisibility = z.infer<typeof RoomVisibilitySchema>;

export const RoomStatusSchema = z.enum(["lobby", "in_match"]);
export type RoomStatus = z.infer<typeof RoomStatusSchema>;

export const BotDifficultySchema = z.enum(["casual", "standard"]);
export type BotDifficulty = z.infer<typeof BotDifficultySchema>;

export const TeamIdSchema = z.enum(["team_a", "team_b", "team_c"]);
export type TeamId = z.infer<typeof TeamIdSchema>;

export const ChatChannelSchema = z.enum(["all", "team"]);
export type ChatChannel = z.infer<typeof ChatChannelSchema>;

export const TURN_TIMER_OPTIONS = [0, 20, 30, 45] as const;

export const TurnTimerSecondsSchema = z.union([
  z.literal(0),
  z.literal(20),
  z.literal(30),
  z.literal(45)
]);
export type TurnTimerSeconds = z.infer<typeof TurnTimerSecondsSchema>;

export const SpectatorSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  username: z.string().nullable().default(null),
  isConnected: z.boolean(),
  joinedAt: z.string().min(1),
  queuedForSeat: z.boolean().default(false),
  avatar: AvatarConfigSchema.default({ ...DEFAULT_AVATAR_CONFIG })
});
export type Spectator = z.infer<typeof SpectatorSchema>;

export const TurnDeadlineSchema = z.object({
  playerId: z.string().min(1),
  startedAt: z.string().min(1),
  expiresAt: z.string().min(1),
  durationSeconds: z.number().int().min(1)
});
export type TurnDeadline = z.infer<typeof TurnDeadlineSchema>;

export const QuickReactionIdSchema = z.enum([
  "gg",
  "nice",
  "bomb",
  "fire",
  "clap",
  "sweat"
]);
export type QuickReactionId = z.infer<typeof QuickReactionIdSchema>;

export const ChatMessageSchema = z.object({
  id: z.string().min(1),
  roomId: z.string().min(1),
  senderPlayerId: z.string().min(1),
  senderDisplayName: DisplayNameSchema,
  isSpectator: z.boolean(),
  channel: ChatChannelSchema.default("all"),
  teamId: TeamIdSchema.nullable().default(null),
  text: z.string().trim().min(1).max(240),
  createdAt: z.string().min(1)
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const TableReactionSchema = z.object({
  id: z.string().min(1),
  roomId: z.string().min(1),
  senderPlayerId: z.string().min(1),
  senderDisplayName: DisplayNameSchema,
  isSpectator: z.boolean(),
  reactionId: QuickReactionIdSchema,
  createdAt: z.string().min(1)
});
export type TableReaction = z.infer<typeof TableReactionSchema>;

export const LobbyPlayerSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  username: z.string().nullable().default(null),
  seatIndex: z.number().int().min(0),
  isHost: z.boolean(),
  isReady: z.boolean(),
  isConnected: z.boolean(),
  disconnectedAt: z.string().min(1).nullable(),
  isBot: z.boolean().default(false),
  isBotTakeover: z.boolean().default(false),
  botDifficulty: BotDifficultySchema.nullable().default(null),
  teamId: TeamIdSchema.nullable().default(null),
  avatar: AvatarConfigSchema.default({ ...DEFAULT_AVATAR_CONFIG })
});
export type LobbyPlayer = z.infer<typeof LobbyPlayerSchema>;

export const PendingJoinRequestSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  requestedAt: z.string().min(1),
  asSpectator: z.boolean().default(false)
});
export type PendingJoinRequest = z.infer<typeof PendingJoinRequestSchema>;

export const PublicLobbySummarySchema = z.object({
  roomId: z.string().min(1),
  name: z.string().min(1),
  presetId: z.string().min(1),
  presetName: z.string().min(1),
  category: PresetCategorySchema.default("classic"),
  visibility: RoomVisibilitySchema,
  status: RoomStatusSchema,
  playerCount: z.number().int().min(0),
  botCount: z.number().int().min(0).default(0),
  requiresApproval: z.boolean().default(false),
  summaryTags: z.array(z.string()).default([]),
  spectatorCount: z.number().int().min(0).default(0),
  turnTimerSeconds: TurnTimerSecondsSchema.default(0),
  teamsEnabled: z.boolean().default(false),
  minPlayers: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
  hostPlayerId: z.string().min(1).optional(),
  hostDisplayName: DisplayNameSchema,
  seatedPlayerIds: z.array(z.string().min(1)).default([]),
  createdAt: z.string().min(1)
});
export type PublicLobbySummary = z.infer<typeof PublicLobbySummarySchema>;

export const RoomSnapshotSchema = z.object({
  roomId: z.string().min(1),
  inviteCode: z.string().min(1),
  name: z.string().min(1),
  visibility: RoomVisibilitySchema,
  requiresApproval: z.boolean().default(false),
  status: RoomStatusSchema,
  hostPlayerId: z.string().min(1),
  presetId: z.string().min(1),
  presetName: z.string().min(1),
  presetVersion: z.string().min(1),
  category: PresetCategorySchema.default("classic"),
  minPlayers: z.number().int().min(1),
  maxPlayers: z.number().int().min(1),
  teamsSupported: z.boolean().default(false),
  teamsEnabled: z.boolean().default(false),
  allowedTeamCounts: z.array(z.number().int().min(2).max(4)).default([2]),
  playersPerTeam: z
    .object({
      min: z.number().int().min(2).max(4),
      max: z.number().int().min(2).max(4)
    })
    .default({ min: 2, max: 3 }),
  houseRuleDefinitions: HouseRuleDefinitionSchema.array(),
  houseRuleOverrides: z.record(HouseRuleValueSchema),
  houseRulesApplied: z.record(HouseRuleValueSchema),
  players: LobbyPlayerSchema.array(),
  spectators: SpectatorSchema.array().default([]),
  pendingJoinRequests: PendingJoinRequestSchema.array().default([]),
  turnTimerSeconds: TurnTimerSecondsSchema.default(0),
  activeTurnDeadline: TurnDeadlineSchema.nullable().default(null),
  activeMatchId: z.string().min(1).nullable(),
  lastMatchResult: MatchResultSchema.nullable(),
  sessionWins: z.record(z.number().int().min(0)).default({}),
  rematchReadyPlayerIds: z.array(z.string()).default([]),
  createdAt: z.string().min(1)
});
export type RoomSnapshot = z.infer<typeof RoomSnapshotSchema>;

export const ListLobbiesResponseSchema = z.object({
  lobbies: PublicLobbySummarySchema.array(),
  activeHumanPlayers: z.number().int().min(0).default(0)
});
export type ListLobbiesResponse = z.infer<typeof ListLobbiesResponseSchema>;
