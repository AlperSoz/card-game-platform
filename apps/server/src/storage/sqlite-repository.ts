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
  type ProfileCosmetics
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
  equipped_cosmetics_json: string;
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

function mapUserRow(row: UserRow): StoredUserRecord {
  const accountKind: AccountKind =
    row.account_kind === "registered" ? "registered" : "guest";
  return {
    playerId: row.player_id,
    username: row.username ?? null,
    passwordHash: row.password_hash ?? null,
    displayName: row.display_name,
    accountKind,
    equippedCosmetics: parseCosmetics(row.equipped_cosmetics_json),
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
        equipped_cosmetics_json TEXT NOT NULL,
        virtual_bankroll INTEGER NOT NULL DEFAULT 1000,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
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
          player_id, username, password_hash, display_name, account_kind, equipped_cosmetics_json, virtual_bankroll, created_at, updated_at
        ) VALUES (?, NULL, NULL, ?, 'guest', ?, 1000, ?, ?)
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
            player_id, username, password_hash, display_name, account_kind, equipped_cosmetics_json, virtual_bankroll, created_at, updated_at
          ) VALUES (?, ?, ?, ?, 'registered', ?, 1000, ?, ?)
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
      SELECT player_id, username, password_hash, display_name, account_kind, equipped_cosmetics_json, virtual_bankroll, created_at, updated_at
      FROM users
      WHERE player_id = ?
    `);
    const row = stmt.get(playerId) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  getUserByUsername(username: string): StoredUserRecord | null {
    const stmt = this.db.prepare(`
      SELECT player_id, username, password_hash, display_name, account_kind, equipped_cosmetics_json, virtual_bankroll, created_at, updated_at
      FROM users
      WHERE username = ? COLLATE NOCASE
    `);
    const row = stmt.get(username.trim()) as UserRow | undefined;
    return row ? mapUserRow(row) : null;
  }

  updateUserProfile(
    playerId: string,
    patch: {
      displayName?: string | undefined;
      equippedCosmetics?: ProfileCosmetics | undefined;
    }
  ): StoredUserRecord | null {
    const existing = this.getUserById(playerId);
    if (!existing) return null;

    const nextDisplayName = patch.displayName ?? existing.displayName;
    const nextCosmetics = patch.equippedCosmetics ?? existing.equippedCosmetics;
    const now = new Date().toISOString();

    this.db
      .prepare(`
        UPDATE users
        SET display_name = ?, equipped_cosmetics_json = ?, updated_at = ?
        WHERE player_id = ?
      `)
      .run(nextDisplayName, JSON.stringify(nextCosmetics), now, playerId);

    if (patch.displayName && patch.displayName !== existing.displayName) {
      this.db
        .prepare(
          "UPDATE custom_presets SET author_display_name = ? WHERE author_player_id = ?"
        )
        .run(nextDisplayName, playerId);
    }

    return this.getUserById(playerId);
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
      if (placement.placement === 1) {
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

  close(): void {
    this.db.close();
  }
}
