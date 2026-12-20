import type {
  EngineEvent,
  GameDefinition,
  PlayerViewState
} from "@talo/engine";
import { Flame, Layers, Sparkles } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  formatCardTemplateHint,
  formatComboLabel,
  formatEngineEventMessage,
  formatSuitSymbol,
  getOpeningRequiredCardId,
  isBombCombo,
  isDrawPileActive
} from "../../lib/hand-utils.js";
import { CARD_COLOR_PALETTE } from "../../config/themes.js";
import { CardBack } from "../cards/CardBack.js";
import { PlayingCard } from "../cards/PlayingCard.js";

interface CenterPileProps {
  state: PlayerViewState;
  definition: GameDefinition | null;
  recentEvents: readonly EngineEvent[];
  isViewerTurn: boolean;
  onDrawCard: () => void;
}

export function CenterPile({
  state,
  definition,
  recentEvents,
  isViewerTurn,
  onDrawCard
}: CenterPileProps) {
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

  return (
    <div className="flex flex-col items-center justify-center gap-3 px-4 py-2">
      {/* Climb-Combo Active Trick */}
      {latestPlay ? (
        <div className="flex flex-col items-center gap-2.5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {isBombCombo(latestPlay.combo) && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)] bg-[var(--accent-primary)]/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)] shadow">
                <Flame className="h-3 w-3" />
                Bomb
              </span>
            )}
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 py-1 text-xs font-semibold text-[var(--text-primary)]">
              {formatComboLabel(latestPlay.combo)} ·{" "}
              <span className="text-[var(--accent-primary)]">
                {lastPlayerName}
              </span>
            </span>
            {partnerWonTrick && (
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

          <div className="relative flex min-h-32 w-full max-w-full items-center justify-center overflow-x-auto px-3 py-2">
            {previousPlay && (
              <div
                className="pointer-events-none absolute -translate-y-2 scale-90 opacity-25 blur-[0.5px]"
                aria-hidden="true"
              >
                <div className="flex -space-x-8 sm:-space-x-6">
                  {previousPlay.cards.map((card) => (
                    <PlayingCard key={card.instanceId} card={card} size="md" />
                  ))}
                </div>
              </div>
            )}

            <AnimatePresence mode="popLayout">
              <motion.div
                key={`${state.turnNumber}-${latestPlay.cards.map((c) => c.instanceId).join("-")}`}
                initial={{ opacity: 0, scale: 0.86, y: 18 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 26 }}
                className="relative z-10 flex w-fit items-center justify-center -space-x-7 sm:-space-x-4"
              >
                {latestPlay.cards.map((card, idx) => (
                  <div
                    key={card.instanceId}
                    className="shrink-0"
                    style={{
                      transform: `rotate(${(idx - (latestPlay.cards.length - 1) / 2) * 2.5}deg)`
                    }}
                  >
                    <PlayingCard card={card} size="md" />
                  </div>
                ))}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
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
}
