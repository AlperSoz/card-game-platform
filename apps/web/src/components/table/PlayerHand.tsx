import type { CardInstance } from "@talo/engine";
import { ArrowDownAZ, ArrowUpAZ, Eraser, Palette, Spade } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { HandSortMode } from "../../lib/hand-utils.js";
import { playSoundEffect } from "../../lib/sound.js";
import { useAppStore } from "../../store/useAppStore.js";
import { PlayingCard } from "../cards/PlayingCard.js";

interface PlayerHandProps {
  cards: readonly CardInstance[];
  selectedCardIds: readonly string[];
  sortMode: HandSortMode;
  colorOnly?: boolean;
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
  colorOnly = false,
  openingRequiredCardId,
  highlightedCardIds = [],
  highlightBadge,
  onToggleCard,
  onClearSelection,
  onChangeSortMode
}: PlayerHandProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(960);
  const [isDragging, setIsDragging] = useState(false);
  const sound = useAppStore((s) => s.sound);

  // Drag-swipe multi-card selection state (fast combo building in Murlan, etc.)
  const dragModeRef = useRef<"select" | "deselect" | null>(null);
  const dragStartCardRef = useRef<string | null>(null);
  const dragStartSelectedRef = useRef<boolean>(false);
  const dragMovedRef = useRef<boolean>(false);
  const dragTouchedRef = useRef<Set<string>>(new Set());
  const suppressNextClickRef = useRef<boolean>(false);

  useEffect(() => {
    const handlePointerEnd = () => {
      if (dragModeRef.current !== null && dragMovedRef.current) {
        suppressNextClickRef.current = true;
        window.setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 0);
      }
      dragModeRef.current = null;
      dragStartCardRef.current = null;
      dragMovedRef.current = false;
      dragTouchedRef.current.clear();
      setIsDragging(false);
    };
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    setContainerWidth(el.clientWidth || 960);
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) {
        setContainerWidth(width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const selectedSet = new Set(selectedCardIds);
  const highlightedSet = new Set(highlightedCardIds);
  const count = cards.length;

  // Dynamic card overlap based on viewport width and card count so 390px mobile,
  // 768px tablet, and 27-card Murlan hands fit cleanly without clipping.
  const cardWidth = containerWidth < 640 ? 96 : 100;
  const usableWidth = Math.max(220, containerWidth - 48);
  let overlapPx =
    count <= 8 ? -16 : count <= 14 ? -34 : count <= 20 ? -50 : -64;

  if (count > 1) {
    const desiredStep = (usableWidth - cardWidth) / (count - 1);
    const neededOverlap = desiredStep - cardWidth;
    if (neededOverlap < overlapPx) {
      overlapPx = Math.max(-72, Math.floor(neededOverlap));
    }
  }

  const maxTiltDeg =
    containerWidth < 520 ? Math.min(4.5, count * 0.35) : Math.min(8, count * 0.55);

  return (
    <div ref={containerRef} className="flex w-full min-w-0 flex-col items-center">
      {/* Sort & Selection Utility Strip */}
      <div className="mb-1 flex flex-wrap items-center justify-center gap-1.5">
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
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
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
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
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
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {colorOnly ? (
              <>
                <Palette className="h-3 w-3" />
                <span>Color</span>
              </>
            ) : (
              <>
                <Spade className="h-3 w-3" />
                <span>Suit</span>
              </>
            )}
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

      {/* Arched Card Fan — generous vertical padding prevents clipping raised/hovered/tilted cards */}
      <div className="w-full max-w-full overflow-x-auto pb-6 pt-10">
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
              const arcDrop = Math.pow(normalized, 2) * 12;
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
                onClick: () => {
                  if (suppressNextClickRef.current) return;
                  playSoundEffect("card_select", sound);
                  onToggleCard(card.instanceId);
                }
              };
              if (badgeText !== undefined) {
                cardProps.badge = badgeText;
              }

              return (
                <motion.div
                  key={card.instanceId}
                  layout
                  className="shrink-0"
                  onPointerDown={(e) => {
                    if (e.button !== undefined && e.button !== 0) return;
                    dragModeRef.current = selected ? "deselect" : "select";
                    dragStartCardRef.current = card.instanceId;
                    dragStartSelectedRef.current = selected;
                    dragMovedRef.current = false;
                    dragTouchedRef.current = new Set([card.instanceId]);
                    setIsDragging(true);
                  }}
                  onPointerEnter={() => {
                    const mode = dragModeRef.current;
                    if (!mode || dragTouchedRef.current.has(card.instanceId)) {
                      return;
                    }
                    const wantSelected = mode === "select";
                    if (!dragMovedRef.current) {
                      dragMovedRef.current = true;
                      suppressNextClickRef.current = true;
                      const startId = dragStartCardRef.current;
                      if (
                        startId &&
                        dragStartSelectedRef.current !== wantSelected
                      ) {
                        onToggleCard(startId);
                      }
                    }
                    dragTouchedRef.current.add(card.instanceId);
                    if (selected !== wantSelected) {
                      playSoundEffect("card_select", sound);
                      onToggleCard(card.instanceId);
                    }
                  }}
                  style={{
                    marginLeft: idx === 0 ? 0 : `${overlapPx}px`,
                    zIndex: isDragging ? idx + 1 : selected ? 40 + idx : idx + 1,
                    transformOrigin: "bottom center"
                  }}
                  animate={{
                    y: selected ? -24 : arcDrop,
                    rotate: selected ? angle * 0.35 : angle
                  }}
                  whileHover={{
                    y: selected ? -28 : arcDrop - 12,
                    zIndex: isDragging ? idx + 1 : 60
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
