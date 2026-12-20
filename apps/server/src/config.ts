import { randomBytes } from "node:crypto";

export interface ServerConfig {
  host: string;
  port: number;
  dbPath: string;
  tokenSecret: string;
  hasExplicitTokenSecret: boolean;
  adminUsernames: string[];
  disconnectGraceMs: number;
  lobbyDisconnectGraceMs: number;
  botTurnDelayMs: number;
  turnTimerScaleMs: number;
  pokerAutoNextHandMs: number;
  corsOrigin: boolean | string | string[];
}

function parseIntegerEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseAdminUsernames(value: string | undefined): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of value.split(",")) {
    const normalized = part.trim().toLowerCase();
    if (normalized.length > 0 && !seen.has(normalized)) {
      seen.add(normalized);
      result.push(normalized);
    }
  }
  return result;
}

export function resolveServerConfig(
  overrides: Partial<ServerConfig> = {}
): ServerConfig {
  const envSecret = process.env.TALO_TOKEN_SECRET?.trim();
  const hasExplicitTokenSecret =
    overrides.hasExplicitTokenSecret ??
    (overrides.tokenSecret !== undefined ||
      Boolean(envSecret && envSecret.length > 0));
  const corsRaw = process.env.CORS_ORIGIN?.trim();

  let corsOrigin: boolean | string | string[] = true;
  if (corsRaw && corsRaw !== "*") {
    corsOrigin = corsRaw.includes(",")
      ? corsRaw.split(",").map((s) => s.trim())
      : corsRaw;
  }

  return {
    host: overrides.host ?? process.env.HOST ?? "127.0.0.1",
    port: overrides.port ?? parseIntegerEnv(process.env.PORT, 3001),
    dbPath: overrides.dbPath ?? process.env.TALO_DB_PATH ?? "./talo.sqlite",
    tokenSecret:
      overrides.tokenSecret ??
      (envSecret && envSecret.length > 0
        ? envSecret
        : randomBytes(32).toString("hex")),
    hasExplicitTokenSecret,
    adminUsernames:
      overrides.adminUsernames ??
      parseAdminUsernames(process.env.TALO_ADMIN_USERNAMES),
    disconnectGraceMs:
      overrides.disconnectGraceMs ??
      parseIntegerEnv(process.env.DISCONNECT_GRACE_MS, 60_000),
    lobbyDisconnectGraceMs:
      overrides.lobbyDisconnectGraceMs ??
      parseIntegerEnv(process.env.LOBBY_DISCONNECT_GRACE_MS, 30_000),
    botTurnDelayMs:
      overrides.botTurnDelayMs ??
      parseIntegerEnv(process.env.BOT_TURN_DELAY_MS, 650),
    turnTimerScaleMs:
      overrides.turnTimerScaleMs ??
      parseIntegerEnv(process.env.TURN_TIMER_SCALE_MS, 1000),
    pokerAutoNextHandMs:
      overrides.pokerAutoNextHandMs ??
      parseIntegerEnv(process.env.POKER_AUTO_NEXT_HAND_MS, 3200),
    corsOrigin: overrides.corsOrigin ?? corsOrigin
  };
}
