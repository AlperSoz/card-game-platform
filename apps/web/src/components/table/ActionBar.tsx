import type { GameDefinition, PlayerViewState } from "@talo/engine";
import type { TableReaction, TurnDeadline } from "@talo/protocol";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  Ban,
  Eraser,
  Eye,
  EyeOff,
  GripHorizontal,
  Layers,
  Palette,
  Send,
  Spade
} from "lucide-react";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import { isDrawPileActive, type HandSortMode } from "../../lib/hand-utils.js";
import { SeatReactionBubble } from "../social/SeatReactionBubble.js";
import { TurnTimerBadge } from "../social/TurnTimerBadge.js";

const SLAM_HOLD_START_MS = 250;
const SLAM_MAX_HOLD_MS = 850;

export interface EmbeddedSortControls {
  sortMode: HandSortMode;
  colorOnly?: boolean | undefined;
  handCollapsed?: boolean | undefined;
  onToggleHandCollapsed?: (() => void) | undefined;
  onChangeSortMode: (mode: HandSortMode) => void;
  onClearSelection: () => void;
}

interface ActionBarProps {
  state: PlayerViewState;
  definition: GameDefinition | null;
  selectedCount: number;
  isSubmitting: boolean;
  embedded3d?: boolean | undefined;
  embeddedSortControls?: EmbeddedSortControls | undefined;
  selectionPreview?: { label: string; valid: boolean } | null | undefined;
  turnDeadline?: TurnDeadline | null | undefined;
  viewerReaction?: TableReaction | null | undefined;
  onPlay: (slamIntensity?: number) => void;
  onPass: () => void;
  onDraw: () => void;
}

export const ActionBar = memo(function ActionBar({
  state,
  definition,
  selectedCount,
  isSubmitting,
  embedded3d = false,
  embeddedSortControls,
  selectionPreview = null,
  turnDeadline = null,
  viewerReaction = null,
  onPlay,
  onPass,
  onDraw
}: ActionBarProps) {
  const viewer = state.players.find((p) => p.playerId === state.viewerPlayerId);
  const isViewerTurn =
    state.phase === "playing" &&
    state.currentTurnPlayerId === state.viewerPlayerId;
  const activePlayer = state.players.find(
    (p) => p.playerId === state.currentTurnPlayerId
  );

  const drawActive = isDrawPileActive(state, definition);
  const canPassInClimb =
    state.activeTrick.combo !== null && !(viewer?.hasPassed ?? false);
  const allowPassAfterDraw =
    definition?.playRules.mode === "match_top"
      ? definition.playRules.passAfterDraw
      : true;
  const canPassInDraw =
    drawActive && state.hasDrawnThisTurn && allowPassAfterDraw;
  const canPass =
    isViewerTurn &&
    (definition?.playRules.mode === "match_top"
      ? canPassInDraw
      : canPassInClimb);
  const drawDisabled =
    !isViewerTurn ||
    isSubmitting ||
    (state.hasDrawnThisTurn && state.pendingDrawPenalty === 0);
  const highlightPass = canPass && definition?.playRules.mode === "match_top" && state.hasDrawnThisTurn;

  let statusText = "";
  if (viewer?.finishedPlacement !== null && viewer?.finishedPlacement !== undefined) {
    statusText = `Finished #${viewer.finishedPlacement} · Watching round`;
  } else if (viewer?.hasPassed) {
    statusText = "Passed · Locked until trick clears";
  } else if (isViewerTurn) {
    statusText =
      state.pendingDrawPenalty > 0
        ? `Your Turn · Draw +${state.pendingDrawPenalty} or stack`
        : "Your Turn";
  } else if (activePlayer) {
    statusText = `Waiting for ${activePlayer.displayName}`;
  }

  const viewerDeadline =
    turnDeadline && turnDeadline.playerId === state.viewerPlayerId
      ? turnDeadline
      : null;

  // Hold-to-Slam charge state
  const [slamCharge, setSlamCharge] = useState(0);
  const [isChargingSlam, setIsChargingSlam] = useState(false);
  const holdStartRef = useRef<number | null>(null);
  const chargeRafRef = useRef<number | null>(null);
  const chargeValueRef = useRef(0);
  const suppressClickRef = useRef(false);
  const canPlay = isViewerTurn && selectedCount > 0 && !isSubmitting;

  const stopCharge = useCallback(() => {
    if (chargeRafRef.current !== null) {
      window.cancelAnimationFrame(chargeRafRef.current);
      chargeRafRef.current = null;
    }
    holdStartRef.current = null;
    chargeValueRef.current = 0;
    setIsChargingSlam(false);
    setSlamCharge(0);
  }, []);

  useEffect(() => {
    if (!canPlay) stopCharge();
  }, [canPlay, stopCharge]);

  useEffect(() => () => stopCharge(), [stopCharge]);

  const handlePlayPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!canPlay) return;
    if (e.button !== undefined && e.button !== 0) return;
    stopCharge();
    holdStartRef.current = performance.now();

    const tick = (now: number) => {
      if (holdStartRef.current === null) return;
      const elapsed = now - holdStartRef.current;
      if (elapsed >= SLAM_HOLD_START_MS) {
        const nextCharge = Math.min(
          1,
          (elapsed - SLAM_HOLD_START_MS) /
            (SLAM_MAX_HOLD_MS - SLAM_HOLD_START_MS)
        );
        chargeValueRef.current = nextCharge;
        setIsChargingSlam(true);
        setSlamCharge(nextCharge);
      }
      chargeRafRef.current = window.requestAnimationFrame(tick);
    };
    chargeRafRef.current = window.requestAnimationFrame(tick);
  };

  const handlePlayPointerUp = () => {
    if (holdStartRef.current === null) return;
    const elapsed = performance.now() - holdStartRef.current;
    const finalCharge =
      elapsed >= SLAM_HOLD_START_MS
        ? Math.max(0.25, chargeValueRef.current)
        : 0;
    stopCharge();
    suppressClickRef.current = true;
    window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    onPlay(finalCharge);
  };

  const tremblePx = isChargingSlam ? slamCharge * 2.2 : 0;
  const playTrembleStyle = isChargingSlam
    ? {
        transform: `translate(${Math.sin(slamCharge * 58) * tremblePx}px, ${Math.cos(slamCharge * 47) * tremblePx * 0.6}px) scale(${1 + slamCharge * 0.06})`,
        boxShadow:
          slamCharge > 0.72
            ? `0 0 ${16 + slamCharge * 18}px rgba(214,69,80,0.75)`
            : `0 0 ${10 + slamCharge * 14}px rgba(229,184,105,0.65)`
      }
    : undefined;

  return (
    <div
      className={
        embedded3d
          ? "talo-action-bar pointer-events-auto relative flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)]/70 bg-[#0f1117]/88 px-3.5 py-2 shadow-2xl backdrop-blur-md"
          : "talo-action-bar relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-4 py-2.5 shadow-xl"
      }
    >
      <SeatReactionBubble reaction={viewerReaction} className="-top-4 left-4" />
      <div className="flex flex-wrap items-center gap-3">
        <span
          role="status"
          aria-live="polite"
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            isViewerTurn
              ? "border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
              : "border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full ${
              isViewerTurn
                ? "bg-[var(--accent-primary)] animate-pulse"
                : "bg-[var(--text-muted)]"
            }`}
          />
          {statusText}
        </span>

        {viewerDeadline && (
          <TurnTimerBadge deadline={viewerDeadline} variant="bar" />
        )}

        {selectionPreview && (
          <span
            data-testid="selection-preview-pill"
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
              selectionPreview.valid
                ? "border-[var(--status-success)]/45 bg-[var(--status-success)]/14 text-[var(--status-success)]"
                : "border-amber-400/40 bg-amber-500/12 text-amber-300"
            }`}
          >
            {selectionPreview.valid ? "✓" : "!"} {selectionPreview.label}
          </span>
        )}

        {viewer && (
          <span className="hidden text-xs text-[var(--text-muted)] sm:inline talo-landscape-hide">
            Score:{" "}
            <strong className="font-mono text-[var(--text-primary)]">
              {viewer.score}
            </strong>
          </span>
        )}
      </div>

      {embeddedSortControls && (
        <div
          data-testid="actionbar-sort-controls"
          role="group"
          aria-label="Sort hand"
          className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/75 p-0.5 text-[10px]"
        >
          <button
            type="button"
            aria-pressed={embeddedSortControls.sortMode === "rank_asc"}
            onClick={() => embeddedSortControls.onChangeSortMode("rank_asc")}
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold transition ${
              embeddedSortControls.sortMode === "rank_asc"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ArrowUpAZ className="h-3 w-3" />
            <span>Rank ↑</span>
          </button>
          <button
            type="button"
            aria-pressed={embeddedSortControls.sortMode === "rank_desc"}
            onClick={() => embeddedSortControls.onChangeSortMode("rank_desc")}
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold transition ${
              embeddedSortControls.sortMode === "rank_desc"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <ArrowDownAZ className="h-3 w-3" />
            <span>Rank ↓</span>
          </button>
          <button
            type="button"
            aria-pressed={embeddedSortControls.sortMode === "suit"}
            onClick={() => embeddedSortControls.onChangeSortMode("suit")}
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold transition ${
              embeddedSortControls.sortMode === "suit"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            {embeddedSortControls.colorOnly ? (
              <Palette className="h-3 w-3" />
            ) : (
              <Spade className="h-3 w-3" />
            )}
            <span>{embeddedSortControls.colorOnly ? "Color" : "Suit"}</span>
          </button>
          <button
            type="button"
            aria-pressed={embeddedSortControls.sortMode === "custom"}
            onClick={() => embeddedSortControls.onChangeSortMode("custom")}
            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold transition ${
              embeddedSortControls.sortMode === "custom"
                ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <GripHorizontal className="h-3 w-3" />
            <span>Custom</span>
          </button>
          {selectedCount > 0 && (
            <button
              type="button"
              aria-label={`Clear ${selectedCount} selected cards`}
              onClick={embeddedSortControls.onClearSelection}
              className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <Eraser className="h-3 w-3" />
              <span>{selectedCount}</span>
            </button>
          )}
          {embeddedSortControls.onToggleHandCollapsed && (
            <button
              type="button"
              data-testid="toggle-hand-collapse-btn"
              aria-pressed={Boolean(embeddedSortControls.handCollapsed)}
              aria-label={
                embeddedSortControls.handCollapsed
                  ? "Show hand"
                  : "Hide hand to view table"
              }
              onClick={embeddedSortControls.onToggleHandCollapsed}
              className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold transition ${
                embeddedSortControls.handCollapsed
                  ? "bg-[var(--accent-primary)]/20 text-[var(--accent-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {embeddedSortControls.handCollapsed ? (
                <>
                  <Eye className="h-3 w-3" />
                  <span>Hand</span>
                </>
              ) : (
                <>
                  <EyeOff className="h-3 w-3" />
                  <span>Hide</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      <div className={`flex flex-wrap items-center gap-2 ${embeddedSortControls ? "w-auto shrink-0" : "w-full sm:w-auto"}`}>
        {drawActive && (
          <button
            type="button"
            disabled={drawDisabled}
            onClick={onDraw}
            className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60 disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0 sm:flex-none sm:px-3.5"
          >
            <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>
              {state.pendingDrawPenalty > 0
                ? `Draw +${state.pendingDrawPenalty}`
                : state.hasDrawnThisTurn
                  ? "Drew Card"
                  : "Draw Card"}
            </span>
            <kbd
              aria-hidden="true"
              className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
            >
              D
            </kbd>
          </button>
        )}

        <button
          type="button"
          disabled={!canPass || isSubmitting}
          onClick={onPass}
          className={`inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0 sm:flex-none sm:px-4 ${
            highlightPass
              ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)] shadow-[0_0_16px_rgba(229,184,105,0.25)] hover:bg-[var(--accent-primary)]/28"
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--text-muted)]"
          }`}
        >
          <Ban className="h-3.5 w-3.5" />
          <span>Pass</span>
          <kbd
            aria-hidden="true"
            className="hidden rounded border border-current/25 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-75 sm:inline-flex"
          >
            P
          </kbd>
        </button>

        <button
          type="button"
          data-testid="action-play-btn"
          disabled={!canPlay}
          style={playTrembleStyle}
          onPointerDown={handlePlayPointerDown}
          onPointerUp={handlePlayPointerUp}
          onPointerLeave={stopCharge}
          onPointerCancel={stopCharge}
          onClick={() => {
            if (suppressClickRef.current) return;
            onPlay(0);
          }}
          title="Click to play · Hold to Slam!"
          className={`relative inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 overflow-hidden rounded-xl px-4 py-2 text-xs font-bold transition disabled:cursor-not-allowed disabled:opacity-65 sm:min-h-0 sm:flex-none sm:px-5 ${
            isChargingSlam && slamCharge > 0.72
              ? "bg-[var(--suit-crimson)] text-white"
              : "bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
          }`}
        >
          {isChargingSlam && (
            <span
              data-testid="slam-charge-bar"
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 bg-gradient-to-r from-[#E5B869]/45 via-[#F59E0B]/55 to-[#EF4444]/65"
              style={{ width: `${Math.round(slamCharge * 100)}%` }}
            />
          )}
          <Send className="relative z-10 h-3.5 w-3.5" />
          <span className="relative z-10">
            {isChargingSlam
              ? slamCharge >= 0.99
                ? "SLAM!"
                : `Slam ${Math.round(slamCharge * 100)}%`
              : `Play${selectedCount > 0 ? ` (${selectedCount})` : ""}`}
          </span>
          {!isChargingSlam && (
            <kbd
              aria-hidden="true"
              className="relative z-10 hidden rounded border border-black/35 bg-black/20 px-1 py-0.5 font-mono text-[9px] font-bold leading-none opacity-90 sm:inline-flex"
            >
              ↵
            </kbd>
          )}
        </button>
      </div>
    </div>
  );
});
