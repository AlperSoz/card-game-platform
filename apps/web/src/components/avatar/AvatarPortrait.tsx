import type { AvatarConfig } from "@talo/protocol";
import { useId } from "react";
import {
  getAvatarItem,
  normalizeAvatarConfig,
  type AvatarLayerAsset,
  type AvatarRenderContext,
  type AvatarSlot
} from "../../config/avatars.js";

export type AvatarPortraitVariant = "bust" | "portrait" | "compact";

export interface AvatarPortraitProps {
  avatar?: Partial<AvatarConfig> | null | undefined;
  variant?: AvatarPortraitVariant | undefined;
  isActiveTurn?: boolean | undefined;
  isDealer?: boolean | undefined;
  isDimmed?: boolean | undefined;
  label?: string | undefined;
  className?: string | undefined;
  /**
   * Optional layer override map so future Blender `.webp` sprites (or tests)
   * can override any slot without changing protocol, store, or UI code.
   */
  layerOverrides?: Partial<Record<AvatarSlot, AvatarLayerAsset>> | undefined;
}

const VIEWBOX_BY_VARIANT: Readonly<Record<AvatarPortraitVariant, string>> = {
  bust: "0 0 240 280",
  portrait: "16 12 208 220",
  compact: "44 18 152 152"
};

/**
 * Swap-ready layered 2D "paper-doll" portrait renderer.
 * Fixed z-index layer order inside one coordinate frame (240x280):
 * glow -> hairBack -> base -> outfit -> jewelry -> hair -> eyewear.
 */
export function AvatarPortrait({
  avatar,
  variant = "portrait",
  isActiveTurn = false,
  isDealer = false,
  isDimmed = false,
  label,
  className = "",
  layerOverrides
}: AvatarPortraitProps) {
  const glowId = useId();
  const normalized = normalizeAvatarConfig(avatar);

  const baseItem = getAvatarItem("base", normalized.base);
  const outfitItem = getAvatarItem("outfit", normalized.outfit);
  const hairItem = getAvatarItem("hair", normalized.hair);
  const eyewearItem = getAvatarItem("eyewear", normalized.eyewear);
  const jewelryItem = getAvatarItem("jewelry", normalized.jewelry);

  const tone = baseItem.tone ?? {
    base: "#E4C0A0",
    shadow: "#B68A6B",
    highlight: "#F7DEC7",
    lip: "#9F5D52"
  };

  const ctx: AvatarRenderContext = {
    skinBase: tone.base,
    skinShadow: tone.shadow,
    skinHighlight: tone.highlight,
    lipColor: tone.lip,
    accentGold: "#E5B869",
    isDealer
  };

  const layers: Record<AvatarSlot, AvatarLayerAsset> = {
    base: layerOverrides?.base ?? baseItem.asset,
    outfit: layerOverrides?.outfit ?? outfitItem.asset,
    hair: layerOverrides?.hair ?? hairItem.asset,
    eyewear: layerOverrides?.eyewear ?? eyewearItem.asset,
    jewelry: layerOverrides?.jewelry ?? jewelryItem.asset
  };

  const viewBox = VIEWBOX_BY_VARIANT[variant];
  const spriteOrder: AvatarSlot[] = [
    "base",
    "outfit",
    "jewelry",
    "hair",
    "eyewear"
  ];
  const hasAnySprite = spriteOrder.some(
    (slot) => layers[slot].kind === "sprite"
  );

  return (
    <div
      className={`relative overflow-hidden select-none ${
        isDimmed ? "opacity-55 grayscale-[30%]" : ""
      } ${className}`}
      data-avatar-variant={variant}
      data-avatar-outfit={normalized.outfit}
      data-avatar-hair={normalized.hair}
      data-avatar-eyewear={normalized.eyewear}
      data-avatar-jewelry={normalized.jewelry}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {/* Unified SVG coordinate frame (0..240, 0..280) */}
      <svg
        viewBox={viewBox}
        preserveAspectRatio="xMidYMax slice"
        className="h-full w-full block"
      >
        <defs>
          <radialGradient id={glowId} cx="50%" cy="38%" r="58%">
            <stop
              offset="0%"
              stopColor={isActiveTurn ? "#F0C97E" : isDealer ? "#C99A49" : "#E5B869"}
              stopOpacity={isActiveTurn ? 0.42 : isDealer ? 0.24 : 0.12}
            />
            <stop offset="62%" stopColor="#1B1E26" stopOpacity={0} />
          </radialGradient>
        </defs>

        {/* z-0: subtle warm lounge spotlight halo */}
        {variant !== "bust" && (
          <rect x="0" y="0" width="240" height="280" fill="#17191F" />
        )}
        <rect x="0" y="0" width="240" height="280" fill={`url(#${glowId})`} />

        {/* z-10: hair back layer (hidden on Noir Animal bases so ears stay unobstructed) */}
        {!baseItem.isAnimal && layers.hair.kind === "svg" && layers.hair.renderBack?.(ctx)}

        {/* z-20: base head/neck/ears */}
        {layers.base.kind === "svg" && layers.base.render(ctx)}

        {/* z-30: outfit */}
        {layers.outfit.kind === "svg" && layers.outfit.render(ctx)}

        {/* z-40: jewelry & accessories */}
        {layers.jewelry.kind === "svg" && layers.jewelry.render(ctx)}

        {/* z-50: hair front */}
        {!baseItem.isAnimal && layers.hair.kind === "svg" && layers.hair.render(ctx)}

        {/* z-60: eyewear / mask */}
        {layers.eyewear.kind === "svg" && layers.eyewear.render(ctx)}
      </svg>

      {/* Swap-ready Blender `.webp` sprite overlay path (exact locked frame) */}
      {hasAnySprite && (
        <div className="pointer-events-none absolute inset-0">
          {!baseItem.isAnimal && layers.hair.kind === "sprite" && layers.hair.backSrc && (
            <img
              src={layers.hair.backSrc}
              alt=""
              draggable={false}
              data-avatar-sprite="hair-back"
              className="absolute inset-0 z-10 h-full w-full object-cover object-bottom"
            />
          )}
          {spriteOrder.map((slot, idx) => {
            if (baseItem.isAnimal && slot === "hair") return null;
            const asset = layers[slot];
            if (asset.kind !== "sprite") return null;
            return (
              <img
                key={slot}
                src={asset.src}
                alt=""
                draggable={false}
                data-avatar-sprite={slot}
                style={{ zIndex: 20 + idx * 10 }}
                className="absolute inset-0 h-full w-full object-cover object-bottom"
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
