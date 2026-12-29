import { z } from "zod";
import {
  AvatarConfigPatchSchema,
  AvatarConfigSchema,
  CosmeticCatalogItemSchema,
  DEFAULT_AVATAR_CONFIG
} from "./cosmetics.js";

export const DisplayNameSchema = z.string().trim().min(1).max(24);
export type DisplayName = z.infer<typeof DisplayNameSchema>;

export const AccountKindSchema = z.enum(["guest", "registered"]);
export type AccountKind = z.infer<typeof AccountKindSchema>;

export const UserRoleSchema = z.enum(["user", "admin"]);
export type UserRole = z.infer<typeof UserRoleSchema>;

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

export const RecoveryCodeSchema = z.string().trim().min(8).max(64);
export type RecoveryCode = z.infer<typeof RecoveryCodeSchema>;

export const ProfileCosmeticsSchema = z.object({
  feltId: z.string().min(1).max(64),
  cardBackId: z.string().min(1).max(64),
  cardFaceId: z.string().min(1).max(64),
  avatarBadge: z.string().min(1).max(32).nullable().optional(),
  avatar: AvatarConfigSchema.default({ ...DEFAULT_AVATAR_CONFIG })
});
export type ProfileCosmetics = z.infer<typeof ProfileCosmeticsSchema>;

export const ProfileCosmeticsPatchSchema = z.object({
  feltId: z.string().min(1).max(64).optional(),
  cardBackId: z.string().min(1).max(64).optional(),
  cardFaceId: z.string().min(1).max(64).optional(),
  avatarBadge: z.string().min(1).max(32).nullable().optional(),
  avatar: AvatarConfigPatchSchema.optional()
});
export type ProfileCosmeticsPatch = z.infer<typeof ProfileCosmeticsPatchSchema>;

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
  role: UserRoleSchema.default("user"),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
  equippedCosmetics: ProfileCosmeticsSchema,
  unlockedCosmeticIds: z.string().min(1).array(),
  favoritePresetIds: z.string().min(1).array().default([]),
  isPublicProfile: z.boolean().default(false),
  virtualBankroll: z.number().int().nonnegative(),
  stats: UserProfileStatsSchema
});
export type UserProfile = z.infer<typeof UserProfileSchema>;

export const GuestSessionSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  token: z.string().min(1),
  accountKind: AccountKindSchema.default("guest"),
  username: z.string().nullable().default(null),
  role: UserRoleSchema.default("user")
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
  equippedCosmetics: ProfileCosmeticsPatchSchema.optional(),
  favoritePresetIds: z.string().min(1).max(64).array().max(100).optional(),
  isPublicProfile: z.boolean().optional()
});
export type UpdateProfileRequest = z.infer<typeof UpdateProfileRequestSchema>;

export const AuthSessionProfileResponseSchema = z.object({
  session: GuestSessionSchema,
  profile: UserProfileSchema,
  catalog: CosmeticCatalogItemSchema.array().optional(),
  newlyUnlocked: CosmeticCatalogItemSchema.array().default([]),
  recoveryCode: z.string().min(1).optional()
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
  token: z.string().min(1).max(2048).optional(),
  displayName: DisplayNameSchema.optional()
});
export type SocketAuthHandshake = z.infer<typeof SocketAuthHandshakeSchema>;

export const AdminUserSummarySchema = z.object({
  playerId: z.string().min(1),
  username: z.string().min(1).nullable(),
  displayName: DisplayNameSchema,
  accountKind: AccountKindSchema,
  role: UserRoleSchema,
  presetCount: z.number().int().nonnegative(),
  matchesPlayed: z.number().int().nonnegative(),
  virtualBankroll: z.number().int().nonnegative(),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1)
});
export type AdminUserSummary = z.infer<typeof AdminUserSummarySchema>;

export const AdminListUsersResponseSchema = z.object({
  users: AdminUserSummarySchema.array(),
  total: z.number().int().nonnegative().optional(),
  limit: z.number().int().positive().optional(),
  offset: z.number().int().nonnegative().optional()
});
export type AdminListUsersResponse = z.infer<
  typeof AdminListUsersResponseSchema
>;

export const AdminUpdateUserRoleRequestSchema = z.object({
  role: UserRoleSchema
});
export type AdminUpdateUserRoleRequest = z.infer<
  typeof AdminUpdateUserRoleRequestSchema
>;

export const ChangePasswordRequestSchema = z.object({
  currentPassword: z.string().min(1).max(72),
  newPassword: PasswordSchema
});
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const ResetPasswordRequestSchema = z.object({
  username: z.string().trim().min(1).max(32),
  recoveryCode: RecoveryCodeSchema,
  newPassword: PasswordSchema
});
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequestSchema>;

export const RotateRecoveryCodeResponseSchema = z.object({
  recoveryCode: z.string().min(1)
});
export type RotateRecoveryCodeResponse = z.infer<
  typeof RotateRecoveryCodeResponseSchema
>;

export const DeleteMyAccountRequestSchema = z.object({
  password: z.string().max(72).optional()
});
export type DeleteMyAccountRequest = z.infer<
  typeof DeleteMyAccountRequestSchema
>;
