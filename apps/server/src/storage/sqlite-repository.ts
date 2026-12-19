import { DatabaseSync } from "node:sqlite";
import {
  GameDefinitionSchema,
  MatchResultSchema,
  type GameDefinition,
  type MatchResult
} from "@talo/engine";
import type { MatchResultRecord, PresetRecord } from "@talo/protocol";
import type { StorageRepository } from "./repository.js";

interface PresetRow {
  id: string;
  share_code: string;
  name: string;
  version: string;
  definition_json: string;
  created_at: string;
  updated_at: string;
}

interface MatchResultRow {
  match_id: string;
  room_id: string;
  recorded_at: string;
  result_json: string;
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
    definition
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
    `);
  }

  createPreset(definition: GameDefinition, shareCode: string): PresetRecord {
    const validated = GameDefinitionSchema.parse(definition);
    const now = new Date().toISOString();
    const stmt = this.db.prepare(`
      INSERT INTO custom_presets (
        id, share_code, name, version, definition_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      validated.meta.id,
      shareCode.toUpperCase(),
      validated.meta.name,
      validated.meta.version,
      JSON.stringify(validated),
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
      SELECT id, share_code, name, version, definition_json, created_at, updated_at
      FROM custom_presets
      WHERE id = ?
    `);
    const row = stmt.get(id) as PresetRow | undefined;
    return row ? mapPresetRow(row) : null;
  }

  getPresetByShareCode(shareCode: string): PresetRecord | null {
    const stmt = this.db.prepare(`
      SELECT id, share_code, name, version, definition_json, created_at, updated_at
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
      SELECT id, share_code, name, version, definition_json, created_at, updated_at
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

  close(): void {
    this.db.close();
  }
}
