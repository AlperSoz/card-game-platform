import {
  applyHouseRules,
  CardEffectTypeSchema,
  ComboKindSchema,
  type CardEffectType,
  type ComboKind,
  type GameDefinition,
  type HouseRuleDefinition,
  type HouseRulePatch,
  type HouseRuleValue
} from "@talo/engine";
import { AlertCircle, CheckCircle2, ChevronDown, ChevronRight, Plus, Trash2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import {
  createDefaultHouseRule,
  HOUSE_RULE_SET_PATH_SUGGESTIONS
} from "../../lib/builder-utils.js";
import { HouseRulesPanel } from "../lobby/HouseRulesPanel.js";

interface HouseRulesDesignerTabProps {
  draft: GameDefinition;
  onChange: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

function coerceRuleValue(raw: string): HouseRuleValue {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return raw;
}

export function HouseRulesDesignerTab({
  draft,
  onChange
}: HouseRulesDesignerTabProps) {
  const [previewOverrides, setPreviewOverrides] = useState<
    Record<string, HouseRuleValue>
  >({});
  const keyCounterRef = useRef(0);
  const ruleKeysRef = useRef<string[]>([]);

  // Maintain stable React keys aligned by rule array slot so editing rule.id never unmounts inputs or drops focus.
  while (ruleKeysRef.current.length < draft.houseRules.length) {
    keyCounterRef.current += 1;
    ruleKeysRef.current.push(`hr-slot-${keyCounterRef.current}`);
  }
  if (ruleKeysRef.current.length > draft.houseRules.length) {
    ruleKeysRef.current = ruleKeysRef.current.slice(0, draft.houseRules.length);
  }

  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(() =>
    ruleKeysRef.current[0] ? new Set([ruleKeysRef.current[0]]) : new Set()
  );

  const toggleRuleExpanded = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const expandAll = () => {
    setExpandedKeys(new Set(ruleKeysRef.current));
  };

  const collapseAll = () => {
    setExpandedKeys(new Set());
  };

  const uniqueCardTags = useMemo(() => {
    const tags = new Set<string>();
    for (const card of draft.deck.cards) {
      for (const t of card.tags) {
        tags.add(t);
      }
    }
    return Array.from(tags);
  }, [draft.deck.cards]);

  const pathSuggestions = useMemo(
    () =>
      HOUSE_RULE_SET_PATH_SUGGESTIONS.filter(
        (s) => !s.mode || s.mode === draft.playRules.mode
      ),
    [draft.playRules.mode]
  );

  const previewResult = useMemo(() => {
    const validIds = new Set(draft.houseRules.map((r) => r.id));
    const filteredOverrides: Record<string, HouseRuleValue> = {};
    for (const [k, v] of Object.entries(previewOverrides)) {
      if (validIds.has(k)) {
        filteredOverrides[k] = v;
      }
    }
    try {
      const applied = applyHouseRules(draft, filteredOverrides);
      return {
        ok: true as const,
        applied: applied.applied,
        definition: applied.definition
      };
    } catch (error) {
      return {
        ok: false as const,
        applied: filteredOverrides,
        error:
          error instanceof Error
            ? error.message
            : "House rule patch failed to apply."
      };
    }
  }, [draft, previewOverrides]);

  const addRule = () => {
    const existingIds = new Set(draft.houseRules.map((r) => r.id));
    const created = createDefaultHouseRule(existingIds, draft.playRules.mode);
    keyCounterRef.current += 1;
    const newKey = `hr-slot-${keyCounterRef.current}`;
    ruleKeysRef.current.push(newKey);
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      next.add(newKey);
      return next;
    });
    onChange((prev) => ({
      ...prev,
      houseRules: [...prev.houseRules, created]
    }));
  };

  const updateRule = (
    index: number,
    updater: (rule: HouseRuleDefinition) => HouseRuleDefinition
  ) => {
    onChange((prev) => ({
      ...prev,
      houseRules: prev.houseRules.map((r, idx) =>
        idx === index ? updater(r) : r
      )
    }));
  };

  const removeRule = (index: number) => {
    const removedKey = ruleKeysRef.current[index];
    ruleKeysRef.current.splice(index, 1);
    if (removedKey) {
      setExpandedKeys((prev) => {
        const next = new Set(prev);
        next.delete(removedKey);
        return next;
      });
    }
    onChange((prev) => ({
      ...prev,
      houseRules: prev.houseRules.filter((_, idx) => idx !== index)
    }));
  };

  const changeControlType = (
    index: number,
    controlType: "boolean" | "number" | "select"
  ) => {
    updateRule(index, (rule) => {
      const base: HouseRuleDefinition = {
        id: rule.id,
        label: rule.label,
        description: rule.description,
        controlType,
        defaultValue:
          controlType === "boolean"
            ? false
            : controlType === "number"
              ? 3
              : 1,
        patches: rule.patches
      };
      if (controlType === "select") {
        base.options = [
          { label: "Option A", value: 1 },
          { label: "Option B", value: 3 }
        ];
      } else if (controlType === "number") {
        base.min = 1;
        base.max = 10;
      }
      if (rule.applyWhen !== undefined) {
        base.applyWhen = controlType === "boolean" ? true : base.defaultValue;
      }
      return base;
    });
  };

  const addPatch = (ruleIndex: number) => {
    updateRule(ruleIndex, (rule) => ({
      ...rule,
      patches: [
        ...rule.patches,
        {
          op: "set",
          path: pathSuggestions[0]?.path ?? "roundRules.totalRounds",
          value: "$value"
        }
      ]
    }));
  };

  const updatePatch = (
    ruleIndex: number,
    patchIndex: number,
    nextPatch: HouseRulePatch
  ) => {
    updateRule(ruleIndex, (rule) => ({
      ...rule,
      patches: rule.patches.map((p, idx) =>
        idx === patchIndex ? nextPatch : p
      )
    }));
  };

  const removePatch = (ruleIndex: number, patchIndex: number) => {
    updateRule(ruleIndex, (rule) => ({
      ...rule,
      patches: rule.patches.filter((_, idx) => idx !== patchIndex)
    }));
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Rule Definitions Editor */}
      <div className="space-y-4 lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
          <div>
            <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
              Lobby House Rules Designer
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Build dynamic toggles, selectors, or steppers that patch the game definition per room.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {draft.houseRules.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={expandAll}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Expand All
                </button>
                <button
                  type="button"
                  onClick={collapseAll}
                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Collapse All
                </button>
              </>
            )}
            <button
              type="button"
              onClick={addRule}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add House Rule</span>
            </button>
          </div>
        </div>

        {draft.houseRules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-10 text-center text-xs text-[var(--text-muted)]">
            No house rules yet. Click <strong>Add House Rule</strong> to expose lobby options to room hosts.
          </div>
        ) : (
          <div className="space-y-3">
            {draft.houseRules.map((rule, ruleIdx) => {
              const slotKey = ruleKeysRef.current[ruleIdx] ?? `hr-${ruleIdx}`;
              const isExpanded = expandedKeys.has(slotKey);
              return (
              <section
                key={slotKey}
                className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5"
              >
                <div className={`flex items-center justify-between gap-3 ${isExpanded ? "border-b border-[var(--border-subtle)] pb-3" : ""}`}>
                  <button
                    type="button"
                    aria-expanded={isExpanded}
                    onClick={() => toggleRuleExpanded(slotKey)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    {isExpanded ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="truncate font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)] sm:text-base">
                          {rule.label}
                        </h3>
                        <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          {rule.controlType}
                        </span>
                        <span className="rounded-full border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--accent-primary)]">
                          {rule.patches.length} patch{rule.patches.length === 1 ? "" : "es"}
                        </span>
                      </div>
                      <span className="block truncate font-mono text-[11px] text-[var(--text-muted)]">
                        {rule.id}
                      </span>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRule(ruleIdx)}
                    className="shrink-0 rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--status-danger)]/15 hover:text-[var(--status-danger)]"
                    aria-label={`Delete house rule ${rule.label}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                {isExpanded && (
                <div className="mt-4 space-y-4">

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      Rule ID
                    </label>
                    <input
                      type="text"
                      value={rule.id}
                      onChange={(e) =>
                        updateRule(ruleIdx, (r) => ({ ...r, id: e.target.value }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      Control Type
                    </label>
                    <select
                      aria-label={`Control type for ${rule.label}`}
                      value={rule.controlType}
                      onChange={(e) =>
                        changeControlType(
                          ruleIdx,
                          e.target.value as "boolean" | "number" | "select"
                        )
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    >
                      <option value="boolean">Boolean Switch</option>
                      <option value="select">Select Options</option>
                      <option value="number">Number Stepper</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      Label
                    </label>
                    <input
                      type="text"
                      value={rule.label}
                      onChange={(e) =>
                        updateRule(ruleIdx, (r) => ({
                          ...r,
                          label: e.target.value
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      Description
                    </label>
                    <input
                      type="text"
                      value={rule.description}
                      onChange={(e) =>
                        updateRule(ruleIdx, (r) => ({
                          ...r,
                          description: e.target.value
                        }))
                      }
                      className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                    />
                  </div>
                </div>

                {/* Control-Specific Config */}
                <div className="grid gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[var(--text-muted)]">
                      Default Value
                    </label>
                    {rule.controlType === "boolean" ? (
                      <select
                        value={String(Boolean(rule.defaultValue))}
                        onChange={(e) =>
                          updateRule(ruleIdx, (r) => ({
                            ...r,
                            defaultValue: e.target.value === "true"
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        <option value="true">True (On)</option>
                        <option value="false">False (Off)</option>
                      </select>
                    ) : rule.controlType === "number" ? (
                      <input
                        type="number"
                        value={Number(rule.defaultValue)}
                        onChange={(e) =>
                          updateRule(ruleIdx, (r) => ({
                            ...r,
                            defaultValue: Number(e.target.value) || 0
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                      />
                    ) : (
                      <select
                        value={String(rule.defaultValue)}
                        onChange={(e) => {
                          const matched = rule.options?.find(
                            (o) => String(o.value) === e.target.value
                          );
                          if (matched) {
                            updateRule(ruleIdx, (r) => ({
                              ...r,
                              defaultValue: matched.value
                            }));
                          }
                        }}
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                      >
                        {(rule.options ?? []).map((opt, oIdx) => (
                          <option key={oIdx} value={String(opt.value)}>
                            {opt.label} ({String(opt.value)})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Optional applyWhen */}
                  <div>
                    <label className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        checked={rule.applyWhen !== undefined}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          updateRule(ruleIdx, (r) => {
                            if (!enabled) {
                              const { applyWhen: _removed, ...rest } = r;
                              return rest;
                            }
                            return { ...r, applyWhen: r.defaultValue };
                          });
                        }}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Only apply patches when value equals</span>
                    </label>
                    {rule.applyWhen !== undefined && (
                      <input
                        type="text"
                        value={String(rule.applyWhen)}
                        onChange={(e) =>
                          updateRule(ruleIdx, (r) => ({
                            ...r,
                            applyWhen: coerceRuleValue(e.target.value)
                          }))
                        }
                        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                      />
                    )}
                  </div>

                  {/* Optional visibleWhen */}
                  <div className="sm:col-span-2">
                    <label className="mb-1 flex items-center gap-2 text-[11px] font-semibold text-[var(--text-muted)]">
                      <input
                        type="checkbox"
                        checked={rule.visibleWhen !== undefined}
                        onChange={(e) => {
                          const enabled = e.target.checked;
                          const fallbackRule = draft.houseRules.find(
                            (_, i) => i !== ruleIdx
                          );
                          updateRule(ruleIdx, (r) => {
                            if (!enabled) {
                              const { visibleWhen: _removed, ...rest } = r;
                              return rest;
                            }
                            return {
                              ...r,
                              visibleWhen: {
                                ruleId: fallbackRule?.id ?? "",
                                equals: fallbackRule?.defaultValue ?? true
                              }
                            };
                          });
                        }}
                        className="accent-[var(--accent-primary)]"
                      />
                      <span>Only show in lobby when another rule matches</span>
                    </label>
                    {rule.visibleWhen !== undefined && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={rule.visibleWhen.ruleId}
                          onChange={(e) =>
                            updateRule(ruleIdx, (r) =>
                              r.visibleWhen
                                ? {
                                    ...r,
                                    visibleWhen: {
                                      ...r.visibleWhen,
                                      ruleId: e.target.value
                                    }
                                  }
                                : r
                            )
                          }
                          placeholder="Target rule ID"
                          aria-label={`Visible when rule ID for ${rule.label}`}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                        />
                        <input
                          type="text"
                          value={
                            Array.isArray(rule.visibleWhen.equals)
                              ? rule.visibleWhen.equals.map(String).join(", ")
                              : String(rule.visibleWhen.equals)
                          }
                          onChange={(e) => {
                            const raw = e.target.value;
                            const equalsVal = raw.includes(",")
                              ? raw
                                  .split(",")
                                  .map((part) => coerceRuleValue(part.trim()))
                              : coerceRuleValue(raw);
                            updateRule(ruleIdx, (r) =>
                              r.visibleWhen
                                ? {
                                    ...r,
                                    visibleWhen: {
                                      ...r.visibleWhen,
                                      equals: equalsVal
                                    }
                                  }
                                : r
                            );
                          }}
                          placeholder="Equals value (comma-separated for multiple)"
                          aria-label={`Visible when equals for ${rule.label}`}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                        />
                      </div>
                    )}
                  </div>

                  {rule.controlType === "number" && (
                    <>
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                          Min Value
                        </label>
                        <input
                          type="number"
                          value={rule.min ?? 1}
                          onChange={(e) =>
                            updateRule(ruleIdx, (r) => ({
                              ...r,
                              min: Number(e.target.value)
                            }))
                          }
                          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                          Max Value
                        </label>
                        <input
                          type="number"
                          value={rule.max ?? 10}
                          onChange={(e) =>
                            updateRule(ruleIdx, (r) => ({
                              ...r,
                              max: Number(e.target.value)
                            }))
                          }
                          className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                        />
                      </div>
                    </>
                  )}

                  {rule.controlType === "select" && (
                    <div className="space-y-2 sm:col-span-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                          Select Options
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateRule(ruleIdx, (r) => ({
                              ...r,
                              options: [
                                ...(r.options ?? []),
                                {
                                  label: `Option ${(r.options?.length ?? 0) + 1}`,
                                  value: (r.options?.length ?? 0) + 1
                                }
                              ]
                            }))
                          }
                          className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] text-[var(--text-primary)]"
                        >
                          + Option
                        </button>
                      </div>
                      {(rule.options ?? []).map((opt, optIdx) => (
                        <div key={optIdx} className="flex items-center gap-2">
                          <input
                            type="text"
                            value={opt.label}
                            placeholder="Label"
                            onChange={(e) =>
                              updateRule(ruleIdx, (r) => ({
                                ...r,
                                options: (r.options ?? []).map((o, i) =>
                                  i === optIdx ? { ...o, label: e.target.value } : o
                                )
                              }))
                            }
                            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                          />
                          <input
                            type="text"
                            value={String(opt.value)}
                            placeholder="Value"
                            onChange={(e) => {
                              const nextVal = coerceRuleValue(e.target.value);
                              updateRule(ruleIdx, (r) => ({
                                ...r,
                                options: (r.options ?? []).map((o, i) =>
                                  i === optIdx ? { ...o, value: nextVal } : o
                                )
                              }));
                            }}
                            className="w-24 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
                          />
                          <button
                            type="button"
                            disabled={(rule.options?.length ?? 0) <= 1}
                            onClick={() =>
                              updateRule(ruleIdx, (r) => ({
                                ...r,
                                options: (r.options ?? []).filter(
                                  (_, i) => i !== optIdx
                                )
                              }))
                            }
                            className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)] disabled:opacity-30"
                            aria-label={`Remove option ${opt.label}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Patches Editor */}
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      Rule Changes ({rule.patches.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => addPatch(ruleIdx)}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60"
                    >
                      + Add Patch
                    </button>
                  </div>

                  {rule.patches.map((patch, pIdx) => (
                    <div
                      key={pIdx}
                      className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <select
                          aria-label={`Patch ${pIdx + 1} operation`}
                          value={patch.op}
                          onChange={(e) => {
                            const op = e.target.value as HouseRulePatch["op"];
                            if (op === "set") {
                              updatePatch(ruleIdx, pIdx, {
                                op: "set",
                                path:
                                  pathSuggestions[0]?.path ??
                                  "roundRules.totalRounds",
                                value: "$value"
                              });
                            } else if (op === "set_combo_tier") {
                              updatePatch(ruleIdx, pIdx, {
                                op: "set_combo_tier",
                                comboKind: "four_of_a_kind",
                                overrideTier: 0
                              });
                            } else if (op === "set_combo_min_length") {
                              updatePatch(ruleIdx, pIdx, {
                                op: "set_combo_min_length",
                                comboKind: "straight",
                                minLength: "$value"
                              });
                            } else if (op === "exclude_cards_by_tag") {
                              updatePatch(ruleIdx, pIdx, {
                                op: "exclude_cards_by_tag",
                                tag: uniqueCardTags[0] ?? "joker"
                              });
                            } else {
                              updatePatch(ruleIdx, pIdx, {
                                op: "strip_effects_by_tag",
                                tag: uniqueCardTags[0] ?? "action"
                              });
                            }
                          }}
                          className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary)]"
                        >
                          <option value="set">Set game property</option>
                          <option value="set_combo_tier">Change bomb tier</option>
                          <option value="set_combo_min_length">
                            Change min combo length
                          </option>
                          <option value="exclude_cards_by_tag">
                            Exclude cards by tag
                          </option>
                          <option value="strip_effects_by_tag">
                            Strip effects by tag
                          </option>
                        </select>

                        <button
                          type="button"
                          onClick={() => removePatch(ruleIdx, pIdx)}
                          className="rounded p-1 text-[var(--text-muted)] hover:text-[var(--status-danger)]"
                          aria-label={`Remove patch ${pIdx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      {patch.op === "set" && (
                        <div className="space-y-2">
                          <div className="grid gap-2 sm:grid-cols-2">
                            <select
                              aria-label="Suggested target path"
                              value={
                                pathSuggestions.some((s) => s.path === patch.path)
                                  ? patch.path
                                  : "__custom__"
                              }
                              onChange={(e) => {
                                if (e.target.value !== "__custom__") {
                                  updatePatch(ruleIdx, pIdx, {
                                    ...patch,
                                    path: e.target.value
                                  });
                                }
                              }}
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                            >
                              {pathSuggestions.map((s) => (
                                <option key={s.path} value={s.path}>
                                  {s.label} ({s.path})
                                </option>
                              ))}
                              <option value="__custom__">Custom dot-path...</option>
                            </select>

                            <input
                              type="text"
                              value={patch.path}
                              onChange={(e) =>
                                updatePatch(ruleIdx, pIdx, {
                                  ...patch,
                                  path: e.target.value
                                })
                              }
                              placeholder="e.g. roundRules.totalRounds"
                              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                              <input
                                type="checkbox"
                                checked={patch.value === "$value"}
                                onChange={(e) =>
                                  updatePatch(ruleIdx, pIdx, {
                                    ...patch,
                                    value: e.target.checked
                                      ? "$value"
                                      : rule.defaultValue
                                  })
                                }
                                className="accent-[var(--accent-primary)]"
                              />
                              <span>Use selected lobby value</span>
                            </label>

                            {patch.value !== "$value" && (
                              <input
                                type="text"
                                value={String(patch.value ?? "")}
                                onChange={(e) =>
                                  updatePatch(ruleIdx, pIdx, {
                                    ...patch,
                                    value: coerceRuleValue(e.target.value)
                                  })
                                }
                                placeholder="Literal value"
                                className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-mono text-xs text-[var(--text-primary)]"
                              />
                            )}
                          </div>
                        </div>
                      )}

                      {patch.op === "set_combo_tier" && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <select
                            value={patch.comboKind}
                            onChange={(e) =>
                              updatePatch(ruleIdx, pIdx, {
                                ...patch,
                                comboKind: e.target.value as ComboKind
                              })
                            }
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          >
                            {ComboKindSchema.options.map((kind) => (
                              <option key={kind} value={kind}>
                                {kind}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={0}
                            max={5}
                            value={patch.overrideTier}
                            onChange={(e) =>
                              updatePatch(ruleIdx, pIdx, {
                                ...patch,
                                overrideTier: Math.max(
                                  0,
                                  Math.trunc(Number(e.target.value)) || 0
                                )
                              })
                            }
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </div>
                      )}

                      {patch.op === "set_combo_min_length" && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <select
                            value={patch.comboKind}
                            onChange={(e) =>
                              updatePatch(ruleIdx, pIdx, {
                                ...patch,
                                comboKind: e.target.value as ComboKind
                              })
                            }
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          >
                            {ComboKindSchema.options.map((kind) => (
                              <option key={kind} value={kind}>
                                {kind}
                              </option>
                            ))}
                          </select>
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                              <input
                                type="checkbox"
                                checked={patch.minLength === "$value"}
                                onChange={(e) =>
                                  updatePatch(ruleIdx, pIdx, {
                                    ...patch,
                                    minLength: e.target.checked ? "$value" : 3
                                  })
                                }
                                className="accent-[var(--accent-primary)]"
                              />
                              <span>$value</span>
                            </label>
                            {patch.minLength !== "$value" && (
                              <input
                                type="number"
                                min={2}
                                max={13}
                                value={patch.minLength}
                                onChange={(e) =>
                                  updatePatch(ruleIdx, pIdx, {
                                    ...patch,
                                    minLength: Math.max(
                                      2,
                                      Math.trunc(Number(e.target.value)) || 2
                                    )
                                  })
                                }
                                className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-xs text-[var(--text-primary)]"
                              />
                            )}
                          </div>
                        </div>
                      )}

                      {patch.op === "exclude_cards_by_tag" && (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={patch.tag}
                            onChange={(e) =>
                              updatePatch(ruleIdx, pIdx, {
                                ...patch,
                                tag: e.target.value
                              })
                            }
                            placeholder="Tag to exclude (e.g. joker)"
                            className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                          />
                        </div>
                      )}

                      {patch.op === "strip_effects_by_tag" && (
                        <div className="grid gap-2 sm:grid-cols-2">
                          <input
                            type="text"
                            value={patch.tag}
                            onChange={(e) =>
                              updatePatch(ruleIdx, pIdx, {
                                ...patch,
                                tag: e.target.value
                              })
                            }
                            placeholder="Card tag (e.g. two)"
                            aria-label={`Strip effects tag for patch ${pIdx + 1}`}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)]"
                          />
                          <select
                            aria-label={`Effect type to strip for patch ${pIdx + 1}`}
                            value={patch.effectType ?? "__all__"}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "__all__") {
                                const { effectType: _drop, ...rest } = patch;
                                updatePatch(ruleIdx, pIdx, rest);
                              } else {
                                updatePatch(ruleIdx, pIdx, {
                                  ...patch,
                                  effectType: val as CardEffectType
                                });
                              }
                            }}
                            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                          >
                            <option value="__all__">All effects on card</option>
                            {CardEffectTypeSchema.options.map((eff) => (
                              <option key={eff} value={eff}>
                                Only {eff}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Optional patch-level whenValue */}
                      <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)]/50 pt-2">
                        <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                          <input
                            type="checkbox"
                            checked={patch.whenValue !== undefined}
                            onChange={(e) => {
                              if (!e.target.checked) {
                                const { whenValue: _drop, ...rest } = patch;
                                updatePatch(ruleIdx, pIdx, rest);
                              } else {
                                updatePatch(ruleIdx, pIdx, {
                                  ...patch,
                                  whenValue: rule.defaultValue
                                });
                              }
                            }}
                            className="accent-[var(--accent-primary)]"
                          />
                          <span>Only when rule value equals</span>
                        </label>
                        {patch.whenValue !== undefined && (
                          <input
                            type="text"
                            value={String(patch.whenValue)}
                            onChange={(e) =>
                              updatePatch(ruleIdx, pIdx, {
                                ...patch,
                                whenValue: coerceRuleValue(e.target.value)
                              })
                            }
                            aria-label={`When value for patch ${pIdx + 1}`}
                            className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 font-mono text-[11px] text-[var(--text-primary)]"
                          />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
                </div>
                )}
              </section>
              );
            })}
          </div>
        )}
      </div>

      {/* Interactive Lobby Preview */}
      <div className="space-y-4 lg:col-span-5">
        <div className="sticky top-20 space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              Live Room Lobby Preview
            </span>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Test your house rules below — changes are previewed and validated in real time.
            </p>

            <div className="mt-3">
              {previewResult.ok ? (
                <div className="flex items-center gap-2 rounded-xl border border-[var(--status-success)]/40 bg-[var(--status-success)]/10 px-3 py-2 text-xs text-[var(--status-success)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    Patches valid · {previewResult.definition.roundRules.totalRounds}{" "}
                    round(s),{" "}
                    {previewResult.definition.deck.cards.reduce(
                      (s, c) => s + c.count,
                      0
                    ) * previewResult.definition.deck.decksCount}{" "}
                    cards
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-xs text-[var(--status-danger)]">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{previewResult.error}</span>
                </div>
              )}
            </div>
          </div>

          <HouseRulesPanel
            definitions={draft.houseRules}
            appliedValues={previewResult.applied}
            isHost={true}
            onUpdateRule={(ruleId, nextVal) =>
              setPreviewOverrides((prev) => ({ ...prev, [ruleId]: nextVal }))
            }
          />
        </div>
      </div>
    </div>
  );
}
