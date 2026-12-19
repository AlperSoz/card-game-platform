import type { TableReaction } from "@talo/protocol";
import { AnimatePresence, motion } from "motion/react";
import { getQuickReactionLabel } from "./QuickReactionsBar.js";

interface SeatReactionBubbleProps {
  reaction: TableReaction | null | undefined;
  className?: string | undefined;
}

export function SeatReactionBubble({
  reaction,
  className = "-top-4 right-2"
}: SeatReactionBubbleProps) {
  return (
    <AnimatePresence mode="wait">
      {reaction && (
        <motion.div
          key={reaction.id}
          initial={{ opacity: 0, y: 10, scale: 0.72 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -12, scale: 0.85 }}
          transition={{ type: "spring", stiffness: 420, damping: 24 }}
          className={`pointer-events-none absolute z-30 inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--accent-primary)]/60 bg-[var(--bg-surface)] px-2.5 py-0.5 text-xs font-bold text-[var(--accent-hover)] shadow-[0_6px_18px_rgba(0,0,0,0.45)] ${className}`}
          role="status"
          aria-live="polite"
        >
          <span>{getQuickReactionLabel(reaction.reactionId)}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
