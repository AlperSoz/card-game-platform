export type GraphicsQualityTier = "high" | "balanced" | "performance";
export type GraphicsQualityPreference = "auto" | GraphicsQualityTier;

export interface GraphicsTierConfig {
  readonly tier: GraphicsQualityTier;
  readonly maxDpr: number;
  readonly minDpr: number;
  readonly antialias: boolean;
  readonly shadowMapSize: number;
  readonly shadowIntervalMs: number;
  readonly activeFpsCap: number;
  readonly idleFpsCap: number;
  readonly maxAnisotropy: number;
  readonly cardTexW: number;
  readonly cardTexH: number;
  readonly enableTurnSpot: boolean;
}

export const GRAPHICS_TIER_CONFIGS: Readonly<
  Record<GraphicsQualityTier, GraphicsTierConfig>
> = {
  high: {
    tier: "high",
    maxDpr: 2.0,
    minDpr: 1.35,
    antialias: true,
    shadowMapSize: 1024,
    shadowIntervalMs: 85,
    activeFpsCap: 60,
    idleFpsCap: 30,
    maxAnisotropy: 8,
    cardTexW: 640,
    cardTexH: 900,
    enableTurnSpot: true
  },
  balanced: {
    tier: "balanced",
    maxDpr: 1.85,
    minDpr: 1.25,
    antialias: true,
    shadowMapSize: 512,
    shadowIntervalMs: 120,
    activeFpsCap: 60,
    idleFpsCap: 24,
    maxAnisotropy: 8,
    cardTexW: 512,
    cardTexH: 720,
    enableTurnSpot: true
  },
  performance: {
    tier: "performance",
    maxDpr: 1.75,
    minDpr: 1.25,
    antialias: true,
    shadowMapSize: 512,
    shadowIntervalMs: 180,
    activeFpsCap: 45,
    idleFpsCap: 18,
    maxAnisotropy: 8,
    cardTexW: 512,
    cardTexH: 720,
    enableTurnSpot: false
  }
} as const;

export interface GraphicsResolutionOptions {
  viewportWidth?: number | undefined;
  viewportHeight?: number | undefined;
  isCoarsePointer?: boolean | undefined;
  hardwareConcurrency?: number | undefined;
}

export function isGraphicsQualityPreference(
  value: unknown
): value is GraphicsQualityPreference {
  return (
    value === "auto" ||
    value === "high" ||
    value === "balanced" ||
    value === "performance"
  );
}

export function resolveGraphicsQualityTier(
  preference: GraphicsQualityPreference,
  options?: GraphicsResolutionOptions
): GraphicsQualityTier {
  if (preference !== "auto") {
    return preference;
  }
  const viewportWidth =
    options?.viewportWidth ??
    (typeof window !== "undefined" ? window.innerWidth || 1280 : 1280);
  const viewportHeight =
    options?.viewportHeight ??
    (typeof window !== "undefined" ? window.innerHeight || 720 : 720);
  const shortSide = Math.min(viewportWidth, viewportHeight);
  const isCoarsePointer =
    options?.isCoarsePointer ??
    (typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(pointer: coarse)").matches
      : false);
  const hardwareConcurrency =
    options?.hardwareConcurrency ??
    (typeof navigator !== "undefined" &&
    typeof navigator.hardwareConcurrency === "number" &&
    navigator.hardwareConcurrency > 0
      ? navigator.hardwareConcurrency
      : 8);

  if (
    shortSide < 768 ||
    (isCoarsePointer && shortSide < 900) ||
    hardwareConcurrency <= 4
  ) {
    return "performance";
  }
  if (viewportWidth < 1180 || hardwareConcurrency <= 6) {
    return "balanced";
  }
  return "high";
}

export function getGraphicsTierConfig(
  preference: GraphicsQualityPreference,
  options?: GraphicsResolutionOptions
): GraphicsTierConfig {
  return GRAPHICS_TIER_CONFIGS[resolveGraphicsQualityTier(preference, options)];
}
