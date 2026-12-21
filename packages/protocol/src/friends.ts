import { z } from "zod";
import { DisplayNameSchema, UserProfileStatsSchema } from "./auth.js";
import { MatchResultRecordSchema, PresetSummarySchema } from "./presets.js";

export const FriendshipStatusSchema = z.enum(["pending", "accepted"]);
export type FriendshipStatus = z.infer<typeof FriendshipStatusSchema>;

export const PlayerRelationshipSchema = z.enum([
  "self",
  "friend",
  "incoming_request",
  "outgoing_request",
  "none"
]);
export type PlayerRelationship = z.infer<typeof PlayerRelationshipSchema>;

export const FriendEntrySchema = z.object({
  playerId: z.string().min(1),
  username: z.string().min(1),
  displayName: DisplayNameSchema,
  isPublicProfile: z.boolean().default(false),
  since: z.string().min(1),
  isOnline: z.boolean().default(false),
  activeRoomId: z.string().min(1).nullable().default(null),
  activeRoomName: z.string().min(1).nullable().default(null),
  activePresetName: z.string().min(1).nullable().default(null)
});
export type FriendEntry = z.infer<typeof FriendEntrySchema>;

export const FriendRequestEntrySchema = z.object({
  requestId: z.string().min(1),
  playerId: z.string().min(1),
  username: z.string().min(1),
  displayName: DisplayNameSchema,
  createdAt: z.string().min(1),
  direction: z.enum(["incoming", "outgoing"])
});
export type FriendRequestEntry = z.infer<typeof FriendRequestEntrySchema>;

export const FriendsListResponseSchema = z.object({
  friends: FriendEntrySchema.array(),
  incomingRequests: FriendRequestEntrySchema.array(),
  outgoingRequests: FriendRequestEntrySchema.array()
});
export type FriendsListResponse = z.infer<typeof FriendsListResponseSchema>;

export const SendFriendRequestBodySchema = z.object({
  username: z.string().trim().min(1).max(32)
});
export type SendFriendRequestBody = z.infer<typeof SendFriendRequestBodySchema>;

export const PublicPlayerProfileResponseSchema = z.object({
  playerId: z.string().min(1),
  username: z.string().min(1),
  displayName: DisplayNameSchema,
  createdAt: z.string().min(1),
  isPublicProfile: z.boolean(),
  relationship: PlayerRelationshipSchema,
  canViewDetails: z.boolean(),
  stats: UserProfileStatsSchema.nullable(),
  recentMatches: MatchResultRecordSchema.array(),
  customPresets: PresetSummarySchema.array()
});
export type PublicPlayerProfileResponse = z.infer<
  typeof PublicPlayerProfileResponseSchema
>;
