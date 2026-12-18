import type { CardInstance } from "@talo/engine";
import { ArrowDownAZ, ArrowUpAZ, Eraser, Spade } from "lucide-react";
import { motion } from "motion/react";
import type { HandSortMode } from "../../lib/hand-utils.js";
import { PlayingCard } from "../cards/PlayingCard.js";

interface PlayerHandProps {
  cards: readonly CardInstance[];
  selectedCardIds: readonly string[];
  sortMode: HandSortMode;
  openingRequiredCardId: string | null;
  highlightedCardIds?: readonly string[];
  highlightBadge?: string;
  onToggleCard: (cardId: string) => void;
  onClearSelection: () => void;
  onChangeSortMode: (mode: HandSortMode) => void;
}

export function PlayerHand({
  cards,
  selectedCardIds,
  sortMode,
  openingRequiredCardId,
  highlightedCardIds = [],
  highlightBadge,
  onToggleCard,
  onClearSelection,
  onChangeSortMode
}: PlayerHandProps) {
  const selectedSet = new Set(selectedCardIds);
  const highlightedSet = new Set(highlightedCardIds);
  const count = cards.length;

  // Responsive card overlap so both 5-card and 27-card Murlan hands fit cleanly without clipping.
  const overlapPx =
    count <= 8 ? -16 : count <= 14 ? -34 : count <= 20 ? -50 : -64;
  const maxTiltDeg = Math.min(8, count * 0.55);

  return (
    <div className="flex w-full flex-col items-center">
      {/* Sort & Selection Utility Strip */}
      <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5">
        <div
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-1 text-[11px]"
          role="group"
          aria-label="Sort hand"
        >
          <button
            type="button"
            onClick={() => onChangeSortMode("rank_asc")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
              sortMode === "rank_asc"
                ? "bg-[var(--accent-primary)] text-[#0E0F12]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ArrowUpAZ className="h-3 w-3" />
            <span>Rank ↑</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSortMode("rank_desc")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
              sortMode === "rank_desc"
                ? "bg-[var(--accent-primary)] text-[#0E0F12]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ArrowDownAZ className="h-3 w-3" />
            <span>Rank ↓</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeSortMode("suit")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
              sortMode === "suit"
                ? "bg-[var(--accent-primary)] text-[#0E0F12]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Spade className="h-3 w-3" />
            <span>Suit</span>
          </button>
        </div>

        {selectedCardIds.length > 0 && (
          <button
            type="button"
            onClick={onClearSelection}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 py-1.5 text-[11px] font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/40 hover:text-[var(--text-primary)]"
          >
            <Eraser className="h-3 w-3" />
            <span>Clear ({selectedCardIds.length})</span>
          </button>
        )}
      </div>

      {/* Arched Card Fan */}
      <div className="w-full overflow-x-auto overflow-y-hidden pb-3 pt-7">
        {count === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            No cards remaining in hand.
          </div>
        ) : (
          <div className="mx-auto flex w-fit items-end justify-center px-6">
            {cards.map((card, idx) => {
              const selected = selectedSet.has(card.instanceId);
              const isOpeningRequired =
                openingRequiredCardId !== null &&
                card.templateId === openingRequiredCardId;
              const isExchangeHighlight = highlightedSet.has(card.instanceId);

              const normalized =
                count > 1 ? (idx / (count - 1)) * 2 - 1 : 0; // -1 .. +1
              const angle = normalized * maxTiltDeg;
              const arcDrop = Math.pow(normalized, 2) * 14;
              const badgeText = isExchangeHighlight
                ? highlightBadge
                : isOpeningRequired
                  ? "Lead"
                  : undefined;

              const cardProps: {
                card: CardInstance;
                size: "lg";
                selected: boolean;
                highlighted: boolean;
                badge?: string;
                onClick: () => void;
              } = {
                card,
                size: "lg",
                selected,
                highlighted: isOpeningRequired || isExchangeHighlight,
                onClick: () => onToggleCard(card.instanceId)
              };
              if (badgeText !== undefined) {
                cardProps.badge = badgeText;
              }

              return (
                <motion.div
                  key={card.instanceId}
                  layout
                  style={{
                    marginLeft: idx === 0 ? 0 : `${overlapPx}px`,
                    zIndex: selected ? 40 + idx : idx + 1,
                    transformOrigin: "bottom center"
                  }}
                  animate={{
                    y: selected ? -26 : arcDrop,
                    rotate: selected ? angle * 0.35 : angle
                  }}
                  whileHover={{
                    y: selected ? -30 : arcDrop - 12,
                    zIndex: 60
                  }}
                  transition={{ type: "spring", stiffness: 380, damping: 26 }}
                >
                  <PlayingCard {...cardProps} />
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
