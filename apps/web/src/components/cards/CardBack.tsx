import { BRAND } from "../../config/brand.js";
import type { CardSize } from "./PlayingCard.js";

interface CardBackProps {
  size?: CardSize;
  className?: string;
}

const BACK_SIZE: Record<CardSize, string> = {
  sm: "h-14 w-10 rounded-md",
  md: "h-24 w-16 rounded-xl",
  lg: "h-32 w-22 rounded-xl"
};

export function CardBack({ size = "md", className = "" }: CardBackProps) {
  return (
    <div
      className={`playing-card-shadow relative flex items-center justify-center border border-[var(--accent-primary)]/45 bg-[var(--bg-surface)] p-1 ${BACK_SIZE[size]} ${className}`}
      aria-hidden="true"
    >
      <div className="flex h-full w-full items-center justify-center rounded-md border border-[var(--accent-primary)]/30 bg-[radial-gradient(circle_at_center,rgba(229,184,105,0.16),rgba(14,15,18,0.9))]">
        <span className="font-['Space_Grotesk'] text-[10px] font-bold text-[var(--accent-primary)]">
          {BRAND.monogram}
        </span>
      </div>
    </div>
  );
}
