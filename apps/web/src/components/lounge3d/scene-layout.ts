import type { SeatSlot } from "../../lib/table-layout.js";

export type TableScalePresetId = "compact" | "balanced" | "wide";

export interface TableDimensions {
  readonly scaleId: TableScalePresetId;
  readonly rx: number;
  readonly rz: number;
  readonly surfaceY: number;
  readonly railHeight: number;
  readonly railThickness: number;
}

export const TABLE_SCALE_PRESETS: Readonly<
  Record<TableScalePresetId, { readonly rx: number; readonly rz: number }>
> = {
  compact: { rx: 2.05, rz: 1.38 },
  balanced: { rx: 2.25, rz: 1.52 },
  wide: { rx: 2.55, rz: 1.72 }
} as const;

export function resolveExplicitTableScaleFromUrl(): TableScalePresetId | null {
  if (typeof window === "undefined") return null;
  try {
    const param = new URLSearchParams(window.location.search).get("tableScale");
    if (param === "compact" || param === "balanced" || param === "wide") {
      return param;
    }
  } catch {
    // ignore malformed URL
  }
  return null;
}

export function resolveTableScaleFromUrl(): TableScalePresetId {
  return resolveExplicitTableScaleFromUrl() ?? "compact";
}

/**
 * Automatic table scale: `balanced` (larger oval framing full chandelier & unclipped horseshoe)
 * on 5+ player tables (4+ seated opponents), `compact` on cozy 2–4 player tables.
 */
export function getAutoTableScaleForSeatCount(
  opponentSeatCount: number
): TableScalePresetId {
  return opponentSeatCount >= 4 ? "balanced" : "compact";
}

export function getTableDimensions(
  scaleId: TableScalePresetId = "compact"
): TableDimensions {
  const preset = TABLE_SCALE_PRESETS[scaleId] ?? TABLE_SCALE_PRESETS.compact;
  return {
    scaleId,
    rx: preset.rx,
    rz: preset.rz,
    surfaceY: 0,
    railHeight: 0.086,
    railThickness: 0.165
  };
}

/** Default compact table dimensions (locked user preference). */
export const TABLE_DIMENSIONS: TableDimensions = getTableDimensions("compact");

export interface LoungeCameraConfig {
  readonly position: readonly [number, number, number];
  readonly lookAt: readonly [number, number, number];
  readonly fov: number;
  readonly near: number;
  readonly far: number;
}

/**
 * Zoomed-out first-person camera framing shared across Murlan, Color Rush,
 * Blackjack, and Texas Hold'em tables with 1–3 opponents so side seats and
 * the full walnut rim stay comfortably inside the viewport.
 */
export const LOUNGE_CAMERA_CONFIG: LoungeCameraConfig = {
  position: [0, 2.38, 4.18],
  lookAt: [0, 0.10, -0.35],
  fov: 43,
  near: 0.25,
  far: 32
};

/**
 * Wide seated camera used for crowded 4–5 opponent (5–6 player horseshoe) tables.
 */
export const LOUNGE_WIDE_CAMERA_CONFIG: LoungeCameraConfig = {
  position: [0, 2.62, 4.92],
  lookAt: [0, 0.14, -0.26],
  fov: 52,
  near: 0.25,
  far: 32
};

export const LOUNGE_BLACKJACK_CAMERA_CONFIG: LoungeCameraConfig = {
  position: [0, 2.48, 4.46],
  lookAt: [0, 0.08, -0.28],
  fov: 46,
  near: 0.25,
  far: 32
};

/**
 * Mirror / Self-View camera looking across the felt straight at the viewer's own chair.
 */
export const LOUNGE_SELF_VIEW_CAMERA_CONFIG: LoungeCameraConfig = {
  position: [0, 1.46, -1.35],
  lookAt: [0, 0.62, 1.60],
  fov: 41,
  near: 0.25,
  far: 32
};

export function getCameraConfigForSeatCount(
  opponentSeatCount: number,
  mode: "standard" | "blackjack" = "standard"
): LoungeCameraConfig {
  if (mode === "blackjack") {
    if (opponentSeatCount >= 4) return LOUNGE_WIDE_CAMERA_CONFIG;
    return LOUNGE_BLACKJACK_CAMERA_CONFIG;
  }
  if (opponentSeatCount >= 4) {
    return LOUNGE_WIDE_CAMERA_CONFIG;
  }
  return LOUNGE_CAMERA_CONFIG;
}

/**
 * Adapts a base camera preset smoothly for narrow/portrait viewports (phones & narrow splits).
 * Pulls back in Z and lifts in Y rather than using extreme fisheye FOV so every seated
 * character remains in view and cards on the felt stay centered above mobile docks.
 */
export function computeResponsiveCameraConfig(
  base: LoungeCameraConfig,
  aspect: number,
  options?: {
    isSelfView?: boolean | undefined;
    opponentCount?: number | undefined;
    mode?: "standard" | "blackjack" | undefined;
    isShortLandscape?: boolean | undefined;
  }
): LoungeCameraConfig {
  const safeAspect = Number.isFinite(aspect) && aspect > 0.25 ? aspect : 1.6;
  if (options?.isSelfView) {
    if (safeAspect >= 0.9) return base;
    const f = Math.max(0, Math.min(1, (0.9 - safeAspect) / 0.45));
    return {
      ...base,
      position: [base.position[0], base.position[1] + f * 0.28, base.position[2] - f * 0.85],
      fov: Math.min(58, base.fov + f * 10)
    };
  }
  if (safeAspect >= 1.35) {
    // On wide short mobile landscape (e.g. 844×390, aspect ~2.5–2.64), zoom IN
    // to trim unused side-wall space so characters, table, and cards read much larger.
    if (options?.isShortLandscape) {
      const wideBoost = Math.max(0, Math.min(1, (safeAspect - 1.65) / 1.0));
      return {
        position: [
          base.position[0],
          Number((base.position[1] - 0.04 - wideBoost * 0.06).toFixed(3)),
          Number((base.position[2] - 0.06 - wideBoost * 0.20).toFixed(3))
        ],
        lookAt: [
          base.lookAt[0],
          Number((base.lookAt[1] - 0.09).toFixed(3)),
          base.lookAt[2]
        ],
        fov: Math.max(39, Number((base.fov - 1.5 - wideBoost * 2.5).toFixed(2))),
        near: base.near,
        far: base.far
      };
    }
    return base;
  }
  const opponentCount = options?.opponentCount ?? 3;
  const isCrowded = opponentCount >= 4;
  const isBlackjack = options?.mode === "blackjack";

  // On portrait/narrow viewports (aspect < 1.0), solve distance from exact horizontal FOV
  // so every seated character + chair arc stays inside the frame above mobile docks.
  if (safeAspect < 1.0) {
    const targetFov = Math.min(64, Math.max(base.fov + 8, isCrowded ? 64 : 62));
    const tanHalfVFov = Math.tan((targetFov * Math.PI) / 360);
    const tanHalfHFov = tanHalfVFov * safeAspect;
    // Horseshoe half-width including chair edges & breathing margin
    const halfWidth = isCrowded
      ? 3.35
      : isBlackjack
        ? 3.05
        : opponentCount <= 1
          ? 2.15
          : opponentCount === 2
            ? 2.55
            : 2.85;
    const desiredDist = halfWidth / Math.max(0.18, tanHalfHFov);
    // Keep camera elevated (~28–30° pitch) and pull back smoothly along Z
    const yPos = Math.max(base.position[1], Number((desiredDist * 0.44).toFixed(3)));
    const zPos = Math.max(base.position[2], Number((desiredDist * 0.86 - 0.3).toFixed(3)));
    return {
      position: [base.position[0], yPos, zPos],
      // Slightly lower lookAt Y shifts table + characters UP into the visible space above bottom docks
      lookAt: [base.lookAt[0], isCrowded ? -0.42 : -0.38, -0.18],
      fov: targetFov,
      near: base.near,
      far: base.far
    };
  }

  const narrowFactor = Math.max(0, Math.min(1, (1.35 - safeAspect) / 0.35));
  const zPull = narrowFactor * (isCrowded ? 1.15 : 0.95);
  const yLift = narrowFactor * (isCrowded ? 0.65 : 0.55);
  const fovBoost = Math.min(10, narrowFactor * 8);
  return {
    position: [
      base.position[0],
      Number((base.position[1] + yLift).toFixed(3)),
      Number((base.position[2] + zPull).toFixed(3))
    ],
    lookAt: [
      base.lookAt[0],
      Number((base.lookAt[1] - narrowFactor * 0.12).toFixed(3)),
      Number((base.lookAt[2] + narrowFactor * 0.08).toFixed(3))
    ],
    fov: Math.min(62, Number((base.fov + fovBoost).toFixed(2))),
    near: base.near,
    far: base.far
  };
}

export interface FeltAnchor {
  readonly x: number;
  readonly z: number;
}

export interface ScaledFeltAnchors {
  viewerCard: FeltAnchor;
  viewerBet: FeltAnchor;
  pokerViewerBet: FeltAnchor;
  pokerViewerCards: FeltAnchor;
  viewerStack: FeltAnchor;
  viewerDealerPuck: FeltAnchor;
  viewerOrigin: FeltAnchor;
  dealerCard: FeltAnchor;
  dealerShoe: FeltAnchor;
  dealerTray: FeltAnchor;
  pokerPot: FeltAnchor;
  pokerMuck: FeltAnchor;
  pokerHud: FeltAnchor;
  pokerCommunitySlots: readonly FeltAnchor[];
  trickCenter: FeltAnchor;
  trickHud: FeltAnchor;
  drawPile: FeltAnchor;
}

export function getScaledFeltAnchors(
  dims: TableDimensions = TABLE_DIMENSIONS
): ScaledFeltAnchors {
  const sx = dims.rx / TABLE_SCALE_PRESETS.balanced.rx;
  const sz = dims.rz / TABLE_SCALE_PRESETS.balanced.rz;
  const pt = (x: number, z: number): FeltAnchor => ({
    x: Number((x * sx).toFixed(3)),
    z: Number((z * sz).toFixed(3))
  });

  return {
    viewerCard: pt(0, 0.56),
    viewerBet: pt(0, 0.08),
    pokerViewerBet: pt(0, 0.68),
    pokerViewerCards: pt(-0.28, 0.86),
    viewerStack: pt(0.76, 0.88),
    viewerDealerPuck: pt(-0.62, 0.82),
    viewerOrigin: pt(0, 1.65),
    dealerCard: pt(0, -0.58),
    dealerShoe: pt(0.70, -1.04),
    dealerTray: pt(0, -1.10),
    pokerPot: pt(0, -0.70),
    pokerMuck: pt(0.56, -0.70),
    pokerHud: pt(0, -0.44),
    pokerCommunitySlots: [
      { x: -0.76, z: Number((0.02 * sz).toFixed(3)) },
      { x: -0.38, z: Number((0.02 * sz).toFixed(3)) },
      { x: 0, z: Number((0.02 * sz).toFixed(3)) },
      { x: 0.38, z: Number((0.02 * sz).toFixed(3)) },
      { x: 0.76, z: Number((0.02 * sz).toFixed(3)) }
    ],
    trickCenter: pt(0, -0.18),
    trickHud: pt(0, -0.66),
    drawPile: pt(-0.82, -0.14)
  };
}

const DEFAULT_ANCHORS = getScaledFeltAnchors(TABLE_DIMENSIONS);

export const VIEWER_CARD_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.viewerCard;
export const VIEWER_BET_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.viewerBet;
export const POKER_VIEWER_BET_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.pokerViewerBet;
export const POKER_VIEWER_CARDS_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.pokerViewerCards;
export const VIEWER_STACK_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.viewerStack;
export const VIEWER_DEALER_PUCK_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.viewerDealerPuck;
export const VIEWER_ORIGIN_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.viewerOrigin;
export const DEALER_CARD_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.dealerCard;
export const DEALER_SHOE_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.dealerShoe;
export const DEALER_TRAY_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.dealerTray;
export const POKER_POT_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.pokerPot;
export const POKER_MUCK_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.pokerMuck;
export const POKER_HUD_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.pokerHud;
export const TRICK_CENTER_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.trickCenter;
export const DRAW_PILE_ANCHOR: FeltAnchor = DEFAULT_ANCHORS.drawPile;
export const POKER_COMMUNITY_SLOTS: readonly FeltAnchor[] =
  DEFAULT_ANCHORS.pokerCommunitySlots;

export interface Seat3DPlacement {
  slot: SeatSlot;
  x: number;
  z: number;
  /** Y rotation in radians so the character faces toward its focal target */
  yawRad: number;
  /** Y rotation in radians orienting the seat's flat felt cards inward toward table center */
  cardYawRad: number;
  /** Distance behind the character torso for the chair backrest */
  chairOffset: number;
  chipX: number;
  chipZ: number;
  betX: number;
  betZ: number;
  cardX: number;
  cardZ: number;
  spotX: number;
  spotZ: number;
}

function makePlacement(
  slot: SeatSlot,
  angleDeg: number,
  radiusScale = 1.18,
  targetZ = 0.2,
  dims: TableDimensions = TABLE_DIMENSIONS,
  betOptions?: {
    dx?: number;
    dz?: number;
    cardScale?: number;
    betScale?: number;
    chipScale?: number;
    chipAngleOffsetDeg?: number;
  }
): Seat3DPlacement {
  const rad = (angleDeg * Math.PI) / 180;
  const x = Number((Math.cos(rad) * dims.rx * radiusScale).toFixed(3));
  const z = Number((-Math.sin(rad) * dims.rz * radiusScale).toFixed(3));

  const yawRad = Math.atan2(0 - x, targetZ - z);

  const chipScale = betOptions?.chipScale ?? 0.86;
  const defaultChipOffsetDeg = angleDeg > 105 ? 12 : angleDeg < 75 ? -12 : 12;
  const chipRad =
    ((angleDeg + (betOptions?.chipAngleOffsetDeg ?? defaultChipOffsetDeg)) * Math.PI) /
    180;
  const chipX = Number((Math.cos(chipRad) * dims.rx * chipScale).toFixed(3));
  const chipZ = Number((-Math.sin(chipRad) * dims.rz * chipScale).toFixed(3));

  const cardScale = betOptions?.cardScale ?? 0.59;
  const cardX = Number((Math.cos(rad) * dims.rx * cardScale).toFixed(3));
  const cardZ = Number((-Math.sin(rad) * dims.rz * cardScale).toFixed(3));
  // Flip 180° so every player's card tops face inward toward table center (7 closer to middle!)
  const cardYawRad = Math.atan2(cardX, cardZ);

  const betScale = betOptions?.betScale ?? 0.43;
  const betX =
    betOptions?.dx !== undefined || betOptions?.dz !== undefined
      ? Number((cardX + (betOptions.dx ?? 0)).toFixed(3))
      : Number((Math.cos(rad) * dims.rx * betScale).toFixed(3));
  const betZ =
    betOptions?.dx !== undefined || betOptions?.dz !== undefined
      ? Number((cardZ + (betOptions.dz ?? 0)).toFixed(3))
      : Number((-Math.sin(rad) * dims.rz * betScale).toFixed(3));

  return {
    slot,
    x,
    z,
    yawRad,
    cardYawRad,
    // Pull chairs very slightly back from -0.22 → -0.16 so cushions clear the walnut apron & bolster
    chairOffset: -0.16,
    chipX,
    chipZ,
    betX,
    betZ,
    cardX,
    cardZ,
    spotX: x,
    spotZ: z
  };
}

/**
 * Computes seated 3D coordinates around the oval walnut/felt table.
 * - `"standard"`: Liar's Bar first-person arc across from the viewer.
 * - `"blackjack"`: House Dealer holds top-center (90°); players sit on the opposite
 *   near-side casino crescent with extra radial clearance (`1.15`) so limbs never clip the rail.
 */
export function get3DSeatPlacements(
  count: number,
  options?: {
    reserveTopCenter?: boolean;
    mode?: "standard" | "blackjack";
    dimensions?: TableDimensions;
  }
): Seat3DPlacement[] {
  if (count <= 0) return [];
  const dims = options?.dimensions ?? TABLE_DIMENSIONS;

  const isBlackjack =
    options?.mode === "blackjack" || Boolean(options?.reserveTopCenter);

  if (isBlackjack) {
    // Rotate Blackjack chairs radially along card axis & place players closer to viewer with clean card spacing!
    const radialLookTargetZ = 0;
    const bjOpts = (angleDeg: number) => ({
      cardScale: 0.59,
      betScale: 0.43,
      chipScale: 0.86,
      chipAngleOffsetDeg: angleDeg >= 90 ? 18 : -18
    });
    switch (count) {
      case 1:
        return [
          makePlacement("mid-left", 162, 1.25, radialLookTargetZ, dims, bjOpts(162))
        ];
      case 2:
        return [
          makePlacement("mid-left", 166, 1.25, radialLookTargetZ, dims, bjOpts(166)),
          makePlacement("mid-right", 14, 1.25, radialLookTargetZ, dims, bjOpts(14))
        ];
      case 3:
        return [
          makePlacement("mid-left", 178, 1.26, radialLookTargetZ, dims, bjOpts(178)),
          makePlacement("upper-left", 144, 1.26, radialLookTargetZ, dims, bjOpts(144)),
          makePlacement("mid-right", 22, 1.26, radialLookTargetZ, dims, bjOpts(22))
        ];
      default: {
        const angles = [186, 148, 32, -6, 164, 16];
        const slots: SeatSlot[] = [
          "mid-left",
          "upper-left",
          "upper-right",
          "mid-right",
          "lower-left",
          "lower-right"
        ];
        return angles
          .slice(0, count)
          .map((ang, i) =>
            makePlacement(
              slots[i] ?? "mid-left",
              ang,
              1.27,
              radialLookTargetZ,
              dims,
              bjOpts(ang)
            )
          );
      }
    }
  }

  switch (count) {
    case 1:
      return [makePlacement("top-center", 90, 1.20, 0.2, dims)];
    case 2:
      return [
        makePlacement("upper-left", 132, 1.20, 0.2, dims),
        makePlacement("upper-right", 48, 1.20, 0.2, dims)
      ];
    case 3:
      return [
        makePlacement("mid-left", 152, 1.22, 0.2, dims),
        makePlacement("top-center", 90, 1.20, 0.2, dims),
        makePlacement("mid-right", 28, 1.22, 0.2, dims)
      ];
    case 4:
      return [
        makePlacement("mid-left", 176, 1.24, 0.2, dims),
        makePlacement("upper-left", 118, 1.21, 0.2, dims),
        makePlacement("upper-right", 62, 1.21, 0.2, dims),
        makePlacement("mid-right", 4, 1.24, 0.2, dims)
      ];
    case 5:
      // Wider 48° horseshoe spacing + extra radial clearance for visible gaps between neighboring chairs!
      return [
        makePlacement("lower-left", 186, 1.28, 0.2, dims),
        makePlacement("upper-left", 138, 1.26, 0.2, dims),
        makePlacement("top-center", 90, 1.25, 0.2, dims),
        makePlacement("upper-right", 42, 1.26, 0.2, dims),
        makePlacement("lower-right", -6, 1.28, 0.2, dims)
      ];
    default: {
      const startDeg = 186;
      const endDeg = -6;
      const result: Seat3DPlacement[] = [];
      for (let i = 0; i < count; i++) {
        const t = count > 1 ? i / (count - 1) : 0.5;
        const deg = startDeg + (endDeg - startDeg) * t;
        const slot: SeatSlot =
          deg > 165
            ? "lower-left"
            : deg > 125
              ? "upper-left"
              : deg >= 55
                ? "top-center"
                : deg >= 15
                  ? "upper-right"
                  : "lower-right";
        result.push(makePlacement(slot, deg, 1.26, 0.2, dims));
      }
      return result;
    }
  }
}

export function getDealer3DPlacement(
  dims: TableDimensions = TABLE_DIMENSIONS
): Seat3DPlacement {
  return makePlacement("top-center", 90, 1.18, 0.2, dims);
}

/** Viewer seated placement directly opposite the far seats (mounted only in Self View). */
export function getViewer3DPlacement(
  dims: TableDimensions = TABLE_DIMENSIONS
): Seat3DPlacement {
  return makePlacement("top-center", 270, 1.20, -0.2, dims);
}
