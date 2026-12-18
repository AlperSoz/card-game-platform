import { Crown, Sparkles } from "lucide-react";
import type { CardInstance } from "@talo/engine";

export type CardSize = "sm" | "md" | "lg";

interface PlayingCardProps {
  card: CardInstance;
  size?: CardSize;
  selected?: boolean;
  highlighted?: boolean;
  badge?: string;
  disabled?: boolean;
  onClick?: () => void;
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

function getSuitColorStyle(card: CardInstance): {
  textColor: string;
  accentBg: string;
} {
  if (
    card.color === "red" ||
    card.suit === "hearts" ||
    card.suit === "diamonds"
  ) {
    return {
      textColor: "text-[var(--suit-crimson)]",
      accentBg: "bg-[var(--suit-crimson)]/10"
    };
  }
  if (card.color === "blue") {
    return {
      textColor: "text-[#2563EB]",
      accentBg: "bg-[#2563EB]/12"
    };
  }
  if (card.color === "green") {
    return {
      textColor: "text-[#059669]",
      accentBg: "bg-[#059669]/12"
    };
  }
  if (card.color === "gold") {
    return {
      textColor: "text-[#B45309]",
      accentBg: "bg-[#D97706]/14"
    };
  }
  if (card.color === "purple") {
    return {
      textColor: "text-[#7C3AED]",
      accentBg: "bg-[#7C3AED]/12"
    };
  }
  if (card.color === "orange") {
    return {
      textColor: "text-[#EA580C]",
      accentBg: "bg-[#EA580C]/12"
    };
  }
  if (card.color === "teal") {
    return {
      textColor: "text-[#0D9488]",
      accentBg: "bg-[#0D9488]/12"
    };
  }
  if (card.color === "pink") {
    return {
      textColor: "text-[#DB2777]",
      accentBg: "bg-[#DB2777]/12"
    };
  }
  return {
    textColor: "text-[var(--suit-ink)]",
    accentBg: "bg-[var(--suit-ink)]/10"
  };
}

function formatCornerRank(rank: string): string {
  if (rank === "DRAW2") return "+2";
  if (rank === "SKIP") return "SKP";
  if (rank === "REV") return "REV";
  if (rank === "WILD") return "WLD";
  return rank;
}

export function PlayingCard({
  card,
  size = "lg",
  selected = false,
  highlighted = false,
  badge,
  disabled = false,
  onClick,
  className = ""
}: PlayingCardProps) {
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
  const { textColor, accentBg } = getSuitColorStyle(card);
  const cornerRank = formatCornerRank(card.rank);

  const ringClass = selected
    ? "ring-2 ring-[var(--accent-primary)] playing-card-selected-shadow"
    : highlighted
      ? "ring-2 ring-[var(--accent-primary)]/70 playing-card-shadow"
      : "ring-1 ring-black/15 playing-card-shadow";

  const interactiveClass = onClick
    ? "cursor-pointer select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)]"
    : "select-none";

  const content = (
    <div
      className={`relative flex flex-col justify-between overflow-hidden bg-[var(--card-face)] ${SIZE_CLASSES[size]} ${ringClass} ${interactiveClass} ${disabled ? "opacity-60 cursor-not-allowed" : ""} ${className}`}
    >
      {badge && (
        <span className="absolute right-1 top-1 z-10 rounded bg-[var(--accent-primary)] px-1 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#0E0F12] shadow">
          {badge}
        </span>
      )}

      {/* Top-Left Corner Pip */}
      <div
        className={`flex flex-col items-center self-start leading-none ${textColor}`}
      >
        <span
          className={`font-['Space_Grotesk'] font-bold tracking-tight ${
            size === "sm"
              ? "text-[11px]"
              : size === "md"
                ? "text-sm"
                : "text-base"
          }`}
        >
          {cornerRank}
        </span>
        {isSuited && card.suit && (
          <SuitSvg
            suit={card.suit}
            className={
              size === "sm"
                ? "mt-0.5 h-2.5 w-2.5"
                : size === "md"
                  ? "mt-0.5 h-3 w-3"
                  : "mt-0.5 h-3.5 w-3.5"
            }
          />
        )}
        {hasCustomSuit && card.suit && (
          <span className="mt-0.5 text-[8px] font-bold uppercase tracking-wider opacity-80">
            {card.suit.slice(0, 3)}
          </span>
        )}
      </div>

      {/* Center Card Artwork */}
      <div className="flex flex-1 items-center justify-center">
        {isJoker ? (
          <div
            className={`flex flex-col items-center justify-center rounded-lg border px-2 py-1.5 ${
              card.color === "red"
                ? "border-[var(--suit-crimson)]/30 bg-[var(--suit-crimson)]/10 text-[var(--suit-crimson)]"
                : "border-[var(--suit-ink)]/25 bg-[var(--suit-ink)]/8 text-[var(--suit-ink)]"
            }`}
          >
            {card.color === "red" ? (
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
              {card.color === "red" ? "Red" : "Black"}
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
            <SuitSvg
              suit={card.suit}
              className={
                size === "sm"
                  ? "h-5 w-5"
                  : size === "md"
                    ? "h-7 w-7"
                    : "h-9 w-9"
              }
            />
          </div>
        ) : hasCustomSuit && card.suit ? (
          <div
            className={`flex max-w-full flex-col items-center justify-center rounded-lg border border-current/25 px-2 py-1 text-center ${accentBg} ${textColor}`}
          >
            <span
              className={`font-['Space_Grotesk'] font-bold ${
                size === "sm"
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
                size === "sm"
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
        className={`flex rotate-180 flex-col items-center self-end leading-none ${textColor}`}
        aria-hidden="true"
      >
        <span
          className={`font-['Space_Grotesk'] font-bold tracking-tight ${
            size === "sm"
              ? "text-[11px]"
              : size === "md"
                ? "text-sm"
                : "text-base"
          }`}
        >
          {cornerRank}
        </span>
        {isSuited && card.suit && (
          <SuitSvg
            suit={card.suit}
            className={
              size === "sm"
                ? "mt-0.5 h-2.5 w-2.5"
                : size === "md"
                  ? "mt-0.5 h-3 w-3"
                  : "mt-0.5 h-3.5 w-3.5"
            }
          />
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
      disabled={disabled}
      aria-label={card.name}
      aria-pressed={selected}
      className="inline-block bg-transparent p-0 text-left focus:outline-none"
    >
      {content}
    </button>
  );
}
