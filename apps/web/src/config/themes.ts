export type TableFeltId =
  | "obsidian-gold"
  | "monte-carlo-emerald"
  | "royal-velvet-burgundy"
  | "midnight-sapphire"
  | "smoked-walnut-slate";

export type CardBackId =
  | "talo-gold-filigree"
  | "royal-crimson-crest"
  | "celestial-midnight"
  | "emerald-guilloche";

export type CardFaceId =
  | "classic-ivory"
  | "royal-gilded"
  | "noir-slate"
  | "tournament-4color";

export type TableViewMode = "classic" | "lounge-3d";
export type TableViewPreference = "auto" | TableViewMode;

export type LoungeBackdropId = "amber-speakeasy" | "velvet-salon";

export interface LoungeBackdropTheme {
  id: LoungeBackdropId;
  name: string;
  imageUrl: string;
  vignetteTint: string;
  spotlightColor: string;
}

export const LOUNGE_BACKDROPS: Readonly<
  Record<LoungeBackdropId, LoungeBackdropTheme>
> = {
  "amber-speakeasy": {
    id: "amber-speakeasy",
    name: "Amber Speakeasy",
    imageUrl: "/themes/lounge/amber-speakeasy.webp",
    vignetteTint: "rgba(10, 9, 8, 0.56)",
    spotlightColor: "rgba(229, 184, 105, 0.22)"
  },
  "velvet-salon": {
    id: "velvet-salon",
    name: "Velvet Salon",
    imageUrl: "/themes/lounge/velvet-salon.webp",
    vignetteTint: "rgba(14, 9, 13, 0.54)",
    spotlightColor: "rgba(232, 198, 132, 0.22)"
  }
};

export function getLoungeBackdropForContext(
  feltId: TableFeltId,
  isCasino: boolean
): LoungeBackdropTheme {
  if (
    isCasino ||
    feltId === "royal-velvet-burgundy" ||
    feltId === "midnight-sapphire"
  ) {
    return LOUNGE_BACKDROPS["velvet-salon"];
  }
  return LOUNGE_BACKDROPS["amber-speakeasy"];
}

export interface ThemePreferences {
  feltId: TableFeltId;
  cardBackId: CardBackId;
  cardFaceId: CardFaceId;
}

export const DEFAULT_THEME_PREFERENCES: ThemePreferences = {
  feltId: "obsidian-gold",
  cardBackId: "talo-gold-filigree",
  cardFaceId: "classic-ivory"
};

export interface TableFeltTheme {
  id: TableFeltId;
  name: string;
  subtitle: string;
  imageUrl: string;
  fallbackGradient: string;
  railBorderColor: string;
  railGlowColor: string;
  rimBorderColor: string;
  swatchHex: string;
}

export interface CardBackTheme {
  id: CardBackId;
  name: string;
  subtitle: string;
  imageUrl: string;
  fallbackGradient: string;
  borderAccent: string;
}

export interface CardFaceTheme {
  id: CardFaceId;
  name: string;
  subtitle: string;
  description: string;
  isDark: boolean;
}

export interface CardColorPaletteEntry {
  lightText: string;
  lightAccentBg: string;
  darkText: string;
  darkAccentBg: string;
  dotClass: string;
  wildSwatchClass: string;
}

export const TABLE_FELTS: readonly TableFeltTheme[] = [
  {
    id: "obsidian-gold",
    name: "Obsidian Gold",
    subtitle: "Talo Signature",
    imageUrl: "/themes/felts/obsidian-gold.webp",
    fallbackGradient:
      "radial-gradient(ellipse at 50% 42%, rgba(229, 184, 105, 0.09) 0%, rgba(32, 35, 44, 0.94) 48%, rgba(18, 20, 26, 0.98) 100%)",
    railBorderColor: "rgba(229, 184, 105, 0.28)",
    railGlowColor: "rgba(229, 184, 105, 0.10)",
    rimBorderColor: "#333846",
    swatchHex: "#1E212A"
  },
  {
    id: "monte-carlo-emerald",
    name: "Monte Carlo Emerald",
    subtitle: "Classic Casino Brass",
    imageUrl: "/themes/felts/monte-carlo-emerald.webp",
    fallbackGradient:
      "radial-gradient(ellipse at 50% 42%, rgba(22, 92, 68, 0.92) 0%, rgba(14, 58, 42, 0.96) 56%, rgba(8, 34, 25, 0.99) 100%)",
    railBorderColor: "rgba(204, 170, 96, 0.34)",
    railGlowColor: "rgba(196, 162, 89, 0.12)",
    rimBorderColor: "#264739",
    swatchHex: "#114030"
  },
  {
    id: "royal-velvet-burgundy",
    name: "Royal Velvet Burgundy",
    subtitle: "High-Roller Club",
    imageUrl: "/themes/felts/royal-velvet-burgundy.webp",
    fallbackGradient:
      "radial-gradient(ellipse at 50% 42%, rgba(88, 26, 40, 0.92) 0%, rgba(56, 16, 26, 0.96) 56%, rgba(30, 9, 15, 0.99) 100%)",
    railBorderColor: "rgba(232, 201, 142, 0.32)",
    railGlowColor: "rgba(232, 201, 142, 0.10)",
    rimBorderColor: "#4F212D",
    swatchHex: "#3C131E"
  },
  {
    id: "midnight-sapphire",
    name: "Midnight Sapphire",
    subtitle: "Private Salon Navy",
    imageUrl: "/themes/felts/midnight-sapphire.webp",
    fallbackGradient:
      "radial-gradient(ellipse at 50% 42%, rgba(28, 52, 86, 0.92) 0%, rgba(16, 31, 54, 0.96) 56%, rgba(9, 18, 34, 0.99) 100%)",
    railBorderColor: "rgba(206, 198, 176, 0.30)",
    railGlowColor: "rgba(148, 176, 224, 0.11)",
    rimBorderColor: "#283E5C",
    swatchHex: "#13253E"
  },
  {
    id: "smoked-walnut-slate",
    name: "Smoked Walnut & Slate",
    subtitle: "Espresso Lounge",
    imageUrl: "/themes/felts/smoked-walnut-slate.webp",
    fallbackGradient:
      "radial-gradient(ellipse at 50% 42%, rgba(56, 48, 42, 0.92) 0%, rgba(34, 29, 25, 0.96) 56%, rgba(20, 17, 15, 0.99) 100%)",
    railBorderColor: "rgba(198, 148, 96, 0.32)",
    railGlowColor: "rgba(198, 148, 96, 0.09)",
    rimBorderColor: "#47372B",
    swatchHex: "#26211D"
  }
] as const;

export const CARD_BACKS: readonly CardBackTheme[] = [
  {
    id: "talo-gold-filigree",
    name: "Talo Gold Filigree",
    subtitle: "Art Deco Charcoal",
    imageUrl: "/themes/cards/backs/talo-gold-filigree.webp",
    fallbackGradient:
      "radial-gradient(circle at center, rgba(229, 184, 105, 0.22), rgba(20, 22, 28, 0.98))",
    borderAccent: "rgba(229, 184, 105, 0.50)"
  },
  {
    id: "royal-crimson-crest",
    name: "Royal Crimson Crest",
    subtitle: "Burgundy Heraldic",
    imageUrl: "/themes/cards/backs/royal-crimson-crest.webp",
    fallbackGradient:
      "radial-gradient(circle at center, rgba(232, 201, 142, 0.22), rgba(59, 15, 26, 0.98))",
    borderAccent: "rgba(232, 201, 142, 0.48)"
  },
  {
    id: "celestial-midnight",
    name: "Celestial Midnight",
    subtitle: "Astral Indigo",
    imageUrl: "/themes/cards/backs/celestial-midnight.webp",
    fallbackGradient:
      "radial-gradient(circle at center, rgba(212, 176, 104, 0.22), rgba(16, 23, 43, 0.98))",
    borderAccent: "rgba(212, 176, 104, 0.48)"
  },
  {
    id: "emerald-guilloche",
    name: "Emerald Guilloché",
    subtitle: "Vintage Casino",
    imageUrl: "/themes/cards/backs/emerald-guilloche.svg",
    fallbackGradient:
      "radial-gradient(circle at center, rgba(216, 184, 110, 0.22), rgba(13, 59, 42, 0.98))",
    borderAccent: "rgba(216, 184, 110, 0.48)"
  }
] as const;

export const CARD_FACES: readonly CardFaceTheme[] = [
  {
    id: "classic-ivory",
    name: "Classic Ivory",
    subtitle: "Default Linen",
    description: "Warm ivory stock with subtle linen grain and crisp ink pips.",
    isDark: false
  },
  {
    id: "royal-gilded",
    name: "Royal Gilded",
    subtitle: "Illustrated Courts",
    description:
      "Warm parchment, gold inner frame, and engraved J/Q/K & Joker emblems.",
    isDark: false
  },
  {
    id: "noir-slate",
    name: "Noir Slate",
    subtitle: "Low-Glare Dark",
    description:
      "Matte dark charcoal deck with luminous ivory, crimson, and accent inks.",
    isDark: true
  },
  {
    id: "tournament-4color",
    name: "Tournament 4-Color",
    subtitle: "Jumbo High-Contrast",
    description:
      "Distinct blue diamonds & emerald clubs with oversized readable indices.",
    isDark: false
  }
] as const;

export const ROYAL_GILDED_EMBLEMS: Readonly<
  Record<"J" | "Q" | "K" | "BJ" | "RJ", string>
> = {
  J: "/themes/cards/emblems/royal-jack.webp",
  Q: "/themes/cards/emblems/royal-queen.webp",
  K: "/themes/cards/emblems/royal-king.webp",
  BJ: "/themes/cards/emblems/joker-black.webp",
  RJ: "/themes/cards/emblems/joker-red.svg"
};

/**
 * Single source of truth for card colors across PlayingCard, CenterPile, and WildPickerModal.
 * Light tokens target ivory/parchment card stock; dark tokens target Noir Slate (#1A1D25).
 */
export const CARD_COLOR_PALETTE: Readonly<
  Record<string, CardColorPaletteEntry>
> = {
  red: {
    lightText: "text-[var(--suit-crimson)]",
    lightAccentBg: "bg-[var(--suit-crimson)]/10",
    darkText: "text-[#F87171]",
    darkAccentBg: "bg-[#F87171]/14",
    dotClass: "bg-[#D64550]",
    wildSwatchClass:
      "border-[#D64550] bg-[#D64550]/20 text-[#FCA5A5] hover:bg-[#D64550]/35"
  },
  blue: {
    lightText: "text-[#2563EB]",
    lightAccentBg: "bg-[#2563EB]/12",
    darkText: "text-[#60A5FA]",
    darkAccentBg: "bg-[#60A5FA]/15",
    dotClass: "bg-[#2563EB]",
    wildSwatchClass:
      "border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD] hover:bg-[#3B82F6]/35"
  },
  green: {
    lightText: "text-[#047857]",
    lightAccentBg: "bg-[#047857]/12",
    darkText: "text-[#34D399]",
    darkAccentBg: "bg-[#34D399]/14",
    dotClass: "bg-[#059669]",
    wildSwatchClass:
      "border-[#10B981] bg-[#10B981]/20 text-[#6EE7B7] hover:bg-[#10B981]/35"
  },
  gold: {
    lightText: "text-[#B45309]",
    lightAccentBg: "bg-[#D97706]/14",
    darkText: "text-[#FBBF24]",
    darkAccentBg: "bg-[#FBBF24]/14",
    dotClass: "bg-[#E5B869]",
    wildSwatchClass:
      "border-[#E5B869] bg-[#E5B869]/20 text-[#FDE68A] hover:bg-[#E5B869]/35"
  },
  black: {
    lightText: "text-[var(--suit-ink)]",
    lightAccentBg: "bg-[var(--suit-ink)]/10",
    darkText: "text-[#F1EFEA]",
    darkAccentBg: "bg-[#F1EFEA]/12",
    dotClass: "bg-[#1B1E26]",
    wildSwatchClass:
      "border-[#9BA1AE] bg-[#2B2F3B]/60 text-[#F4F5F7] hover:bg-[#2B2F3B]"
  },
  purple: {
    lightText: "text-[#7C3AED]",
    lightAccentBg: "bg-[#7C3AED]/12",
    darkText: "text-[#C084FC]",
    darkAccentBg: "bg-[#C084FC]/14",
    dotClass: "bg-[#7C3AED]",
    wildSwatchClass:
      "border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#C4B5FD] hover:bg-[#8B5CF6]/35"
  },
  orange: {
    lightText: "text-[#EA580C]",
    lightAccentBg: "bg-[#EA580C]/12",
    darkText: "text-[#FB923C]",
    darkAccentBg: "bg-[#FB923C]/14",
    dotClass: "bg-[#EA580C]",
    wildSwatchClass:
      "border-[#F97316] bg-[#F97316]/20 text-[#FDBA74] hover:bg-[#F97316]/35"
  },
  teal: {
    lightText: "text-[#0D9488]",
    lightAccentBg: "bg-[#0D9488]/12",
    darkText: "text-[#2DD4BF]",
    darkAccentBg: "bg-[#2DD4BF]/14",
    dotClass: "bg-[#0D9488]",
    wildSwatchClass:
      "border-[#14B8A6] bg-[#14B8A6]/20 text-[#5EEAD4] hover:bg-[#14B8A6]/35"
  },
  pink: {
    lightText: "text-[#DB2777]",
    lightAccentBg: "bg-[#DB2777]/12",
    darkText: "text-[#F472B6]",
    darkAccentBg: "bg-[#F472B6]/14",
    dotClass: "bg-[#DB2777]",
    wildSwatchClass:
      "border-[#EC4899] bg-[#EC4899]/20 text-[#F9A8D4] hover:bg-[#EC4899]/35"
  }
};

const CARD_COLOR_HEX: Readonly<Record<string, number>> = {
  red: 0xd64550,
  blue: 0x2563eb,
  green: 0x059669,
  gold: 0xe5b869,
  yellow: 0xeab308,
  black: 0x9ca3af,
  purple: 0x7c3aed,
  orange: 0xea580c,
  teal: 0x0d9488,
  pink: 0xdb2777
};

/** Returns numeric hex tint for a card color token (single source of truth). */
export function getCardColorHex(
  color: string | null | undefined
): number | null {
  if (!color) return null;
  if (Object.hasOwn(CARD_COLOR_HEX, color)) return CARD_COLOR_HEX[color]!;
  return 0xe5b869;
}

const FELT_ID_SET = new Set<string>(TABLE_FELTS.map((f) => f.id));
const BACK_ID_SET = new Set<string>(CARD_BACKS.map((b) => b.id));
const FACE_ID_SET = new Set<string>(CARD_FACES.map((f) => f.id));

export function isTableFeltId(value: unknown): value is TableFeltId {
  return typeof value === "string" && FELT_ID_SET.has(value);
}

export function isCardBackId(value: unknown): value is CardBackId {
  return typeof value === "string" && BACK_ID_SET.has(value);
}

export function isCardFaceId(value: unknown): value is CardFaceId {
  return typeof value === "string" && FACE_ID_SET.has(value);
}

export function getTableFelt(feltId: TableFeltId): TableFeltTheme {
  return TABLE_FELTS.find((f) => f.id === feltId) ?? TABLE_FELTS[0]!;
}

export function getCardBack(cardBackId: CardBackId): CardBackTheme {
  return CARD_BACKS.find((b) => b.id === cardBackId) ?? CARD_BACKS[0]!;
}

export function getCardFace(cardFaceId: CardFaceId): CardFaceTheme {
  return CARD_FACES.find((f) => f.id === cardFaceId) ?? CARD_FACES[0]!;
}

export function applyFeltCssVariables(feltId: TableFeltId): void {
  if (typeof document === "undefined" || !document.documentElement) return;
  const felt = getTableFelt(feltId);
  const root = document.documentElement.style;
  root.setProperty("--felt-image", `url("${felt.imageUrl}")`);
  root.setProperty("--felt-fallback", felt.fallbackGradient);
  root.setProperty("--felt-rail-border", felt.railBorderColor);
  root.setProperty("--felt-rail-glow", felt.railGlowColor);
  root.setProperty("--felt-rim-border", felt.rimBorderColor);
}

export function preloadThemeAssets(prefs: ThemePreferences): void {
  if (typeof Image === "undefined") return;
  const urls: string[] = [
    getTableFelt(prefs.feltId).imageUrl,
    getCardBack(prefs.cardBackId).imageUrl,
    getLoungeBackdropForContext(prefs.feltId, false).imageUrl,
    getLoungeBackdropForContext(prefs.feltId, true).imageUrl
  ];
  if (prefs.cardFaceId === "royal-gilded") {
    urls.push(...Object.values(ROYAL_GILDED_EMBLEMS));
  }
  for (const url of urls) {
    const img = new Image();
    img.src = url;
  }
}
