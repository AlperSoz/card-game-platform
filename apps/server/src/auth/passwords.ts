import {
  randomBytes,
  scrypt as scryptCallback,
  timingSafeEqual
} from "node:crypto";

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_OPTIONS = {
  N: 16384,
  r: 8,
  p: 1
} as const;
const HASH_PREFIX = "scrypt";

function scryptAsync(
  secret: string,
  salt: Buffer,
  keyLength: number
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(secret, salt, keyLength, SCRYPT_OPTIONS, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey as Buffer);
    });
  });
}

// Precomputed dummy hash used to equalize login response timing for unknown usernames.
export const DUMMY_PASSWORD_HASH = `${HASH_PREFIX}$00112233445566778899aabbccddeeff$${"00".repeat(SCRYPT_KEY_LENGTH)}`;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derivedKey = await scryptAsync(password, salt, SCRYPT_KEY_LENGTH);
  return `${HASH_PREFIX}$${salt.toString("hex")}$${derivedKey.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3) return false;
  const [prefix, saltHex, keyHex] = parts;
  if (prefix !== HASH_PREFIX || !saltHex || !keyHex) return false;

  let salt: Buffer;
  let expectedKey: Buffer;
  try {
    salt = Buffer.from(saltHex, "hex");
    expectedKey = Buffer.from(keyHex, "hex");
  } catch {
    return false;
  }

  if (salt.length === 0 || expectedKey.length !== SCRYPT_KEY_LENGTH) {
    return false;
  }

  try {
    const derivedKey = await scryptAsync(password, salt, expectedKey.length);
    if (derivedKey.length !== expectedKey.length) return false;
    return timingSafeEqual(derivedKey, expectedKey);
  } catch {
    return false;
  }
}

const RECOVERY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRecoveryCode(): string {
  const bytes = randomBytes(12);
  let chars = "";
  for (let i = 0; i < bytes.length; i++) {
    chars += RECOVERY_ALPHABET[bytes[i]! % RECOVERY_ALPHABET.length]!;
  }
  return `TALO-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
}

export function normalizeRecoveryCode(raw: string): string {
  return raw.trim().toUpperCase();
}
