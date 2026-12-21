import { randomBytes } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CURRENT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_STATIC_WEB_DIR = path.resolve(CURRENT_DIR, "../../web/dist");

export interface ServerConfig {
  nodeEnv: string;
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
  trustProxy: boolean;
  serveStaticWeb: boolean;
  staticWebDir: string;
  allowClientSeed: boolean;
  enableRateLimit: boolean;
  maxRooms: number;
  maxSpectatorsPerRoom: number;
  logLevel: string;
}

function parseIntegerEnv(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function parseBooleanEnv(
  value: string | undefined,
  fallback: boolean
): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes") {
    return true;
  }
  if (normalized === "false" || normalized === "0" || normalized === "no") {
    return false;
  }
  return fallback;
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
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? "development";
  const isProduction = nodeEnv === "production";
  const envSecret = process.env.TALO_TOKEN_SECRET?.trim();
  const hasExplicitTokenSecret =
    overrides.hasExplicitTokenSecret ??
    (overrides.tokenSecret !== undefined ||
      Boolean(envSecret && envSecret.length > 0));
  const corsRaw = process.env.CORS_ORIGIN?.trim();

  const serveStaticWeb =
    overrides.serveStaticWeb ??
    parseBooleanEnv(process.env.SERVE_STATIC_WEB, false);

  let corsOrigin: boolean | string | string[] = isProduction ? false : true;
  if (corsRaw && corsRaw !== "*") {
    corsOrigin = corsRaw.includes(",")
      ? corsRaw.split(",").map((s) => s.trim())
      : corsRaw;
  } else if (corsRaw === "*" && !isProduction) {
    corsOrigin = true;
  }

  if (
    overrides.corsOrigin === undefined &&
    isProduction &&
    !serveStaticWeb &&
    (!corsRaw || corsRaw === "*")
  ) {
    throw new Error(
      "Production deployment requires an explicit CORS_ORIGIN (or SERVE_STATIC_WEB=true for same-origin serving)."
    );
  }

  return {
    nodeEnv,
    host: overrides.host ?? process.env.HOST ?? (isProduction ? "0.0.0.0" : "127.0.0.1"),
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
      parseIntegerEnv(process.env.BOT_TURN_DELAY_MS, 1350),
    turnTimerScaleMs:
      overrides.turnTimerScaleMs ??
      parseIntegerEnv(process.env.TURN_TIMER_SCALE_MS, 1000),
    pokerAutoNextHandMs:
      overrides.pokerAutoNextHandMs ??
      parseIntegerEnv(process.env.POKER_AUTO_NEXT_HAND_MS, 3200),
    corsOrigin: overrides.corsOrigin ?? corsOrigin,
    trustProxy:
      overrides.trustProxy ??
      parseBooleanEnv(process.env.TRUST_PROXY, isProduction),
    serveStaticWeb,
    staticWebDir:
      overrides.staticWebDir ??
      process.env.STATIC_WEB_DIR?.trim() ??
      DEFAULT_STATIC_WEB_DIR,
    allowClientSeed:
      overrides.allowClientSeed ??
      parseBooleanEnv(process.env.ALLOW_CLIENT_SEED, false),
    enableRateLimit:
      overrides.enableRateLimit ??
      parseBooleanEnv(process.env.ENABLE_RATE_LIMIT, nodeEnv !== "test"),
    maxRooms: overrides.maxRooms ?? parseIntegerEnv(process.env.MAX_ROOMS, 500),
    maxSpectatorsPerRoom:
      overrides.maxSpectatorsPerRoom ??
      parseIntegerEnv(process.env.MAX_SPECTATORS_PER_ROOM, 30),
    logLevel:
      overrides.logLevel ??
      process.env.LOG_LEVEL ??
      (nodeEnv === "test" ? "silent" : "info")
  };
}
