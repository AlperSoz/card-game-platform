import type { GameDefinition, MatchResult } from "@talo/engine";
import type {
  AccountKind,
  MatchResultRecord,
  PresetRecord,
  ProfileCosmetics,
  UserProfileStats
} from "@talo/protocol";

export interface PresetAuthorInfo {
  playerId: string;
  displayName: string;
}

export interface StoredUserRecord {
  playerId: string;
  username: string | null;
  passwordHash: string | null;
  displayName: string;
  accountKind: AccountKind;
  equippedCosmetics: ProfileCosmetics;
  virtualBankroll: number;
  createdAt: string;
  updatedAt: string;
}

export interface UserEntitlementRecord {
  playerId: string;
  cosmeticId: string;
  source: string;
  grantedAt: string;
}

export type PlayerCareerStats = UserProfileStats;

export interface StorageRepository {
  createPreset(
    definition: GameDefinition,
    shareCode: string,
    author?: PresetAuthorInfo
  ): PresetRecord;
  getPresetById(id: string): PresetRecord | null;
  getPresetByShareCode(shareCode: string): PresetRecord | null;
  listCustomPresets(): PresetRecord[];
  updatePreset(id: string, definition: GameDefinition): PresetRecord | null;
  deletePreset(id: string): boolean;
  countCustomPresetsByAuthor(playerId: string): number;

  upsertGuestUser(input: {
    playerId: string;
    displayName: string;
    defaultCosmetics?: ProfileCosmetics;
  }): StoredUserRecord;
  registerUser(input: {
    playerId: string;
    username: string;
    passwordHash: string;
    displayName: string;
    defaultCosmetics: ProfileCosmetics;
  }): StoredUserRecord;
  getUserById(playerId: string): StoredUserRecord | null;
  getUserByUsername(username: string): StoredUserRecord | null;
  updateUserProfile(
    playerId: string,
    patch: {
      displayName?: string | undefined;
      equippedCosmetics?: ProfileCosmetics | undefined;
    }
  ): StoredUserRecord | null;

  listUserEntitlements(playerId: string): UserEntitlementRecord[];
  grantEntitlement(
    playerId: string,
    cosmeticId: string,
    source: string
  ): boolean;

  saveMatchResult(roomId: string, result: MatchResult): MatchResultRecord;
  getMatchResult(matchId: string): MatchResultRecord | null;
  listMatchResults(options?: {
    presetId?: string;
    limit?: number;
  }): MatchResultRecord[];
  getPlayerCareerStats(playerId: string): PlayerCareerStats;

  close(): void;
}
