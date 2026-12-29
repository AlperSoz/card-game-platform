import {
  DEFAULT_AVATAR_CONFIG,
  type AvatarConfig,
  type AvatarConfigPatch,
  type CosmeticCatalogItem,
  type CosmeticCategory,
  type CosmeticMilestoneMetric,
  type ProfileCosmetics,
  type UserProfile
} from "@talo/protocol";
import type {
  PlayerCareerStats,
  StorageRepository
} from "../storage/repository.js";

export const DEFAULT_EQUIPPED_COSMETICS: ProfileCosmetics = {
  feltId: "obsidian-gold",
  cardBackId: "talo-gold-filigree",
  cardFaceId: "classic-ivory",
  avatarBadge: null,
  avatar: { ...DEFAULT_AVATAR_CONFIG }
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
  },

  // Avatar Base Skin Tones (5 — all free)
  {
    id: "base-warm-ivory",
    category: "avatar_base",
    name: "Warm Ivory",
    subtitle: "Skin Tone",
    unlockRule: { type: "free" }
  },
  {
    id: "base-cool-porcelain",
    category: "avatar_base",
    name: "Cool Porcelain",
    subtitle: "Skin Tone",
    unlockRule: { type: "free" }
  },
  {
    id: "base-golden-olive",
    category: "avatar_base",
    name: "Golden Olive",
    subtitle: "Skin Tone",
    unlockRule: { type: "free" }
  },
  {
    id: "base-amber-bronze",
    category: "avatar_base",
    name: "Amber Bronze",
    subtitle: "Skin Tone",
    unlockRule: { type: "free" }
  },
  {
    id: "base-rich-espresso",
    category: "avatar_base",
    name: "Rich Espresso",
    subtitle: "Skin Tone",
    unlockRule: { type: "free" }
  },
  {
    id: "base-noir-fox",
    category: "avatar_base",
    name: "Red Fox",
    subtitle: "Lounge Animal",
    unlockRule: { type: "free" }
  },
  {
    id: "base-noir-hound",
    category: "avatar_base",
    name: "Doberman Hound",
    subtitle: "Lounge Animal",
    unlockRule: { type: "free" }
  },
  {
    id: "base-noir-panther",
    category: "avatar_base",
    name: "Noir Panther",
    subtitle: "Lounge Animal",
    unlockRule: { type: "free" }
  },

  // Avatar Outfits (6)
  {
    id: "outfit-charcoal-blazer",
    category: "avatar_outfit",
    name: "Charcoal Blazer",
    subtitle: "Lounge Tailored",
    unlockRule: { type: "free" }
  },
  {
    id: "outfit-ivory-vest",
    category: "avatar_outfit",
    name: "Ivory Waistcoat",
    subtitle: "Classic Deco",
    unlockRule: { type: "free" }
  },
  {
    id: "outfit-noir-turtleneck",
    category: "avatar_outfit",
    name: "Noir Turtleneck",
    subtitle: "Minimalist Velvet",
    unlockRule: { type: "free" }
  },
  {
    id: "outfit-emerald-jacket",
    category: "avatar_outfit",
    name: "Emerald Smoking Jacket",
    subtitle: "Salon Brass Trim",
    unlockRule: {
      type: "registered_account",
      label: "Free with Account"
    }
  },
  {
    id: "outfit-crimson-tux",
    category: "avatar_outfit",
    name: "Crimson Velvet Tux",
    subtitle: "High-Roller Club",
    unlockRule: {
      type: "milestone",
      metric: "matches_played",
      threshold: 1,
      label: "Play 1 match"
    }
  },
  {
    id: "outfit-gilded-coat",
    category: "avatar_outfit",
    name: "Gilded High-Roller",
    subtitle: "Gold Brocade",
    unlockRule: {
      type: "milestone",
      metric: "wins",
      threshold: 3,
      label: "Win 3 matches"
    }
  },

  // Avatar Hairstyles (7)
  {
    id: "hair-slicked-back",
    category: "avatar_hair",
    name: "Slicked Back",
    subtitle: "Classic Lounge",
    unlockRule: { type: "free" }
  },
  {
    id: "hair-cropped-fade",
    category: "avatar_hair",
    name: "Cropped Fade",
    subtitle: "Sharp Taper",
    unlockRule: { type: "free" }
  },
  {
    id: "hair-wavy-bob",
    category: "avatar_hair",
    name: "Velvet Bob",
    subtitle: "Soft Framed",
    unlockRule: { type: "free" }
  },
  {
    id: "hair-swept-quiff",
    category: "avatar_hair",
    name: "Swept Quiff",
    subtitle: "Brushed Volume",
    unlockRule: { type: "free" }
  },
  {
    id: "hair-shoulder-waves",
    category: "avatar_hair",
    name: "Lounge Waves",
    subtitle: "Flowing Length",
    unlockRule: { type: "free" }
  },
  {
    id: "hair-silver-pompadour",
    category: "avatar_hair",
    name: "Silver Pompadour",
    subtitle: "Distinguished Gray",
    unlockRule: {
      type: "registered_account",
      label: "Free with Account"
    }
  },
  {
    id: "hair-deco-waves",
    category: "avatar_hair",
    name: "Deco Finger Waves",
    subtitle: "Studio Signature",
    unlockRule: {
      type: "milestone",
      metric: "custom_presets_created",
      threshold: 1,
      label: "Create a Studio game"
    }
  },

  // Avatar Eyewear (6)
  {
    id: "eyewear-none",
    category: "avatar_eyewear",
    name: "None",
    subtitle: "Bare Eyes",
    unlockRule: { type: "free" }
  },
  {
    id: "eyewear-gold-rounds",
    category: "avatar_eyewear",
    name: "Gold Round Frames",
    subtitle: "Wire Opticals",
    unlockRule: { type: "free" }
  },
  {
    id: "eyewear-tortoise-browline",
    category: "avatar_eyewear",
    name: "Tortoise Browline",
    subtitle: "Clubmaster",
    unlockRule: { type: "free" }
  },
  {
    id: "eyewear-amber-aviators",
    category: "avatar_eyewear",
    name: "Amber Lounge Tints",
    subtitle: "Warm Shades",
    unlockRule: {
      type: "registered_account",
      label: "Free with Account"
    }
  },
  {
    id: "eyewear-brass-monocle",
    category: "avatar_eyewear",
    name: "Brass Monocle",
    subtitle: "Chained Eyepiece",
    unlockRule: {
      type: "milestone",
      metric: "wins",
      threshold: 1,
      label: "Win 1 match"
    }
  },
  {
    id: "eyewear-masquerade-mask",
    category: "avatar_eyewear",
    name: "Velvet Masquerade Mask",
    subtitle: "Gilded Salon Mask",
    unlockRule: {
      type: "milestone",
      metric: "wins",
      threshold: 5,
      label: "Win 5 matches"
    }
  },

  // Avatar Jewelry & Accessories (6)
  {
    id: "jewelry-none",
    category: "avatar_jewelry",
    name: "None",
    subtitle: "Unadorned",
    unlockRule: { type: "free" }
  },
  {
    id: "jewelry-gold-lapel",
    category: "avatar_jewelry",
    name: "Gold Spade Pin",
    subtitle: "Brushed Brass",
    unlockRule: { type: "free" }
  },
  {
    id: "jewelry-pearl-studs",
    category: "avatar_jewelry",
    name: "Pearl Ear Studs",
    subtitle: "Warm Ivory",
    unlockRule: { type: "free" }
  },
  {
    id: "jewelry-signet-chain",
    category: "avatar_jewelry",
    name: "Brushed Gold Chain",
    subtitle: "Cuban Link",
    unlockRule: {
      type: "registered_account",
      label: "Free with Account"
    }
  },
  {
    id: "jewelry-ruby-cravat",
    category: "avatar_jewelry",
    name: "Crimson Cravat Pin",
    subtitle: "Ruby Tie Accent",
    unlockRule: {
      type: "milestone",
      metric: "matches_played",
      threshold: 3,
      label: "Play 3 matches"
    }
  },
  {
    id: "jewelry-deco-brooch",
    category: "avatar_jewelry",
    name: "Diamond Deco Brooch",
    subtitle: "Art-Deco Crest",
    unlockRule: {
      type: "milestone",
      metric: "wins",
      threshold: 2,
      label: "Win 2 matches"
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
    const user = this.storage.getUserById(playerId);
    if (user?.role === "admin") {
      for (const item of COSMETIC_CATALOG) {
        unlocked.add(item.id);
      }
      return unlocked;
    }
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

    const rawAvatar = user.equippedCosmetics.avatar ?? DEFAULT_AVATAR_CONFIG;
    const sanitizeSlot = (
      slot: keyof AvatarConfig,
      category: CosmeticCategory
    ): string => {
      const candidate = rawAvatar[slot];
      const item = CATALOG_BY_ID.get(candidate);
      if (item && item.category === category && unlockedSet.has(item.id)) {
        return item.id;
      }
      return DEFAULT_AVATAR_CONFIG[slot];
    };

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
      avatarBadge: user.equippedCosmetics.avatarBadge ?? null,
      avatar: {
        base: sanitizeSlot("base", "avatar_base"),
        outfit: sanitizeSlot("outfit", "avatar_outfit"),
        hair: sanitizeSlot("hair", "avatar_hair"),
        eyewear: sanitizeSlot("eyewear", "avatar_eyewear"),
        jewelry: sanitizeSlot("jewelry", "avatar_jewelry")
      }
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

  sanitizeAvatarForPlayer(
    playerId: string,
    candidate: AvatarConfigPatch | undefined,
    fallback?: AvatarConfig | undefined
  ): AvatarConfig {
    this.evaluateAndGrantUnlocks(playerId);
    const unlockedSet = this.getUnlockedIds(playerId);
    const base = fallback ?? DEFAULT_AVATAR_CONFIG;

    const resolveSlot = (
      slot: keyof AvatarConfig,
      category: CosmeticCategory
    ): string => {
      const val = candidate?.[slot];
      if (val !== undefined) {
        const item = CATALOG_BY_ID.get(val);
        if (item && item.category === category && unlockedSet.has(item.id)) {
          return item.id;
        }
      }
      const fallbackVal = base[slot];
      const fallbackItem = CATALOG_BY_ID.get(fallbackVal);
      if (
        fallbackItem &&
        fallbackItem.category === category &&
        unlockedSet.has(fallbackItem.id)
      ) {
        return fallbackItem.id;
      }
      return DEFAULT_AVATAR_CONFIG[slot];
    };

    return {
      base: resolveSlot("base", "avatar_base"),
      outfit: resolveSlot("outfit", "avatar_outfit"),
      hair: resolveSlot("hair", "avatar_hair"),
      eyewear: resolveSlot("eyewear", "avatar_eyewear"),
      jewelry: resolveSlot("jewelry", "avatar_jewelry")
    };
  }

  validateEquippedCosmetics(
    playerId: string,
    current: ProfileCosmetics,
    patch: {
      feltId?: string | undefined;
      cardBackId?: string | undefined;
      cardFaceId?: string | undefined;
      avatarBadge?: string | null | undefined;
      avatar?: AvatarConfigPatch | undefined;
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

    const next: ProfileCosmetics = {
      ...current,
      avatar: { ...(current.avatar ?? DEFAULT_AVATAR_CONFIG) }
    };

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

    if (patch.avatar !== undefined) {
      const avatarChecks: Array<{
        slot: keyof AvatarConfig;
        category: CosmeticCategory;
        value: string | undefined;
      }> = [
        { slot: "base", category: "avatar_base", value: patch.avatar.base },
        { slot: "outfit", category: "avatar_outfit", value: patch.avatar.outfit },
        { slot: "hair", category: "avatar_hair", value: patch.avatar.hair },
        {
          slot: "eyewear",
          category: "avatar_eyewear",
          value: patch.avatar.eyewear
        },
        {
          slot: "jewelry",
          category: "avatar_jewelry",
          value: patch.avatar.jewelry
        }
      ];

      for (const check of avatarChecks) {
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
        next.avatar[check.slot] = item.id;
      }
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
