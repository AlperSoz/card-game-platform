import type {
  EngineEvent,
  GameDefinition,
  PlayerViewState
} from "@talo/engine";
import { Flame, Layers, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { memo, useEffect, useRef, useState } from "react";
import type { SeatSlot } from "../../lib/table-layout.js";
import {
  formatCardTemplateHint,
  formatComboLabel,
  formatEngineEventMessage,
  formatSuitSymbol,
  getOpeningRequiredCardId,
  isBombCombo,
  isDrawPileActive,
  orderPlayCardsForDisplay
} from "../../lib/hand-utils.js";
import { CARD_COLOR_PALETTE } from "../../config/themes.js";
import { extractFreshEvents } from "../../lib/trick-pile-3d.js";
import { CardBack } from "../cards/CardBack.js";
import { PlayingCard } from "../cards/PlayingCard.js";

interface CenterPileProps {
  state: PlayerViewState;
  definition: GameDefinition | null;
  recentEvents: readonly EngineEvent[];
  isViewerTurn: boolean;
  lastActorSlot?: SeatSlot | "viewer" | null | undefined;
  compact3dMode?: boolean | undefined;
  hoverInfoOnly?: boolean | undefined;
  heldTrickWin?: {
    cards: PlayerViewState["activeTrick"]["plays"][number]["cards"];
    combo: PlayerViewState["activeTrick"]["plays"][number]["combo"];
    winnerId?: string | undefined;
    winnerName: string;
  } | null | undefined;
  onDrawCard: () => void;
}

function getEntryOffset(slot: SeatSlot | "viewer" | null | undefined): {
  x: number;
  y: number;
} {
  switch (slot) {
    case "top-center":
      return { x: 0, y: -38 };
    case "upper-left":
    case "mid-left":
      return { x: -64, y: -14 };
    case "upper-right":
    case "mid-right":
      return { x: 64, y: -14 };
    case "viewer":
      return { x: 0, y: 36 };
    default:
      return { x: 0, y: 20 };
  }
}

export const CenterPile = memo(function CenterPile({
  state,
  definition,
  recentEvents,
  isViewerTurn,
  lastActorSlot = null,
  compact3dMode = false,
  hoverInfoOnly = false,
  heldTrickWin = null,
  onDrawCard
}: CenterPileProps) {
  const [tableCallout, setTableCallout] = useState<{
    id: string;
    label: string;
    tone: "gold" | "crimson" | "sky";
  } | null>(null);
  const [slamBurst, setSlamBurst] = useState<{ id: string; intensity: number } | null>(null);
  const [heldClearCards, setHeldClearCards] = useState<
    PlayerViewState["activeTrick"]["plays"][number]["cards"] | null
  >(null);
  const lastSeenEventRef = useRef<EngineEvent | null>(
    recentEvents.length > 0 ? recentEvents[recentEvents.length - 1]! : null
  );
  const calloutTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const slamTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const newEvents = extractFreshEvents(recentEvents, lastSeenEventRef.current);
    lastSeenEventRef.current =
      recentEvents.length > 0 ? recentEvents[recentEvents.length - 1]! : null;
    if (newEvents.length === 0) return;

    let nextCallout: { label: string; tone: "gold" | "crimson" | "sky" } | null =
      null;
    let clearCards:
      | PlayerViewState["activeTrick"]["plays"][number]["cards"]
      | null = null;

    for (const ev of newEvents) {
      if (ev.type === "cards_played") {
        if (ev.combo && ev.combo.overrideTier >= 2) {
          nextCallout = { label: "STRAIGHT FLUSH BOMB!", tone: "crimson" };
        } else if (ev.combo && ev.combo.overrideTier === 1) {
          nextCallout = { label: "BOMB! Four of a Kind", tone: "gold" };
        }
        if ((ev.slamIntensity ?? 0) >= 0.25) {
          if (slamTimerRef.current !== null) {
            window.clearTimeout(slamTimerRef.current);
          }
          const sid = `${Date.now()}-${Math.random()}`;
          setSlamBurst({ id: sid, intensity: ev.slamIntensity ?? 0.7 });
          slamTimerRef.current = window.setTimeout(() => {
            slamTimerRef.current = null;
            setSlamBurst((cur) => (cur?.id === sid ? null : cur));
          }, 560);
        }
        clearCards = ev.cards;
      } else if (ev.type === "effect_triggered") {
        if (ev.effectType === "clear_pile") {
          nextCallout = { label: "CLEARED THE PILE!", tone: "gold" };
        } else if (ev.effectType === "burn_on_four_of_rank") {
          nextCallout = { label: "4-OF-A-KIND BURN!", tone: "crimson" };
        } else if (ev.effectType === "reverse_direction") {
          nextCallout = { label: "DIRECTION REVERSED!", tone: "sky" };
        } else if (ev.effectType === "force_draw") {
          nextCallout = { label: "DRAW PENALTY!", tone: "crimson" };
        }
      }
    }

    if (nextCallout) {
      if (calloutTimerRef.current !== null) {
        window.clearTimeout(calloutTimerRef.current);
      }
      const id = `${Date.now()}-${Math.random()}`;
      setTableCallout({ id, ...nextCallout });
      calloutTimerRef.current = window.setTimeout(() => {
        calloutTimerRef.current = null;
        setTableCallout((cur) => (cur?.id === id ? null : cur));
      }, 950);
    }

    const didClear = newEvents.some(
      (ev) =>
        ev.type === "effect_triggered" &&
        (ev.effectType === "clear_pile" ||
          ev.effectType === "burn_on_four_of_rank")
    );
    if (didClear && clearCards && clearCards.length > 0) {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      setHeldClearCards(clearCards);
      holdTimerRef.current = window.setTimeout(() => {
        holdTimerRef.current = null;
        setHeldClearCards(null);
      }, 720);
    }
  }, [recentEvents]);

  useEffect(() => {
    return () => {
      if (calloutTimerRef.current !== null) {
        window.clearTimeout(calloutTimerRef.current);
      }
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      if (slamTimerRef.current !== null) {
        window.clearTimeout(slamTimerRef.current);
      }
    };
  }, []);

  const entryOffset = getEntryOffset(lastActorSlot);
  const latestPlay =
    state.activeTrick.plays.length > 0
      ? state.activeTrick.plays[state.activeTrick.plays.length - 1]
      : undefined;
  const previousPlay =
    state.activeTrick.plays.length > 1
      ? state.activeTrick.plays[state.activeTrick.plays.length - 2]
      : undefined;

  const viewerPlayer = state.players.find(
    (p) => p.playerId === state.viewerPlayerId
  );
  const lastPlayPlayer = latestPlay
    ? state.players.find((p) => p.playerId === latestPlay.playerId)
    : undefined;
  const partnerWonTrick = Boolean(
    (state.teams?.length ?? 0) >= 2 &&
      viewerPlayer?.teamId &&
      lastPlayPlayer?.teamId === viewerPlayer.teamId &&
      lastPlayPlayer.playerId !== viewerPlayer.playerId
  );
  const lastPlayerName = lastPlayPlayer?.displayName ?? null;

  const drawPileActive = isDrawPileActive(state, definition);
  const canClickDrawPile =
    isViewerTurn && !(state.hasDrawnThisTurn && state.pendingDrawPenalty === 0);
  const currentLeaderName =
    state.players.find((p) => p.playerId === state.currentTurnPlayerId)
      ?.displayName ?? "Leader";

  const requiredOpeningId = getOpeningRequiredCardId(state, definition);
  const viewerHoldsOpening =
    requiredOpeningId !== null &&
    state.viewerHand.some((c) => c.templateId === requiredOpeningId);

  let latestActivity: string | null = null;
  for (let i = recentEvents.length - 1; i >= 0; i--) {
    const ev = recentEvents[i];
    if (!ev) continue;
    const msg = formatEngineEventMessage(ev, state.players);
    if (msg) {
      latestActivity = msg;
      break;
    }
  }

  if (compact3dMode) {
    const isMatchTop = definition?.playRules.mode === "match_top";
    const srTrickSummary = latestPlay
      ? `Latest play by ${lastPlayerName}: ${latestPlay.cards.map((c) => `${c.rank}${c.suit ? ` of ${c.suit}` : ""}`).join(", ")} (${formatComboLabel(latestPlay.combo)})`
      : state.topPlayCard
        ? `Top card: ${state.topPlayCard.rank}${state.topPlayCard.suit ? ` of ${state.topPlayCard.suit}` : ""}${state.activeColor ? `, active color ${state.activeColor}` : ""}${state.pendingDrawPenalty > 0 ? `, plus ${state.pendingDrawPenalty} penalty` : ""}`
        : isViewerTurn
          ? viewerHoldsOpening && requiredOpeningId
            ? `Your lead, play ${formatCardTemplateHint(requiredOpeningId)}`
            : "Your lead, play any valid combo"
          : `Waiting for ${currentLeaderName}`;

    // Minimalist Color Rush / match_top 3D view: ZERO clutter normally; subtle Wild color dot only when Wild overrides color!
    if (isMatchTop) {
      const topCard = state.topPlayCard;
      const isWildOverride = Boolean(
        state.activeColor &&
          topCard &&
          (topCard.effects.some((e) => e.type === "wild") ||
            state.activeColor !== topCard.color)
      );
      const activeColorPalette = state.activeColor
        ? CARD_COLOR_PALETTE[state.activeColor]
        : undefined;
      return (
        <div className="pointer-events-none relative mx-auto flex w-full max-w-4xl flex-col items-center justify-end gap-1.5 pb-1">
          <div className="sr-only" aria-live="polite">
            {srTrickSummary}
          </div>
          <AnimatePresence>
            {tableCallout && (
              <motion.div
                key={tableCallout.id}
                initial={{ opacity: 0, scale: 0.72, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: -10 }}
                exit={{ opacity: 0, scale: 0.9, y: -22 }}
                transition={{ type: "spring", stiffness: 420, damping: 24 }}
                className={`pointer-events-none absolute -top-9 z-40 whitespace-nowrap rounded-full border px-4 py-1 text-xs font-black uppercase tracking-wider shadow-2xl ${
                  tableCallout.tone === "crimson"
                    ? "border-[var(--status-danger)]/70 bg-[var(--status-danger)]/90 text-white"
                    : tableCallout.tone === "sky"
                      ? "border-sky-400/70 bg-sky-600/90 text-white"
                      : "border-[var(--accent-hover)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                }`}
                role="status"
                aria-live="assertive"
              >
                {tableCallout.label}
              </motion.div>
            )}
          </AnimatePresence>
          {isWildOverride && state.activeColor && (
            <span
              aria-label={`Active Wild color: ${state.activeColor}`}
              data-testid="wild-active-color-dot"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#101218]/88 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--text-primary)] shadow-lg backdrop-blur-sm"
            >
              <span
                className={`h-2.5 w-2.5 rounded-full ring-1 ring-white/40 ${activeColorPalette?.dotClass ?? "bg-[var(--accent-primary)]"}`}
              />
              {state.activeColor}
            </span>
          )}
          {state.pendingDrawPenalty > 0 && (
            <span className="rounded-full border border-[var(--status-danger)]/60 bg-[var(--status-danger)]/90 px-3 py-0.5 font-mono text-xs font-black text-white shadow-lg">
              +{state.pendingDrawPenalty} Penalty
            </span>
          )}
        </div>
      );
    }

    return (
      <div className="pointer-events-none relative mx-auto flex w-max max-w-[90vw] flex-col items-center justify-center gap-1">
        <div className="sr-only" aria-live="polite">
          {srTrickSummary}
        </div>
        <AnimatePresence>
          {tableCallout && (
            <motion.div
              key={tableCallout.id}
              initial={{ opacity: 0, scale: 0.72, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: -10 }}
              exit={{ opacity: 0, scale: 0.9, y: -22 }}
              transition={{ type: "spring", stiffness: 420, damping: 24 }}
              className={`pointer-events-none absolute -top-9 z-40 whitespace-nowrap rounded-full border px-4 py-1 text-xs font-black uppercase tracking-wider shadow-2xl ${
                tableCallout.tone === "crimson"
                  ? "border-[var(--status-danger)]/70 bg-[var(--status-danger)]/90 text-white"
                  : tableCallout.tone === "sky"
                    ? "border-sky-400/70 bg-sky-600/90 text-white"
                    : "border-[var(--accent-hover)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
              }`}
              role="status"
              aria-live="assertive"
            >
              {tableCallout.label}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex flex-wrap items-center justify-center gap-1.5">
          {heldTrickWin ? (
            <span
              data-testid="trick-won-pill"
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/70 bg-[#12141a]/92 px-3 py-1 text-[11px] font-bold text-[var(--accent-hover)] shadow-lg backdrop-blur-md"
            >
              <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
              Trick Won by {heldTrickWin.winnerName}
            </span>
          ) : hoverInfoOnly ? null : (
            <div
              data-testid="trick-cards-tooltip"
              className="flex flex-wrap items-center justify-center gap-1.5"
            >
              {latestPlay && isBombCombo(latestPlay.combo) && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)] shadow backdrop-blur-sm">
                  <Flame className="h-3 w-3" />
                  Bomb
                </span>
              )}
              {latestPlay ? (
                <span className="whitespace-nowrap rounded-full border border-[var(--accent-primary)]/35 bg-[#12141a]/88 px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-lg backdrop-blur-md">
                  {formatComboLabel(latestPlay.combo)} ·{" "}
                  <span className="text-[var(--accent-primary)]">{lastPlayerName}</span>
                </span>
              ) : state.topPlayCard ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[#12141a]/88 px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-lg backdrop-blur-md">
                  {state.activeColor && (
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${CARD_COLOR_PALETTE[state.activeColor]?.dotClass ?? "bg-[var(--accent-primary)]"}`}
                    />
                  )}
                  <span>
                    {state.activeSuit ? formatSuitSymbol(state.activeSuit) : ""}{" "}
                    {state.activeColor ?? ""}
                    {state.pendingDrawPenalty > 0
                      ? ` · +${state.pendingDrawPenalty} penalty`
                      : ""}
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--accent-primary)]/35 bg-[#12141a]/86 px-3 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-lg backdrop-blur-md">
                  <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" />
                  <span>
                    {isViewerTurn
                      ? viewerHoldsOpening && requiredOpeningId
                        ? `Your lead — play ${formatCardTemplateHint(requiredOpeningId)}`
                        : "Your lead — play any valid combo"
                      : `Waiting for ${currentLeaderName}`}
                  </span>
                </span>
              )}
            </div>
          )}

          {partnerWonTrick && (
            <span className="rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--status-success)] backdrop-blur-sm">
              Partner leads
            </span>
          )}

          {drawPileActive && (
            <button
              type="button"
              disabled={!canClickDrawPile}
              onClick={onDrawCard}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)]/45 bg-[#12141a]/90 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] shadow transition hover:bg-[var(--accent-primary)]/18 disabled:opacity-50"
            >
              <Layers className="h-3 w-3" />
              <span>Draw ({state.drawPileCount})</span>
            </button>
          )}
        </div>

        {latestActivity && !latestPlay && (
          <p className="rounded-full bg-black/62 px-3 py-0.5 text-[11px] text-[var(--text-muted)] backdrop-blur-sm">
            {latestActivity}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center justify-center gap-3 px-4 py-2">
      <AnimatePresence>
        {tableCallout && (
          <motion.div
            key={tableCallout.id}
            initial={{ opacity: 0, scale: 0.72, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: -12 }}
            exit={{ opacity: 0, scale: 0.9, y: -26 }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }}
            className={`pointer-events-none absolute -top-4 z-40 whitespace-nowrap rounded-full border px-4 py-1 text-xs font-black uppercase tracking-wider shadow-2xl ${
              tableCallout.tone === "crimson"
                ? "border-[var(--status-danger)]/70 bg-[var(--status-danger)]/90 text-white"
                : tableCallout.tone === "sky"
                  ? "border-sky-400/70 bg-sky-600/90 text-white"
                  : "border-[var(--accent-hover)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
            }`}
            role="status"
            aria-live="assertive"
          >
            {tableCallout.label}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Climb-Combo Active Trick */}
      {latestPlay || heldTrickWin ? (
        (() => {
          const shownCombo = latestPlay?.combo ?? heldTrickWin!.combo;
          const shownRawCards = latestPlay?.cards ?? heldTrickWin!.cards;
          const shownCards = orderPlayCardsForDisplay(
            shownRawCards,
            shownCombo,
            definition
          );
          const shownLabelName = latestPlay
            ? lastPlayerName
            : heldTrickWin!.winnerName;
          const shownActorId =
            latestPlay?.playerId ?? heldTrickWin?.winnerId ?? "none";
          const shownPlayKey = `${state.roundNumber}-${shownActorId}-${shownCards.map((c) => c.instanceId).join("-")}`;
          return (
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {heldTrickWin && !latestPlay ? (
              <span
                data-testid="trick-won-pill"
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/70 bg-[var(--accent-primary)]/18 px-3 py-1 text-xs font-bold text-[var(--accent-hover)] shadow"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                Trick Won by {shownLabelName}
              </span>
            ) : (
              <>
                {isBombCombo(shownCombo) && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)] shadow">
                    <Flame className="h-3 w-3" />
                    Bomb
                  </span>
                )}
                <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 py-1 text-xs font-semibold text-[var(--text-primary)]">
                  {formatComboLabel(shownCombo)} ·{" "}
                  <span className="text-[var(--accent-primary)]">
                    {shownLabelName}
                  </span>
                </span>
              </>
            )}
            {partnerWonTrick && latestPlay && (
              <span className="rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--status-success)]">
                Partner leads trick
              </span>
            )}
            {drawPileActive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                <Layers className="h-3 w-3 text-[var(--accent-primary)]" />
                Draw ({state.drawPileCount})
              </span>
            )}
          </div>

          <div className="relative flex min-h-32 w-full max-w-full items-center justify-center overflow-visible px-3 py-2">
            <AnimatePresence>
              {slamBurst && (
                <motion.div
                  key={slamBurst.id}
                  initial={{ scale: 0.45, opacity: 0.9 }}
                  animate={{ scale: 2.2, opacity: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                  className="pointer-events-none absolute h-28 w-44 rounded-full border-4 border-[var(--accent-primary)]/80 shadow-[0_0_40px_rgba(229,184,105,0.65)]"
                  aria-hidden="true"
                />
              )}
            </AnimatePresence>

            {previousPlay && latestPlay && (
              <div
                className="pointer-events-none absolute -translate-y-2 scale-90 opacity-25 blur-[0.5px]"
                aria-hidden="true"
              >
                <div
                  className={`flex ${
                    previousPlay.cards.length >= 10
                      ? "-space-x-9 sm:-space-x-6"
                      : previousPlay.cards.length >= 6
                        ? "-space-x-12 sm:-space-x-8"
                        : "-space-x-8 sm:-space-x-6"
                  }`}
                >
                  {orderPlayCardsForDisplay(
                    previousPlay.cards,
                    previousPlay.combo,
                    definition
                  ).map((card) => (
                    <PlayingCard
                      key={card.instanceId}
                      card={card}
                      size={previousPlay.cards.length >= 10 ? "sm" : "md"}
                    />
                  ))}
                </div>
              </div>
            )}

            <AnimatePresence mode="popLayout">
              <motion.div
                key={shownPlayKey}
                initial={{
                  opacity: 0,
                  scale: slamBurst ? 1.32 : 0.84,
                  x: entryOffset.x,
                  y: entryOffset.y
                }}
                animate={{
                  opacity: 1,
                  scale: 1,
                  x: 0,
                  y: 0
                }}
                transition={{
                  type: "spring",
                  stiffness: slamBurst ? 560 : 360,
                  damping: slamBurst ? 20 : 26
                }}
                className={`relative z-10 flex w-fit items-center justify-center ${
                  shownCards.length >= 10
                    ? "-space-x-9 sm:-space-x-6"
                    : shownCards.length >= 6
                      ? "-space-x-12 sm:-space-x-8"
                      : "-space-x-7 sm:-space-x-4"
                }`}
              >
                {shownCards.map((card, idx) => (
                  <div
                    key={card.instanceId}
                    className="shrink-0"
                    style={{
                      transform: `rotate(${(idx - (shownCards.length - 1) / 2) * (shownCards.length >= 10 ? 1.2 : 2.5)}deg)`
                    }}
                  >
                    <PlayingCard
                      card={card}
                      size={shownCards.length >= 10 ? "sm" : "md"}
                      highlighted={Boolean(heldTrickWin && !latestPlay)}
                    />
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
          );
        })()
      ) : drawPileActive || state.topPlayCard ? (
        /* Match-Top / Draw Pile Layout (Color Rush & Draw-Discard games) */
        <div className="flex flex-wrap items-center justify-center gap-6">
          {drawPileActive && (
            <div className="flex flex-col items-center gap-1.5">
              <button
                type="button"
                disabled={!canClickDrawPile}
                onClick={onDrawCard}
                className={`group relative transition ${
                  canClickDrawPile
                    ? "cursor-pointer hover:-translate-y-1"
                    : "cursor-not-allowed opacity-55"
                }`}
                aria-label={`Draw card (${state.drawPileCount} remaining)`}
              >
                <CardBack
                  size="md"
                  className={
                    canClickDrawPile
                      ? "ring-2 ring-[var(--accent-primary)]/40 group-hover:ring-[var(--accent-primary)]"
                      : ""
                  }
                />
                {state.pendingDrawPenalty > 0 && (
                  <span className="absolute -right-2 -top-2 rounded-full bg-[var(--status-danger)] px-2 py-0.5 text-[11px] font-bold text-white shadow">
                    +{state.pendingDrawPenalty}
                  </span>
                )}
              </button>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                <Layers className="h-3 w-3" />
                Draw ({state.drawPileCount})
              </span>
            </div>
          )}

          {state.topPlayCard && (
            <div className="flex flex-col items-center gap-1.5">
              <motion.div
                key={state.topPlayCard.instanceId}
                initial={{ opacity: 0, scale: 0.9, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 340, damping: 24 }}
              >
                <PlayingCard card={state.topPlayCard} size="md" />
              </motion.div>

              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                {state.activeColor && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 capitalize text-[var(--text-primary)]">
                    <span
                      className={`h-2 w-2 rounded-full ${CARD_COLOR_PALETTE[state.activeColor]?.dotClass ?? "bg-[var(--accent-primary)]"}`}
                    />
                    {state.activeColor}
                  </span>
                )}
                {state.activeSuit && (
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[var(--text-primary)]">
                    {formatSuitSymbol(state.activeSuit)} {state.activeSuit}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      ) : heldClearCards && heldClearCards.length > 0 ? (
        <motion.div
          initial={{ opacity: 1, scale: 1 }}
          animate={{ opacity: 0.85, scale: 1.06 }}
          className="flex flex-col items-center gap-2 py-2"
        >
          <div className="flex items-center justify-center -space-x-5">
            {heldClearCards.map((card) => (
              <PlayingCard key={card.instanceId} card={card} size="md" highlighted />
            ))}
          </div>
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            Clearing pile…
          </span>
        </motion.div>
      ) : (
        /* Empty Fresh Trick (Climb-Combo Lead) */
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--accent-primary)]/30 bg-[var(--bg-canvas)]/35 px-7 py-6 text-center">
          <Sparkles className="h-5 w-5 text-[var(--accent-primary)]" />
          <p className="mt-2 text-sm font-semibold text-[var(--text-primary)]">
            {isViewerTurn
              ? "Your lead — play any valid combo"
              : `Table clear — ${currentLeaderName} leads`}
          </p>
          {viewerHoldsOpening && requiredOpeningId && (
            <p className="mt-1 text-xs font-medium text-[var(--accent-primary)]">
              Opening play must include {formatCardTemplateHint(requiredOpeningId)}
            </p>
          )}
        </div>
      )}

      {latestActivity && (
        <p className="max-w-md truncate rounded-full border border-[var(--border-subtle)]/70 bg-[var(--bg-canvas)]/60 px-3 py-1 text-[11px] text-[var(--text-muted)]">
          {latestActivity}
        </p>
      )}
    </div>
  );
});
