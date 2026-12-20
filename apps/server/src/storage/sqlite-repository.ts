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
  type ProfileCosmetics,
  type UserRole
} from "@talo/protocol";
import type {
  PlayerCareerStats,
  PresetAuthorInfo,
  StorageRepository,
  StoredUserRecord,
  UserEntitlementRecord
} from "./repository.js";

const DEFAULT_COSMETICS: ProfileCosmetics = {
  feltId: "obsidian-gold",
  cardBackId: "talo-gold-filigree",
  cardFaceId: "classic-ivory",
  avatarBadge: null
};

interface PresetRow {
  id: string;
  share_code: string;
  name: string;
  version: string;
  definition_json: string;
  author_player_id: string | null;
  author_display_name: string | null;
  created_at: string;
  updated_at: string;
}

interface UserRow {
  player_id: string;
  username: string | null;
  password_hash: string | null;
  display_name: string;
  account_kind: string;
  role: string | null;
  equipped_cosmetics_json: string;
  favorite_preset_ids_json: string | null;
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
    definition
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
  return { ...DEFAULT_COSMETICS };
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
    displayName: row.display_name,
    accountKind,
    role,
    equippedCosmetics: parseCosmetics(row.equipped_cosmetics_json),
    favoritePresetIds: parseFavoritePresetIds(row.favorite_preset_ids_json),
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

export class SqliteStorageRepository implements StorageRepository {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    if (dbPath !== ":memory:") {
      this.db.exec("PRAGMA journal_mode = WAL;");
    }
    this.db.exec("PRAGMA foreign_keys = ON;");
    this.initSchema();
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

      CREATE INDEX IF NOT EXISTS idx_custom_presets_share_code
        ON custom_presets (share_code);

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

      CREATE INDEX IF NOT EXISTS idx_match_results_preset_recorded
        ON match_results (preset_id, recorded_at DESC);

      CREATE TABLE IF NOT EXISTS users (
        player_id TEXT PRIMARY KEY,
        username TEXT UNIQUE COLLATE NOCASE,
        password_hash TEXT,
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
    `);

    // Safe migration for pre-Phase-10 SQLite databases missing author columns
    const columns = this.db
      .prepare("PRAGMA table_info(custom_presets)")
      .all() as unknown as TableInfoRow[];
    const colNames = new Set(columns.map((c) => c.name));
    if (!colNames.has("author_player_id")) {
      this.db.exec(
        "ALTER TABLE custom_presets ADD COLUMN author_player_id TEXT;"
      );
    }
    if (!colNames.has("author_display_name")) {
      this.db.exec(
        "ALTER TABLE custom_presets ADD COLUMN author_display_name TEXT;"
      );
    }
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_custom_presets_author
        ON custom_presets (author_player_id);
    `);

    // Safe migration for pre-Phase-11 SQLite databases missing favorite_preset_ids_json
    const userColumns = this.db
      .prepare("PRAGMA table_info(users)")
      .all() as unknown as TableInfoRow[];
    const userColNames = new Set(userColumns.map((c) => c.name));
    if (!userColNames.has("favorite_preset_ids_json")) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN favorite_preset_ids_json TEXT NOT NULL DEFAULT '[]';"
      );
    }
    if (!userColNames.has("role")) {
      this.db.exec(
        "ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user';"
      );
    }
  }

  createPreset(
    definition: GameDefinition,
    shareCode: string,
    author?: PresetAuthorInfo
  ): PresetRecord {
    const validated = GameDefinitionSchema.parse(definition);
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO custom_presets (
        id, share_code, name, version, definition_json, author_player_id, author_display_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      validated.meta.id,
      shareCode.toUpperCase(),
      validated.meta.name,
      validated.meta.version,
      JSON.stringify(validated),
      author?.playerId ?? null,
      author?.displayName ?? null,
      now,
      now
    );

    const created = this.getPresetById(validated.meta.id);
    if (!created) {
      throw new Error(
        `Failed to reload newly created preset '${validated.meta.id}'`
      );
    }
    return created;
  }

  getPresetById(id: string): PresetRecord | null {
    const stmt = this.db.prepare(`
      SELECT id, share_code, name, version, definition_json, author_player_id, author_display_name, created_at, updated_at
      FROM custom_presets
      WHERE id = ?
    `);
    const row = stmt.get(id) as PresetRow | undefined;
    return row ? mapPresetRow(row) : null;
  }

  getPresetByShareCode(shareCode: string): PresetRecord | null {
    const stmt = this.db.prepare(`
      SELECT id, share_code, name, version, definition_json, author_player_id, author_display_name, created_at, updated_at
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
      SELECT id, share_code, name, version, definition_json, author_player_id, author_display_name, created_at, updated_at
      FROM custom_presets
      ORDER BY updated_at DESC, id ASC
    `);
    const rows = stmt.all() as unknown as PresetRow[];
    return rows.map(mapPresetRow);
  }

  updatePreset(id: string, definition: GameDefinition): PresetRecord | null {
    const validated = GameDefinitionSchema.parse(definition);
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      UPDATE custom_presets
      SET name = ?, version = ?, definition_json = ?, updated_at = ?
      WHERE id = ?
    `);
    const result = stmt.run(
      validated.meta.name,
      validated.meta.version,
      JSON.stringify(validated),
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

    const cosmetics = input.defaultCosmetics ?? DEFAULT_COSMETICS;
    this.db
      .prepare(`
        INSERT INTO users (
          player_id, username, password_hash, display_name, account_kind, equipped_cosmetics_json, favorite_preset_ids_json, virtual_bankroll, created_at, updated_at
        ) VALUES (?, NULL, NULL, ?, 'guest', ?, '[]', 1000, ?, ?)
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
    displayName: string;
    defaultCosmetics: ProfileCosmetics;
  }): StoredUserRecord {
    const now = new Date().toISOString();
    const existing = this.getUserById(input.playerId);
    if (existing) {
      this.db
        .prepare(`
          UPDATE users
          SET username = ?, password_hash = ?, display_name = ?, account_kind = 'registered', updated_at = ?
          WHERE player_id = ?
        `)
        .run(
          input.username,
          input.passwordHash,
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
            player_id, username, password_hash, display_name, account_kind, equipped_cosmetics_json, favorite_preset_ids_json, virtual_bankroll, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'registered', ?, '[]', 1000, ?, ?)
        `)
        .run(
          input.playerId,
          input.username,
          input.passwordHash,
          input.displayName,
          JSON.stringify(input.defaultCosmetics),
          now,
          now
        );
    }

    const updated = this.getUserById(input.playerId);
    if (!updated) {
      throw new Error(`Failed to reload registered user '${input.playerId}'`);
    }
    return updated;
  }

  getUserById(playerId: string): StoredUserRecord | null {
    const stmt = this.db.prepare(`
      SELECT player_id, username, password_hash, display_name, account_kind, role, equipped_cosmetics_json, favorite_preset_ids_json, virtual_bankroll, created_at, updated_at
      FROM users
      WHERE player_id = ?
    `);
    const row = stmt.get(playerId) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  getUserByUsername(username: string): StoredUserRecord | null {
    const stmt = this.db.prepare(`
      SELECT player_id, username, password_hash, display_name, account_kind, role, equipped_cosmetics_json, favorite_preset_ids_json, virtual_bankroll, created_at, updated_at
      FROM users
      WHERE username = ? COLLATE NOCASE
    `);
    const row = stmt.get(username.trim()) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  listUsers(): StoredUserRecord[] {
    const stmt = this.db.prepare(`
      SELECT player_id, username, password_hash, display_name, account_kind, role, equipped_cosmetics_json, favorite_preset_ids_json, virtual_bankroll, created_at, updated_at
      FROM users
      ORDER BY CASE WHEN account_kind = 'registered' THEN 0 ELSE 1 END ASC, created_at DESC
    `);
    const rows = stmt.all() as unknown as UserRow[];
    return rows.map(mapUserRow);
  }

  updateUserProfile(
    playerId: string,
    patch: {
      displayName?: string | undefined;
      equippedCosmetics?: ProfileCosmetics | undefined;
      favoritePresetIds?: string[] | undefined;
    }
  ): StoredUserRecord | null {
    const existing = this.getUserById(playerId);
    if (!existing) return null;

    const nextDisplayName = patch.displayName ?? existing.displayName;
    const nextCosmetics = patch.equippedCosmetics ?? existing.equippedCosmetics;
    const nextFavorites =
      patch.favoritePresetIds !== undefined
        ? patch.favoritePresetIds
        : existing.favoritePresetIds;
    const now = new Date().toISOString();

    this.db
      .prepare(`
        UPDATE users
        SET display_name = ?, equipped_cosmetics_json = ?, favorite_preset_ids_json = ?, updated_at = ?
        WHERE player_id = ?
      `)
      .run(
        nextDisplayName,
        JSON.stringify(nextCosmetics),
        JSON.stringify(nextFavorites),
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
  }

  updateUserRole(playerId: string, role: UserRole): StoredUserRecord | null {
    const now = new Date().toISOString();
    const res = this.db
      .prepare("UPDATE users SET role = ?, updated_at = ? WHERE player_id = ?")
      .run(role, now, playerId);
    if (Number(res.changes) === 0) return null;
    return this.getUserById(playerId);
  }

  updateUserPassword(playerId: string, passwordHash: string): boolean {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        "UPDATE users SET password_hash = ?, updated_at = ? WHERE player_id = ?"
      )
      .run(passwordHash, now, playerId);
    return Number(res.changes) > 0;
  }

  deleteUser(
    playerId: string,
    options: { deletePresets?: boolean | undefined } = {}
  ): boolean {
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
  }

  pruneStaleGuests(olderThanDays = 14): number {
    const cutoffIso = new Date(
      Date.now() - Math.max(1, olderThanDays) * 24 * 60 * 60 * 1000
    ).toISOString();
    const matchCounts = this.listAllUserMatchCounts();
    const candidates = this.db
      .prepare(`
        SELECT player_id
        FROM users
        WHERE account_kind = 'guest' AND updated_at < ?
      `)
      .all(cutoffIso) as unknown as Array<{ player_id: string }>;

    let pruned = 0;
    for (const row of candidates) {
      const pid = row.player_id;
      if ((matchCounts[pid] ?? 0) > 0) continue;
      if (this.countCustomPresetsByAuthor(pid) > 0) continue;
      if (this.deleteUser(pid, { deletePresets: false })) {
        pruned += 1;
      }
    }
    return pruned;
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
    const created = generator();
    this.setMeta(key, created);
    return created;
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
    const stmt = this.db.prepare(`
      INSERT INTO match_results (
        match_id, room_id, preset_id, preset_name, rounds_played, started_at, finished_at, recorded_at, result_json
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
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
    const stmt = this.db.prepare(`
      SELECT result_json
      FROM match_results
      ORDER BY recorded_at DESC
    `);
    const rows = stmt.all() as unknown as Array<{ result_json: string }>;

    let matchesPlayed = 0;
    let wins = 0;
    const presetCounts = new Map<string, { name: string; count: number }>();

    for (const row of rows) {
      let parsed: MatchResult;
      try {
        parsed = MatchResultSchema.parse(
          JSON.parse(row.result_json) as unknown
        );
      } catch {
        continue;
      }

      const placement = parsed.placements.find((p) => p.playerId === playerId);
      if (!placement) continue;

      matchesPlayed += 1;
      const teamId = placement.teamId ?? null;
      const teamEntry =
        teamId && parsed.teamPlacements
          ? parsed.teamPlacements.find((t) => t.teamId === teamId)
          : undefined;
      if (teamEntry ? teamEntry.placement === 1 : placement.placement === 1) {
        wins += 1;
      }

      const prev = presetCounts.get(parsed.presetId);
      if (prev) {
        prev.count += 1;
      } else {
        presetCounts.set(parsed.presetId, {
          name: parsed.presetName,
          count: 1
        });
      }
    }

    let favoritePresetName: string | null = null;
    let maxCount = 0;
    for (const entry of presetCounts.values()) {
      if (entry.count > maxCount) {
        maxCount = entry.count;
        favoritePresetName = entry.name;
      }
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
    const stmt = this.db.prepare("SELECT result_json FROM match_results");
    const rows = stmt.all() as unknown as Array<{ result_json: string }>;
    const counts: Record<string, number> = {};
    for (const row of rows) {
      try {
        const parsed = MatchResultSchema.parse(
          JSON.parse(row.result_json) as unknown
        );
        for (const p of parsed.placements) {
          counts[p.playerId] = (counts[p.playerId] ?? 0) + 1;
        }
      } catch {
        continue;
      }
    }
    return counts;
  }

  close(): void {
    this.db.close();
  }
}
