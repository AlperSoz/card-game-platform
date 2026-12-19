import { z } from "zod";
import { CosmeticCatalogItemSchema } from "./cosmetics.js";

export const DisplayNameSchema = z.string().trim().min(1).max(24);
export type DisplayName = z.infer<typeof DisplayNameSchema>;

export const AccountKindSchema = z.enum(["guest", "registered"]);
export type AccountKind = z.infer<typeof AccountKindSchema>;

export const UsernameSchema = z
  .string()
  .trim()
  .min(3)
  .max(20)
  .regex(
    /^[a-zA-Z0-9_-]+$/,
    "Username must be 3–20 characters using letters, numbers, underscores, or hyphens"
  );
export type Username = z.infer<typeof UsernameSchema>;

export const PasswordSchema = z.string().min(8).max(72);
export type Password = z.infer<typeof PasswordSchema>;

export const ProfileCosmeticsSchema = z.object({
  feltId: z.string().min(1),
  cardBackId: z.string().min(1),
  cardFaceId: z.string().min(1),
  avatarBadge: z.string().min(1).nullable().optional()
});
export type ProfileCosmetics = z.infer<typeof ProfileCosmeticsSchema>;

export const UserProfileStatsSchema = z.object({
  matchesPlayed: z.number().int().nonnegative(),
  wins: z.number().int().nonnegative(),
  winRate: z.number().min(0).max(100),
  favoritePresetName: z.string().min(1).nullable()
});
export type UserProfileStats = z.infer<typeof UserProfileStatsSchema>;

export const UserProfileSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  username: z.string().min(1).nullable(),
  accountKind: AccountKindSchema,
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  equippedCosmetics: ProfileCosmeticsSchema,
  unlockedCosmeticIds: z.string().min(1).array(),
  virtualBankroll: z.number().int().nonnegative(),
  stats: UserProfileStatsSchema
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const GuestSessionSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  token: z.string().min(1),
  accountKind: AccountKindSchema.default("guest"),
  username: z.string().nullable().default(null)
});
export type GuestSession = z.infer<typeof GuestSessionSchema>;

export const CreateGuestSessionRequestSchema = z.object({
  displayName: DisplayNameSchema
});
export type CreateGuestSessionRequest = z.infer<
  typeof CreateGuestSessionRequestSchema
>;

export const CreateGuestSessionResponseSchema = GuestSessionSchema;
export type CreateGuestSessionResponse = z.infer<
  typeof CreateGuestSessionResponseSchema
>;

export const RegisterAccountRequestSchema = z.object({
  username: UsernameSchema,
  password: PasswordSchema,
  displayName: DisplayNameSchema
});
export type RegisterAccountRequest = z.infer<
  typeof RegisterAccountRequestSchema
>;

export const LoginAccountRequestSchema = z.object({
  username: z.string().trim().min(1).max(32),
  password: z.string().min(1).max(72)
});
export type LoginAccountRequest = z.infer<typeof LoginAccountRequestSchema>;

export const UpdateProfileRequestSchema = z.object({
  displayName: DisplayNameSchema.optional(),
  equippedCosmetics: ProfileCosmeticsSchema.partial().optional()
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const AuthSessionProfileResponseSchema = z.object({
  session: GuestSessionSchema,
  profile: UserProfileSchema,
  catalog: CosmeticCatalogItemSchema.array().optional(),
  newlyUnlocked: CosmeticCatalogItemSchema.array().default([])
});
export type AuthSessionProfileResponse = z.infer<
  typeof AuthSessionProfileResponseSchema
>;

export const ProfileMeResponseSchema = z.object({
  profile: UserProfileSchema,
  catalog: CosmeticCatalogItemSchema.array(),
  newlyUnlocked: CosmeticCatalogItemSchema.array().default([])
});
export type ProfileMeResponse = z.infer<typeof ProfileMeResponseSchema>;

export const UpdateProfileResponseSchema = z.object({
  profile: UserProfileSchema,
  catalog: CosmeticCatalogItemSchema.array().optional(),
  session: GuestSessionSchema.optional()
});
export type UpdateProfileResponse = z.infer<typeof UpdateProfileResponseSchema>;

export const SocketAuthHandshakeSchema = z.object({
  token: z.string().min(1).optional(),
  displayName: DisplayNameSchema.optional()
});
export type SocketAuthHandshake = z.infer<typeof SocketAuthHandshakeSchema>;
