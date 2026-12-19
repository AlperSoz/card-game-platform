import type { PlayerViewState } from "@talo/engine";
import { ArrowLeftRight, Sparkles } from "lucide-react";
import { getHighestRankCardIds } from "../../lib/hand-utils.js";
import { PlayingCard } from "../cards/PlayingCard.js";

interface CardExchangePanelProps {
  state: PlayerViewState;
  selectedCardIds: readonly string[];
  isSubmitting: boolean;
  onSelectHighest: (cardIds: string[]) => void;
  onConfirmExchange: () => void;
}

export function CardExchangePanel({
  state,
  selectedCardIds,
  isSubmitting,
  onSelectHighest,
  onConfirmExchange
}: CardExchangePanelProps) {
  const activeForViewer = state.pendingExchanges.find(
    (ex) =>
      (ex.step === "low_gives_highest" &&
        ex.lowPlayerId === state.viewerPlayerId) ||
      (ex.step === "high_returns_any" &&
        ex.highPlayerId === state.viewerPlayerId)
  );

  const nameOf = (playerId: string) =>
    state.players.find((p) => p.playerId === playerId)?.displayName ?? "Player";

  return (
    <div className="mx-auto w-full max-w-lg rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)]/95 p-5 text-center shadow-2xl backdrop-blur-md">
      <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]">
        <ArrowLeftRight className="h-5 w-5" />
      </div>

      <h2 className="mt-3 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
        Round {state.roundNumber} · King / Beggar Exchange
      </h2>

      {activeForViewer ? (
        <div className="mt-2 space-y-4">
          {activeForViewer.step === "low_gives_highest" ? (
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              Give your highest{" "}
              <strong className="text-[var(--text-primary)]">
                {activeForViewer.count}
              </strong>{" "}
              card{activeForViewer.count === 1 ? "" : "s"} to{" "}
              <strong className="text-[var(--accent-primary)]">
                {nameOf(activeForViewer.highPlayerId)}
              </strong>
              .
            </p>
          ) : (
            <div className="space-y-3">
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                You received{" "}
                <strong className="text-[var(--accent-primary)]">
                  {nameOf(activeForViewer.lowPlayerId)}
                </strong>
                &apos;s highest card
                {activeForViewer.count === 1 ? "" : "s"}. Select any{" "}
                <strong className="text-[var(--text-primary)]">
                  {activeForViewer.count}
                </strong>{" "}
                card{activeForViewer.count === 1 ? "" : "s"} from your hand to
                return.
              </p>

              {activeForViewer.transferredToHigh &&
                activeForViewer.transferredToHigh.length > 0 && (
                  <div className="flex items-center justify-center gap-2 py-1">
                    {activeForViewer.transferredToHigh.map((card) => (
                      <PlayingCard
                        key={card.instanceId}
                        card={card}
                        size="sm"
                      />
                    ))}
                  </div>
                )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {activeForViewer.step === "low_gives_highest" && (
              <button
                type="button"
                onClick={() =>
                  onSelectHighest(
                    getHighestRankCardIds(
                      state.viewerHand,
                      activeForViewer.count
                    )
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Select Highest</span>
              </button>
            )}

            <button
              type="button"
              disabled={
                selectedCardIds.length !== activeForViewer.count || isSubmitting
              }
              onClick={onConfirmExchange}
              className="rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Confirm Exchange ({selectedCardIds.length}/
              {activeForViewer.count})
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-3 space-y-2">
          <p className="text-xs text-[var(--text-muted)]">
            Waiting for card exchange to complete before Round{" "}
            {state.roundNumber} begins.
          </p>
          <div className="space-y-1">
            {state.pendingExchanges
              .filter((ex) => ex.step !== "done")
              .map((ex) => (
                <p key={ex.id} className="text-xs text-[var(--accent-hover)]">
                  {ex.step === "low_gives_highest"
                    ? `${nameOf(ex.lowPlayerId)} → ${nameOf(ex.highPlayerId)} (choosing highest)`
                    : `${nameOf(ex.highPlayerId)} → ${nameOf(ex.lowPlayerId)} (returning card)`}
                </p>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
