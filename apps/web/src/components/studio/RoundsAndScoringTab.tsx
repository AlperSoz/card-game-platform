import type { ExchangeTier, GameDefinition } from "@talo/engine";
import { Plus, Trash2 } from "lucide-react";

interface RoundsAndScoringTabProps {
  draft: GameDefinition;
  onChange: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function RoundsAndScoringTab({
  draft,
  onChange
}: RoundsAndScoringTabProps) {
  const { roundRules } = draft;

  const addExchangeTier = () => {
    const newTier: ExchangeTier = {
      highPlacementIndex: roundRules.betweenRoundsExchange.tiers.length,
      lowPlacementIndex: -(roundRules.betweenRoundsExchange.tiers.length + 1),
      count: 1,
      minPlayers: Math.max(
        2,
        (roundRules.betweenRoundsExchange.tiers.length + 1) * 2
      ),
      lowGives: "highest_rank",
      highGives: "any"
    };
    onChange((prev) => ({
      ...prev,
      roundRules: {
        ...prev.roundRules,
        betweenRoundsExchange: {
          ...prev.roundRules.betweenRoundsExchange,
          tiers: [...prev.roundRules.betweenRoundsExchange.tiers, newTier]
        }
      }
    }));
  };

  const updateTier = (
    index: number,
    updater: (tier: ExchangeTier) => ExchangeTier
  ) => {
    onChange((prev) => ({
      ...prev,
      roundRules: {
        ...prev.roundRules,
        betweenRoundsExchange: {
          ...prev.roundRules.betweenRoundsExchange,
          tiers: prev.roundRules.betweenRoundsExchange.tiers.map((t, idx) =>
            idx === index ? updater(t) : t
          )
        }
      }
    }));
  };

  const removeTier = (index: number) => {
    onChange((prev) => ({
      ...prev,
      roundRules: {
        ...prev.roundRules,
        betweenRoundsExchange: {
          ...prev.roundRules.betweenRoundsExchange,
          tiers: prev.roundRules.betweenRoundsExchange.tiers.filter(
            (_, idx) => idx !== index
          )
        }
      }
    }));
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {/* Rounds & Scoring */}
      <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            Rounds & Scoring
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Configure match length, round termination condition, and ranked-ready scoring.
          </p>
        </div>

        <div>
          <label
            htmlFor="builder-total-rounds"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            Total Rounds Per Match
          </label>
          <input
            id="builder-total-rounds"
            type="number"
            min={1}
            max={20}
            value={roundRules.totalRounds}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                roundRules: {
                  ...prev.roundRules,
                  totalRounds: Math.max(
                    1,
                    Math.trunc(Number(e.target.value)) || 1
                  )
                }
              }))
            }
            className="w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="builder-end-condition"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            Round End Condition
          </label>
          <select
            id="builder-end-condition"
            value={roundRules.endCondition}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                roundRules: {
                  ...prev.roundRules,
                  endCondition: e.target.value as
                    | "until_one_remains"
                    | "single_winner"
                    | "hand_settlement"
                }
              }))
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="until_one_remains">
              Until One Player Remains (Climbing / Murlan)
            </option>
            <option value="single_winner">
              Single Winner Empties Hand (Match Top / Color Rush)
            </option>
            <option value="hand_settlement">
              Hand Settlement & Next Hand (Casino Tables)
            </option>
          </select>
        </div>

        <div>
          <label
            htmlFor="builder-scoring-mode"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            Scoring Mode
          </label>
          <select
            id="builder-scoring-mode"
            value={roundRules.scoring.mode}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                roundRules: {
                  ...prev.roundRules,
                  scoring: {
                    mode: e.target.value as
                      | "placement_points"
                      | "hand_penalty_sum"
                      | "wins_only"
                      | "chip_stack"
                  }
                }
              }))
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="placement_points">Placement Points</option>
            <option value="hand_penalty_sum">Hand Penalty Sum</option>
            <option value="wins_only">Wins Only</option>
            <option value="chip_stack">Final Chip Stack (Casino)</option>
          </select>
        </div>
      </section>

      {/* Between-Rounds Exchange */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
              Between-Rounds Card Exchange
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              King / Beggar swaps between rounds (2+ rounds only).
            </p>
          </div>
          <input
            type="checkbox"
            aria-label="Enable between-rounds exchange"
            checked={roundRules.betweenRoundsExchange.enabled}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                roundRules: {
                  ...prev.roundRules,
                  betweenRoundsExchange: {
                    ...prev.roundRules.betweenRoundsExchange,
                    enabled: e.target.checked
                  }
                }
              }))
            }
            className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
          />
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
          <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            Exchange Tiers ({roundRules.betweenRoundsExchange.tiers.length})
          </span>
          <button
            type="button"
            onClick={addExchangeTier}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60"
          >
            <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span>Add Tier</span>
          </button>
        </div>

        {roundRules.betweenRoundsExchange.tiers.length === 0 ? (
          <p className="rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
            No exchange tiers configured.
          </p>
        ) : (
          <div className="space-y-3">
            {roundRules.betweenRoundsExchange.tiers.map((tier, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--accent-primary)]">
                    Tier #{idx + 1} · low gives highest → high gives any
                  </span>
                  <button
                    type="button"
                    onClick={() => removeTier(idx)}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--status-danger)]/15 hover:text-[var(--status-danger)]"
                    aria-label={`Remove exchange tier ${idx + 1}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <label className="block">
                    <span className="mb-1 block text-[10px] text-[var(--text-muted)]">
                      Winner Rank (0 = 1st)
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={4}
                      value={tier.highPlacementIndex}
                      onChange={(e) =>
                        updateTier(idx, (t) => ({
                          ...t,
                          highPlacementIndex: Math.max(
                            0,
                            Math.trunc(Number(e.target.value)) || 0
                          )
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[10px] text-[var(--text-muted)]">
                      Loser Rank (-1 = Last)
                    </span>
                    <input
                      type="number"
                      min={-6}
                      max={-1}
                      value={tier.lowPlacementIndex}
                      onChange={(e) =>
                        updateTier(idx, (t) => ({
                          ...t,
                          lowPlacementIndex: Math.min(
                            -1,
                            Math.trunc(Number(e.target.value)) || -1
                          )
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[10px] text-[var(--text-muted)]">
                      Cards Swapped
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={tier.count}
                      onChange={(e) =>
                        updateTier(idx, (t) => ({
                          ...t,
                          count: Math.max(
                            1,
                            Math.trunc(Number(e.target.value)) || 1
                          )
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-[10px] text-[var(--text-muted)]">
                      Min Players
                    </span>
                    <input
                      type="number"
                      min={2}
                      max={6}
                      value={tier.minPlayers}
                      onChange={(e) =>
                        updateTier(idx, (t) => ({
                          ...t,
                          minPlayers: Math.max(
                            2,
                            Math.trunc(Number(e.target.value)) || 2
                          )
                        }))
                      }
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
