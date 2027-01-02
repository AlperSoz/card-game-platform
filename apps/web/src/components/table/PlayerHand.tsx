import type { CardInstance } from "@talo/engine";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  CopyCheck,
  Eraser,
  GripHorizontal,
  Palette,
  Spade
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { HandSortMode } from "../../lib/hand-utils.js";
import { playSoundEffect } from "../../lib/sound.js";
import { useAppStore } from "../../store/useAppStore.js";
import { PlayingCard } from "../cards/PlayingCard.js";

const SWIPE_THRESHOLD_PX = 18;

interface PlayerHandProps {
  cards: readonly CardInstance[];
  selectedCardIds: readonly string[];
  sortMode: HandSortMode;
  colorOnly?: boolean;
  firstPersonMode?: boolean;
  hideSortBar?: boolean | undefined;
  compactLandscape?: boolean | undefined;
  collapsed?: boolean | undefined;
  onPeekChange?: (peeking: boolean) => void;
  openingRequiredCardId: string | null;
  highlightedCardIds?: readonly string[];
  highlightBadge?: string;
  dimmedCardIds?: readonly string[];
  disabledCardIds?: readonly string[];
  onToggleCard: (cardId: string) => void;
  onSetSelectedCardIds?: (cardIds: string[]) => void;
  onReorderCards?: (orderedIds: string[]) => void;
  onClearSelection: () => void;
  onChangeSortMode: (mode: HandSortMode) => void;
}

export const PlayerHand = memo(function PlayerHand({
  cards,
  selectedCardIds,
  sortMode,
  colorOnly = false,
  firstPersonMode = false,
  hideSortBar = false,
  compactLandscape = false,
  collapsed = false,
  onPeekChange,
  openingRequiredCardId,
  highlightedCardIds = [],
  highlightBadge,
  dimmedCardIds = [],
  disabledCardIds = [],
  onToggleCard,
  onSetSelectedCardIds,
  onReorderCards,
  onClearSelection,
  onChangeSortMode
}: PlayerHandProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cardWrapperRefs = useRef<Array<HTMLDivElement | null>>([]);
  const [containerWidth, setContainerWidth] = useState<number>(() =>
    typeof window !== "undefined" && window.innerWidth > 0
      ? Math.min(960, window.innerWidth)
      : 960
  );
  const [isDragging, setIsDragging] = useState(false);
  const [draggingReorderId, setDraggingReorderId] = useState<string | null>(null);
  const sound = useAppStore((s) => s.sound);

  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  const sortModeRef = useRef(sortMode);
  sortModeRef.current = sortMode;
  const onReorderRef = useRef(onReorderCards);
  onReorderRef.current = onReorderCards;
  const disabledSet = useMemo(() => new Set(disabledCardIds), [disabledCardIds]);
  const disabledSetRef = useRef(disabledSet);
  disabledSetRef.current = disabledSet;
  const selectedRef = useRef(selectedCardIds);
  selectedRef.current = selectedCardIds;
  const onToggleCardRef = useRef(onToggleCard);
  onToggleCardRef.current = onToggleCard;
  const onSetSelectedRef = useRef(onSetSelectedCardIds);
  onSetSelectedRef.current = onSetSelectedCardIds;
  const soundRef = useRef(sound);
  soundRef.current = sound;

  // Last clicked card index for Shift+Click range selection
  const lastClickedIdxRef = useRef<number | null>(null);

  // Drag-reorder state active in Custom mode
  const reorderPendingRef = useRef<{
    cardId: string;
    startX: number;
    lastIdx: number;
    order: string[];
  } | null>(null);
  const reorderActiveRef = useRef(false);

  // Drag-swipe state gated behind explicit >= 18px horizontal threshold
  const dragPendingRef = useRef<{
    mode: "select" | "deselect";
    startX: number;
    anchorIdx: number;
    startCardId: string;
    snapshotSelected: Set<string>;
    touchedFallback: Set<string>;
  } | null>(null);
  const dragActiveRef = useRef<boolean>(false);
  const dragLastSpanKeyRef = useRef<string>("");
  const dragCurrentSetRef = useRef<Set<string> | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);
  const suppressTimerRef = useRef<number | null>(null);

  const applySelectionTarget = useCallback(
    (nextIds: string[]) => {
      if (onSetSelectedRef.current) {
        onSetSelectedRef.current(nextIds);
        return;
      }
      const prevSet = dragCurrentSetRef.current ?? new Set(selectedRef.current);
      const nextSet = new Set(nextIds);
      for (const id of prevSet) {
        if (!nextSet.has(id)) onToggleCardRef.current(id);
      }
      for (const id of nextSet) {
        if (!prevSet.has(id)) onToggleCardRef.current(id);
      }
      dragCurrentSetRef.current = nextSet;
    },
    []
  );

  const resolveCardIndexAtClientX = useCallback((clientX: number): number | null => {
    const list = cardsRef.current;
    const rects: Array<{ idx: number; left: number; right: number }> = [];
    for (let i = 0; i < list.length; i++) {
      const el = cardWrapperRefs.current[i];
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) {
        rects.push({ idx: i, left: rect.left, right: rect.right });
      }
    }
    if (rects.length === 0) return null;

    if (clientX < rects[0]!.left) return rects[0]!.idx;
    for (let i = 0; i < rects.length - 1; i++) {
      const cur = rects[i]!;
      const next = rects[i + 1]!;
      if (clientX >= cur.left && clientX < next.left) {
        return cur.idx;
      }
    }
    const last = rects[rects.length - 1]!;
    if (clientX >= last.left) return last.idx;
    return null;
  }, []);

  const applySpanSelection = useCallback(
    (hoverIdx: number) => {
      const drag = dragPendingRef.current;
      if (!drag) return;
      const lo = Math.min(drag.anchorIdx, hoverIdx);
      const hi = Math.max(drag.anchorIdx, hoverIdx);
      const spanKey = `${lo}:${hi}`;
      if (spanKey === dragLastSpanKeyRef.current) return;
      dragLastSpanKeyRef.current = spanKey;

      const list = cardsRef.current;
      const nextSet = new Set(drag.snapshotSelected);
      for (let i = lo; i <= hi; i++) {
        const c = list[i];
        if (!c) continue;
        if (drag.mode === "select") nextSet.add(c.instanceId);
        else nextSet.delete(c.instanceId);
      }
      const nextIds = list
        .filter((c) => nextSet.has(c.instanceId))
        .map((c) => c.instanceId);
      playSoundEffect("card_select", soundRef.current);
      applySelectionTarget(nextIds);
    },
    [applySelectionTarget]
  );

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      // Custom-mode drag-to-rearrange
      const reorder = reorderPendingRef.current;
      if (reorder) {
        const dx = Math.abs(e.clientX - reorder.startX);
        if (!reorderActiveRef.current) {
          if (!Number.isFinite(dx) || dx < 12) return;
          reorderActiveRef.current = true;
          suppressNextClickRef.current = true;
          setDraggingReorderId(reorder.cardId);
        }
        const hitIdx = resolveCardIndexAtClientX(e.clientX);
        if (hitIdx !== null && hitIdx !== reorder.lastIdx) {
          const curIdx = reorder.order.indexOf(reorder.cardId);
          if (curIdx !== -1 && curIdx !== hitIdx) {
            const nextOrder = [...reorder.order];
            const [moved] = nextOrder.splice(curIdx, 1);
            if (moved) {
              nextOrder.splice(hitIdx, 0, moved);
              reorder.order = nextOrder;
              reorder.lastIdx = hitIdx;
              playSoundEffect("card_select", soundRef.current);
              onReorderRef.current?.(nextOrder);
            }
          }
        }
        return;
      }

      const drag = dragPendingRef.current;
      if (!drag) return;
      const dx = Math.abs(e.clientX - drag.startX);

      if (!dragActiveRef.current) {
        if (!Number.isFinite(dx) || dx < SWIPE_THRESHOLD_PX) return;
        dragActiveRef.current = true;
        suppressNextClickRef.current = true;
        dragLastSpanKeyRef.current = "";
        setIsDragging(true);

        // Apply initial anchor card immediately once threshold is crossed
        const anchorCard = cardsRef.current[drag.anchorIdx];
        if (anchorCard) {
          drag.touchedFallback.add(anchorCard.instanceId);
        }
        const hitIdx = resolveCardIndexAtClientX(e.clientX);
        if (hitIdx !== null) {
          applySpanSelection(hitIdx);
        } else {
          applySpanSelection(drag.anchorIdx);
        }
        return;
      }

      const hitIdx = resolveCardIndexAtClientX(e.clientX);
      if (hitIdx !== null) {
        applySpanSelection(hitIdx);
      }
    };

    const handlePointerEnd = () => {
      const wasActive = dragActiveRef.current || reorderActiveRef.current;
      if (wasActive) {
        suppressNextClickRef.current = true;
        if (suppressTimerRef.current !== null) {
          window.clearTimeout(suppressTimerRef.current);
        }
        suppressTimerRef.current = window.setTimeout(() => {
          suppressTimerRef.current = null;
          suppressNextClickRef.current = false;
        }, 0);
      }
      reorderPendingRef.current = null;
      reorderActiveRef.current = false;
      setDraggingReorderId(null);
      dragPendingRef.current = null;
      dragActiveRef.current = false;
      dragLastSpanKeyRef.current = "";
      dragCurrentSetRef.current = null;
      setIsDragging(false);
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerEnd);
    window.addEventListener("pointercancel", handlePointerEnd);
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
        suppressTimerRef.current = null;
      }
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerEnd);
      window.removeEventListener("pointercancel", handlePointerEnd);
    };
  }, [applySpanSelection, resolveCardIndexAtClientX]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const fallbackWidth =
      typeof window !== "undefined" && window.innerWidth > 0
        ? Math.min(960, window.innerWidth)
        : 960;
    setContainerWidth(el.clientWidth || fallbackWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width && width > 0) {
        setContainerWidth(width);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const selectedSet = useMemo(() => new Set(selectedCardIds), [selectedCardIds]);
  const highlightedSet = useMemo(
    () => new Set(highlightedCardIds),
    [highlightedCardIds]
  );
  const dimmedSet = useMemo(() => new Set(dimmedCardIds), [dimmedCardIds]);
  const count = cards.length;
  const useTwoRowMobile = containerWidth < 640 && count >= 14;

  // Compute quick "Same Rank" utility pill when exactly 1 card is selected
  const sameRankMatches = useMemo(() => {
    if (selectedCardIds.length !== 1) return [];
    const target = cards.find((c) => c.instanceId === selectedCardIds[0]);
    if (!target) return [];
    return cards.filter((c) => c.rank === target.rank);
  }, [cards, selectedCardIds]);

  const handleSelectSameRank = (rank: string) => {
    const ids = cards.filter((c) => c.rank === rank).map((c) => c.instanceId);
    if (ids.length === 0) return;
    playSoundEffect("card_select", sound);
    applySelectionTarget(ids);
  };

  // Dynamic card overlap & size so 1–27 cards ALWAYS fit inside the container with ZERO scrollbars
  const isShortLandscape =
    typeof window !== "undefined" &&
    window.innerHeight <= 520 &&
    window.innerWidth > window.innerHeight;
  const useCompactLgHand = count >= 21 && containerWidth < 860;
  const desktopCardSize: "sm" | "md" | "lg" =
    isShortLandscape || useCompactLgHand
      ? "sm"
      : firstPersonMode
        ? "md"
        : count >= 22
          ? "md"
          : "lg";
  const cardWidth =
    desktopCardSize === "sm" ? 56 : desktopCardSize === "md" ? 80 : 100;
  const usableWidth = Math.max(220, containerWidth - 40);
  const baseOverlap =
    count <= 8 ? -16 : count <= 14 ? -32 : count <= 20 ? -44 : -48;
  let overlapPx = baseOverlap;

  if (count > 1) {
    const desiredStep = (usableWidth - cardWidth) / (count - 1);
    const fitOverlap = Math.floor(desiredStep - cardWidth);
    const minStep = desktopCardSize === "sm" ? 16 : 24;
    const minOverlap = -(cardWidth - minStep);
    const maxSpreadOverlap = Math.min(-12, fitOverlap);
    overlapPx = Math.max(
      minOverlap,
      count >= 21
        ? maxSpreadOverlap
        : Math.min(maxSpreadOverlap, baseOverlap)
    );
  }

  const maxTiltDeg = compactLandscape
    ? 4
    : count >= 18
      ? 2.5
      : count >= 13
        ? 4
        : containerWidth < 520
          ? Math.min(4.5, count * 0.35)
          : Math.min(8, count * 0.55);
  const arcAmplitude = compactLandscape
    ? 4
    : firstPersonMode
      ? count >= 18
        ? 4
        : count >= 13
          ? 6
          : 9
      : count >= 18
        ? 5
        : count >= 13
          ? 8
          : 12;

  return (
    <div
      ref={containerRef}
      onPointerEnter={() => firstPersonMode && onPeekChange?.(true)}
      onPointerLeave={() => firstPersonMode && onPeekChange?.(false)}
      className={`flex w-full min-w-0 flex-col items-center ${
        firstPersonMode ? "pointer-events-auto" : ""
      }`}
    >
      {/* Sort & Selection Utility Strip */}
      {!hideSortBar && (
      <div
        className={`relative z-20 flex flex-wrap items-center justify-center gap-1.5 ${
          isShortLandscape
            ? "-mb-1 scale-90"
            : firstPersonMode
              ? "-mb-3"
              : "mb-1"
        }`}
      >
        <div
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 p-1 text-[11px]"
          role="group"
          aria-label="Sort hand"
        >
          <button
            type="button"
            aria-pressed={sortMode === "rank_asc"}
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
            aria-pressed={sortMode === "rank_desc"}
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
            aria-pressed={sortMode === "suit"}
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
          <button
            type="button"
            aria-pressed={sortMode === "custom"}
            title="Drag cards left or right to arrange your own order"
            onClick={() => onChangeSortMode("custom")}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition ${
              sortMode === "custom"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <GripHorizontal className="h-3 w-3" />
            <span>Custom</span>
          </button>
        </div>

        {sortMode === "custom" && count > 1 && (
          <span className="hidden rounded-full border border-[var(--accent-primary)]/35 bg-[var(--bg-surface)]/90 px-2.5 py-1 text-[10px] font-medium text-[var(--accent-hover)] sm:inline-flex">
            Drag cards to reorder
          </span>
        )}

        {sameRankMatches.length >= 2 && (
          <button
            type="button"
            onClick={() => handleSelectSameRank(sameRankMatches[0]!.rank)}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-3 py-1.5 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/22"
          >
            <CopyCheck className="h-3 w-3" />
            <span>Same Rank ({sameRankMatches.length})</span>
          </button>
        )}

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

        {isDragging && (
          <span className="rounded-full border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-hover)]">
            Swiping…
          </span>
        )}
      </div>
      )}

      {/* Arched Card Fan — adaptive 2-row staggered hand on mobile (< 640px) for 14+ cards */}
      <div className="sr-only" aria-live="polite">
        {selectedCardIds.length > 0
          ? `${selectedCardIds.length} card${selectedCardIds.length === 1 ? "" : "s"} selected`
          : "No cards selected"}
      </div>
      <div
        data-testid="player-hand-fan"
        data-compact-landscape={compactLandscape ? "true" : undefined}
        data-hand-collapsed={collapsed ? "true" : undefined}
        className={`w-full max-w-full select-none overflow-visible transition-[transform,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          compactLandscape
            ? `-mb-8 pb-0 pt-2 ${collapsed ? "translate-y-[68%] opacity-75" : "translate-y-0 opacity-100"}`
            : hideSortBar
              ? "pb-0.5 pt-2"
              : isShortLandscape
                ? "pb-1 pt-4"
                : firstPersonMode
                  ? "pb-2 pt-9"
                  : "pb-5 pt-10"
        } ${isDragging || draggingReorderId ? "cursor-grabbing" : ""}`}
      >
        {count === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--text-muted)]">
            No cards remaining in hand.
          </div>
        ) : (
          (() => {
            const renderCardItem = (
              card: CardInstance,
              idx: number,
              rowIdx: number,
              rowLen: number,
              rowOverlapPx: number,
              cardSize: "sm" | "md" | "lg"
            ) => {
              const selected = selectedSet.has(card.instanceId);
              const isDisabled = disabledSet.has(card.instanceId);
              const isReorderDragging = draggingReorderId === card.instanceId;
              const dimmed =
                (dimmedSet.has(card.instanceId) || isDisabled) && !selected;
              const isOpeningRequired =
                openingRequiredCardId !== null &&
                card.templateId === openingRequiredCardId;
              const isExchangeHighlight = highlightedSet.has(card.instanceId);

              const normalized =
                rowLen > 1 ? (rowIdx / (rowLen - 1)) * 2 - 1 : 0; // -1 .. +1
              const angle = useTwoRowMobile ? 0 : normalized * maxTiltDeg;
              const arcDrop = useTwoRowMobile
                ? 0
                : Math.pow(normalized, 2) * arcAmplitude;
              const badgeText = isExchangeHighlight
                ? highlightBadge
                : isOpeningRequired
                  ? "Lead"
                  : undefined;

              const handleCardClick = (e: React.MouseEvent<HTMLButtonElement>) => {
                if (suppressNextClickRef.current || isDisabled) return;
                playSoundEffect("card_select", sound);

                // Shift+Click toggles the entire contiguous range from the last clicked card
                if (e.shiftKey && lastClickedIdxRef.current !== null) {
                  const anchor = Math.max(
                    0,
                    Math.min(count - 1, lastClickedIdxRef.current)
                  );
                  const lo = Math.min(anchor, idx);
                  const hi = Math.max(anchor, idx);
                  const targetSelected = !selected;
                  const nextSet = new Set(selectedCardIds);
                  for (let i = lo; i <= hi; i++) {
                    const c = cards[i];
                    if (!c || disabledSetRef.current.has(c.instanceId)) continue;
                    if (targetSelected) nextSet.add(c.instanceId);
                    else nextSet.delete(c.instanceId);
                  }
                  const nextIds = cards
                    .filter((c) => nextSet.has(c.instanceId))
                    .map((c) => c.instanceId);
                  lastClickedIdxRef.current = idx;
                  applySelectionTarget(nextIds);
                  return;
                }

                lastClickedIdxRef.current = idx;
                onToggleCard(card.instanceId);
              };

              const handleCardDoubleClick = () => {
                if (suppressNextClickRef.current || isDisabled) return;
                const matching = cards.filter(
                  (c) =>
                    c.rank === card.rank && !disabledSetRef.current.has(c.instanceId)
                );
                if (matching.length >= 2) {
                  lastClickedIdxRef.current = idx;
                  handleSelectSameRank(card.rank);
                }
              };

              const cardProps: {
                card: CardInstance;
                size: "sm" | "md" | "lg";
                selected: boolean;
                highlighted: boolean;
                badge?: string;
                onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
                onDoubleClick: () => void;
              } = {
                card,
                size: cardSize,
                selected,
                highlighted: isOpeningRequired || isExchangeHighlight || isReorderDragging,
                onClick: handleCardClick,
                onDoubleClick: handleCardDoubleClick
              };
              if (badgeText !== undefined) {
                cardProps.badge = badgeText;
              }

              const cardY = isReorderDragging
                ? -28
                : selected
                  ? compactLandscape
                    ? -20
                    : useTwoRowMobile
                      ? -14
                      : -26
                  : arcDrop;
              const cardScale = isReorderDragging ? 1.07 : 1;
              const cardRot = isReorderDragging || selected ? 0 : angle;

              return (
                <div
                  key={card.instanceId}
                  ref={(el) => {
                    cardWrapperRefs.current[idx] = el;
                  }}
                  aria-disabled={isDisabled || undefined}
                  className={`hand-card-slot shrink-0 transition-[transform,opacity,filter] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform ${
                    !isDisabled ? "hand-card-interactive" : ""
                  } ${
                    isDisabled
                      ? "cursor-not-allowed opacity-40 brightness-[0.6] grayscale-[0.6]"
                      : dimmed
                        ? "opacity-80 brightness-[0.72] saturate-[0.75] hover:opacity-100 hover:brightness-100 hover:saturate-100"
                        : "opacity-100"
                  } ${sortMode === "custom" ? "cursor-grab active:cursor-grabbing" : ""}`}
                  onPointerDown={(e) => {
                    if (e.button !== undefined && e.button !== 0) return;
                    if (sortModeRef.current === "custom" && onReorderRef.current) {
                      window.getSelection?.()?.removeAllRanges();
                      reorderPendingRef.current = {
                        cardId: card.instanceId,
                        startX: e.clientX,
                        lastIdx: idx,
                        order: cardsRef.current.map((c) => c.instanceId)
                      };
                      reorderActiveRef.current = false;
                      return;
                    }
                    if (isDisabled) return;
                    if (e.pointerType && e.pointerType !== "mouse") return;
                    dragPendingRef.current = {
                      mode: selected ? "deselect" : "select",
                      startX: e.clientX,
                      anchorIdx: idx,
                      startCardId: card.instanceId,
                      snapshotSelected: new Set(selectedCardIds),
                      touchedFallback: new Set()
                    };
                    dragActiveRef.current = false;
                    dragLastSpanKeyRef.current = "";
                    dragCurrentSetRef.current = new Set(selectedCardIds);
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                    const delta = e.key === "ArrowRight" ? 1 : -1;
                    const nextIdx = idx + delta;
                    if (nextIdx < 0 || nextIdx >= count) return;
                    e.preventDefault();
                    const btn = cardWrapperRefs.current[nextIdx]?.querySelector("button");
                    btn?.focus();
                  }}
                  onPointerOver={(e) => {
                    const drag = dragPendingRef.current;
                    if (!drag || !dragActiveRef.current) return;
                    if (resolveCardIndexAtClientX(e.clientX) !== null) return;
                    if (drag.touchedFallback.has(card.instanceId)) return;
                    drag.touchedFallback.add(card.instanceId);
                    applySpanSelection(idx);
                  }}
                  style={
                    {
                      marginLeft: rowIdx === 0 ? 0 : `${rowOverlapPx}px`,
                      zIndex: isReorderDragging ? 80 : rowIdx + 1,
                      transformOrigin: "bottom center",
                      "--card-y": `${cardY}px`,
                      "--card-hover-y": `${isDisabled ? cardY : selected ? (useTwoRowMobile ? -16 : -30) : arcDrop - 10}px`,
                      "--card-rot": `${cardRot}deg`,
                      "--card-scale": String(cardScale),
                      transform: `translate3d(0, var(--card-y), 0) rotate(var(--card-rot)) scale(var(--card-scale))`
                    } as React.CSSProperties
                  }
                >
                  <PlayingCard {...cardProps} />
                </div>
              );
            };

            if (useTwoRowMobile) {
              const splitIdx = Math.ceil(count / 2);
              const topRow = cards.slice(0, splitIdx);
              const bottomRow = cards.slice(splitIdx);
              const rowCardWidth = 56;
              const avail = Math.max(260, containerWidth - 24);
              const calcRowOverlap = (len: number) => {
                if (len <= 1) return 0;
                const step = (avail - rowCardWidth) / (len - 1);
                return Math.max(-38, Math.min(-6, Math.floor(step - rowCardWidth)));
              };
              const topOverlap = calcRowOverlap(topRow.length);
              const bottomOverlap = calcRowOverlap(bottomRow.length);

              return (
                <div
                  data-testid="player-hand-two-row"
                  className="flex w-full max-w-full flex-col items-center gap-2 overflow-hidden pt-4"
                >
                  <div className="flex w-fit items-end justify-center px-2">
                    {topRow.map((card, rIdx) =>
                      renderCardItem(card, rIdx, rIdx, topRow.length, topOverlap, "sm")
                    )}
                  </div>
                  <div className="flex w-fit items-end justify-center px-2">
                    {bottomRow.map((card, rIdx) =>
                      renderCardItem(
                        card,
                        splitIdx + rIdx,
                        rIdx,
                        bottomRow.length,
                        bottomOverlap,
                        "sm"
                      )
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div
                className={`mx-auto flex w-fit items-end justify-center px-6 ${
                  firstPersonMode
                    ? "origin-bottom [transform:perspective(900px)_rotateX(5deg)] brightness-[0.95] sepia-[0.06]"
                    : ""
                }`}
              >
                {cards.map((card, idx) =>
                  renderCardItem(
                    card,
                    idx,
                    idx,
                    count,
                    overlapPx,
                    desktopCardSize
                  )
                )}
              </div>
            );
          })()
        )}
      </div>
    </div>
  );
});
