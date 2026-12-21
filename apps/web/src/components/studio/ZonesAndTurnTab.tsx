import type { GameDefinition } from "@talo/engine";
import { countTotalDeckCards } from "../../lib/builder-utils.js";

interface ZonesAndTurnTabProps {
  draft: GameDefinition;
  onChange: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function ZonesAndTurnTab({ draft, onChange }: ZonesAndTurnTabProps) {
  const totalCards = countTotalDeckCards(draft);
  const firstCardId = draft.deck.cards[0]?.id ?? "3_spades";

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Zones & Dealing */}
      <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            Zones & Dealing
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Configure draw/discard piles and how cards are distributed at round start.
          </p>
        </div>

        <div className="space-y-2.5">
          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">
                Enable Draw Pile
              </span>
              <p className="text-[11px] text-[var(--text-muted)]">
                Required for Match Top or pass-draw mechanics
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.zones.drawPile.enabled}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  zones: {
                    ...prev.zones,
                    drawPile: {
                      ...prev.zones.drawPile,
                      enabled: e.target.checked
                    }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">
                Reshuffle Discard When Draw Pile Empty
              </span>
              <p className="text-[11px] text-[var(--text-muted)]">
                Recycles played cards back into the draw pile
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.zones.drawPile.reshuffleDiscardWhenEmpty}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  zones: {
                    ...prev.zones,
                    drawPile: {
                      ...prev.zones.drawPile,
                      reshuffleDiscardWhenEmpty: e.target.checked
                    }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">
                Enable Discard Pile
              </span>
              <p className="text-[11px] text-[var(--text-muted)]">
                Stores cleared tricks and recycled cards
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.zones.discardPile.enabled}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  zones: {
                    ...prev.zones,
                    discardPile: { enabled: e.target.checked }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">
                Track Play Pile History
              </span>
              <p className="text-[11px] text-[var(--text-muted)]">
                Retain prior plays on the table pile
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.zones.playPile.trackHistory}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  zones: {
                    ...prev.zones,
                    playPile: { trackHistory: e.target.checked }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">
                Enable Dealer Hand
              </span>
              <p className="text-[11px] text-[var(--text-muted)]">
                Used by house-banked Blackjack tables
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.zones.dealerHand?.enabled ?? false}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  zones: {
                    ...prev.zones,
                    dealerHand: { enabled: e.target.checked }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <label className="flex items-center justify-between gap-3">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  Enable Community Board
                </span>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Shared face-up cards for Poker Showdown streets
                </p>
              </div>
              <input
                type="checkbox"
                checked={draft.zones.communityBoard?.enabled ?? false}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    zones: {
                      ...prev.zones,
                      communityBoard: {
                        enabled: e.target.checked,
                        maxCards: e.target.checked
                          ? Math.max(1, prev.zones.communityBoard?.maxCards || 5)
                          : 0
                      }
                    }
                  }))
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            {draft.zones.communityBoard?.enabled && (
              <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)]/70 pt-2">
                <label
                  htmlFor="builder-community-max"
                  className="text-[11px] text-[var(--text-muted)]"
                >
                  Max Community Cards
                </label>
                <input
                  id="builder-community-max"
                  type="number"
                  min={1}
                  max={10}
                  value={draft.zones.communityBoard.maxCards}
                  onChange={(e) => {
                    const val = Math.min(
                      10,
                      Math.max(1, Math.trunc(Number(e.target.value)) || 5)
                    );
                    onChange((prev) => ({
                      ...prev,
                      zones: {
                        ...prev.zones,
                        communityBoard: { enabled: true, maxCards: val }
                      }
                    }));
                  }}
                  className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
                />
              </div>
            )}
          </div>
        </div>

        {/* Deal Mode */}
        <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
          <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Deal Mode
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  deal: {
                    mode: "deal_all_evenly",
                    flipInitialPlayCard: prev.deal.flipInitialPlayCard
                  }
                }))
              }
              className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                draft.deal.mode === "deal_all_evenly"
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
              }`}
            >
              Deal All Evenly
              <span className="mt-0.5 block font-normal text-[var(--text-muted)]">
                Classic climbing games
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  deal: {
                    mode: "fixed_count",
                    cardsPerPlayer: prev.deal.cardsPerPlayer ?? 7,
                    flipInitialPlayCard: prev.deal.flipInitialPlayCard
                  }
                }))
              }
              className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                draft.deal.mode === "fixed_count"
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
              }`}
            >
              Fixed Hand Size
              <span className="mt-0.5 block font-normal text-[var(--text-muted)]">
                Leaves remainder in draw pile
              </span>
            </button>
          </div>

          {draft.deal.mode === "fixed_count" && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="builder-cards-per-player"
                  className="text-xs font-semibold text-[var(--text-primary)]"
                >
                  Cards Per Player
                </label>
                <input
                  id="builder-cards-per-player"
                  type="number"
                  min={1}
                  max={30}
                  value={draft.deal.cardsPerPlayer ?? 7}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      deal: {
                        ...prev.deal,
                        cardsPerPlayer: Math.max(
                          1,
                          Math.trunc(Number(e.target.value)) || 1
                        )
                      }
                    }))
                  }
                  className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                Needs {(draft.deal.cardsPerPlayer ?? 7) * draft.meta.minPlayers}–
                {(draft.deal.cardsPerPlayer ?? 7) * draft.meta.maxPlayers} cards ·
                Deck has {totalCards} cards.
              </p>
            </div>
          )}

          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <div>
              <span className="font-semibold text-[var(--text-primary)]">
                Flip Initial Play Card
              </span>
              <p className="text-[11px] text-[var(--text-muted)]">
                Starts play pile with a face-up card from the draw pile
              </p>
            </div>
            <input
              type="checkbox"
              checked={draft.deal.flipInitialPlayCard}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  deal: {
                    ...prev.deal,
                    flipInitialPlayCard: e.target.checked
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      </section>

      {/* Turn Order */}
      <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            Turn Order & Opening Leader
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Control initial turn rotation and who leads Round 1 and subsequent rounds.
          </p>
        </div>

        <div>
          <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Initial Turn Direction
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  turnOrder: { ...prev.turnOrder, initialDirection: 1 }
                }))
              }
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                draft.turnOrder.initialDirection === 1
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
              }`}
            >
              Clockwise (+1)
            </button>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  turnOrder: { ...prev.turnOrder, initialDirection: -1 }
                }))
              }
              className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition ${
                draft.turnOrder.initialDirection === -1
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
              }`}
            >
              Counter-Clockwise (-1)
            </button>
          </div>
        </div>

        <div>
          <label
            htmlFor="builder-first-leader-mode"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            Round 1 Leader
          </label>
          <select
            id="builder-first-leader-mode"
            value={draft.turnOrder.firstRoundLeader.mode}
            onChange={(e) => {
              const mode = e.target.value as
                | "card_holder"
                | "seat_zero"
                | "random";
              onChange((prev) => ({
                ...prev,
                turnOrder: {
                  ...prev.turnOrder,
                  firstRoundLeader:
                    mode === "card_holder"
                      ? {
                          mode: "card_holder",
                          cardTemplateId: firstCardId,
                          mustIncludeCard: true
                        }
                      : { mode }
                }
              }));
            }}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="seat_zero">Seat 1 (Host)</option>
            <option value="card_holder">Holder of Specific Card</option>
            <option value="random">Random Player</option>
          </select>

          {draft.turnOrder.firstRoundLeader.mode === "card_holder" && (
            <div className="mt-3 space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5">
              <div>
                <label
                  htmlFor="builder-opening-card"
                  className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]"
                >
                  Opening Card Template
                </label>
                <select
                  id="builder-opening-card"
                  value={draft.turnOrder.firstRoundLeader.cardTemplateId}
                  onChange={(e) => {
                    const cardTemplateId = e.target.value;
                    onChange((prev) => {
                      if (prev.turnOrder.firstRoundLeader.mode !== "card_holder") {
                        return prev;
                      }
                      return {
                        ...prev,
                        turnOrder: {
                          ...prev.turnOrder,
                          firstRoundLeader: {
                            ...prev.turnOrder.firstRoundLeader,
                            cardTemplateId
                          }
                        }
                      };
                    });
                  }}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  {draft.deck.cards.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.id})
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={draft.turnOrder.firstRoundLeader.mustIncludeCard}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onChange((prev) => {
                      if (prev.turnOrder.firstRoundLeader.mode !== "card_holder") {
                        return prev;
                      }
                      return {
                        ...prev,
                        turnOrder: {
                          ...prev.turnOrder,
                          firstRoundLeader: {
                            ...prev.turnOrder.firstRoundLeader,
                            mustIncludeCard: checked
                          }
                        }
                      };
                    });
                  }}
                  className="accent-[var(--accent-primary)]"
                />
                <span>Must include this card in the opening play</span>
              </label>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="builder-subsequent-leader"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            Subsequent Rounds Leader
          </label>
          <select
            id="builder-subsequent-leader"
            value={draft.turnOrder.subsequentRoundLeader}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                turnOrder: {
                  ...prev.turnOrder,
                  subsequentRoundLeader: e.target.value as
                    | "previous_loser"
                    | "previous_winner"
                    | "card_holder"
                    | "seat_zero"
                    | "rotate_button"
                }
              }))
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="previous_loser">Previous Round Loser</option>
            <option value="previous_winner">Previous Round Winner</option>
            <option value="card_holder">Specific Card Holder</option>
            <option value="seat_zero">Seat 1 (Host)</option>
            <option value="rotate_button">Rotate Dealer Button</option>
          </select>
        </div>
      </section>
    </div>
  );
}
