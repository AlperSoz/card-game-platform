import type {
  ClimbComboPlayRules,
  ComboKind,
  ComboRule,
  GameDefinition,
  MatchTopPlayRules
} from "@talo/engine";
import { createDefaultPlayRules } from "../../lib/builder-utils.js";

interface PlayRulesTabProps {
  draft: GameDefinition;
  onChange: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

const COMBO_KINDS: Array<{ kind: ComboKind; label: string; hasMinLength: boolean }> = [
  { kind: "single", label: "Single", hasMinLength: false },
  { kind: "pair", label: "Pair", hasMinLength: false },
  { kind: "triple", label: "Triple", hasMinLength: false },
  { kind: "four_of_a_kind", label: "Four of a Kind", hasMinLength: false },
  { kind: "flanked_triple", label: "Triple Bridge (4-5-5-5-6)", hasMinLength: false },
  { kind: "straight", label: "Straight", hasMinLength: true },
  { kind: "straight_flush", label: "Straight Flush", hasMinLength: true }
];

const SEQUENCE_PRESETS: Array<{ label: string; tokens: string[] }> = [
  {
    label: "Murlan (A..K..A)",
    tokens: ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
  },
  {
    label: "Big Two (3..A..2)",
    tokens: ["3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A", "2"]
  },
  {
    label: "Standard (2..A)",
    tokens: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
  }
];

export function PlayRulesTab({ draft, onChange }: PlayRulesTabProps) {
  const switchMode = (
    mode: "climb_combo" | "match_top" | "blackjack_table" | "betting_showdown"
  ) => {
    if (draft.playRules.mode === mode) return;
    onChange((prev) => {
      const isCasino =
        mode === "blackjack_table" || mode === "betting_showdown";
      const nextMinPlayers =
        mode === "blackjack_table"
          ? Math.max(1, prev.meta.minPlayers)
          : Math.max(2, prev.meta.minPlayers);
      const nextMaxPlayers = Math.max(nextMinPlayers, prev.meta.maxPlayers);

      return {
        ...prev,
        meta: {
          ...prev.meta,
          category: isCasino ? "casino" : "classic",
          minPlayers: nextMinPlayers,
          maxPlayers: nextMaxPlayers
        },
        zones: {
          ...prev.zones,
          drawPile: {
            ...prev.zones.drawPile,
            enabled:
              mode === "match_top" || isCasino
                ? true
                : prev.zones.drawPile.enabled
          },
          dealerHand: {
            enabled: mode === "blackjack_table"
          },
          communityBoard:
            mode === "betting_showdown"
              ? { enabled: true, maxCards: 5 }
              : { enabled: false, maxCards: 0 }
        },
        deal:
          mode === "climb_combo"
            ? { mode: "deal_all_evenly", flipInitialPlayCard: false }
            : mode === "match_top"
              ? {
                  mode: "fixed_count",
                  cardsPerPlayer: 7,
                  flipInitialPlayCard: true
                }
              : {
                  mode: "fixed_count",
                  cardsPerPlayer: 2,
                  flipInitialPlayCard: false
                },
        turnOrder: {
          ...prev.turnOrder,
          subsequentRoundLeader:
            mode === "betting_showdown"
              ? "rotate_button"
              : mode === "blackjack_table"
                ? "seat_zero"
                : "previous_loser"
        },
        playRules: createDefaultPlayRules(mode),
        roundRules: {
          ...prev.roundRules,
          endCondition: isCasino ? "hand_settlement" : "until_one_remains",
          scoring: isCasino
            ? { mode: "chip_stack" }
            : { mode: "placement_points" }
        }
      };
    });
  };

  const updateClimbRules = (
    updater: (rules: ClimbComboPlayRules) => ClimbComboPlayRules
  ) => {
    onChange((prev) => {
      if (prev.playRules.mode !== "climb_combo") return prev;
      return {
        ...prev,
        playRules: updater(prev.playRules)
      };
    });
  };

  const updateMatchTopRules = (
    updater: (rules: MatchTopPlayRules) => MatchTopPlayRules
  ) => {
    onChange((prev) => {
      if (prev.playRules.mode !== "match_top") return prev;
      return {
        ...prev,
        playRules: updater(prev.playRules)
      };
    });
  };

  const toggleComboKind = (kind: ComboKind, hasMinLength: boolean) => {
    updateClimbRules((rules) => {
      const exists = rules.combos.some((c) => c.kind === kind);
      if (exists) {
        if (rules.combos.length <= 1) return rules;
        return {
          ...rules,
          combos: rules.combos.filter((c) => c.kind !== kind)
        };
      }
      const nextCombo: ComboRule = {
        id: kind,
        kind,
        overrideTier: kind === "four_of_a_kind" ? 1 : kind === "straight_flush" ? 2 : 0,
        mustMatchLength: kind !== "straight_flush",
        overrideComparison:
          kind === "straight_flush" ? "length_then_high" : "strict_length_then_high"
      };
      if (hasMinLength) {
        nextCombo.minLength = rules.straightRules?.minLength ?? 5;
      }
      return {
        ...rules,
        combos: [...rules.combos, nextCombo]
      };
    });
  };

  const updateCombo = (
    kind: ComboKind,
    updater: (combo: ComboRule) => ComboRule
  ) => {
    updateClimbRules((rules) => ({
      ...rules,
      combos: rules.combos.map((c) => (c.kind === kind ? updater(c) : c))
    }));
  };

  return (
    <div className="space-y-5">
      {/* Mode Switcher */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
        <span className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
          Core Play Engine Mode
        </span>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            aria-pressed={draft.playRules.mode === "climb_combo"}
            onClick={() => switchMode("climb_combo")}
            className={`rounded-xl border p-4 text-left transition ${
              draft.playRules.mode === "climb_combo"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/40"
            }`}
          >
            <p className="font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
              Climb & Combo
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Beat the active combo or drop a higher-tier bomb.
            </p>
          </button>

          <button
            type="button"
            aria-pressed={draft.playRules.mode === "match_top"}
            onClick={() => switchMode("match_top")}
            className={`rounded-xl border p-4 text-left transition ${
              draft.playRules.mode === "match_top"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/40"
            }`}
          >
            <p className="font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
              Match Top Card
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Match top color, suit, or rank with wild & action cards.
            </p>
          </button>

          <button
            type="button"
            aria-pressed={draft.playRules.mode === "blackjack_table"}
            onClick={() => switchMode("blackjack_table")}
            className={`rounded-xl border p-4 text-left transition ${
              draft.playRules.mode === "blackjack_table"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/40"
            }`}
          >
            <p className="font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
              Blackjack Table
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              House-banked 21 with chips, splits, doubles, and Dealer rules.
            </p>
          </button>

          <button
            type="button"
            aria-pressed={draft.playRules.mode === "betting_showdown"}
            onClick={() => switchMode("betting_showdown")}
            className={`rounded-xl border p-4 text-left transition ${
              draft.playRules.mode === "betting_showdown"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/40"
            }`}
          >
            <p className="font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
              Poker Showdown
            </p>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Blinds, community board streets, side pots, and 7-card ranking.
            </p>
          </button>
        </div>
      </div>

      {draft.playRules.mode === "climb_combo" ? (
        <div className="space-y-5">
          {/* Combo Rules */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
            <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
              Allowed Combos & Bomb Tiers
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Higher bomb tiers beat any lower-tier combination at any time.
            </p>

            <div className="mt-4 space-y-3">
              {COMBO_KINDS.map(({ kind, label, hasMinLength }) => {
                const combo =
                  draft.playRules.mode === "climb_combo"
                    ? draft.playRules.combos.find((c) => c.kind === kind)
                    : undefined;
                const enabled = Boolean(combo);

                return (
                  <div
                    key={kind}
                    className={`rounded-xl border p-3.5 transition ${
                      enabled
                        ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70"
                        : "border-[var(--border-subtle)]/50 bg-[var(--bg-canvas)]/40 opacity-70"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2.5 text-sm font-semibold text-[var(--text-primary)]">
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={() => toggleComboKind(kind, hasMinLength)}
                          className="h-4 w-4 accent-[var(--accent-primary)]"
                        />
                        <span>{label}</span>
                      </label>

                      {combo && (
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          <label className="flex items-center gap-1.5 text-[var(--text-muted)]">
                            <span>Tier:</span>
                            <input
                              type="number"
                              min={0}
                              max={5}
                              aria-label={`${label} override tier`}
                              value={combo.overrideTier}
                              onChange={(e) =>
                                updateCombo(kind, (prev) => ({
                                  ...prev,
                                  overrideTier: Math.max(
                                    0,
                                    Math.trunc(Number(e.target.value)) || 0
                                  )
                                }))
                              }
                              className="w-14 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </label>

                          {hasMinLength && (
                            <label className="flex items-center gap-1.5 text-[var(--text-muted)]">
                              <span>Min Len:</span>
                              <input
                                type="number"
                                min={2}
                                max={13}
                                aria-label={`${label} min length`}
                                value={combo.minLength ?? 5}
                                onChange={(e) =>
                                  updateCombo(kind, (prev) => ({
                                    ...prev,
                                    minLength: Math.max(
                                      2,
                                      Math.trunc(Number(e.target.value)) || 2
                                    )
                                  }))
                                }
                                className="w-14 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                              />
                            </label>
                          )}

                          <label className="flex items-center gap-1.5 text-[var(--text-muted)]">
                            <input
                              type="checkbox"
                              checked={combo.mustMatchLength}
                              onChange={(e) =>
                                updateCombo(kind, (prev) => ({
                                  ...prev,
                                  mustMatchLength: e.target.checked
                                }))
                              }
                              className="accent-[var(--accent-primary)]"
                            />
                            <span>Match Length</span>
                          </label>

                          <select
                            aria-label={`${label} comparison`}
                            value={combo.overrideComparison}
                            onChange={(e) =>
                              updateCombo(kind, (prev) => ({
                                ...prev,
                                overrideComparison: e.target.value as
                                  | "strict_length_then_high"
                                  | "length_then_high"
                                  | "step_by_one"
                              }))
                            }
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--text-primary)]"
                          >
                            <option value="strict_length_then_high">
                              Strict Length + High
                            </option>
                            <option value="length_then_high">
                              Longer or Higher
                            </option>
                            <option value="step_by_one">
                              Step by +1 Only
                            </option>
                          </select>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Straight Rules & Passing */}
          <div className="grid gap-5 lg:grid-cols-2">
            <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <div className="flex items-center justify-between">
                <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
                  Straight Sequence Rules
                </h3>
                <label className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={Boolean(draft.playRules.straightRules)}
                    onChange={(e) => {
                      const enabled = e.target.checked;
                      updateClimbRules((rules) => {
                        if (!enabled) {
                          const { straightRules: _removed, ...rest } = rules;
                          return rest;
                        }
                        return {
                          ...rules,
                          straightRules: {
                            sequenceOrder: SEQUENCE_PRESETS[0]!.tokens,
                            minLength: 5
                          }
                        };
                      });
                    }}
                    className="accent-[var(--accent-primary)]"
                  />
                  <span>Enabled</span>
                </label>
              </div>

              {draft.playRules.straightRules && (
                <div className="space-y-3">
                  <div>
                    <label
                      htmlFor="straight-min-length"
                      className="mb-1 block text-xs text-[var(--text-muted)]"
                    >
                      Default Minimum Straight Length
                    </label>
                    <input
                      id="straight-min-length"
                      type="number"
                      min={2}
                      max={13}
                      value={draft.playRules.straightRules.minLength}
                      onChange={(e) => {
                        const val = Math.max(
                          2,
                          Math.trunc(Number(e.target.value)) || 2
                        );
                        updateClimbRules((rules) => ({
                          ...rules,
                          straightRules: rules.straightRules
                            ? { ...rules.straightRules, minLength: val }
                            : { sequenceOrder: SEQUENCE_PRESETS[0]!.tokens, minLength: val }
                        }));
                      }}
                      className="w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="straight-sequence-order"
                      className="mb-1 block text-xs text-[var(--text-muted)]"
                    >
                      Sequence Order (comma-separated rank tokens)
                    </label>
                    <input
                      id="straight-sequence-order"
                      type="text"
                      value={draft.playRules.straightRules.sequenceOrder.join(",")}
                      onChange={(e) => {
                        const tokens = e.target.value
                          .split(",")
                          .map((t) => t.trim())
                          .filter(Boolean);
                        updateClimbRules((rules) => ({
                          ...rules,
                          straightRules: rules.straightRules
                            ? { ...rules.straightRules, sequenceOrder: tokens }
                            : { sequenceOrder: tokens, minLength: 5 }
                        }));
                      }}
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {SEQUENCE_PRESETS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            updateClimbRules((rules) => ({
                              ...rules,
                              straightRules: {
                                minLength: rules.straightRules?.minLength ?? 5,
                                sequenceOrder: [...preset.tokens]
                              }
                            }))
                          }
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </section>

            <section className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
              <h3 className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
                Passing & Trick Clearing
              </h3>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    Lock Out on Pass
                  </span>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Passed players cannot play until the trick clears
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.playRules.passing.lockoutUntilTrickClear}
                  onChange={(e) =>
                    updateClimbRules((rules) => ({
                      ...rules,
                      passing: {
                        ...rules.passing,
                        lockoutUntilTrickClear: e.target.checked
                      }
                    }))
                  }
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    Clear Trick When All Others Pass
                  </span>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Resets active trick back to last player
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={draft.playRules.passing.clearTrickWhenAllOthersPass}
                  onChange={(e) =>
                    updateClimbRules((rules) => ({
                      ...rules,
                      passing: {
                        ...rules.passing,
                        clearTrickWhenAllOthersPass: e.target.checked
                      }
                    }))
                  }
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
                <div>
                  <span className="font-semibold text-[var(--text-primary)]">
                    Draw Cards on Pass
                  </span>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Optional penalty draw when passing (requires Draw Pile)
                  </p>
                </div>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={draft.playRules.passing.drawOnPassCount}
                  onChange={(e) =>
                    updateClimbRules((rules) => ({
                      ...rules,
                      passing: {
                        ...rules.passing,
                        drawOnPassCount: Math.max(
                          0,
                          Math.trunc(Number(e.target.value)) || 0
                        )
                      }
                    }))
                  }
                  className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
                />
              </div>
            </section>
          </div>
        </div>
      ) : draft.playRules.mode === "match_top" ? (
        /* Match Top Editor */
        <section className="space-y-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <div>
            <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
              Match Top Rules
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Configure which attributes must match the top card and how drawing works.
            </p>
          </div>

          <div>
            <span className="mb-2 block text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Match By Attributes (select at least 1)
            </span>
            <div className="flex flex-wrap gap-2">
              {(["color", "suit", "rank"] as const).map((attr) => {
                const active = draft.playRules.mode === "match_top" &&
                  draft.playRules.matchBy.includes(attr);
                return (
                  <button
                    key={attr}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      updateMatchTopRules((rules) => {
                        const has = rules.matchBy.includes(attr);
                        if (has && rules.matchBy.length <= 1) return rules;
                        return {
                          ...rules,
                          matchBy: has
                            ? rules.matchBy.filter((m) => m !== attr)
                            : [...rules.matchBy, attr]
                        };
                      })
                    }
                    className={`rounded-xl border px-4 py-2 text-xs font-semibold capitalize transition ${
                      active
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                    }`}
                  >
                    {attr}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Allow Multi Same-Rank Play
              </span>
              <input
                type="checkbox"
                checked={draft.playRules.allowMultiSameRank}
                onChange={(e) =>
                  updateMatchTopRules((r) => ({
                    ...r,
                    allowMultiSameRank: e.target.checked
                  }))
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Allow Playing Drawn Card
              </span>
              <input
                type="checkbox"
                checked={draft.playRules.allowPlayDrawnCard}
                onChange={(e) =>
                  updateMatchTopRules((r) => ({
                    ...r,
                    allowPlayDrawnCard: e.target.checked
                  }))
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Allow Pass After Drawing
              </span>
              <input
                type="checkbox"
                checked={draft.playRules.passAfterDraw}
                onChange={(e) =>
                  updateMatchTopRules((r) => ({
                    ...r,
                    passAfterDraw: e.target.checked
                  }))
                }
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Draw Count When Unable
              </span>
              <input
                type="number"
                min={1}
                max={10}
                value={draft.playRules.drawWhenUnableCount}
                onChange={(e) =>
                  updateMatchTopRules((r) => ({
                    ...r,
                    drawWhenUnableCount: Math.max(
                      1,
                      Math.trunc(Number(e.target.value)) || 1
                    )
                  }))
                }
                className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
              />
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs sm:col-span-2">
              <div>
                <span className="font-semibold text-[var(--text-primary)]">
                  Must Declare on Wild Play
                </span>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Prompts the player with a color or suit picker when playing a wild card
                </p>
              </div>
              <select
                aria-label="Must declare on wild"
                value={draft.playRules.mustDeclareOnWild}
                onChange={(e) =>
                  updateMatchTopRules((r) => ({
                    ...r,
                    mustDeclareOnWild: e.target.value as "color" | "suit" | "none"
                  }))
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="color">Color</option>
                <option value="suit">Suit</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>
        </section>
      ) : draft.playRules.mode === "blackjack_table" ? (
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            Blackjack Table Rules
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Starting Chips</span>
              <input
                type="number"
                min={10}
                value={draft.playRules.startingChips}
                onChange={(e) => {
                  const val = Math.max(10, Math.trunc(Number(e.target.value)) || 100);
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? { ...prev, playRules: { ...prev.playRules, startingChips: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Minimum Bet</span>
              <input
                type="number"
                min={1}
                value={draft.playRules.minBet}
                onChange={(e) => {
                  const val = Math.max(1, Math.trunc(Number(e.target.value)) || 10);
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? { ...prev, playRules: { ...prev.playRules, minBet: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Maximum Bet</span>
              <input
                type="number"
                min={1}
                value={draft.playRules.maxBet}
                onChange={(e) => {
                  const val = Math.max(1, Math.trunc(Number(e.target.value)) || 500);
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? { ...prev, playRules: { ...prev.playRules, maxBet: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Blackjack Payout</span>
              <select
                value={String(draft.playRules.blackjackPayoutRatio)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? { ...prev, playRules: { ...prev.playRules, blackjackPayoutRatio: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              >
                <option value="1.5">3:2 (1.5x)</option>
                <option value="1.2">6:5 (1.2x)</option>
                <option value="1">1:1 (1.0x)</option>
              </select>
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Split Matching Rule</span>
              <select
                value={draft.playRules.splitMatchingRule}
                onChange={(e) => {
                  const val = e.target.value as "same_value" | "same_rank";
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? { ...prev, playRules: { ...prev.playRules, splitMatchingRule: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="same_value">Same Value (10/J/Q/K)</option>
                <option value="same_rank">Exact Rank Only</option>
              </select>
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Max Hands Per Seat</span>
              <input
                type="number"
                min={1}
                max={4}
                value={draft.playRules.maxHandsPerSeat}
                onChange={(e) => {
                  const val = Math.min(4, Math.max(1, Math.trunc(Number(e.target.value)) || 2));
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? { ...prev, playRules: { ...prev.playRules, maxHandsPerSeat: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Shoe Reshuffle Threshold</span>
              <input
                type="number"
                step={0.05}
                min={0.05}
                max={0.75}
                value={draft.playRules.reshuffleThresholdRatio}
                onChange={(e) => {
                  const val = Math.min(0.75, Math.max(0.05, Number(e.target.value) || 0.25));
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? { ...prev, playRules: { ...prev.playRules, reshuffleThresholdRatio: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["dealerHitsSoft17", "Dealer Hits Soft 17"],
                ["dealerPeeksForBlackjack", "Dealer Peeks for Blackjack"],
                ["allowDoubleDown", "Allow Double Down"],
                ["allowDoubleAfterSplit", "Allow Double After Split"],
                ["allowSplit", "Allow Pair Split"]
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs"
              >
                <span className="font-semibold text-[var(--text-primary)]">{label}</span>
                <input
                  type="checkbox"
                  checked={draft.playRules.mode === "blackjack_table" ? draft.playRules[field] : false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onChange((prev) =>
                      prev.playRules.mode === "blackjack_table"
                        ? { ...prev, playRules: { ...prev.playRules, [field]: checked } }
                        : prev
                    );
                  }}
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
            ))}
          </div>

          <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                Allow Rebuys
              </span>
              <input
                type="checkbox"
                checked={draft.playRules.rebuy.enabled}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? {
                          ...prev,
                          playRules: {
                            ...prev.playRules,
                            rebuy: { ...prev.playRules.rebuy, enabled }
                          }
                        }
                      : prev
                  );
                }}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">
                Max Rebuys (-1 = Unlimited)
              </span>
              <input
                type="number"
                min={-1}
                max={20}
                value={draft.playRules.rebuy.maxRebuys}
                onChange={(e) => {
                  const raw = Math.trunc(Number(e.target.value));
                  const val = Number.isFinite(raw) ? Math.min(20, Math.max(-1, raw)) : 0;
                  onChange((prev) =>
                    prev.playRules.mode === "blackjack_table"
                      ? {
                          ...prev,
                          playRules: {
                            ...prev.playRules,
                            rebuy: { ...prev.playRules.rebuy, maxRebuys: val }
                          }
                        }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
        </section>
      ) : (
        <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            No-Limit Poker Rules
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Starting Chips</span>
              <input
                type="number"
                min={10}
                value={draft.playRules.startingChips}
                onChange={(e) => {
                  const val = Math.max(10, Math.trunc(Number(e.target.value)) || 100);
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, startingChips: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Small Blind</span>
              <input
                type="number"
                min={1}
                value={draft.playRules.smallBlind}
                onChange={(e) => {
                  const val = Math.max(1, Math.trunc(Number(e.target.value)) || 5);
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, smallBlind: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Big Blind</span>
              <input
                type="number"
                min={2}
                value={draft.playRules.bigBlind}
                onChange={(e) => {
                  const val = Math.max(2, Math.trunc(Number(e.target.value)) || 10);
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, bigBlind: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Ante</span>
              <input
                type="number"
                min={0}
                value={draft.playRules.ante}
                onChange={(e) => {
                  const val = Math.max(0, Math.trunc(Number(e.target.value)) || 0);
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, ante: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Hole Cards Per Player</span>
              <input
                type="number"
                min={1}
                max={4}
                value={draft.playRules.holeCardsCount}
                onChange={(e) => {
                  const val = Math.min(4, Math.max(1, Math.trunc(Number(e.target.value)) || 2));
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, holeCardsCount: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
            <span className="font-semibold text-[var(--text-primary)]">
              Heads-Up Dealer Posts Small Blind
            </span>
            <input
              type="checkbox"
              checked={draft.playRules.headsUpDealerPostsSmallBlind}
              onChange={(e) => {
                const checked = e.target.checked;
                onChange((prev) =>
                  prev.playRules.mode === "betting_showdown"
                    ? {
                        ...prev,
                        playRules: {
                          ...prev.playRules,
                          headsUpDealerPostsSmallBlind: checked
                        }
                      }
                    : prev
                );
              }}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
          </label>

          {/* Format, Buy-In, Rebuy & Blind Progression */}
          <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Game Format</span>
              <select
                value={draft.playRules.format}
                onChange={(e) => {
                  const format = e.target.value as "cash" | "tournament";
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, format } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="cash">Cash Game</option>
                <option value="tournament">Tournament (Escalating Blinds)</option>
              </select>
            </label>

            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Buy-In Policy</span>
              <select
                value={draft.playRules.buyIn.policy}
                onChange={(e) => {
                  const policy = e.target.value as
                    | "fixed"
                    | "range"
                    | "match_leader"
                    | "match_second_highest"
                    | "match_average";
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? {
                          ...prev,
                          playRules: {
                            ...prev.playRules,
                            buyIn: { ...prev.playRules.buyIn, policy }
                          }
                        }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
              >
                <option value="fixed">Fixed Stack</option>
                <option value="range">Custom Range (Min–Max)</option>
                <option value="match_leader">Match Leader</option>
                <option value="match_second_highest">Match 2nd Highest</option>
                <option value="match_average">Match Table Average</option>
              </select>
            </label>

            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Min Buy-In (Optional)</span>
              <input
                type="number"
                min={10}
                placeholder="Auto (40%)"
                value={draft.playRules.buyIn.minBuyIn ?? ""}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  onChange((prev) => {
                    if (prev.playRules.mode !== "betting_showdown") return prev;
                    if (!raw) {
                      const { minBuyIn: _drop, ...restBuyIn } = prev.playRules.buyIn;
                      return { ...prev, playRules: { ...prev.playRules, buyIn: restBuyIn } };
                    }
                    return {
                      ...prev,
                      playRules: {
                        ...prev.playRules,
                        buyIn: {
                          ...prev.playRules.buyIn,
                          minBuyIn: Math.max(10, Math.trunc(Number(raw)) || 10)
                        }
                      }
                    };
                  });
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>

            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Max Buy-In (Optional)</span>
              <input
                type="number"
                min={10}
                placeholder="Auto (200%)"
                value={draft.playRules.buyIn.maxBuyIn ?? ""}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  onChange((prev) => {
                    if (prev.playRules.mode !== "betting_showdown") return prev;
                    if (!raw) {
                      const { maxBuyIn: _drop, ...restBuyIn } = prev.playRules.buyIn;
                      return { ...prev, playRules: { ...prev.playRules, buyIn: restBuyIn } };
                    }
                    return {
                      ...prev,
                      playRules: {
                        ...prev.playRules,
                        buyIn: {
                          ...prev.playRules.buyIn,
                          maxBuyIn: Math.max(10, Math.trunc(Number(raw)) || 10)
                        }
                      }
                    };
                  });
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>

            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Hands / Blind Level</span>
              <input
                type="number"
                min={0}
                max={50}
                value={draft.playRules.handsPerBlindLevel}
                onChange={(e) => {
                  const val = Math.min(50, Math.max(0, Math.trunc(Number(e.target.value)) || 0));
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, handsPerBlindLevel: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>

            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Antes Start Level</span>
              <input
                type="number"
                min={0}
                max={20}
                value={draft.playRules.antesStartLevel}
                onChange={(e) => {
                  const val = Math.min(20, Math.max(0, Math.trunc(Number(e.target.value)) || 0));
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? { ...prev, playRules: { ...prev.playRules, antesStartLevel: val } }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">Allow Rebuys</span>
              <input
                type="checkbox"
                checked={draft.playRules.rebuy.enabled}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? {
                          ...prev,
                          playRules: {
                            ...prev.playRules,
                            rebuy: { ...prev.playRules.rebuy, enabled }
                          }
                        }
                      : prev
                  );
                }}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <label className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">Allow Top-Up</span>
              <input
                type="checkbox"
                checked={draft.playRules.rebuy.allowTopUp}
                onChange={(e) => {
                  const allowTopUp = e.target.checked;
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? {
                          ...prev,
                          playRules: {
                            ...prev.playRules,
                            rebuy: { ...prev.playRules.rebuy, allowTopUp }
                          }
                        }
                      : prev
                  );
                }}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>

            <label className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3 text-xs">
              <span className="mb-1 block text-[var(--text-muted)]">Max Rebuys (-1 = ∞)</span>
              <input
                type="number"
                min={-1}
                max={20}
                value={draft.playRules.rebuy.maxRebuys}
                onChange={(e) => {
                  const raw = Math.trunc(Number(e.target.value));
                  const val = Number.isFinite(raw) ? Math.min(20, Math.max(-1, raw)) : 0;
                  onChange((prev) =>
                    prev.playRules.mode === "betting_showdown"
                      ? {
                          ...prev,
                          playRules: {
                            ...prev.playRules,
                            rebuy: { ...prev.playRules.rebuy, maxRebuys: val }
                          }
                        }
                      : prev
                  );
                }}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
              />
            </label>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Customize street structure or blind schedule levels further in the JSON tab or House Rules designer.
          </p>
        </section>
      )}
    </div>
  );
}
