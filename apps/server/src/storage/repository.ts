import type { GameDefinition, MatchResult } from "@talo/engine";
import type { MatchResultRecord, PresetRecord } from "@talo/protocol";

export interface StorageRepository {
  createPreset(definition: GameDefinition, shareCode: string): PresetRecord;
  getPresetById(id: string): PresetRecord | null;
  getPresetByShareCode(shareCode: string): PresetRecord | null;
  listCustomPresets(): PresetRecord[];
  updatePreset(id: string, definition: GameDefinition): PresetRecord | null;
  deletePreset(id: string): boolean;

  saveMatchResult(roomId: string, result: MatchResult): MatchResultRecord;
  getMatchResult(matchId: string): MatchResultRecord | null;
  listMatchResults(options?: {
    presetId?: string;
    limit?: number;
  }): MatchResultRecord[];

  close(): void;
}
