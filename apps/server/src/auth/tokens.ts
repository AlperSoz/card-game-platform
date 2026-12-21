import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import {
  AccountKindSchema,
  DisplayNameSchema,
  UserRoleSchema,
  type AccountKind,
  type GuestSession,
  type UserRole
} from "@talo/protocol";
import type { FastifyRequest } from "fastify";
import { z } from "zod";

const DEFAULT_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const SessionTokenPayloadSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  issuedAt: z.number().int().nonnegative(),
  exp: z.number().int().nonnegative().optional(),
  tokenVersion: z.number().int().positive().optional(),
  accountKind: AccountKindSchema.optional(),
  username: z.string().nullable().optional(),
  role: UserRoleSchema.optional()
});

export type SessionTokenPayload = z.infer<typeof SessionTokenPayloadSchema>;

function computeSignature(encodedPayload: string, secret: string): Buffer {
  return createHmac("sha256", secret).update(encodedPayload).digest();
}

export function signSessionToken(
  payload: SessionTokenPayload,
  secret: string
): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = computeSignature(encoded, secret).toString("base64url");
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string
): SessionTokenPayload | null {
  const dotIndex = token.indexOf(".");
  if (dotIndex <= 0 || dotIndex === token.length - 1) {
    return null;
  }

  const encoded = token.slice(0, dotIndex);
  const providedSigB64 = token.slice(dotIndex + 1);
  if (!encoded || !providedSigB64 || providedSigB64.includes(".")) {
    return null;
  }

  let providedSig: Buffer;
  try {
    providedSig = Buffer.from(providedSigB64, "base64url");
  } catch {
    return null;
  }

  const expectedSig = computeSignature(encoded, secret);
  if (providedSig.length !== expectedSig.length) {
    return null;
  }
  if (!timingSafeEqual(providedSig, expectedSig)) {
    return null;
  }

  try {
    const rawJson = Buffer.from(encoded, "base64url").toString("utf8");
    const parsed = JSON.parse(rawJson) as unknown;
    const result = SessionTokenPayloadSchema.safeParse(parsed);
    if (!result.success) return null;
    if (result.data.exp !== undefined && Date.now() > result.data.exp) {
      return null;
    }
    return result.data;
  } catch {
    return null;
  }
}

export function createSessionForUser(
  input: {
    playerId: string;
    displayName: string;
    accountKind: AccountKind;
    username: string | null;
    role?: UserRole | undefined;
    tokenVersion?: number | undefined;
    ttlMs?: number | undefined;
  },
  secret: string
): GuestSession {
  const displayName = DisplayNameSchema.parse(input.displayName);
  const role: UserRole = input.role ?? "user";
  const now = Date.now();
  const ttl = input.ttlMs ?? DEFAULT_TOKEN_TTL_MS;
  const token = signSessionToken(
    {
      playerId: input.playerId,
      displayName,
      issuedAt: now,
      exp: now + ttl,
      tokenVersion: input.tokenVersion ?? 1,
      accountKind: input.accountKind,
      username: input.username,
      role
    },
    secret
  );

  return {
    playerId: input.playerId,
    displayName,
    token,
    accountKind: input.accountKind,
    username: input.username,
    role
  };
}

export function createGuestSession(
  rawDisplayName: string,
  secret: string
): GuestSession {
  const displayName = DisplayNameSchema.parse(rawDisplayName);
  const playerId = `usr_${randomUUID()}`;
  return createSessionForUser(
    {
      playerId,
      displayName,
      accountKind: "guest",
      username: null
    },
    secret
  );
}

export function extractBearerToken(
  request: Pick<FastifyRequest, "headers">
): string | null {
  const header = request.headers.authorization;
  if (typeof header !== "string") return null;
  const trimmed = header.trim();
  if (trimmed.length <= 7) return null;
  if (!trimmed.slice(0, 7).toLowerCase().startsWith("bearer ")) return null;
  const token = trimmed.slice(7).trim();
  return token.length > 0 ? token : null;
}

export function extractSessionFromRequest(
  request: Pick<FastifyRequest, "headers">,
  tokenSecret: string
): SessionTokenPayload | null {
  const token = extractBearerToken(request);
  if (!token) return null;
  return verifySessionToken(token, tokenSecret);
}
