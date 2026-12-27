import {
  isHouseRuleVisible,
  type HouseRuleDefinition,
  type HouseRuleValue
} from "@talo/engine";
import { Minus, Plus, SlidersHorizontal } from "lucide-react";

interface HouseRulesPanelProps {
  definitions: readonly HouseRuleDefinition[];
  appliedValues: Readonly<Record<string, HouseRuleValue>>;
  isHost: boolean;
  onUpdateRule: (ruleId: string, nextValue: HouseRuleValue) => void;
}

export function HouseRulesPanel({
  definitions,
  appliedValues,
  isHost,
  onUpdateRule
}: HouseRulesPanelProps) {
  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--accent-primary)]" />
          <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
            House Rules
          </h2>
        </div>
        {!isHost && (
          <span className="text-[11px] text-[var(--text-muted)]">
            Host configures rules
          </span>
        )}
      </div>

      {definitions.length === 0 ? (
        <p className="mt-4 text-sm text-[var(--text-muted)]">
          No configurable house rules for this preset.
        </p>
      ) : (
        <div className="mt-4 space-y-4">
          {definitions
            .filter((rule) => isHouseRuleVisible(rule, appliedValues))
            .map((rule) => {
            const currentValue = appliedValues[rule.id] ?? rule.defaultValue;
            const isModified = currentValue !== rule.defaultValue;

            return (
              <div
                key={rule.id}
                className="flex flex-col gap-2.5 rounded-xl border border-[var(--border-subtle)]/80 bg-[var(--bg-elevated)]/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-[var(--text-primary)]">
                      {rule.label}
                    </span>
                    {isModified && (
                      <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                        Modified
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    {rule.description}
                  </p>
                </div>

                <div className="shrink-0">
                  {rule.controlType === "boolean" && (
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(currentValue)}
                      aria-label={rule.label}
                      disabled={!isHost}
                      onClick={() => onUpdateRule(rule.id, !currentValue)}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full border transition ${
                        currentValue
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                      } disabled:cursor-not-allowed disabled:opacity-60`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-[var(--accent-contrast)] transition ${
                          currentValue
                            ? "translate-x-6"
                            : "translate-x-1 bg-[var(--text-muted)]"
                        }`}
                      />
                    </button>
                  )}

                  {rule.controlType === "select" &&
                    rule.options &&
                    rule.options.length <= 3 && (
                      <div
                        className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1"
                        role="group"
                        aria-label={rule.label}
                      >
                        {rule.options.map((opt) => {
                          const active = currentValue === opt.value;
                          return (
                            <button
                              key={String(opt.value)}
                              type="button"
                              disabled={!isHost}
                              aria-pressed={active}
                              onClick={() => onUpdateRule(rule.id, opt.value)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                                active
                                  ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              } disabled:cursor-not-allowed disabled:opacity-60`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}

                  {rule.controlType === "select" &&
                    rule.options &&
                    rule.options.length > 3 && (
                      <select
                        aria-label={rule.label}
                        disabled={!isHost}
                        value={String(currentValue)}
                        onChange={(e) => {
                          const matched = rule.options?.find(
                            (o) => String(o.value) === e.target.value
                          );
                          if (matched) {
                            onUpdateRule(rule.id, matched.value);
                          }
                        }}
                        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {rule.options.map((opt) => (
                          <option
                            key={String(opt.value)}
                            value={String(opt.value)}
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    )}

                  {rule.controlType === "number" && (
                    <div className="flex flex-wrap items-center gap-2">
                      {rule.options && rule.options.length > 0 && (
                        <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
                          {rule.options.map((opt) => {
                            const numVal = Number(opt.value);
                            const active = Number(currentValue) === numVal;
                            return (
                              <button
                                key={String(opt.value)}
                                type="button"
                                disabled={!isHost}
                                aria-pressed={active}
                                onClick={() => onUpdateRule(rule.id, numVal)}
                                className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                                  active
                                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                } disabled:cursor-not-allowed disabled:opacity-60`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                      <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
                        <button
                          type="button"
                          aria-label={`Decrease ${rule.label}`}
                          disabled={
                            !isHost ||
                            (rule.min !== undefined &&
                              Number(currentValue) <= rule.min)
                          }
                          onClick={() =>
                            onUpdateRule(
                              rule.id,
                              Math.max(
                                rule.min ?? -Infinity,
                                Number(currentValue) - (rule.step ?? 1)
                              )
                            )
                          }
                          className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-40"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          aria-label={rule.label}
                          disabled={!isHost}
                          min={rule.min}
                          max={rule.max}
                          step={rule.step ?? 1}
                          value={String(currentValue)}
                          onChange={(e) => {
                            const parsed = Number(e.target.value);
                            if (!Number.isFinite(parsed)) return;
                            const clamped = Math.max(
                              rule.min ?? -Infinity,
                              Math.min(rule.max ?? Infinity, Math.trunc(parsed))
                            );
                            onUpdateRule(rule.id, clamped);
                          }}
                          className="w-20 rounded bg-transparent px-1 py-0.5 text-center font-mono text-xs font-semibold text-[var(--text-primary)] focus:bg-[var(--bg-elevated)] focus:outline-none disabled:opacity-60"
                        />
                        <button
                          type="button"
                          aria-label={`Increase ${rule.label}`}
                          disabled={
                            !isHost ||
                            (rule.max !== undefined &&
                              Number(currentValue) >= rule.max)
                          }
                          onClick={() =>
                            onUpdateRule(
                              rule.id,
                              Math.min(
                                rule.max ?? Infinity,
                                Number(currentValue) + (rule.step ?? 1)
                              )
                            )
                          }
                          className="rounded p-1 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
