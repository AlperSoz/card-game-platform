import { z } from "zod";

export const DisplayNameSchema = z.string().trim().min(1).max(24);
export type DisplayName = z.infer<typeof DisplayNameSchema>;

export const GuestSessionSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  token: z.string().min(1)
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

export const SocketAuthHandshakeSchema = z.object({
  token: z.string().min(1).optional(),
  displayName: DisplayNameSchema.optional()
});
export type SocketAuthHandshake = z.infer<typeof SocketAuthHandshakeSchema>;
