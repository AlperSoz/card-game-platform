import type {
  ExchangeTier,
  GameDefinition,
  TeamRoundEndCondition,
  TeammateExchangeMode
} from "@talo/engine";
import { Plus, Trash2, Users } from "lucide-react";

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
            max={50}
            value={roundRules.totalRounds}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                roundRules: {
                  ...prev.roundRules,
                  totalRounds: Math.min(
                    50,
                    Math.max(1, Math.trunc(Number(e.target.value)) || 1)
                  )
                }
              }))
            }
            className="w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="builder-session-end-mode"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
          >
            Session End Mode
          </label>
          <select
            id="builder-session-end-mode"
            value={roundRules.sessionEndMode}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                roundRules: {
                  ...prev.roundRules,
                  sessionEndMode: e.target.value as
                    | "fixed_rounds"
                    | "target_points"
                    | "unlimited"
                    | "elimination"
                }
              }))
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="fixed_rounds">
              Fixed Number of Rounds / Hands
            </option>
            <option value="target_points">
              Target Points (First to Score)
            </option>
            <option value="unlimited">
              Unlimited Session (Cash / Free Play)
            </option>
            <option value="elimination">
              Elimination (Last Player Standing)
            </option>
          </select>
        </div>

        {roundRules.sessionEndMode === "target_points" && (
          <div>
            <label
              htmlFor="builder-target-points"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]"
            >
              Target Points Goal
            </label>
            <input
              id="builder-target-points"
              type="number"
              min={1}
              max={500}
              value={roundRules.targetPoints ?? 21}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  roundRules: {
                    ...prev.roundRules,
                    targetPoints: Math.min(
                      500,
                      Math.max(1, Math.trunc(Number(e.target.value)) || 21)
                    )
                  }
                }))
              }
              className="w-28 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        )}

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
                      | "net_profit"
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
            <option value="net_profit">Net Profit (Cash / Rebuys)</option>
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

        <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
          <div>
            <span className="font-semibold text-[var(--text-primary)]">
              Public Exchange Reveal
            </span>
            <p className="text-[11px] text-[var(--text-muted)]">
              Show traded King/Beggar cards to all players at the table
            </p>
          </div>
          <input
            type="checkbox"
            checked={Boolean(roundRules.betweenRoundsExchange.publicReveal)}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                roundRules: {
                  ...prev.roundRules,
                  betweenRoundsExchange: {
                    ...prev.roundRules.betweenRoundsExchange,
                    publicReveal: e.target.checked
                  }
                }
              }))
            }
            className="h-4 w-4 accent-[var(--accent-primary)]"
          />
        </label>

        {/* Tabletop Pacing Toggles */}
        <div className="grid gap-2.5 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-3">
          <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">Deck Cut</span>
            <input
              type="checkbox"
              aria-label="Enable pre-round deck cut"
              checked={Boolean(draft.deal.deckCut?.enabled)}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  deal: {
                    ...prev.deal,
                    deckCut: {
                      enabled: e.target.checked,
                      cutter: prev.deal.deckCut?.cutter ?? "previous_loser_or_rotate"
                    }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">Hand Arrange</span>
            <input
              type="checkbox"
              aria-label="Enable pre-round hand arrange"
              checked={Boolean(roundRules.handArrange?.enabled)}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  roundRules: {
                    ...prev.roundRules,
                    handArrange: {
                      enabled: e.target.checked,
                      durationSeconds: prev.roundRules.handArrange?.durationSeconds ?? 7
                    }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
          <label className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">Round Summary</span>
            <input
              type="checkbox"
              aria-label="Enable round summary tally"
              checked={Boolean(roundRules.roundSummary?.enabled)}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  roundRules: {
                    ...prev.roundRules,
                    roundSummary: {
                      enabled: e.target.checked,
                      durationSeconds: prev.roundRules.roundSummary?.durationSeconds ?? 3.5
                    }
                  }
                }))
              }
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>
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
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)]/60 pt-2">
                  <label className="flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <span>Winner Return Max Rank (blank = any):</span>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      placeholder="Any"
                      value={tier.highGivesMaxRankValue ?? ""}
                      onChange={(e) => {
                        const raw = e.target.value.trim();
                        updateTier(idx, (t) => {
                          if (!raw) {
                            const { highGivesMaxRankValue: _rm, ...rest } = t;
                            return rest;
                          }
                          return {
                            ...t,
                            highGivesMaxRankValue: Math.trunc(Number(raw)) || 10
                          };
                        });
                      }}
                      className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Declarative Team Play */}
      <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 lg:col-span-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="inline-flex items-center gap-2 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
              <Users className="h-4 w-4 text-[var(--accent-primary)]" />
              <span>Team Play (2v2 / 3v3 Partnerships)</span>
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Let lobby hosts enable partnership mode with alternating opposite seating, combined team scoring, and optional private team chat.
            </p>
          </div>
          <input
            type="checkbox"
            aria-label="Enable team play support"
            checked={draft.teamRules.supported}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                teamRules: {
                  ...prev.teamRules,
                  supported: e.target.checked
                }
              }))
            }
            className="mt-1 h-4 w-4 accent-[var(--accent-primary)]"
          />
        </div>

        {draft.teamRules.supported && (
          <div className="grid gap-4 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Allowed Team Counts
              </span>
              <div className="flex flex-wrap gap-2">
                {([2, 3] as const).map((cnt) => {
                  const selected =
                    draft.teamRules.allowedTeamCounts.includes(cnt);
                  return (
                    <button
                      key={cnt}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        onChange((prev) => {
                          const existing = prev.teamRules.allowedTeamCounts;
                          const next = selected
                            ? existing.filter((c) => c !== cnt)
                            : [...existing, cnt].sort((a, b) => a - b);
                          return {
                            ...prev,
                            teamRules: {
                              ...prev.teamRules,
                              allowedTeamCounts: next.length > 0 ? next : [2]
                            }
                          };
                        })
                      }
                      className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        selected
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                      }`}
                    >
                      {cnt} Teams
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Min / Team
                </span>
                <input
                  type="number"
                  min={2}
                  max={4}
                  value={draft.teamRules.playersPerTeam.min}
                  onChange={(e) => {
                    const nextMin = Math.max(
                      2,
                      Math.min(4, Math.trunc(Number(e.target.value)) || 2)
                    );
                    onChange((prev) => ({
                      ...prev,
                      teamRules: {
                        ...prev.teamRules,
                        playersPerTeam: {
                          min: nextMin,
                          max: Math.max(nextMin, prev.teamRules.playersPerTeam.max)
                        }
                      }
                    }));
                  }}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                />
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Max / Team
                </span>
                <input
                  type="number"
                  min={2}
                  max={4}
                  value={draft.teamRules.playersPerTeam.max}
                  onChange={(e) => {
                    const nextMax = Math.max(
                      2,
                      Math.min(4, Math.trunc(Number(e.target.value)) || 2)
                    );
                    onChange((prev) => ({
                      ...prev,
                      teamRules: {
                        ...prev.teamRules,
                        playersPerTeam: {
                          min: Math.min(prev.teamRules.playersPerTeam.min, nextMax),
                          max: nextMax
                        }
                      }
                    }));
                  }}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                />
              </label>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Sweep Bonus Points
              </span>
              <input
                type="number"
                min={0}
                max={20}
                value={draft.teamRules.sweepBonus}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    teamRules: {
                      ...prev.teamRules,
                      sweepBonus: Math.max(
                        0,
                        Math.min(20, Math.trunc(Number(e.target.value)) || 0)
                      )
                    }
                  }))
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Team Round End
              </span>
              <select
                value={draft.teamRules.roundEndCondition}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    teamRules: {
                      ...prev.teamRules,
                      roundEndCondition: e.target.value as TeamRoundEndCondition
                    }
                  }))
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="all_members_of_one_team_out">
                  All Members of One Team Out
                </option>
                <option value="all_but_one_player">
                  All But One Player Out
                </option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Team Exchange Mode
              </span>
              <select
                value={draft.teamRules.teammateExchangeMode}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    teamRules: {
                      ...prev.teamRules,
                      teammateExchangeMode: e.target.value as TeammateExchangeMode
                    }
                  }))
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="placement_order">
                  Exact Placement Order (1st ↔ Last)
                </option>
                <option value="losing_team_to_winning_team">
                  Losing Team → Winning Team
                </option>
                <option value="individual">Individual Placement</option>
                <option value="none">No Team Exchange</option>
              </select>
            </label>

            <label className="flex items-center gap-2.5 self-end rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={draft.teamRules.trickControlWhenPartnerFinished}
                onChange={(e) =>
                  onChange((prev) => ({
                    ...prev,
                    teamRules: {
                      ...prev.teamRules,
                      trickControlWhenPartnerFinished: e.target.checked
                    }
                  }))
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
              <span>Transfer trick lead to active partner</span>
            </label>
          </div>
        )}
      </section>
    </div>
  );
}
