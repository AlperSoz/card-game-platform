import type { GameDefinition, MatchResult } from "@talo/engine";
import type {
  AccountKind,
  MatchResultRecord,
  PresetRecord,
  ProfileCosmetics,
  UserProfileStats,
  UserRole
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
  role: UserRole;
  equippedCosmetics: ProfileCosmetics;
  favoritePresetIds: string[];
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
  listUsers(): StoredUserRecord[];
  updateUserProfile(
    playerId: string,
    patch: {
      displayName?: string | undefined;
      equippedCosmetics?: ProfileCosmetics | undefined;
      favoritePresetIds?: string[] | undefined;
    }
  ): StoredUserRecord | null;
  updateUserRole(playerId: string, role: UserRole): StoredUserRecord | null;
  updateUserPassword(playerId: string, passwordHash: string): boolean;
  deleteUser(
    playerId: string,
    options?: { deletePresets?: boolean | undefined }
  ): boolean;
  pruneStaleGuests(olderThanDays?: number): number;

  getMeta(key: string): string | null;
  setMeta(key: string, value: string): void;
  getOrCreateMeta(key: string, generator: () => string): string;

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
  listAllUserMatchCounts(): Record<string, number>;

  close(): void;
}
