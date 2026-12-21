import type {
  CosmeticCatalogItem,
  CosmeticCategory,
  CosmeticMilestoneMetric,
  ProfileCosmetics,
  UserProfile
} from "@talo/protocol";
import type {
  PlayerCareerStats,
  StorageRepository
} from "../storage/repository.js";

export const DEFAULT_EQUIPPED_COSMETICS: ProfileCosmetics = {
  feltId: "obsidian-gold",
  cardBackId: "talo-gold-filigree",
  cardFaceId: "classic-ivory",
  avatarBadge: null
};

export const COSMETIC_CATALOG: readonly CosmeticCatalogItem[] = [
  // Table Felts (5)
  {
    id: "obsidian-gold",
    category: "table_felt",
    name: "Obsidian Gold",
    subtitle: "Talo Signature",
    unlockRule: { type: "free" }
  },
  {
    id: "monte-carlo-emerald",
    category: "table_felt",
    name: "Monte Carlo Emerald",
    subtitle: "Classic Casino Brass",
    unlockRule: { type: "free" }
  },
  {
    id: "smoked-walnut-slate",
    category: "table_felt",
    name: "Smoked Walnut & Slate",
    subtitle: "Espresso Lounge",
    unlockRule: { type: "free" }
  },
  {
    id: "midnight-sapphire",
    category: "table_felt",
    name: "Midnight Sapphire",
    subtitle: "Private Salon Navy",
    unlockRule: {
      type: "registered_account",
      label: "Free with Account"
    }
  },
  {
    id: "royal-velvet-burgundy",
    category: "table_felt",
    name: "Royal Velvet Burgundy",
    subtitle: "High-Roller Club",
    unlockRule: {
      type: "milestone",
      metric: "matches_played",
      threshold: 1,
      label: "Play 1 match"
    }
  },

  // Card Backs (4)
  {
    id: "talo-gold-filigree",
    category: "card_back",
    name: "Talo Gold Filigree",
    subtitle: "Art Deco Charcoal",
    unlockRule: { type: "free" }
  },
  {
    id: "celestial-midnight",
    category: "card_back",
    name: "Celestial Midnight",
    subtitle: "Astral Indigo",
    unlockRule: { type: "free" }
  },
  {
    id: "royal-crimson-crest",
    category: "card_back",
    name: "Royal Crimson Crest",
    subtitle: "Burgundy Heraldic",
    unlockRule: {
      type: "milestone",
      metric: "wins",
      threshold: 1,
      label: "Win 1 match"
    }
  },
  {
    id: "emerald-guilloche",
    category: "card_back",
    name: "Emerald Guilloché",
    subtitle: "Vintage Casino",
    unlockRule: {
      type: "milestone",
      metric: "custom_presets_created",
      threshold: 1,
      label: "Create a Studio game"
    }
  },

  // Card Faces (4)
  {
    id: "classic-ivory",
    category: "card_face",
    name: "Classic Ivory",
    subtitle: "Default Linen",
    unlockRule: { type: "free" }
  },
  {
    id: "tournament-4color",
    category: "card_face",
    name: "Tournament 4-Color",
    subtitle: "Jumbo High-Contrast",
    unlockRule: { type: "free" }
  },
  {
    id: "noir-slate",
    category: "card_face",
    name: "Noir Slate",
    subtitle: "Low-Glare Dark",
    unlockRule: {
      type: "registered_account",
      label: "Free with Account"
    }
  },
  {
    id: "royal-gilded",
    category: "card_face",
    name: "Royal Gilded",
    subtitle: "Illustrated Courts",
    unlockRule: {
      type: "milestone",
      metric: "wins",
      threshold: 3,
      label: "Win 3 matches"
    }
  }
] as const;

const CATALOG_BY_ID = new Map<string, CosmeticCatalogItem>(
  COSMETIC_CATALOG.map((item) => [item.id, item])
);

export class CosmeticsServiceError extends Error {
  readonly code: string;
  readonly statusCode: number;

  constructor(code: string, message: string, statusCode: number) {
    super(message);
    this.name = "CosmeticsServiceError";
    this.code = code;
    this.statusCode = statusCode;
  }
}

function readMetricValue(
  metric: CosmeticMilestoneMetric,
  stats: PlayerCareerStats,
  presetsCreated: number
): number {
  switch (metric) {
    case "matches_played":
      return stats.matchesPlayed;
    case "wins":
      return stats.wins;
    case "custom_presets_created":
      return presetsCreated;
  }
}

function describeUnlockHint(item: CosmeticCatalogItem): string {
  if (item.unlockRule.type === "free") return "Unlocked for everyone";
  return item.unlockRule.label;
}

export class CosmeticsService {
  constructor(private readonly storage: StorageRepository) {}

  getCatalogItem(id: string): CosmeticCatalogItem | null {
    return CATALOG_BY_ID.get(id) ?? null;
  }

  evaluateAndGrantUnlocks(
    playerId: string,
    precomputed?: { stats: PlayerCareerStats; presetsCreated: number }
  ): CosmeticCatalogItem[] {
    const user = this.storage.getUserById(playerId);
    if (!user) return [];

    const stats = precomputed?.stats ?? this.storage.getPlayerCareerStats(playerId);
    const presetsCreated =
      precomputed?.presetsCreated ??
      this.storage.countCustomPresetsByAuthor(playerId);
    const newlyUnlocked: CosmeticCatalogItem[] = [];

    for (const item of COSMETIC_CATALOG) {
      if (item.unlockRule.type === "free") continue;

      if (item.unlockRule.type === "registered_account") {
        if (user.accountKind === "registered") {
          const granted = this.storage.grantEntitlement(
            playerId,
            item.id,
            "registered_account"
          );
          if (granted) {
            newlyUnlocked.push({ ...item, isUnlocked: true, progress: null });
          }
        }
        continue;
      }

      const current = readMetricValue(
        item.unlockRule.metric,
        stats,
        presetsCreated
      );
      if (current >= item.unlockRule.threshold) {
        const granted = this.storage.grantEntitlement(
          playerId,
          item.id,
          `milestone:${item.unlockRule.metric}:${item.unlockRule.threshold}`
        );
        if (granted) {
          newlyUnlocked.push({
            ...item,
            isUnlocked: true,
            progress: {
              current: Math.min(current, item.unlockRule.threshold),
              target: item.unlockRule.threshold
            }
          });
        }
      }
    }

    return newlyUnlocked;
  }

  getUnlockedIds(playerId: string): Set<string> {
    const unlocked = new Set<string>();
    for (const item of COSMETIC_CATALOG) {
      if (item.unlockRule.type === "free") {
        unlocked.add(item.id);
      }
    }
    for (const ent of this.storage.listUserEntitlements(playerId)) {
      if (CATALOG_BY_ID.has(ent.cosmeticId)) {
        unlocked.add(ent.cosmeticId);
      }
    }
    return unlocked;
  }

  buildAnnotatedCatalog(
    playerId: string,
    precomputed?: { stats: PlayerCareerStats; presetsCreated: number }
  ): {
    catalog: CosmeticCatalogItem[];
    unlockedIds: string[];
    stats: PlayerCareerStats;
  } {
    const stats = precomputed?.stats ?? this.storage.getPlayerCareerStats(playerId);
    const presetsCreated =
      precomputed?.presetsCreated ??
      this.storage.countCustomPresetsByAuthor(playerId);
    const unlockedSet = this.getUnlockedIds(playerId);

    const catalog: CosmeticCatalogItem[] = COSMETIC_CATALOG.map((item) => {
      const isUnlocked = unlockedSet.has(item.id);
      if (item.unlockRule.type === "milestone") {
        const rawCurrent = readMetricValue(
          item.unlockRule.metric,
          stats,
          presetsCreated
        );
        return {
          ...item,
          isUnlocked,
          progress: {
            current: Math.min(rawCurrent, item.unlockRule.threshold),
            target: item.unlockRule.threshold
          }
        };
      }
      return {
        ...item,
        isUnlocked,
        progress: null
      };
    });

    return {
      catalog,
      unlockedIds: Array.from(unlockedSet),
      stats
    };
  }

  buildProfileAndCatalog(playerId: string): {
    profile: UserProfile;
    catalog: CosmeticCatalogItem[];
    newlyUnlocked: CosmeticCatalogItem[];
  } {
    const stats = this.storage.getPlayerCareerStats(playerId);
    const presetsCreated = this.storage.countCustomPresetsByAuthor(playerId);
    const precomputed = { stats, presetsCreated };
    const newlyUnlocked = this.evaluateAndGrantUnlocks(playerId, precomputed);
    const user = this.storage.getUserById(playerId);
    if (!user) {
      throw new CosmeticsServiceError(
        "USER_NOT_FOUND",
        `User '${playerId}' was not found`,
        404
      );
    }

    const { catalog, unlockedIds } = this.buildAnnotatedCatalog(
      playerId,
      precomputed
    );
    const unlockedSet = new Set(unlockedIds);

    const equippedCosmetics: ProfileCosmetics = {
      feltId: unlockedSet.has(user.equippedCosmetics.feltId)
        ? user.equippedCosmetics.feltId
        : DEFAULT_EQUIPPED_COSMETICS.feltId,
      cardBackId: unlockedSet.has(user.equippedCosmetics.cardBackId)
        ? user.equippedCosmetics.cardBackId
        : DEFAULT_EQUIPPED_COSMETICS.cardBackId,
      cardFaceId: unlockedSet.has(user.equippedCosmetics.cardFaceId)
        ? user.equippedCosmetics.cardFaceId
        : DEFAULT_EQUIPPED_COSMETICS.cardFaceId,
      avatarBadge: user.equippedCosmetics.avatarBadge ?? null
    };

    const profile: UserProfile = {
      playerId: user.playerId,
      displayName: user.displayName,
      username: user.username,
      accountKind: user.accountKind,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      equippedCosmetics,
      unlockedCosmeticIds: unlockedIds,
      favoritePresetIds: user.favoritePresetIds,
      isPublicProfile: user.isPublicProfile,
      virtualBankroll: user.virtualBankroll,
      stats
    };

    return { profile, catalog, newlyUnlocked };
  }

  validateEquippedCosmetics(
    playerId: string,
    current: ProfileCosmetics,
    patch: {
      feltId?: string | undefined;
      cardBackId?: string | undefined;
      cardFaceId?: string | undefined;
      avatarBadge?: string | null | undefined;
    }
  ): ProfileCosmetics {
    this.evaluateAndGrantUnlocks(playerId);
    const unlockedSet = this.getUnlockedIds(playerId);

    const checks: Array<{
      field: "feltId" | "cardBackId" | "cardFaceId";
      category: CosmeticCategory;
      value: string | undefined;
    }> = [
      { field: "feltId", category: "table_felt", value: patch.feltId },
      { field: "cardBackId", category: "card_back", value: patch.cardBackId },
      { field: "cardFaceId", category: "card_face", value: patch.cardFaceId }
    ];

    const next: ProfileCosmetics = { ...current };

    for (const check of checks) {
      if (check.value === undefined) continue;
      const item = CATALOG_BY_ID.get(check.value);
      if (!item || item.category !== check.category) {
        throw new CosmeticsServiceError(
          "INVALID_COSMETIC",
          `Unknown ${check.category} cosmetic '${check.value}'`,
          400
        );
      }
      if (!unlockedSet.has(item.id)) {
        throw new CosmeticsServiceError(
          "COSMETIC_LOCKED",
          `'${item.name}' is locked. Unlock requirement: ${describeUnlockHint(item)}.`,
          403
        );
      }
      next[check.field] = item.id;
    }

    if (patch.avatarBadge !== undefined) {
      const allowedBadges = new Set([
        "crown",
        "spade",
        "heart",
        "diamond",
        "club",
        "star",
        "flame",
        "shield"
      ]);
      if (
        patch.avatarBadge !== null &&
        !allowedBadges.has(patch.avatarBadge)
      ) {
        throw new CosmeticsServiceError(
          "INVALID_COSMETIC",
          `Unknown avatar badge '${patch.avatarBadge}'`,
          400
        );
      }
      next.avatarBadge = patch.avatarBadge;
    }

    return next;
  }
}
