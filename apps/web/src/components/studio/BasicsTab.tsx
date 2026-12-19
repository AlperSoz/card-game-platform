import type { GameDefinition } from "@talo/engine";
import { ChevronDown, ChevronRight, Lock } from "lucide-react";
import { useState } from "react";
import {
  ensureUniquePresetId,
  slugifyPresetId
} from "../../lib/builder-utils.js";

interface BasicsTabProps {
  draft: GameDefinition;
  mode: "create" | "edit";
  existingIds: ReadonlySet<string>;
  customIdTouched: boolean;
  onCustomIdTouched: () => void;
  onChange: (updater: (prev: GameDefinition) => GameDefinition) => void;
}

export function BasicsTab({
  draft,
  mode,
  existingIds,
  customIdTouched,
  onCustomIdTouched,
  onChange
}: BasicsTabProps) {
  const [showAdvancedId, setShowAdvancedId] = useState(false);

  const handleNameChange = (nextName: string) => {
    onChange((prev) => {
      const nextMeta = {
        ...prev.meta,
        name: nextName
      };
      if (mode === "create" && !customIdTouched) {
        nextMeta.id = ensureUniquePresetId(
          slugifyPresetId(nextName),
          existingIds
        );
      }
      return {
        ...prev,
        meta: nextMeta
      };
    });
  };

  const minAllowed = draft.playRules.mode === "blackjack_table" ? 1 : 2;
  const handleMinPlayersChange = (val: number) => {
    const clamped = Math.max(minAllowed, Math.min(6, Math.trunc(val) || minAllowed));
    onChange((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        minPlayers: clamped,
        maxPlayers: Math.max(clamped, prev.meta.maxPlayers)
      }
    }));
  };

  const handleMaxPlayersChange = (val: number) => {
    const clamped = Math.max(minAllowed, Math.min(6, Math.trunc(val) || minAllowed));
    onChange((prev) => ({
      ...prev,
      meta: {
        ...prev.meta,
        maxPlayers: Math.max(prev.meta.minPlayers, clamped)
      }
    }));
  };

  return (
    <div className="space-y-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
      <div>
        <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
          Game Identity & Player Count
        </h2>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Define the public title, description, semantic version, and supported table sizes.
        </p>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="builder-game-name"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
          >
            Game Name
          </label>
          <input
            id="builder-game-name"
            type="text"
            maxLength={64}
            value={draft.meta.name}
            onChange={(e) => handleNameChange(e.target.value)}
            placeholder="e.g. Turbo Murlan"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="builder-game-description"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
          >
            Description
          </label>
          <textarea
            id="builder-game-description"
            rows={3}
            maxLength={280}
            value={draft.meta.description}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                meta: { ...prev.meta, description: e.target.value }
              }))
            }
            placeholder="Describe the core goal, combos, or special cards."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="builder-game-version"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
          >
            Version
          </label>
          <input
            id="builder-game-version"
            type="text"
            maxLength={20}
            value={draft.meta.version}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                meta: { ...prev.meta, version: e.target.value }
              }))
            }
            placeholder="1.0.0"
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="builder-min-players"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
            >
              Min Players
            </label>
            <input
              id="builder-min-players"
              type="number"
              min={minAllowed}
              max={6}
              value={draft.meta.minPlayers}
              onChange={(e) => handleMinPlayersChange(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="builder-max-players"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
            >
              Max Players
            </label>
            <input
              id="builder-max-players"
              type="number"
              min={draft.meta.minPlayers}
              max={6}
              value={draft.meta.maxPlayers}
              onChange={(e) => handleMaxPlayersChange(Number(e.target.value))}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 font-mono text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label
            htmlFor="builder-game-category"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
          >
            Section
          </label>
          <select
            id="builder-game-category"
            value={draft.meta.category ?? "classic"}
            onChange={(e) =>
              onChange((prev) => ({
                ...prev,
                meta: {
                  ...prev.meta,
                  category: e.target.value as "classic" | "casino"
                }
              }))
            }
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="classic">Classic Tables</option>
            <option value="casino">Casino Floor</option>
          </select>
        </div>
      </div>

      {/* Auto-Slugged Preset ID */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Preset ID
            </span>
            <p className="mt-1 font-mono text-sm font-semibold text-[var(--accent-primary)]">
              {draft.meta.id}
            </p>
          </div>

          {mode === "edit" ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-[11px] text-[var(--text-muted)]">
              <Lock className="h-3 w-3" />
              <span>Locked after creation</span>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setShowAdvancedId((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              {showAdvancedId ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
              <span>Advanced: Customize Preset ID</span>
            </button>
          )}
        </div>

        {mode === "create" && showAdvancedId && (
          <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
            <label
              htmlFor="builder-preset-id"
              className="mb-1.5 block text-xs text-[var(--text-muted)]"
            >
              Unique identifier (lowercase letters, numbers, underscores)
            </label>
            <input
              id="builder-preset-id"
              type="text"
              maxLength={48}
              value={draft.meta.id}
              onChange={(e) => {
                onCustomIdTouched();
                const sanitized = e.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9_-]/g, "_");
                onChange((prev) => ({
                  ...prev,
                  meta: { ...prev.meta, id: sanitized }
                }));
              }}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-mono text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        )}
      </div>
    </div>
  );
}
