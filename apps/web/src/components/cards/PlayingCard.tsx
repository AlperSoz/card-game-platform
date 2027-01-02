import { Crown, Sparkles } from "lucide-react";
import { memo, type MouseEvent } from "react";
import type { CardInstance } from "@talo/engine";
import {
  CARD_COLOR_PALETTE,
  ROYAL_GILDED_EMBLEMS,
  type CardFaceId
} from "../../config/themes.js";
import { useAppStore } from "../../store/useAppStore.js";
import {
  CardActionCenterSvg,
  CardActionCornerGlyph,
  resolveCardActionArt,
  SuitedEffectBadge
} from "./CardActionArt.js";

export type CardSize = "sm" | "md" | "lg";

interface PlayingCardProps {
  card: CardInstance;
  size?: CardSize;
  selected?: boolean;
  highlighted?: boolean;
  badge?: string;
  disabled?: boolean;
  cardFaceIdOverride?: CardFaceId | undefined;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  onDoubleClick?: (e: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}

const SIZE_CLASSES: Record<CardSize, string> = {
  sm: "h-20 w-14 rounded-lg p-1.5",
  md: "h-28 w-20 rounded-xl p-2",
  lg: "h-34 w-24 rounded-xl p-2.5 sm:h-36 sm:w-25"
};

function SuitSvg({
  suit,
  className
}: {
  suit: string;
  className?: string;
}) {
  switch (suit) {
    case "spades":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2C9 6.2 4 9.6 4 14a4.5 4.5 0 0 0 6.8 3.9L9.4 22h5.2l-1.4-4.1A4.5 4.5 0 0 0 20 14c0-4.4-5-7.8-8-12Z" />
        </svg>
      );
    case "hearts":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z" />
        </svg>
      );
    case "diamonds":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2L20 12L12 22L4 12Z" />
        </svg>
      );
    case "clubs":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M12 2.5a4 4 0 0 0-3.5 5.9A4.2 4.2 0 1 0 9.8 16l-1.1 5.5h6.6L14.2 16a4.2 4.2 0 1 0 1.3-7.6A4 4 0 0 0 12 2.5Z" />
        </svg>
      );
    default:
      return null;
  }
}

const STANDARD_SUITS = new Set(["spades", "hearts", "diamonds", "clubs"]);

function isStandardSuit(suit: string | null): suit is string {
  return suit !== null && STANDARD_SUITS.has(suit);
}

function resolveColorKey(card: CardInstance): string {
  if (card.color && card.color in CARD_COLOR_PALETTE) {
    return card.color;
  }
  if (card.suit === "hearts" || card.suit === "diamonds") {
    return "red";
  }
  return "black";
}

function getSuitColorStyle(
  card: CardInstance,
  faceId: CardFaceId
): {
  textColor: string;
  accentBg: string;
} {
  const isNoir = faceId === "noir-slate";
  const isFourColor = faceId === "tournament-4color";

  // Tournament 4-Color gives distinct high-contrast hues to diamonds & clubs
  if (isFourColor && card.suit === "diamonds") {
    return {
      textColor: "text-[var(--suit-diamond-4c)]",
      accentBg: "bg-[var(--suit-diamond-4c)]/12"
    };
  }
  if (isFourColor && card.suit === "clubs") {
    return {
      textColor: "text-[var(--suit-club-4c)]",
      accentBg: "bg-[var(--suit-club-4c)]/12"
    };
  }

  const key = resolveColorKey(card);
  const entry = CARD_COLOR_PALETTE[key] ?? CARD_COLOR_PALETTE.black!;
  return isNoir
    ? { textColor: entry.darkText, accentBg: entry.darkAccentBg }
    : { textColor: entry.lightText, accentBg: entry.lightAccentBg };
}

function getEmblemKey(
  card: CardInstance,
  isJoker: boolean
): "J" | "Q" | "K" | "BJ" | "RJ" | null {
  if (isJoker) {
    return card.color === "red" || card.rank === "RJ" ? "RJ" : "BJ";
  }
  if (card.rank === "J" || card.rank === "Q" || card.rank === "K") {
    return card.rank;
  }
  return null;
}

function formatCornerRank(rank: string): string {
  if (rank === "DRAW2") return "+2";
  if (rank === "DRAW4") return "+4";
  if (rank === "WILD4") return "+4";
  if (rank === "SKIP") return "SKP";
  if (rank === "REV") return "REV";
  if (rank === "WILD") return "WLD";
  return rank;
}

const SURFACE_CLASSES: Record<CardFaceId, string> = {
  "classic-ivory": "card-surface-classic",
  "royal-gilded": "card-surface-gilded",
  "noir-slate": "card-surface-noir",
  "tournament-4color": "card-surface-tournament"
};

export const PlayingCard = memo(function PlayingCard({
  card,
  size = "lg",
  selected = false,
  highlighted = false,
  badge,
  disabled = false,
  cardFaceIdOverride,
  onClick,
  onDoubleClick,
  className = ""
}: PlayingCardProps) {
  const storeFaceId = useAppStore((s) => s.theme.cardFaceId);
  const activeFaceId = cardFaceIdOverride ?? storeFaceId;

  const isNoir = activeFaceId === "noir-slate";
  const isGilded = activeFaceId === "royal-gilded";
  const isFourColor = activeFaceId === "tournament-4color";

  const isJoker =
    card.tags.includes("joker") || card.rank === "BJ" || card.rank === "RJ";
  const isSuited = isStandardSuit(card.suit) && !isJoker;
  const hasCustomSuit =
    card.suit !== null && !isStandardSuit(card.suit) && !isJoker;
  const isRoyal =
    card.rank === "J" ||
    card.rank === "Q" ||
    card.rank === "K" ||
    card.rank === "A";

  const { textColor, accentBg } = getSuitColorStyle(card, activeFaceId);
  const cornerRank = formatCornerRank(card.rank);
  const actionArt = !isJoker ? resolveCardActionArt(card) : null;
  const useUnsuitedActionArt = Boolean(actionArt && !isSuited);
  const useSuitedEffectBadge = Boolean(actionArt && isSuited);
  const isWildCard =
    actionArt?.icon === "wild_prism" || actionArt?.icon === "wild_draw_four";
  const emblemKey = isGilded ? getEmblemKey(card, isJoker) : null;
  const emblemUrl = emblemKey ? ROYAL_GILDED_EMBLEMS[emblemKey] : null;

  const ringClass = selected
    ? "ring-2 ring-[var(--accent-primary)] playing-card-selected-shadow"
    : highlighted
      ? "ring-2 ring-[var(--accent-primary)]/70 playing-card-shadow"
      : isNoir
        ? "ring-1 ring-white/30 shadow-[0_6px_16px_rgba(0,0,0,0.55)]"
        : isGilded
          ? "ring-1 ring-[#C99B4B]/45 playing-card-shadow"
          : "ring-1 ring-black/15 playing-card-shadow";

  const interactiveClass = onClick ? "cursor-pointer select-none" : "select-none";

  const cornerRankSize = isFourColor
    ? size === "sm"
      ? "text-[13px] font-black"
      : size === "md"
        ? "text-[17px] font-black"
        : "text-xl font-black"
    : size === "sm"
      ? "text-[11px] font-bold"
      : size === "md"
        ? "text-sm font-bold"
        : "text-base font-bold";

  const cornerPipSize =
    isFourColor || isGilded
      ? size === "sm"
        ? "mt-0.5 h-3 w-3"
        : size === "md"
          ? "mt-0.5 h-3.5 w-3.5"
          : "mt-0.5 h-4 w-4"
      : size === "sm"
        ? "mt-0.5 h-2.5 w-2.5"
        : size === "md"
          ? "mt-0.5 h-3 w-3"
          : "mt-0.5 h-3.5 w-3.5";

  const centerSuitSize = isFourColor
    ? size === "sm"
      ? "h-6 w-6"
      : size === "md"
        ? "h-9 w-9"
        : "h-11 w-11"
    : size === "sm"
      ? "h-5 w-5"
      : size === "md"
        ? "h-7 w-7"
        : "h-9 w-9";

  const content = (
    <div
      data-card-face={activeFaceId}
      className={`relative flex flex-col justify-between overflow-hidden ${SURFACE_CLASSES[activeFaceId]} ${SIZE_CLASSES[size]} ${ringClass} ${interactiveClass} ${disabled ? "cursor-not-allowed opacity-60" : ""} ${className}`}
    >
      {/* Royal Gilded Inner Gold Hairline Frame */}
      {isGilded && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-[3px] border border-[#C99B4B]/45 ${
            size === "sm" ? "rounded-[6px]" : "rounded-[9px]"
          }`}
        />
      )}

      {badge && (
        <span className="absolute right-1 top-1 z-20 rounded bg-[var(--accent-primary)] px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--accent-contrast)] shadow">
          {badge}
        </span>
      )}

      {!badge && useSuitedEffectBadge && actionArt && (
        <SuitedEffectBadge art={actionArt} size={size} faceId={activeFaceId} />
      )}

      {/* Top-Left Corner Pip */}
      <div
        className={`relative z-10 flex flex-col items-center self-start leading-none ${textColor}`}
      >
        {useUnsuitedActionArt && actionArt ? (
          <>
            {actionArt.icon === "draw_two" ||
            actionArt.icon === "draw_four" ||
            actionArt.icon === "wild_draw_four" ? (
              <span
                className={`font-['Space_Grotesk'] font-black tracking-tight ${
                  isWildCard
                    ? isNoir
                      ? "text-[#F5C97B]"
                      : "text-[#1B1E26]"
                    : ""
                } ${cornerRankSize}`}
              >
                +{actionArt.drawCount ?? (actionArt.icon === "draw_two" ? 2 : 4)}
              </span>
            ) : (
              <CardActionCornerGlyph
                art={actionArt}
                className={
                  size === "sm"
                    ? "h-3.5 w-3.5"
                    : size === "md"
                      ? "h-4 w-4"
                      : "h-4.5 w-4.5"
                }
              />
            )}
            {actionArt.icon === "wild_draw_four" && (
              <span className="mt-0.5 h-1.5 w-3.5 rounded-full bg-gradient-to-r from-[#D64550] via-[#2563EB] to-[#D97706]" />
            )}
          </>
        ) : (
          <span className={`font-['Space_Grotesk'] tracking-tight ${cornerRankSize}`}>
            {cornerRank}
          </span>
        )}
        {isSuited && card.suit && (
          <SuitSvg suit={card.suit} className={cornerPipSize} />
        )}
        {hasCustomSuit && card.suit && (
          <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider opacity-80">
            {card.suit.slice(0, 3)}
          </span>
        )}
      </div>

      {/* Center Card Artwork */}
      <div className="relative z-10 flex flex-1 items-center justify-center">
        {emblemUrl ? (
          <div className="flex flex-col items-center justify-center">
            <img
              src={emblemUrl}
              alt=""
              aria-hidden="true"
              draggable={false}
              className={`pointer-events-none select-none object-contain mix-blend-multiply ${
                isJoker
                  ? size === "sm"
                    ? "h-8 w-8"
                    : size === "md"
                      ? "h-12 w-12"
                      : "h-16 w-16"
                  : size === "sm"
                    ? "h-9 w-9"
                    : size === "md"
                      ? "h-13 w-13"
                      : "h-17 w-17"
              }`}
            />
            {isJoker && (
              <span
                className={`mt-0.5 font-bold uppercase tracking-widest ${
                  size === "sm" ? "text-[7px]" : "text-[8px]"
                } ${textColor}`}
              >
                {card.color === "red" || card.rank === "RJ" ? "Red" : "Black"}
              </span>
            )}
          </div>
        ) : isJoker ? (
          <div
            className={`flex flex-col items-center justify-center rounded-lg border px-2 py-1.5 ${
              card.color === "red" || card.rank === "RJ"
                ? isNoir
                  ? "border-[#F87171]/40 bg-[#F87171]/14 text-[#F87171]"
                  : "border-[var(--suit-crimson)]/30 bg-[var(--suit-crimson)]/10 text-[var(--suit-crimson)]"
                : isNoir
                  ? "border-[#F1EFEA]/35 bg-[#F1EFEA]/12 text-[#F1EFEA]"
                  : "border-[var(--suit-ink)]/25 bg-[var(--suit-ink)]/8 text-[var(--suit-ink)]"
            }`}
          >
            {card.color === "red" || card.rank === "RJ" ? (
              <Sparkles
                className={
                  size === "sm"
                    ? "h-4 w-4"
                    : size === "md"
                      ? "h-6 w-6"
                      : "h-7 w-7"
                }
              />
            ) : (
              <Crown
                className={
                  size === "sm"
                    ? "h-4 w-4"
                    : size === "md"
                      ? "h-6 w-6"
                      : "h-7 w-7"
                }
              />
            )}
            <span className="mt-0.5 text-[8px] font-bold uppercase tracking-widest">
              {card.color === "red" || card.rank === "RJ" ? "Red" : "Black"}
            </span>
          </div>
        ) : isSuited && card.suit ? (
          <div
            className={`flex items-center justify-center ${
              isRoyal
                ? `rounded-lg border border-current/20 ${accentBg} p-1.5`
                : ""
            } ${textColor}`}
          >
            <SuitSvg suit={card.suit} className={centerSuitSize} />
          </div>
        ) : useUnsuitedActionArt && actionArt ? (
          <div className={`flex flex-col items-center justify-center ${textColor}`}>
            <CardActionCenterSvg
              art={actionArt}
              size={size}
              faceId={activeFaceId}
            />
            {size === "lg" && (
              <span
                className={`mt-1 text-[9px] font-bold uppercase tracking-widest opacity-85 ${
                  isWildCard
                    ? isNoir
                      ? "text-[#F5C97B]"
                      : "text-[#1B1E26]"
                    : ""
                }`}
              >
                {actionArt.label}
              </span>
            )}
          </div>
        ) : hasCustomSuit && card.suit ? (
          <div
            className={`flex max-w-full flex-col items-center justify-center rounded-lg border border-current/25 px-2 py-1 text-center ${accentBg} ${textColor}`}
          >
            <span
              className={`font-['Space_Grotesk'] font-bold ${
                isFourColor
                  ? size === "sm"
                    ? "text-sm font-black"
                    : size === "md"
                      ? "text-base font-black"
                      : "text-xl font-black"
                  : size === "sm"
                    ? "text-xs"
                    : size === "md"
                      ? "text-sm"
                      : "text-lg"
              }`}
            >
              {cornerRank}
            </span>
            <span className="max-w-16 truncate text-[8px] font-bold uppercase tracking-wider opacity-85">
              {card.suit}
            </span>
          </div>
        ) : (
          <div
            className={`flex items-center justify-center rounded-lg border border-current/25 px-2 py-1 ${accentBg} ${textColor}`}
          >
            <span
              className={`font-['Space_Grotesk'] font-bold ${
                isFourColor
                  ? size === "sm"
                    ? "text-sm font-black"
                    : size === "md"
                      ? "text-lg font-black"
                      : "text-2xl font-black"
                  : size === "sm"
                    ? "text-xs"
                    : size === "md"
                      ? "text-base"
                      : "text-xl"
              }`}
            >
              {cornerRank}
            </span>
          </div>
        )}
      </div>

      {/* Bottom-Right Mirrored Corner Pip */}
      <div
        className={`relative z-10 flex rotate-180 flex-col items-center self-end leading-none ${textColor}`}
        aria-hidden="true"
      >
        {useUnsuitedActionArt && actionArt ? (
          <>
            {actionArt.icon === "draw_two" ||
            actionArt.icon === "draw_four" ||
            actionArt.icon === "wild_draw_four" ? (
              <span
                className={`font-['Space_Grotesk'] font-black tracking-tight ${
                  isWildCard
                    ? isNoir
                      ? "text-[#F5C97B]"
                      : "text-[#1B1E26]"
                    : ""
                } ${cornerRankSize}`}
              >
                +{actionArt.drawCount ?? (actionArt.icon === "draw_two" ? 2 : 4)}
              </span>
            ) : (
              <CardActionCornerGlyph
                art={actionArt}
                className={
                  size === "sm"
                    ? "h-3.5 w-3.5"
                    : size === "md"
                      ? "h-4 w-4"
                      : "h-4.5 w-4.5"
                }
              />
            )}
          </>
        ) : (
          <span className={`font-['Space_Grotesk'] tracking-tight ${cornerRankSize}`}>
            {cornerRank}
          </span>
        )}
        {isSuited && card.suit && (
          <SuitSvg suit={card.suit} className={cornerPipSize} />
        )}
        {hasCustomSuit && card.suit && (
          <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider opacity-80">
            {card.suit.slice(0, 3)}
          </span>
        )}
      </div>
    </div>
  );

  if (!onClick) {
    return (
      <div aria-label={card.name} className="inline-block">
        {content}
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      disabled={disabled}
      aria-label={card.name}
      aria-pressed={selected}
      className={`inline-block bg-transparent p-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg-canvas)] ${
        size === "sm" ? "rounded-lg" : "rounded-xl"
      }`}
    >
      {content}
    </button>
  );
});
