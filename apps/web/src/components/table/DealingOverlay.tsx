import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion.js";
import { playSoundEffect } from "../../lib/sound.js";
import type { SeatCoordinate } from "../../lib/table-layout.js";
import { useAppStore } from "../../store/useAppStore.js";
import { CardBack } from "../cards/CardBack.js";

interface DealingOverlayProps {
  dealNonce: number;
  seatCoords: readonly SeatCoordinate[];
  totalCardsPerCycle?: number;
}

export function DealingOverlay({
  dealNonce,
  seatCoords,
  totalCardsPerCycle = 12
}: DealingOverlayProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const sound = useAppStore((s) => s.sound);
  const [activeNonce, setActiveNonce] = useState<number>(0);

  useEffect(() => {
    if (dealNonce <= 0 || prefersReducedMotion) return;
    setActiveNonce(dealNonce);

    const soundTimers: number[] = [];
    const maxSounds = Math.min(8, totalCardsPerCycle);
    for (let i = 0; i < maxSounds; i++) {
      soundTimers.push(
        window.setTimeout(() => {
          playSoundEffect("card_deal", sound);
        }, i * 85)
      );
    }

    const doneTimer = window.setTimeout(() => {
      setActiveNonce((cur) => (cur === dealNonce ? 0 : cur));
    }, 1150);

    return () => {
      soundTimers.forEach((t) => window.clearTimeout(t));
      window.clearTimeout(doneTimer);
    };
  }, [dealNonce, prefersReducedMotion, sound, totalCardsPerCycle]);

  if (activeNonce === 0 || prefersReducedMotion) return null;

  const targets: Array<{ x: string; y: string }> = [
    ...seatCoords.map((c) => ({ x: `${c.xPct - 50}vw`, y: `${c.yPct - 50}vh` })),
    { x: "0px", y: "34vh" }
  ];

  const count = Math.min(16, Math.max(targets.length * 2, totalCardsPerCycle));

  return (
    <div
      key={activeNonce}
      data-testid="dealing-overlay"
      className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center overflow-hidden"
      aria-hidden="true"
    >
      {Array.from({ length: count }).map((_, idx) => {
        const target = targets[idx % targets.length]!;
        return (
          <motion.div
            key={idx}
            initial={{ x: 0, y: 0, scale: 0.55, opacity: 1, rotate: -12 }}
            animate={{
              x: target.x,
              y: target.y,
              scale: 0.72,
              opacity: 0,
              rotate: (idx % 2 === 0 ? 1 : -1) * 18
            }}
            transition={{
              duration: 0.36,
              delay: idx * 0.055,
              ease: "easeOut"
            }}
            className="absolute"
          >
            <CardBack size="sm" />
          </motion.div>
        );
      })}
    </div>
  );
}
