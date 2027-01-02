import { getEligibleHighReturnCards, type PlayerViewState } from "@talo/engine";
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
    <div
      data-testid="card-exchange-panel"
      className="pointer-events-auto mx-auto max-h-[min(100%,calc(100dvh-1.25rem))] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)]/95 p-5 text-center shadow-2xl backdrop-blur-md [@media(max-height:520px)]:p-3"
    >
      <div className="[@media(max-height:520px)]:flex [@media(max-height:520px)]:items-center [@media(max-height:520px)]:justify-center [@media(max-height:520px)]:gap-2">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] [@media(max-height:520px)]:mx-0 [@media(max-height:520px)]:h-7 [@media(max-height:520px)]:w-7">
          <ArrowLeftRight className="h-5 w-5 [@media(max-height:520px)]:h-3.5 [@media(max-height:520px)]:w-3.5" />
        </div>

        <h2 className="mt-3 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)] [@media(max-height:520px)]:mt-0 [@media(max-height:520px)]:text-sm">
          Round {state.roundNumber} · Card Exchange
        </h2>
      </div>

      {activeForViewer ? (
        <div className="mt-2 space-y-4 [@media(max-height:520px)]:mt-1.5 [@media(max-height:520px)]:space-y-2">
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
            <div className="space-y-3 [@media(max-height:520px)]:space-y-1.5">
              <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                You received{" "}
                <strong className="text-[var(--accent-primary)]">
                  {nameOf(activeForViewer.lowPlayerId)}
                </strong>
                &apos;s highest card
                {activeForViewer.count === 1 ? "" : "s"}. Select{" "}
                {activeForViewer.highGivesMaxRankValue != null ? (
                  <>
                    <strong className="text-[var(--accent-hover)]">
                      {activeForViewer.count} card
                      {activeForViewer.count === 1 ? "" : "s"} ranked 3–
                      {activeForViewer.highGivesMaxRankValue}
                    </strong>{" "}
                    (no J, Q, K, A, 2, or Jokers)
                  </>
                ) : (
                  <>
                    any{" "}
                    <strong className="text-[var(--text-primary)]">
                      {activeForViewer.count}
                    </strong>{" "}
                    card{activeForViewer.count === 1 ? "" : "s"} from your hand
                  </>
                )}{" "}
                to return.
              </p>

              {activeForViewer.highGivesMaxRankValue != null &&
                !state.viewerHand.some(
                  (c) => c.rankValue <= activeForViewer.highGivesMaxRankValue!
                ) && (
                  <p className="rounded-lg border border-amber-400/40 bg-amber-500/12 px-3 py-1.5 text-[11px] font-medium text-amber-200">
                    No cards ranked ≤ {activeForViewer.highGivesMaxRankValue} in
                    hand — fallback allows your lowest card
                    {activeForViewer.count === 1 ? "" : "s"}.
                  </p>
                )}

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

              {activeForViewer.highGivesMaxRankValue != null && (
                <p className="text-[11px] text-[var(--text-muted)]">
                  Eligible cards:{" "}
                  <strong className="text-[var(--text-primary)]">
                    {
                      getEligibleHighReturnCards(
                        state.viewerHand,
                        activeForViewer.count,
                        activeForViewer.highGivesMaxRankValue
                      ).length
                    }
                  </strong>{" "}
                  highlighted in your hand (higher cards dimmed).
                </p>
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
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)] [@media(max-height:520px)]:py-1.5"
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
              className="rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45 [@media(max-height:520px)]:py-1.5"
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
          <div className="space-y-2.5">
            {state.pendingExchanges
              .filter((ex) => ex.step !== "done")
              .map((ex) => (
                <div
                  key={ex.id}
                  className="space-y-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3"
                >
                  <p className="text-xs text-[var(--accent-hover)]">
                    {ex.step === "low_gives_highest"
                      ? `${nameOf(ex.lowPlayerId)} → ${nameOf(ex.highPlayerId)} (choosing highest)`
                      : `${nameOf(ex.highPlayerId)} → ${nameOf(ex.lowPlayerId)} (returning card)`}
                  </p>
                  {state.publicExchangeReveal &&
                    ex.transferredToHigh &&
                    ex.transferredToHigh.length > 0 && (
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Given:
                        </span>
                        {ex.transferredToHigh.map((card) => (
                          <PlayingCard
                            key={card.instanceId}
                            card={card}
                            size="sm"
                          />
                        ))}
                      </div>
                    )}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
}
