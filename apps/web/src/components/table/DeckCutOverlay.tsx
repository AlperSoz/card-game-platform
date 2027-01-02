import type { PlayerViewState } from "@talo/engine";
import { Scissors, Shuffle } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { CardBack } from "../cards/CardBack.js";

interface DeckCutOverlayProps {
  state: PlayerViewState;
  isSubmitting: boolean;
  onCutDeck: (cutIndex: number) => void;
}

export function DeckCutOverlay({
  state,
  isSubmitting,
  onCutDeck
}: DeckCutOverlayProps) {
  const deckCut = state.deckCut;
  const deckSize = deckCut?.deckSize ?? 54;
  const isCutter = deckCut?.cutterPlayerId === state.viewerPlayerId;
  const cutterName =
    state.players.find((p) => p.playerId === deckCut?.cutterPlayerId)
      ?.displayName ?? "Player";

  const minCut = 1;
  const maxCut = Math.max(1, deckSize - 1);
  const [cutIndex, setCutIndex] = useState(() => Math.floor(deckSize / 2));

  useEffect(() => {
    setCutIndex(Math.max(1, Math.min(maxCut, Math.floor(deckSize / 2))));
  }, [state.roundNumber, deckSize, maxCut]);

  const topCount = cutIndex;
  const bottomCount = deckSize - cutIndex;
  const splitPct = maxCut > 0 ? Math.max(5, Math.min(95, (cutIndex / deckSize) * 100)) : 50;

  return (
    <motion.div
      data-testid="deck-cut-overlay"
      initial={{ opacity: 0, scale: 0.94, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      className="pointer-events-auto mx-auto max-h-[min(100%,calc(100dvh-1.25rem))] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--accent-primary)]/45 bg-[var(--bg-surface)]/95 p-5 text-center shadow-2xl backdrop-blur-md [@media(max-height:520px)]:p-3"
    >
      <div className="[@media(max-height:520px)]:flex [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center [@media(max-height:520px)]:gap-2">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] [@media(max-height:520px)]:mx-0 [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7">
          <Scissors className="h-5 w-5 [@media(max-height:520px)]:h-3.5 [@media(max-height:520px)]:w-3.5" />
        </div>

        <h2 className="mt-2.5 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-sm">
          Round {state.roundNumber} · Cut the Deck
        </h2>
      </div>

      {isCutter ? (
        <div className="mt-3 space-y-4 [@media(max-height:520px)]:mt-2 [@media(max-height:520px)]:space-y-2">
          <p className="text-xs text-[var(--text-muted)] [@media(max-height:520px)]:hidden">
            Slide to choose where to cut the {deckSize}-card deck before dealing.
          </p>

          {/* Visual Split Deck Stack */}
          <div className="relative mx-auto flex h-24 w-full max-w-xs items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-4 [@media(max-height:520px)]:h-16">
            <motion.div
              animate={{ x: -Math.min(18, Math.max(4, topCount * 0.25)) }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              className="flex flex-col items-center gap-1 [@media(max-height:520px)]:gap-0"
            >
              <div className="relative scale-75 [@media(max-height:520px)]:scale-[0.58]">
                <CardBack size="sm" />
                <span className="absolute -bottom-2 -right-2 rounded-full border border-[var(--accent-primary)]/60 bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-primary)] shadow">
                  {topCount}
                </span>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] [@media(max-height:520px)]:hidden">
                Top
              </span>
            </motion.div>

            <div className="flex flex-col items-center gap-0.5 text-[var(--accent-primary)]">
              <Scissors className="h-4 w-4 -rotate-90" />
              <div className="h-12 w-px border-l border-dashed border-[var(--accent-primary)]/70 [@media(max-height:520px)]:h-7" />
            </div>

            <motion.div
              animate={{ x: Math.min(18, Math.max(4, bottomCount * 0.25)) }}
              transition={{ type: "spring", stiffness: 320, damping: 24 }}
              className="flex flex-col items-center gap-1 [@media(max-height:520px)]:gap-0"
            >
              <div className="relative scale-75 [@media(max-height:520px)]:scale-[0.58]">
                <CardBack size="sm" />
                <span className="absolute -bottom-2 -right-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--text-primary)] shadow">
                  {bottomCount}
                </span>
              </div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)] [@media(max-height:520px)]:hidden">
                Bottom
              </span>
            </motion.div>
          </div>

          {/* Slider */}
          <div className="space-y-1.5 px-1">
            <div className="flex items-center justify-between font-mono text-[11px] text-[var(--text-muted)]">
              <span>Top: {topCount}</span>
              <span className="text-[var(--accent-hover)]">
                Cut #{cutIndex} ({Math.round(splitPct)}%)
              </span>
              <span>Bottom: {bottomCount}</span>
            </div>
            <input
              type="range"
              aria-label="Deck cut position"
              data-testid="deck-cut-slider"
              min={minCut}
              max={maxCut}
              value={cutIndex}
              onChange={(e) => setCutIndex(Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-[var(--bg-elevated)] accent-[var(--accent-primary)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                const rand =
                  minCut +
                  Math.floor(Math.random() * Math.max(1, maxCut - minCut));
                setCutIndex(rand);
                onCutDeck(rand);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)] disabled:opacity-50 [@media(max-height:520px)]:py-1.5"
            >
              <Shuffle className="h-3.5 w-3.5" />
              <span>Random Cut</span>
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              data-testid="deck-cut-confirm-btn"
              onClick={() => onCutDeck(cutIndex)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-50 [@media(max-height:520px)]:py-1.5"
            >
              <Scissors className="h-3.5 w-3.5" />
              <span>Cut Deck</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2.5">
          <p className="text-xs text-[var(--text-muted)]">
            <strong className="text-[var(--accent-primary)]">{cutterName}</strong>{" "}
            is cutting the deck before dealing…
          </p>
          <div className="mx-auto flex w-fit items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-[11px] text-[var(--text-muted)]">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[var(--accent-primary)]" />
            Waiting for cut
          </div>
        </div>
      )}
    </motion.div>
  );
}
