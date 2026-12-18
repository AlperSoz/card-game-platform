import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { DisplayNameSchema, type GuestSession } from "@talo/protocol";
import { z } from "zod";

const SessionTokenPayloadSchema = z.object({
  playerId: z.string().min(1),
  displayName: DisplayNameSchema,
  issuedAt: z.number().int().nonnegative()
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
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function createGuestSession(
  rawDisplayName: string,
  secret: string
): GuestSession {
  const displayName = DisplayNameSchema.parse(rawDisplayName);
  const playerId = `usr_${randomUUID()}`;
  const token = signSessionToken(
    {
      playerId,
      displayName,
      issuedAt: Date.now()
    },
    secret
  );

  return {
    playerId,
    displayName,
    token
  };
}
