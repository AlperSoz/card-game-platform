import { useState } from "react";
import { BRAND } from "../../config/brand.js";
import { getCardBack, type CardBackId } from "../../config/themes.js";
import { useAppStore } from "../../store/useAppStore.js";
import type { CardSize } from "./PlayingCard.js";

interface CardBackProps {
  size?: CardSize;
  cardBackIdOverride?: CardBackId | undefined;
  className?: string;
}

const BACK_SIZE: Record<CardSize, string> = {
  sm: "h-20 w-14 rounded-lg",
  md: "h-28 w-20 rounded-xl",
  lg: "h-34 w-24 rounded-xl sm:h-36 sm:w-25"
};

export function CardBack({
  size = "md",
  cardBackIdOverride,
  className = ""
}: CardBackProps) {
  const storeBackId = useAppStore((s) => s.theme.cardBackId);
  const activeBackId = cardBackIdOverride ?? storeBackId;
  const back = getCardBack(activeBackId);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = failedSrc !== back.imageUrl;

  return (
    <div
      data-card-back={activeBackId}
      className={`playing-card-shadow relative flex items-center justify-center overflow-hidden bg-[var(--bg-surface)] ${BACK_SIZE[size]} ${className}`}
      style={{
        backgroundImage: back.fallbackGradient,
        boxShadow: `inset 0 0 0 1px ${back.borderAccent}, 0 10px 24px -6px rgba(0, 0, 0, 0.62), 0 2px 6px rgba(0, 0, 0, 0.35)`
      }}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={back.imageUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={() => setFailedSrc(back.imageUrl)}
          className="h-full w-full select-none object-cover"
        />
      ) : (
        <div
          className="m-1 flex h-[calc(100%-0.5rem)] w-[calc(100%-0.5rem)] items-center justify-center rounded-sm border"
          style={{ borderColor: back.borderAccent }}
        >
          <span className="font-['Space_Grotesk'] text-[10px] font-bold text-[var(--accent-primary)]">
            {BRAND.monogram}
          </span>
        </div>
      )}
    </div>
  );
}
