import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import {
  GameDefinitionSchema,
  MatchResultSchema,
  type GameDefinition,
  type MatchResult
} from "@talo/engine";
import {
  ProfileCosmeticsSchema,
  type AccountKind,
  type MatchResultRecord,
  type PresetRecord,
  type PresetSummary,
  type ProfileCosmetics,
  type UserRole
} from "@talo/protocol";
import { DEFAULT_EQUIPPED_COSMETICS } from "../cosmetics/cosmetics-service.js";
import type {
  AdminAuditLogEntry,
  PlayerCareerStats,
  PresetAuthorInfo,
  StorageRepository,
  StoredFriendshipRecord,
  StoredUserRecord,
  UserEntitlementRecord
} from "./repository.js";

interface PresetRow {
  id: string;
  share_code: string;
  name: string;
  version: string;
  definition_json: string;
  author_player_id: string | null;
  author_display_name: string | null;
  author_username?: string | null;
  play_count: number | null;
  created_at: string;
  updated_at: string;
}

interface FriendshipRow {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: string;
  created_at: string;
  updated_at: string;
}

interface UserRow {
  player_id: string;
  username: string | null;
  password_hash: string | null;
  recovery_code_hash: string | null;
  token_version: number | null;
  admin_demoted_at: string | null;
  display_name: string;
  account_kind: string;
  role: string | null;
  equipped_cosmetics_json: string;
  favorite_preset_ids_json: string | null;
  is_public_profile: number | null;
  virtual_bankroll: number;
  created_at: string;
  updated_at: string;
}

interface EntitlementRow {
  player_id: string;
  cosmetic_id: string;
  source: string;
  granted_at: string;
}

interface MatchResultRow {
  match_id: string;
  room_id: string;
  recorded_at: string;
  result_json: string;
}

interface TableInfoRow {
  name: string;
}

function mapPresetRow(row: PresetRow): PresetRecord {
  const definition = GameDefinitionSchema.parse(
    JSON.parse(row.definition_json) as unknown
  );
  return {
    id: row.id,
    shareCode: row.share_code,
    source: "custom",
    name: definition.meta.name,
    description: definition.meta.description,
    version: definition.meta.version,
    category: definition.meta.category ?? "classic",
    minPlayers: definition.meta.minPlayers,
    maxPlayers: definition.meta.maxPlayers,
    houseRules: definition.houseRules,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    authorPlayerId: row.author_player_id ?? null,
    authorDisplayName: row.author_display_name ?? null,
    authorUsername: row.author_username ?? null,
    likeCount: 0,
    likedByMe: false,
    playCount: typeof row.play_count === "number" ? Math.max(0, row.play_count) : 0,
    definition
  };
}

function mapFriendshipRow(row: FriendshipRow): StoredFriendshipRecord {
  return {
    id: row.id,
    requesterId: row.requester_id,
    addresseeId: row.addressee_id,
    status: row.status === "accepted" ? "accepted" : "pending",
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function parseCosmetics(json: string): ProfileCosmetics {
  try {
    const raw = JSON.parse(json) as unknown;
    const parsed = ProfileCosmeticsSchema.safeParse(raw);
    if (parsed.success) {
      return parsed.data;
    }
  } catch {
    // Fallback below
  }
  return { ...DEFAULT_EQUIPPED_COSMETICS };
}

function parseFavoritePresetIds(json: string | null): string[] {
  if (!json) return [];
  try {
    const raw = JSON.parse(json) as unknown;
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of raw) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (trimmed.length > 0 && !seen.has(trimmed)) {
          seen.add(trimmed);
          result.push(trimmed);
        }
      }
    }
    return result;
  } catch {
    return [];
  }
}

function mapUserRow(row: UserRow): StoredUserRecord {
  const accountKind: AccountKind =
    row.account_kind === "registered" ? "registered" : "guest";
  const role: UserRole = row.role === "admin" ? "admin" : "user";
  return {
    playerId: row.player_id,
    username: row.username ?? null,
    passwordHash: row.password_hash ?? null,
    recoveryCodeHash: row.recovery_code_hash ?? null,
    tokenVersion:
      typeof row.token_version === "number" && row.token_version >= 1
        ? row.token_version
        : 1,
    adminDemotedAt: row.admin_demoted_at ?? null,
    displayName: row.display_name,
    accountKind,
    role,
    equippedCosmetics: parseCosmetics(row.equipped_cosmetics_json),
    favoritePresetIds: parseFavoritePresetIds(row.favorite_preset_ids_json),
    isPublicProfile: Number(row.is_public_profile ?? 0) === 1,
    virtualBankroll: row.virtual_bankroll,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapEntitlementRow(row: EntitlementRow): UserEntitlementRecord {
  return {
    playerId: row.player_id,
    cosmeticId: row.cosmetic_id,
    source: row.source,
    grantedAt: row.granted_at
  };
}

function mapMatchResultRow(row: MatchResultRow): MatchResultRecord {
  const matchResult = MatchResultSchema.parse(
    JSON.parse(row.result_json) as unknown
  );
  return {
    matchId: row.match_id,
    roomId: row.room_id,
    recordedAt: row.recorded_at,
    matchResult
  };
}

const USER_SELECT_COLUMNS =
  "player_id, username, password_hash, recovery_code_hash, token_version, admin_demoted_at, display_name, account_kind, role, equipped_cosmetics_json, favorite_preset_ids_json, is_public_profile, virtual_bankroll, created_at, updated_at";

const PRESET_SELECT_COLUMNS =
  "id, share_code, name, version, definition_json, author_player_id, author_display_name, play_count, created_at, updated_at";

const LATEST_SCHEMA_VERSION = 14;

export class SqliteStorageRepository implements StorageRepository {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.db.exec("PRAGMA busy_timeout = 5000;");
    if (dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
      this.db.exec("PRAGMA synchronous = NORMAL;");
    }
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
  }

  private runInTransaction<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE;");
    try {
      const result = fn();
      this.db.exec("COMMIT;");
      return result;
    } catch (error) {
      this.db.exec("ROLLBACK;");
      throw error;
    }
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS custom_presets (
        id TEXT PRIMARY KEY,
        share_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        version TEXT NOT NULL,
        definition_json TEXT NOT NULL,
        author_player_id TEXT,
        author_display_name TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS match_results (
        match_id TEXT PRIMARY KEY,
        room_id TEXT NOT NULL,
        preset_id TEXT NOT NULL,
        preset_name TEXT NOT NULL,
        rounds_played INTEGER NOT NULL,
        started_at TEXT NOT NULL,
        finished_at TEXT NOT NULL,
        recorded_at TEXT NOT NULL,
        result_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS users (
        player_id TEXT PRIMARY KEY,
        username TEXT UNIQUE COLLATE NOCASE,
        password_hash TEXT,
        recovery_code_hash TEXT,
        token_version INTEGER NOT NULL DEFAULT 1,
        admin_demoted_at TEXT,
        display_name TEXT NOT NULL,
        account_kind TEXT NOT NULL DEFAULT 'guest',
        role TEXT NOT NULL DEFAULT 'user',
        equipped_cosmetics_json TEXT NOT NULL,
        favorite_preset_ids_json TEXT NOT NULL DEFAULT '[]',
        virtual_bankroll INTEGER NOT NULL DEFAULT 1000,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS server_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS user_entitlements (
        player_id TEXT NOT NULL,
        cosmetic_id TEXT NOT NULL,
        source TEXT NOT NULL,
        granted_at TEXT NOT NULL,
        PRIMARY KEY (player_id, cosmetic_id),
        FOREIGN KEY (player_id) REFERENCES users(player_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS match_participants (
        match_id TEXT NOT NULL,
        player_id TEXT NOT NULL,
        preset_id TEXT NOT NULL,
        preset_name TEXT NOT NULL,
        placement INTEGER NOT NULL,
        score REAL NOT NULL,
        won INTEGER NOT NULL,
        recorded_at TEXT NOT NULL,
        PRIMARY KEY (match_id, player_id),
        FOREIGN KEY (match_id) REFERENCES match_results(match_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS admin_audit_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_player_id TEXT NOT NULL,
        action TEXT NOT NULL,
        target_id TEXT NOT NULL,
        details_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS friendships (
        id TEXT PRIMARY KEY,
        requester_id TEXT NOT NULL,
        addressee_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE (requester_id, addressee_id),
        FOREIGN KEY (requester_id) REFERENCES users(player_id) ON DELETE CASCADE,
        FOREIGN KEY (addressee_id) REFERENCES users(player_id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS preset_likes (
        preset_id TEXT NOT NULL,
        player_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (preset_id, player_id),
        FOREIGN KEY (preset_id) REFERENCES custom_presets(id) ON DELETE CASCADE,
        FOREIGN KEY (player_id) REFERENCES users(player_id) ON DELETE CASCADE
      );
    `);

    // Legacy safe column migrations
    const presetCols = this.db
      .prepare("PRAGMA table_info(custom_presets)")
      .all() as unknown as TableInfoRow[];
    const presetColNames = new Set(presetCols.map((c) => c.name));
    if (!presetColNames.has("author_player_id")) {
      this.db.exec(
        "ALTER TABLE custom_presets ADD COLUMN author_player_id TEXT;"
      );
    }
    if (!presetColNames.has("author_display_name")) {
      this.db.exec(
        "ALTER TABLE custom_presets ADD COLUMN author_display_name TEXT;"
      );
    }
    if (!presetColNames.has("play_count")) {
      this.db.exec(
        "ALTER TABLE custom_presets ADD COLUMN play_count INTEGER NOT NULL DEFAULT 0;"
      );
    }

    const userCols = this.db
      .prepare("PRAGMA table_info(users)")
      .all() as unknown as TableInfoRow[];
    const userColNames = new Set(userCols.map((c) => c.name));
    if (!userColNames.has("favorite_preset_ids_json")) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN favorite_preset_ids_json TEXT NOT NULL DEFAULT '[]';"
      );
    }
    if (!userColNames.has("is_public_profile")) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN is_public_profile INTEGER NOT NULL DEFAULT 0;"
      );
    }
    if (!userColNames.has("role")) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';"
      );
    }
    if (!userColNames.has("recovery_code_hash")) {
      this.db.exec("ALTER TABLE users ADD COLUMN recovery_code_hash TEXT;");
    }
    if (!userColNames.has("token_version")) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;"
      );
    }
    if (!userColNames.has("admin_demoted_at")) {
      this.db.exec("ALTER TABLE users ADD COLUMN admin_demoted_at TEXT;");
    }

    // Drop redundant share_code index (UNIQUE constraint creates an autoindex)
    this.db.exec(`
      DROP INDEX IF EXISTS idx_custom_presets_share_code;
      CREATE INDEX IF NOT EXISTS idx_custom_presets_author
        ON custom_presets (author_player_id);
      CREATE INDEX IF NOT EXISTS idx_custom_presets_updated
        ON custom_presets (updated_at DESC, id ASC);
      CREATE INDEX IF NOT EXISTS idx_match_results_preset_recorded
        ON match_results (preset_id, recorded_at DESC);
      CREATE INDEX IF NOT EXISTS idx_match_results_recorded_at
        ON match_results (recorded_at DESC);
      CREATE INDEX IF NOT EXISTS idx_match_participants_player
        ON match_participants (player_id, recorded_at DESC);
      CREATE INDEX IF NOT EXISTS idx_users_kind_updated
        ON users (account_kind, updated_at);
      CREATE INDEX IF NOT EXISTS idx_friendships_requester
        ON friendships (requester_id, status);
      CREATE INDEX IF NOT EXISTS idx_friendships_addressee
        ON friendships (addressee_id, status);
      CREATE INDEX IF NOT EXISTS idx_preset_likes_preset
        ON preset_likes (preset_id);
    `);

    const versionRow = this.db
      .prepare("PRAGMA user_version")
      .get() as { user_version: number } | undefined;
    const currentVersion = versionRow?.user_version ?? 0;
    if (currentVersion < LATEST_SCHEMA_VERSION) {
      this.backfillMatchParticipants();
      this.db.exec(`PRAGMA user_version = ${LATEST_SCHEMA_VERSION};`);
    }
  }

  private backfillMatchParticipants(): void {
    const existingRows = this.db
      .prepare(
        "SELECT match_id, recorded_at, result_json FROM match_results"
      )
      .all() as unknown as Array<{
      match_id: string;
      recorded_at: string;
      result_json: string;
    }>;
    if (existingRows.length === 0) return;

    const insertStmt = this.db.prepare(`
      INSERT OR IGNORE INTO match_participants (
        match_id, player_id, preset_id, preset_name, placement, score, won, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    this.runInTransaction(() => {
      for (const row of existingRows) {
        let parsed: MatchResult;
        try {
          parsed = MatchResultSchema.parse(
            JSON.parse(row.result_json) as unknown
          );
        } catch {
          continue;
        }
        for (const placement of parsed.placements) {
          const teamId = placement.teamId ?? null;
          const teamEntry =
            teamId && parsed.teamPlacements
              ? parsed.teamPlacements.find((t) => t.teamId === teamId)
              : undefined;
          const won = (teamEntry ? teamEntry.placement === 1 : placement.placement === 1)
            ? 1
            : 0;
          insertStmt.run(
            row.match_id,
            placement.playerId,
            parsed.presetId,
            parsed.presetName,
            placement.placement,
            placement.score,
            won,
            row.recorded_at
          );
        }
      }
    });
  }

  createPreset(
    definition: GameDefinition,
    shareCode: string,
    author?: PresetAuthorInfo
  ): PresetRecord {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO custom_presets (
        id, share_code, name, version, definition_json, author_player_id, author_display_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      definition.meta.id,
      shareCode.toUpperCase(),
      definition.meta.name,
      definition.meta.version,
      JSON.stringify(definition),
      author?.playerId ?? null,
      author?.displayName ?? null,
      now,
      now
    );

    const created = this.getPresetById(definition.meta.id);
    if (!created) {
      throw new Error(
        `Failed to reload newly created preset '${definition.meta.id}'`
      );
    }
    return created;
  }

  getPresetById(id: string): PresetRecord | null {
    const stmt = this.db.prepare(`
      SELECT ${PRESET_SELECT_COLUMNS}
      FROM custom_presets
      WHERE id = ?
    `);
    const row = stmt.get(id) as PresetRow | undefined;
    return row ? mapPresetRow(row) : null;
  }

  getPresetByShareCode(shareCode: string): PresetRecord | null {
    const stmt = this.db.prepare(`
      SELECT ${PRESET_SELECT_COLUMNS}
      FROM custom_presets
      WHERE share_code = ?
    `);
    const row = stmt.get(shareCode.trim().toUpperCase()) as
      | PresetRow
      | undefined;
    return row ? mapPresetRow(row) : null;
  }

  listCustomPresets(): PresetRecord[] {
    const stmt = this.db.prepare(`
      SELECT cp.id, cp.share_code, cp.name, cp.version, cp.definition_json, cp.author_player_id, cp.author_display_name, u.username AS author_username, cp.play_count, cp.created_at, cp.updated_at
      FROM custom_presets cp
      LEFT JOIN users u ON u.player_id = cp.author_player_id
      ORDER BY cp.updated_at DESC, cp.id ASC
    `);
    const rows = stmt.all() as unknown as PresetRow[];
    return rows.map(mapPresetRow);
  }

  listCustomPresetSummaries(
    options: { limit?: number | undefined; offset?: number | undefined } = {}
  ): PresetSummary[] {
    const limit = Math.max(1, Math.min(options.limit ?? 200, 500));
    const offset = Math.max(0, options.offset ?? 0);
    const stmt = this.db.prepare(`
      SELECT cp.id, cp.share_code, cp.name, cp.version, cp.definition_json, cp.author_player_id, cp.author_display_name, u.username AS author_username, cp.play_count, cp.created_at, cp.updated_at
      FROM custom_presets cp
      LEFT JOIN users u ON u.player_id = cp.author_player_id
      ORDER BY cp.updated_at DESC, cp.id ASC
      LIMIT ? OFFSET ?
    `);
    const rows = stmt.all(limit, offset) as unknown as PresetRow[];
    const summaries: PresetSummary[] = [];
    for (const row of rows) {
      try {
        // Lightweight metadata extract — avoids running full GameDefinitionSchema.parse()
        // on every custom deck synchronously on GET /api/presets.
        const raw = JSON.parse(row.definition_json) as {
          meta?: {
            name?: string;
            description?: string;
            version?: string;
            category?: "classic" | "casino";
            minPlayers?: number;
            maxPlayers?: number;
          };
          houseRules?: PresetSummary["houseRules"];
        };
        const meta = raw.meta ?? {};
        summaries.push({
          id: row.id,
          shareCode: row.share_code,
          source: "custom",
          name: typeof meta.name === "string" ? meta.name : row.name,
          description:
            typeof meta.description === "string" ? meta.description : "",
          version: typeof meta.version === "string" ? meta.version : row.version,
          category: meta.category === "casino" ? "casino" : "classic",
          minPlayers:
            typeof meta.minPlayers === "number" ? meta.minPlayers : 2,
          maxPlayers:
            typeof meta.maxPlayers === "number" ? meta.maxPlayers : 6,
          houseRules: Array.isArray(raw.houseRules) ? raw.houseRules : [],
          createdAt: row.created_at,
          updatedAt: row.updated_at,
          authorPlayerId: row.author_player_id ?? null,
          authorDisplayName: row.author_display_name ?? null,
          authorUsername: row.author_username ?? null,
          likeCount: 0,
          likedByMe: false,
          playCount:
            typeof row.play_count === "number" ? Math.max(0, row.play_count) : 0
        });
      } catch {
        // Skip corrupted row without crashing catalog listing
      }
    }
    return summaries;
  }

  listCustomPresetsByAuthor(playerId: string): PresetRecord[] {
    const stmt = this.db.prepare(`
      SELECT cp.id, cp.share_code, cp.name, cp.version, cp.definition_json, cp.author_player_id, cp.author_display_name, u.username AS author_username, cp.play_count, cp.created_at, cp.updated_at
      FROM custom_presets cp
      LEFT JOIN users u ON u.player_id = cp.author_player_id
      WHERE cp.author_player_id = ?
      ORDER BY cp.updated_at DESC, cp.id ASC
    `);
    const rows = stmt.all(playerId) as unknown as PresetRow[];
    return rows.map(mapPresetRow);
  }

  incrementPresetPlayCount(presetId: string): void {
    this.db
      .prepare(
        "UPDATE custom_presets SET play_count = play_count + 1 WHERE id = ?"
      )
      .run(presetId);
  }

  togglePresetLike(
    presetId: string,
    playerId: string
  ): { liked: boolean; likeCount: number } {
    return this.runInTransaction(() => {
      const existing = this.db
        .prepare(
          "SELECT 1 as ok FROM preset_likes WHERE preset_id = ? AND player_id = ?"
        )
        .get(presetId, playerId) as { ok: number } | undefined;
      let liked: boolean;
      if (existing) {
        this.db
          .prepare(
            "DELETE FROM preset_likes WHERE preset_id = ? AND player_id = ?"
          )
          .run(presetId, playerId);
        liked = false;
      } else {
        this.db
          .prepare(
            "INSERT INTO preset_likes (preset_id, player_id, created_at) VALUES (?, ?, ?)"
          )
          .run(presetId, playerId, new Date().toISOString());
        liked = true;
      }
      const countRow = this.db
        .prepare(
          "SELECT COUNT(*) as cnt FROM preset_likes WHERE preset_id = ?"
        )
        .get(presetId) as { cnt: number } | undefined;
      return { liked, likeCount: countRow ? Number(countRow.cnt) : 0 };
    });
  }

  getPresetLikeCounts(): Record<string, number> {
    const rows = this.db
      .prepare(
        "SELECT preset_id, COUNT(*) as cnt FROM preset_likes GROUP BY preset_id"
      )
      .all() as unknown as Array<{ preset_id: string; cnt: number }>;
    const counts: Record<string, number> = {};
    for (const row of rows) {
      counts[row.preset_id] = Number(row.cnt);
    }
    return counts;
  }

  getPresetLikeCount(presetId: string): number {
    const row = this.db
      .prepare(
        "SELECT COUNT(*) as cnt FROM preset_likes WHERE preset_id = ?"
      )
      .get(presetId) as { cnt: number } | undefined;
    return row ? Number(row.cnt) : 0;
  }

  listUserLikedPresetIds(playerId: string): string[] {
    const rows = this.db
      .prepare("SELECT preset_id FROM preset_likes WHERE player_id = ?")
      .all(playerId) as unknown as Array<{ preset_id: string }>;
    return rows.map((r) => r.preset_id);
  }

  updatePreset(id: string, definition: GameDefinition): PresetRecord | null {
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      UPDATE custom_presets
      SET name = ?, version = ?, definition_json = ?, updated_at = ?
      WHERE id = ?
    `);
    const result = stmt.run(
      definition.meta.name,
      definition.meta.version,
      JSON.stringify(definition),
      now,
      id
    );
    if (result.changes === 0) {
      return null;
    }
    return this.getPresetById(id);
  }

  deletePreset(id: string): boolean {
    const stmt = this.db.prepare("DELETE FROM custom_presets WHERE id = ?");
    const result = stmt.run(id);
    return result.changes > 0;
  }

  countCustomPresetsByAuthor(playerId: string): number {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as cnt
      FROM custom_presets
      WHERE author_player_id = ?
    `);
    const row = stmt.get(playerId) as { cnt: number } | undefined;
    return row ? Number(row.cnt) : 0;
  }

  listCustomPresetCountsByAuthor(): Record<string, number> {
    const rows = this.db
      .prepare(`
        SELECT author_player_id, COUNT(*) as cnt
        FROM custom_presets
        WHERE author_player_id IS NOT NULL
        GROUP BY author_player_id
      `)
      .all() as unknown as Array<{ author_player_id: string; cnt: number }>;
    const out: Record<string, number> = {};
    for (const row of rows) {
      out[row.author_player_id] = Number(row.cnt);
    }
    return out;
  }

  upsertGuestUser(input: {
    playerId: string;
    displayName: string;
    defaultCosmetics?: ProfileCosmetics;
  }): StoredUserRecord {
    const existing = this.getUserById(input.playerId);
    const now = new Date().toISOString();
    if (existing) {
      if (existing.accountKind === "registered") {
        return existing;
      }
      if (existing.displayName !== input.displayName) {
        this.db
          .prepare(
            "UPDATE users SET display_name = ?, updated_at = ? WHERE player_id = ?"
          )
          .run(input.displayName, now, input.playerId);
        return this.getUserById(input.playerId)!;
      }
      return existing;
    }

    const cosmetics = input.defaultCosmetics ?? DEFAULT_EQUIPPED_COSMETICS;
    this.db
      .prepare(`
        INSERT INTO users (
          player_id, username, password_hash, recovery_code_hash, token_version, admin_demoted_at, display_name, account_kind, equipped_cosmetics_json, favorite_preset_ids_json, virtual_bankroll, created_at, updated_at
        ) VALUES (?, NULL, NULL, NULL, 1, NULL, ?, 'guest', ?, '[]', 1000, ?, ?)
      `)
      .run(
        input.playerId,
        input.displayName,
        JSON.stringify(cosmetics),
        now,
        now
      );

    const created = this.getUserById(input.playerId);
    if (!created) {
      throw new Error(`Failed to reload guest user '${input.playerId}'`);
    }
    return created;
  }

  registerUser(input: {
    playerId: string;
    username: string;
    passwordHash: string;
    recoveryCodeHash?: string | null | undefined;
    displayName: string;
    defaultCosmetics: ProfileCosmetics;
  }): StoredUserRecord {
    const now = new Date().toISOString();
    this.runInTransaction(() => {
      const existing = this.getUserById(input.playerId);
      if (existing) {
        this.db
          .prepare(`
            UPDATE users
            SET username = ?, password_hash = ?, recovery_code_hash = ?, display_name = ?, account_kind = 'registered', token_version = COALESCE(token_version, 1), updated_at = ?
            WHERE player_id = ?
          `)
          .run(
            input.username,
            input.passwordHash,
            input.recoveryCodeHash ?? null,
            input.displayName,
            now,
            input.playerId
          );
        this.db
          .prepare(
            "UPDATE custom_presets SET author_display_name = ? WHERE author_player_id = ?"
          )
          .run(input.displayName, input.playerId);
      } else {
        this.db
          .prepare(`
            INSERT INTO users (
              player_id, username, password_hash, recovery_code_hash, token_version, admin_demoted_at, display_name, account_kind, equipped_cosmetics_json, favorite_preset_ids_json, virtual_bankroll, created_at, updated_at
            ) VALUES (?, ?, ?, ?, 1, NULL, ?, 'registered', ?, '[]', 1000, ?, ?)
          `)
          .run(
            input.playerId,
            input.username,
            input.passwordHash,
            input.recoveryCodeHash ?? null,
            input.displayName,
            JSON.stringify(input.defaultCosmetics),
            now,
            now
          );
      }
    });

    const updated = this.getUserById(input.playerId);
    if (!updated) {
      throw new Error(`Failed to reload registered user '${input.playerId}'`);
    }
    return updated;
  }

  getUserById(playerId: string): StoredUserRecord | null {
    const stmt = this.db.prepare(
      `SELECT ${USER_SELECT_COLUMNS} FROM users WHERE player_id = ?`
    );
    const row = stmt.get(playerId) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  getUsersByIds(playerIds: string[]): StoredUserRecord[] {
    if (playerIds.length === 0) return [];
    const unique = Array.from(new Set(playerIds));
    const placeholders = unique.map(() => "?").join(", ");
    const stmt = this.db.prepare(
      `SELECT ${USER_SELECT_COLUMNS} FROM users WHERE player_id IN (${placeholders})`
    );
    const rows = stmt.all(...unique) as unknown as UserRow[];
    return rows.map(mapUserRow);
  }

  getUserByUsername(username: string): StoredUserRecord | null {
    const stmt = this.db.prepare(
      `SELECT ${USER_SELECT_COLUMNS} FROM users WHERE username = ? COLLATE NOCASE`
    );
    const row = stmt.get(username.trim()) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  listUsers(
    options: {
      limit?: number | undefined;
      offset?: number | undefined;
      search?: string | undefined;
    } = {}
  ): StoredUserRecord[] {
    const limit = Math.max(1, Math.min(options.limit ?? 200, 500));
    const offset = Math.max(0, options.offset ?? 0);
    const search = options.search?.trim();

    if (search && search.length > 0) {
      const pattern = `%${search}%`;
      const rows = this.db
        .prepare(`
          SELECT ${USER_SELECT_COLUMNS}
          FROM users
          WHERE display_name LIKE ? OR username LIKE ? OR player_id LIKE ?
          ORDER BY CASE WHEN account_kind = 'registered' THEN 0 ELSE 1 END ASC, created_at DESC
          LIMIT ? OFFSET ?
        `)
        .all(pattern, pattern, pattern, limit, offset) as unknown as UserRow[];
      return rows.map(mapUserRow);
    }

    const rows = this.db
      .prepare(`
        SELECT ${USER_SELECT_COLUMNS}
        FROM users
        ORDER BY CASE WHEN account_kind = 'registered' THEN 0 ELSE 1 END ASC, created_at DESC
        LIMIT ? OFFSET ?
      `)
      .all(limit, offset) as unknown as UserRow[];
    return rows.map(mapUserRow);
  }

  countUsers(search?: string | undefined): number {
    const trimmed = search?.trim();
    if (trimmed && trimmed.length > 0) {
      const pattern = `%${trimmed}%`;
      const row = this.db
        .prepare(
          "SELECT COUNT(*) as cnt FROM users WHERE display_name LIKE ? OR username LIKE ? OR player_id LIKE ?"
        )
        .get(pattern, pattern, pattern) as { cnt: number } | undefined;
      return row ? Number(row.cnt) : 0;
    }
    const row = this.db
      .prepare("SELECT COUNT(*) as cnt FROM users")
      .get() as { cnt: number } | undefined;
    return row ? Number(row.cnt) : 0;
  }

  updateUserProfile(
    playerId: string,
    patch: {
      displayName?: string | undefined;
      equippedCosmetics?: ProfileCosmetics | undefined;
      favoritePresetIds?: string[] | undefined;
      isPublicProfile?: boolean | undefined;
    }
  ): StoredUserRecord | null {
    return this.runInTransaction(() => {
      const existing = this.getUserById(playerId);
      if (!existing) return null;

      const nextDisplayName = patch.displayName ?? existing.displayName;
      const nextCosmetics = patch.equippedCosmetics ?? existing.equippedCosmetics;
      const nextFavorites =
        patch.favoritePresetIds !== undefined
          ? patch.favoritePresetIds
          : existing.favoritePresetIds;
      const nextPublicProfile =
        patch.isPublicProfile !== undefined
          ? patch.isPublicProfile
          : existing.isPublicProfile;
      const now = new Date().toISOString();

      this.db
        .prepare(`
          UPDATE users
          SET display_name = ?, equipped_cosmetics_json = ?, favorite_preset_ids_json = ?, is_public_profile = ?, updated_at = ?
          WHERE player_id = ?
        `)
        .run(
          nextDisplayName,
          JSON.stringify(nextCosmetics),
          JSON.stringify(nextFavorites),
          nextPublicProfile ? 1 : 0,
          now,
          playerId
        );

      if (patch.displayName && patch.displayName !== existing.displayName) {
        this.db
          .prepare(
            "UPDATE custom_presets SET author_display_name = ? WHERE author_player_id = ?"
          )
          .run(nextDisplayName, playerId);
      }

      return this.getUserById(playerId);
    });
  }

  updateUserRole(
    playerId: string,
    role: UserRole,
    options: { markDemoted?: boolean | undefined } = {}
  ): StoredUserRecord | null {
    const now = new Date().toISOString();
    const demotedAt = role === "admin" ? null : options.markDemoted ? now : undefined;
    if (demotedAt !== undefined) {
      const res = this.db
        .prepare(
          "UPDATE users SET role = ?, admin_demoted_at = ?, updated_at = ? WHERE player_id = ?"
        )
        .run(role, demotedAt, now, playerId);
      if (Number(res.changes) === 0) return null;
    } else {
      const res = this.db
        .prepare("UPDATE users SET role = ?, updated_at = ? WHERE player_id = ?")
        .run(role, now, playerId);
      if (Number(res.changes) === 0) return null;
    }
    return this.getUserById(playerId);
  }

  updateUserPassword(
    playerId: string,
    passwordHash: string,
    options: {
      bumpTokenVersion?: boolean | undefined;
      clearRecoveryCode?: boolean | undefined;
    } = {}
  ): StoredUserRecord | null {
    const now = new Date().toISOString();
    const bump = options.bumpTokenVersion !== false;
    const clearRecovery = options.clearRecoveryCode === true;

    const sql = bump
      ? clearRecovery
        ? "UPDATE users SET password_hash = ?, recovery_code_hash = NULL, token_version = COALESCE(token_version, 1) + 1, updated_at = ? WHERE player_id = ?"
        : "UPDATE users SET password_hash = ?, token_version = COALESCE(token_version, 1) + 1, updated_at = ? WHERE player_id = ?"
      : clearRecovery
        ? "UPDATE users SET password_hash = ?, recovery_code_hash = NULL, updated_at = ? WHERE player_id = ?"
        : "UPDATE users SET password_hash = ?, updated_at = ? WHERE player_id = ?";

    const res = this.db.prepare(sql).run(passwordHash, now, playerId);
    if (Number(res.changes) === 0) return null;
    return this.getUserById(playerId);
  }

  setRecoveryCodeHash(
    playerId: string,
    recoveryCodeHash: string | null
  ): boolean {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        "UPDATE users SET recovery_code_hash = ?, updated_at = ? WHERE player_id = ?"
      )
      .run(recoveryCodeHash, now, playerId);
    return Number(res.changes) > 0;
  }

  incrementTokenVersion(playerId: string): number | null {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        "UPDATE users SET token_version = COALESCE(token_version, 1) + 1, updated_at = ? WHERE player_id = ?"
      )
      .run(now, playerId);
    if (Number(res.changes) === 0) return null;
    return this.getUserById(playerId)?.tokenVersion ?? null;
  }

  logAdminAction(entry: AdminAuditLogEntry): void {
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO admin_audit_log (actor_player_id, action, target_id, details_json, created_at)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(
        entry.actorPlayerId,
        entry.action,
        entry.targetId,
        JSON.stringify(entry.details),
        now
      );
  }

  deleteUser(
    playerId: string,
    options: { deletePresets?: boolean | undefined } = {}
  ): boolean {
    return this.runInTransaction(() => {
      if (options.deletePresets) {
        this.db
          .prepare("DELETE FROM custom_presets WHERE author_player_id = ?")
          .run(playerId);
      } else {
        this.db
          .prepare(
            "UPDATE custom_presets SET author_player_id = NULL, author_display_name = NULL WHERE author_player_id = ?"
          )
          .run(playerId);
      }
      const res = this.db
        .prepare("DELETE FROM users WHERE player_id = ?")
        .run(playerId);
      return Number(res.changes) > 0;
    });
  }

  pruneStaleGuests(olderThanDays = 14): number {
    const cutoffIso = new Date(
      Date.now() - Math.max(1, olderThanDays) * 24 * 60 * 60 * 1000
    ).toISOString();
    const res = this.runInTransaction(() => {
      return this.db
        .prepare(`
          DELETE FROM users
          WHERE account_kind = 'guest'
            AND updated_at < ?
            AND NOT EXISTS (
              SELECT 1 FROM match_participants mp WHERE mp.player_id = users.player_id
            )
            AND NOT EXISTS (
              SELECT 1 FROM custom_presets cp WHERE cp.author_player_id = users.player_id
            )
        `)
        .run(cutoffIso);
    });
    return Number(res.changes);
  }

  getMeta(key: string): string | null {
    const row = this.db
      .prepare("SELECT value FROM server_meta WHERE key = ?")
      .get(key) as { value: string } | undefined;
    return row ? row.value : null;
  }

  setMeta(key: string, value: string): void {
    this.db
      .prepare(`
        INSERT INTO server_meta (key, value) VALUES (?, ?)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value
      `)
      .run(key, value);
  }

  getOrCreateMeta(key: string, generator: () => string): string {
    const existing = this.getMeta(key);
    if (existing !== null && existing.length > 0) {
      return existing;
    }
    const candidate = generator();
    this.db
      .prepare(
        "INSERT OR IGNORE INTO server_meta (key, value) VALUES (?, ?)"
      )
      .run(key, candidate);
    return this.getMeta(key) ?? candidate;
  }

  listUserEntitlements(playerId: string): UserEntitlementRecord[] {
    const stmt = this.db.prepare(`
      SELECT player_id, cosmetic_id, source, granted_at
      FROM user_entitlements
      WHERE player_id = ?
      ORDER BY granted_at ASC, cosmetic_id ASC
    `);
    const rows = stmt.all(playerId) as unknown as EntitlementRow[];
    return rows.map(mapEntitlementRow);
  }

  grantEntitlement(
    playerId: string,
    cosmeticId: string,
    source: string
  ): boolean {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(`
        INSERT OR IGNORE INTO user_entitlements (player_id, cosmetic_id, source, granted_at)
        VALUES (?, ?, ?, ?)
      `)
      .run(playerId, cosmeticId, source, now);
    return Number(result.changes) > 0;
  }

  saveMatchResult(roomId: string, result: MatchResult): MatchResultRecord {
    const validated = MatchResultSchema.parse(result);
    const recordedAt = new Date().toISOString();

    this.runInTransaction(() => {
      this.db
        .prepare(`
          INSERT INTO match_results (
            match_id, room_id, preset_id, preset_name, rounds_played, started_at, finished_at, recorded_at, result_json
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          validated.matchId,
          roomId,
          validated.presetId,
          validated.presetName,
          validated.roundsPlayed,
          validated.startedAt,
          validated.finishedAt,
          recordedAt,
          JSON.stringify(validated)
        );

      const participantStmt = this.db.prepare(`
        INSERT OR REPLACE INTO match_participants (
          match_id, player_id, preset_id, preset_name, placement, score, won, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const placement of validated.placements) {
        const teamId = placement.teamId ?? null;
        const teamEntry =
          teamId && validated.teamPlacements
            ? validated.teamPlacements.find((t) => t.teamId === teamId)
            : undefined;
        const won = (teamEntry ? teamEntry.placement === 1 : placement.placement === 1)
          ? 1
          : 0;
        participantStmt.run(
          validated.matchId,
          placement.playerId,
          validated.presetId,
          validated.presetName,
          placement.placement,
          placement.score,
          won,
          recordedAt
        );
      }
    });

    return {
      matchId: validated.matchId,
      roomId,
      recordedAt,
      matchResult: validated
    };
  }

  getMatchResult(matchId: string): MatchResultRecord | null {
    const stmt = this.db.prepare(`
      SELECT match_id, room_id, recorded_at, result_json
      FROM match_results
      WHERE match_id = ?
    `);
    const row = stmt.get(matchId) as MatchResultRow | undefined;
    return row ? mapMatchResultRow(row) : null;
  }

  listMatchResults(
    options: { presetId?: string; limit?: number } = {}
  ): MatchResultRecord[] {
    const limit = Math.max(1, Math.min(options.limit ?? 50, 200));
    if (options.presetId) {
      const stmt = this.db.prepare(`
        SELECT match_id, room_id, recorded_at, result_json
        FROM match_results
        WHERE preset_id = ?
        ORDER BY recorded_at DESC
        LIMIT ?
      `);
      const rows = stmt.all(
        options.presetId,
        limit
      ) as unknown as MatchResultRow[];
      return rows.map(mapMatchResultRow);
    }

    const stmt = this.db.prepare(`
      SELECT match_id, room_id, recorded_at, result_json
      FROM match_results
      ORDER BY recorded_at DESC
      LIMIT ?
    `);
    const rows = stmt.all(limit) as unknown as MatchResultRow[];
    return rows.map(mapMatchResultRow);
  }

  getPlayerCareerStats(playerId: string): PlayerCareerStats {
    const totals = this.db
      .prepare(`
        SELECT COUNT(*) as matches_played, COALESCE(SUM(won), 0) as wins
        FROM match_participants
        WHERE player_id = ?
      `)
      .get(playerId) as { matches_played: number; wins: number } | undefined;

    const matchesPlayed = totals ? Number(totals.matches_played) : 0;
    const wins = totals ? Number(totals.wins) : 0;

    let favoritePresetName: string | null = null;
    if (matchesPlayed > 0) {
      const fav = this.db
        .prepare(`
          SELECT preset_name, COUNT(*) as cnt
          FROM match_participants
          WHERE player_id = ?
          GROUP BY preset_id, preset_name
          ORDER BY cnt DESC, MAX(recorded_at) DESC
          LIMIT 1
        `)
        .get(playerId) as { preset_name: string; cnt: number } | undefined;
      favoritePresetName = fav?.preset_name ?? null;
    }

    const winRate =
      matchesPlayed > 0 ? Math.round((wins / matchesPlayed) * 100) : 0;

    return {
      matchesPlayed,
      wins,
      winRate,
      favoritePresetName
    };
  }

  listAllUserMatchCounts(): Record<string, number> {
    const rows = this.db
      .prepare(`
        SELECT player_id, COUNT(*) as cnt
        FROM match_participants
        GROUP BY player_id
      `)
      .all() as unknown as Array<{ player_id: string; cnt: number }>;
    const counts: Record<string, number> = {};
    for (const row of rows) {
      counts[row.player_id] = Number(row.cnt);
    }
    return counts;
  }

  listMatchResultsForPlayer(
    playerId: string,
    limit = 20
  ): MatchResultRecord[] {
    const safeLimit = Math.max(1, Math.min(limit, 100));
    const rows = this.db
      .prepare(`
        SELECT m.match_id, m.room_id, m.recorded_at, m.result_json
        FROM match_participants mp
        JOIN match_results m ON m.match_id = mp.match_id
        WHERE mp.player_id = ?
        ORDER BY mp.recorded_at DESC
        LIMIT ?
      `)
      .all(playerId, safeLimit) as unknown as MatchResultRow[];
    return rows.map(mapMatchResultRow);
  }

  getFriendshipBetween(
    playerAId: string,
    playerBId: string
  ): StoredFriendshipRecord | null {
    const row = this.db
      .prepare(`
        SELECT id, requester_id, addressee_id, status, created_at, updated_at
        FROM friendships
        WHERE (requester_id = ? AND addressee_id = ?)
           OR (requester_id = ? AND addressee_id = ?)
        LIMIT 1
      `)
      .get(playerAId, playerBId, playerBId, playerAId) as
      | FriendshipRow
      | undefined;
    return row ? mapFriendshipRow(row) : null;
  }

  getFriendshipById(requestId: string): StoredFriendshipRecord | null {
    const row = this.db
      .prepare(`
        SELECT id, requester_id, addressee_id, status, created_at, updated_at
        FROM friendships
        WHERE id = ?
      `)
      .get(requestId) as FriendshipRow | undefined;
    return row ? mapFriendshipRow(row) : null;
  }

  listFriendshipsForUser(playerId: string): StoredFriendshipRecord[] {
    const rows = this.db
      .prepare(`
        SELECT id, requester_id, addressee_id, status, created_at, updated_at
        FROM friendships
        WHERE requester_id = ? OR addressee_id = ?
        ORDER BY updated_at DESC
      `)
      .all(playerId, playerId) as unknown as FriendshipRow[];
    return rows.map(mapFriendshipRow);
  }

  createFriendRequest(
    requesterId: string,
    addresseeId: string
  ): StoredFriendshipRecord {
    const id = randomUUID();
    const now = new Date().toISOString();
    this.db
      .prepare(`
        INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
        VALUES (?, ?, ?, 'pending', ?, ?)
      `)
      .run(id, requesterId, addresseeId, now, now);
    return {
      id,
      requesterId,
      addresseeId,
      status: "pending",
      createdAt: now,
      updatedAt: now
    };
  }

  acceptFriendRequest(
    requestId: string,
    addresseeId: string
  ): StoredFriendshipRecord | null {
    const now = new Date().toISOString();
    const result = this.db
      .prepare(`
        UPDATE friendships
        SET status = 'accepted', updated_at = ?
        WHERE id = ? AND addressee_id = ? AND status = 'pending'
      `)
      .run(now, requestId, addresseeId);
    if (result.changes === 0) return null;
    return this.getFriendshipById(requestId);
  }

  deleteFriendship(playerId: string, targetOrRequestId: string): boolean {
    const result = this.db
      .prepare(`
        DELETE FROM friendships
        WHERE (requester_id = ? OR addressee_id = ?)
          AND (id = ? OR requester_id = ? OR addressee_id = ?)
      `)
      .run(
        playerId,
        playerId,
        targetOrRequestId,
        targetOrRequestId,
        targetOrRequestId
      );
    return Number(result.changes) > 0;
  }

  ping(): boolean {
    const row = this.db.prepare("SELECT 1 as ok").get() as
      | { ok: number }
      | undefined;
    return row?.ok === 1;
  }

  close(): void {
    this.db.close();
  }
}
