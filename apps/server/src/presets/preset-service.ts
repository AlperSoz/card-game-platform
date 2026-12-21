import { randomInt } from "node:crypto";
import { BUILTIN_PRESETS, type GameDefinition } from "@talo/engine";
import type { PresetRecord, PresetSummary } from "@talo/protocol";
import type {
  PresetAuthorInfo,
  StorageRepository
} from "../storage/repository.js";

const SHARE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const SHARE_CODE_LENGTH = 8;

export class PresetServiceError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "PresetServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function toSummary(record: PresetRecord): PresetSummary {
  return {
    id: record.id,
    shareCode: record.shareCode,
    source: record.source,
    name: record.name,
    description: record.description,
    version: record.version,
    category: record.category,
    minPlayers: record.minPlayers,
    maxPlayers: record.maxPlayers,
    houseRules: record.houseRules,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    authorPlayerId: record.authorPlayerId,
    authorDisplayName: record.authorDisplayName
  };
}

function builtinToRecord(definition: GameDefinition): PresetRecord {
  return {
    id: definition.meta.id,
    shareCode: null,
    source: "builtin",
    name: definition.meta.name,
    description: definition.meta.description,
    version: definition.meta.version,
    category: definition.meta.category ?? "classic",
    minPlayers: definition.meta.minPlayers,
    maxPlayers: definition.meta.maxPlayers,
    houseRules: definition.houseRules,
    createdAt: null,
    updatedAt: null,
    authorPlayerId: null,
    authorDisplayName: null,
    definition
  };
}

function generateShareCode(): string {
  let out = "";
  for (let i = 0; i < SHARE_CODE_LENGTH; i++) {
    out += SHARE_CODE_ALPHABET[randomInt(0, SHARE_CODE_ALPHABET.length)]!;
  }
  return out;
}

export class PresetService {
  constructor(private readonly storage: StorageRepository) {}

  listPresets(): PresetSummary[] {
    const builtins = Object.values(BUILTIN_PRESETS).map((def) =>
      toSummary(builtinToRecord(def))
    );
    const custom = this.storage.listCustomPresets().map(toSummary);
    return [...builtins, ...custom];
  }

  getPreset(idOrShareCode: string): PresetRecord | null {
    const key = idOrShareCode.trim();
    if (!key) return null;

    const builtin = BUILTIN_PRESETS[key];
    if (builtin) {
      return builtinToRecord(builtin);
    }

    const byId = this.storage.getPresetById(key);
    if (byId) {
      return byId;
    }

    return this.storage.getPresetByShareCode(key.toUpperCase());
  }

  createCustomPreset(
    definition: GameDefinition,
    author?: PresetAuthorInfo
  ): PresetRecord {
    const id = definition.meta.id;

    if (BUILTIN_PRESETS[id]) {
      throw new PresetServiceError(
        "BUILTIN_PRESET_CONFLICT",
        `Cannot create custom preset with built-in ID '${id}'`,
        409
      );
    }

    if (this.storage.getPresetById(id)) {
      throw new PresetServiceError(
        "PRESET_ALREADY_EXISTS",
        `Custom preset '${id}' already exists`,
        409
      );
    }

    for (let attempt = 0; attempt < 10; attempt++) {
      const shareCode = generateShareCode();
      if (!this.storage.getPresetByShareCode(shareCode)) {
        return this.storage.createPreset(definition, shareCode, author);
      }
    }

    throw new PresetServiceError(
      "SHARE_CODE_GENERATION_FAILED",
      "Failed to allocate unique preset share code",
      500
    );
  }

  updateCustomPreset(
    id: string,
    definition: GameDefinition,
    requesterPlayerId?: string | null,
    isAdmin = false
  ): PresetRecord | null {
    if (BUILTIN_PRESETS[id]) {
      throw new PresetServiceError(
        "BUILTIN_PRESET_READONLY",
        `Built-in preset '${id}' cannot be modified`,
        403
      );
    }

    if (definition.meta.id !== id) {
      throw new PresetServiceError(
        "PRESET_ID_MISMATCH",
        `Payload meta.id '${definition.meta.id}' must match URL id '${id}'`,
        400
      );
    }

    const existing = this.storage.getPresetById(id);
    if (!existing) {
      return null;
    }

    if (
      !isAdmin &&
      (existing.authorPlayerId === null ||
        existing.authorPlayerId !== requesterPlayerId)
    ) {
      throw new PresetServiceError(
        "NOT_PRESET_OWNER",
        existing.authorPlayerId === null
          ? "Only an administrator can modify unowned presets"
          : "Only the creator of this custom preset can edit it",
        403
      );
    }

    return this.storage.updatePreset(id, definition);
  }

  deleteCustomPreset(
    id: string,
    requesterPlayerId?: string | null,
    isAdmin = false
  ): boolean {
    if (BUILTIN_PRESETS[id]) {
      throw new PresetServiceError(
        "BUILTIN_PRESET_READONLY",
        `Built-in preset '${id}' cannot be deleted`,
        403
      );
    }

    const existing = this.storage.getPresetById(id);
    if (!existing) {
      return false;
    }

    if (
      !isAdmin &&
      (existing.authorPlayerId === null ||
        existing.authorPlayerId !== requesterPlayerId)
    ) {
      throw new PresetServiceError(
        "NOT_PRESET_OWNER",
        existing.authorPlayerId === null
          ? "Only an administrator can delete unowned presets"
          : "Only the creator of this custom preset can delete it",
        403
      );
    }

    return this.storage.deletePreset(id);
  }
}
