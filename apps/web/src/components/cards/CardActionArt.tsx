import type { CardArtIcon, CardInstance } from "@talo/engine";
import type { CardFaceId } from "../../config/themes.js";

export interface ResolvedCardActionArt {
  icon: Exclude<CardArtIcon, "auto">;
  drawCount?: number;
  label: string;
}

export function resolveCardActionArt(
  card: Pick<CardInstance, "rank" | "suit" | "effects" | "artIcon">
): ResolvedCardActionArt | null {
  const drawEffect = card.effects.find((e) => e.type === "force_draw");
  const drawCount = drawEffect?.type === "force_draw" ? drawEffect.count : undefined;
  const hasWild = card.effects.some(
    (e) => e.type === "wild" || e.type === "choose_suit"
  );
  const hasSkip = card.effects.some((e) => e.type === "skip_next");
  const hasReverse = card.effects.some((e) => e.type === "reverse_direction");
  const hasClear = card.effects.some((e) => e.type === "clear_pile");
  const hasBurn = card.effects.some((e) => e.type === "burn_on_four_of_rank");

  // Explicit artIcon override takes priority when set to anything other than "auto"
  if (card.artIcon && card.artIcon !== "auto") {
    switch (card.artIcon) {
      case "wild_draw_four":
        return {
          icon: "wild_draw_four",
          drawCount: drawCount ?? 4,
          label: `Wild +${drawCount ?? 4}`
        };
      case "draw_four":
        return {
          icon: "draw_four",
          drawCount: drawCount ?? 4,
          label: `+${drawCount ?? 4}`
        };
      case "draw_two":
        return {
          icon: "draw_two",
          drawCount: drawCount ?? 2,
          label: `+${drawCount ?? 2}`
        };
      case "wild_prism":
        return { icon: "wild_prism", label: "Wild" };
      case "skip":
        return { icon: "skip", label: "Skip" };
      case "reverse":
        return { icon: "reverse", label: "Reverse" };
      case "clear_flame":
        return { icon: "clear_flame", label: "Clear" };
      case "burn_quad":
        return { icon: "burn_quad", label: "Burn" };
      case "star":
        return { icon: "star", label: "Star" };
      case "shield":
        return { icon: "shield", label: "Shield" };
      case "crown":
        return { icon: "crown", label: "Crown" };
    }
  }

  // Otherwise auto-derive from declarative card effects
  if (hasWild && drawCount !== undefined) {
    return {
      icon: "wild_draw_four",
      drawCount,
      label: `Wild +${drawCount}`
    };
  }
  if (hasWild) {
    return { icon: "wild_prism", label: "Wild" };
  }
  if (drawCount !== undefined) {
    return {
      icon: drawCount >= 4 ? "draw_four" : "draw_two",
      drawCount,
      label: `+${drawCount}`
    };
  }
  if (hasSkip) {
    return { icon: "skip", label: "Skip" };
  }
  if (hasReverse) {
    return { icon: "reverse", label: "Reverse" };
  }
  if (hasClear) {
    return { icon: "clear_flame", label: "Clear" };
  }
  // Note: passive burn_on_four_of_rank shared by all cards in a deck shouldn't clutter every card
  if (hasBurn && card.suit === null) {
    return { icon: "burn_quad", label: "Burn" };
  }

  // Friendly fallback for common unsuited action rank tokens
  const upper = card.rank.toUpperCase();
  if (upper === "SKIP") return { icon: "skip", label: "Skip" };
  if (upper === "REV" || upper === "REVERSE") return { icon: "reverse", label: "Reverse" };
  if (upper === "DRAW2" || upper === "+2") return { icon: "draw_two", drawCount: 2, label: "+2" };
  if (upper === "DRAW4" || upper === "+4") return { icon: "draw_four", drawCount: 4, label: "+4" };
  if (upper === "WILD4" || upper === "W+4") return { icon: "wild_draw_four", drawCount: 4, label: "Wild +4" };
  if (upper === "WILD") return { icon: "wild_prism", label: "Wild" };

  return null;
}

export function CardActionCornerGlyph({
  art,
  className = "h-3.5 w-3.5"
}: {
  art: ResolvedCardActionArt;
  className?: string;
}) {
  switch (art.icon) {
    case "skip":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" className={className} aria-hidden="true">
          <circle cx="12" cy="12" r="8.5" />
          <line x1="6.2" y1="17.8" x2="17.8" y2="6.2" />
        </svg>
      );
    case "reverse":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
          <path d="M17 4l3 3-3 3" />
          <path d="M4 11V9a2 2 0 0 1 2-2h14" />
          <path d="M7 20l-3-3 3-3" />
          <path d="M20 13v2a2 2 0 0 1-2 2H4" />
        </svg>
      );
    case "draw_two":
    case "draw_four":
      return (
        <span className="font-['Space_Grotesk'] font-black leading-none tracking-tight">
          +{art.drawCount ?? (art.icon === "draw_four" ? 4 : 2)}
        </span>
      );
    case "wild_draw_four":
      return (
        <span className="font-['Space_Grotesk'] font-black leading-none tracking-tight">
          +{art.drawCount ?? 4}
        </span>
      );
    case "wild_prism":
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path d="M12 2L22 12H12V2Z" fill="#D64550" />
          <path d="M22 12L12 22V12H22Z" fill="#2563EB" />
          <path d="M12 22L2 12H12V22Z" fill="#16A34A" />
          <path d="M2 12L12 2V12H2Z" fill="#D97706" />
        </svg>
      );
    case "clear_flame":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12.7 2.4c.2 2.4-1.2 4.3-2.7 5.9-1.4 1.5-2.8 3.2-2.8 5.5 0 3.3 2.5 5.9 5.6 5.9 3.2 0 5.7-2.6 5.7-6 0-3.2-1.8-6-4.2-7.8.2 1.7-.4 2.9-1.3 3.7.4-2.5-.1-5.1-.3-7.2Z" />
        </svg>
      );
    case "burn_quad":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13 2L4 14h6l-1 8 9-12h-6l1-8Z" />
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3 6.2 20.4l1.1-6.5-4.7-4.6 6.5-.9L12 2.5Z" />
        </svg>
      );
    case "shield":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2L4 5.5v6c0 5 3.4 9.5 8 10.5 4.6-1 8-5.5 8-10.5v-6L12 2Z" />
        </svg>
      );
    case "crown":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M3 18h18l-1.5-10-4.8 4L12 5l-2.7 7-4.8-4L3 18Z" />
        </svg>
      );
  }
}

export function CardActionCenterSvg({
  art,
  size,
  faceId
}: {
  art: ResolvedCardActionArt;
  size: "sm" | "md" | "lg";
  faceId: CardFaceId;
}) {
  const isNoir = faceId === "noir-slate";
  const boxClass =
    size === "sm" ? "h-9 w-9" : size === "md" ? "h-13 w-13" : "h-16 w-16";

  const prismBorder = isNoir ? "rgba(255,255,255,0.22)" : "rgba(27,30,38,0.18)";

  switch (art.icon) {
    case "skip":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={boxClass} aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="currentColor" fillOpacity="0.1" />
          <circle cx="32" cy="32" r="21" stroke="currentColor" strokeWidth="6.5" />
          <line x1="17" y1="47" x2="47" y2="17" stroke="currentColor" strokeWidth="6.5" strokeLinecap="round" />
        </svg>
      );
    case "reverse":
      return (
        <svg viewBox="0 0 64 64" fill="none" className={boxClass} aria-hidden="true">
          <circle cx="32" cy="32" r="25" fill="currentColor" fillOpacity="0.09" />
          <path
            d="M15 26C17.8 16.6 26.8 11 36.6 12.6C43 13.7 48.2 17.8 50.6 23.4"
            stroke="currentColor"
            strokeWidth="5.8"
            strokeLinecap="round"
          />
          <path
            d="M42.5 23.5L51.5 24.5L52.5 15.2"
            stroke="currentColor"
            strokeWidth="5.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M49 38C46.2 47.4 37.2 53 27.4 51.4C21 50.3 15.8 46.2 13.4 40.6"
            stroke="currentColor"
            strokeWidth="5.8"
            strokeLinecap="round"
          />
          <path
            d="M21.5 40.5L12.5 39.5L11.5 48.8"
            stroke="currentColor"
            strokeWidth="5.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "draw_two":
    case "draw_four": {
      const count = art.drawCount ?? (art.icon === "draw_four" ? 4 : 2);
      const cardFill = isNoir ? "#1F2430" : "#FFFFFF";
      return (
        <svg viewBox="0 0 64 64" className={boxClass} aria-hidden="true">
          {count >= 4 ? (
            <>
              <rect x="10" y="16" width="22" height="32" rx="4" transform="rotate(-16 21 32)" fill={cardFill} stroke="currentColor" strokeWidth="3.2" />
              <rect x="19" y="14" width="22" height="32" rx="4" transform="rotate(-5 30 30)" fill={cardFill} stroke="currentColor" strokeWidth="3.2" />
              <rect x="27" y="14" width="22" height="32" rx="4" transform="rotate(6 38 30)" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="3.2" />
              <rect x="34" y="17" width="22" height="32" rx="4" transform="rotate(16 45 33)" fill={cardFill} stroke="currentColor" strokeWidth="3.2" />
            </>
          ) : (
            <>
              <rect x="13" y="15" width="24" height="35" rx="4.5" transform="rotate(-12 25 32.5)" fill={cardFill} stroke="currentColor" strokeWidth="3.5" />
              <rect x="27" y="14" width="24" height="35" rx="4.5" transform="rotate(11 39 31.5)" fill={cardFill} stroke="currentColor" strokeWidth="3.5" />
            </>
          )}
          <rect x="19" y="21" width="28" height="22" rx="7" fill="currentColor" />
          <text
            x="33"
            y="37"
            textAnchor="middle"
            fontSize="16"
            fontWeight="900"
            fontFamily="Space Grotesk, sans-serif"
            fill={isNoir ? "#12151C" : "#FAF8F4"}
          >
            +{count}
          </text>
        </svg>
      );
    }
    case "wild_prism":
      return (
        <svg viewBox="0 0 64 64" className={boxClass} aria-hidden="true">
          <circle cx="32" cy="32" r="26" fill={isNoir ? "#141720" : "#FAF8F4"} stroke={prismBorder} strokeWidth="2.5" />
          <path d="M32 8A24 24 0 0 1 56 32H32V8Z" fill="#D64550" />
          <path d="M56 32A24 24 0 0 1 32 56V32H56Z" fill="#2563EB" />
          <path d="M32 56A24 24 0 0 1 8 32H32V56Z" fill="#16A34A" />
          <path d="M8 32A24 24 0 0 1 32 8V32H8Z" fill="#D97706" />
          <circle cx="32" cy="32" r="9.5" fill={isNoir ? "#171A22" : "#FAF8F4"} stroke={prismBorder} strokeWidth="2" />
          <path d="M32 25l1.9 5.1L39 32l-5.1 1.9L32 39l-1.9-5.1L25 32l5.1-1.9L32 25Z" fill={isNoir ? "#E5B869" : "#1B1E26"} />
        </svg>
      );
    case "wild_draw_four": {
      const count = art.drawCount ?? 4;
      return (
        <svg viewBox="0 0 64 64" className={boxClass} aria-hidden="true">
          <rect x="8" y="18" width="21" height="31" rx="4" transform="rotate(-20 18.5 33.5)" fill="#D64550" stroke={prismBorder} strokeWidth="1.8" />
          <rect x="17" y="12" width="21" height="31" rx="4" transform="rotate(-7 27.5 27.5)" fill="#2563EB" stroke={prismBorder} strokeWidth="1.8" />
          <rect x="27" y="12" width="21" height="31" rx="4" transform="rotate(7 37.5 27.5)" fill="#16A34A" stroke={prismBorder} strokeWidth="1.8" />
          <rect x="35" y="18" width="21" height="31" rx="4" transform="rotate(20 45.5 33.5)" fill="#D97706" stroke={prismBorder} strokeWidth="1.8" />
          <rect x="17" y="23" width="30" height="22" rx="7.5" fill={isNoir ? "#0E1016" : "#1B1E26"} stroke="#E5B869" strokeWidth="2.2" />
          <text
            x="32"
            y="39"
            textAnchor="middle"
            fontSize="16"
            fontWeight="900"
            fontFamily="Space Grotesk, sans-serif"
            fill="#F5C97B"
          >
            +{count}
          </text>
        </svg>
      );
    }
    case "clear_flame":
      return (
        <svg viewBox="0 0 64 64" className={boxClass} aria-hidden="true">
          <circle cx="32" cy="34" r="23" fill="currentColor" fillOpacity="0.1" />
          <path
            d="M34 6c1 9-4 15-9 20-5 5-9 10-9 17 0 9.4 7.4 16 16.5 16S49 52.4 49 42.5C49 32.5 43.2 24 36 18c.6 5.2-1.5 8.8-4.2 11.2 1.2-7.5-.4-15.6-2.2-23.2Z"
            fill="currentColor"
          />
          <path
            d="M32 30c-3 4-6 7.5-6 12.2 0 4.5 3 8 6.8 8s6.6-3.4 6.6-8c0-4.2-2.8-8-7.4-12.2Z"
            fill={isNoir ? "#12151C" : "#FAF8F4"}
            fillOpacity="0.82"
          />
        </svg>
      );
    case "burn_quad":
      return (
        <svg viewBox="0 0 64 64" fill="currentColor" className={boxClass} aria-hidden="true">
          <circle cx="32" cy="32" r="24" fillOpacity="0.1" />
          <path d="M35 8L14 36h15l-3 20 24-28H35l0-20Z" />
        </svg>
      );
    case "star":
      return (
        <svg viewBox="0 0 64 64" fill="currentColor" className={boxClass} aria-hidden="true">
          <circle cx="32" cy="32" r="24" fillOpacity="0.1" />
          <path d="M32 9l6.8 14 15.2 2.2-11 10.7 2.6 15.1L32 43.8 18.4 51 21 35.9 10 25.2 25.2 23 32 9Z" />
        </svg>
      );
    case "shield":
      return (
        <svg viewBox="0 0 64 64" fill="currentColor" className={boxClass} aria-hidden="true">
          <path d="M32 7L12 15.5v15c0 12.5 8.5 23.2 20 26.5 11.5-3.3 20-14 20-26.5v-15L32 7Z" fillOpacity="0.15" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
          <path d="M32 16l-11 4.8v9.4c0 7.4 4.7 13.7 11 16 6.3-2.3 11-8.6 11-16v-9.4L32 16Z" />
        </svg>
      );
    case "crown":
      return (
        <svg viewBox="0 0 64 64" fill="currentColor" className={boxClass} aria-hidden="true">
          <circle cx="32" cy="32" r="24" fillOpacity="0.1" />
          <path d="M10 46h44l-4-24-12 10-6-16-6 16-12-10-4 24Z" />
          <rect x="10" y="48" width="44" height="5" rx="2.5" />
        </svg>
      );
  }
}

export function SuitedEffectBadge({
  art,
  size,
  faceId
}: {
  art: ResolvedCardActionArt;
  size: "sm" | "md" | "lg";
  faceId: CardFaceId;
}) {
  const isNoir = faceId === "noir-slate";
  const isWild = art.icon === "wild_prism" || art.icon === "wild_draw_four";
  const pillColor = isWild
    ? isNoir
      ? "border-[#E5B869]/55 bg-[#1B1E26]/92 text-[#F5C97B]"
      : "border-[#C99B4B]/65 bg-[#FAF8F4]/95 text-[#1B1E26]"
    : art.icon === "clear_flame" || art.icon === "burn_quad"
      ? isNoir
        ? "border-amber-400/50 bg-amber-500/20 text-amber-300"
        : "border-amber-600/40 bg-amber-500/15 text-amber-800"
      : art.icon === "skip" || art.icon === "draw_two" || art.icon === "draw_four"
        ? isNoir
          ? "border-[#F87171]/45 bg-[#F87171]/18 text-[#FCA5A5]"
          : "border-[#D64550]/35 bg-[#D64550]/12 text-[#B4232F]"
        : isNoir
          ? "border-sky-400/45 bg-sky-500/18 text-sky-300"
          : "border-sky-600/35 bg-sky-500/12 text-sky-800";

  return (
    <span
      title={art.label}
      className={`pointer-events-none absolute z-20 inline-flex items-center gap-0.5 rounded-full border font-bold shadow-sm ${pillColor} ${
        size === "sm"
          ? "right-0.5 top-0.5 px-1 py-0.5 text-[7px]"
          : size === "md"
            ? "right-1 top-1 px-1.5 py-0.5 text-[8px]"
            : "right-1.5 top-1.5 px-1.5 py-0.5 text-[9px]"
      }`}
    >
      <CardActionCornerGlyph
        art={art}
        className={size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3"}
      />
      {size !== "sm" &&
        art.icon !== "draw_two" &&
        art.icon !== "draw_four" &&
        art.icon !== "wild_draw_four" && (
          <span className="uppercase tracking-wide leading-none">
            {art.label}
          </span>
        )}
    </span>
  );
}
