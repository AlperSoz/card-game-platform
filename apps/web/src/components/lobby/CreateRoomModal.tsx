import { Bot, Clock, Globe, Lock, Minus, Plus, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  TURN_TIMER_OPTIONS,
  type BotDifficulty,
  type RoomVisibility,
  type TurnTimerSeconds
} from "@talo/protocol";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useAppStore } from "../../store/useAppStore.js";

interface CreateRoomModalProps {
  isOpen: boolean;
  initialPresetId?: string | null | undefined;
  onClose: () => void;
}

export function CreateRoomModal({
  isOpen,
  initialPresetId,
  onClose
}: CreateRoomModalProps) {
  const session = useAppStore((s) => s.session);
  const presets = useAppStore((s) => s.presets);
  const createRoom = useAppStore((s) => s.createRoom);

  const defaultName = session ? `${session.displayName}'s Table` : "Card Table";
  const [name, setName] = useState(defaultName);
  const [presetId, setPresetId] = useState<string>("murlan");
  const [visibility, setVisibility] = useState<RoomVisibility>("public");
  const [botCount, setBotCount] = useState(0);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("standard");
  const [turnTimerSeconds, setTurnTimerSeconds] =
    useState<TurnTimerSeconds>(30);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [teamsEnabled, setTeamsEnabled] = useState(false);
  const [startingChipsInput, setStartingChipsInput] = useState<string>("1000");
  const [matchEndMode, setMatchEndMode] = useState<"target_points" | "fixed_rounds">("target_points");
  const [targetPointsInput, setTargetPointsInput] = useState<string>("21");
  const [fixedRoundsInput, setFixedRoundsInput] = useState<string>("3");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const presetDefinitions = useAppStore((s) => s.presetDefinitions);
  const selectedPreset = presets.find((p) => p.id === presetId);
  const selectedStartingChipsRule = selectedPreset?.houseRules.find(
    (r) => r.id === "startingChips" && r.controlType === "number"
  );
  const selectedMatchEndRule = selectedPreset?.houseRules.find(
    (r) => r.id === "matchEndMode" && r.controlType === "select"
  );
  const selectedTargetPointsRule = selectedPreset?.houseRules.find(
    (r) => r.id === "targetPoints" && r.controlType === "number"
  );
  const selectedRoundsRule = selectedPreset?.houseRules.find(
    (r) => r.id === "rounds" && r.controlType === "select"
  );
  const selectedSupportsTeams =
    presetDefinitions[presetId]?.teamRules.supported ??
    ["murlan", "color_rush", "crazy_eights", "president"].includes(presetId);
  const maxBots = Math.max(0, (selectedPreset?.maxPlayers ?? 6) - 1);
  const wasOpenRef = useRef(false);
  const hasEditedTimerRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const presetListRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!isOpen || wasOpen) return;

    setName(session ? `${session.displayName}'s Table` : "Card Table");
    setVisibility("public");
    setRequiresApproval(false);
    setTeamsEnabled(false);
    setStartingChipsInput("1000");
    setMatchEndMode("target_points");
    setTargetPointsInput("21");
    setFixedRoundsInput("3");
    setBotCount(0);
    setBotDifficulty("standard");
    setTurnTimerSeconds(30);
    hasEditedTimerRef.current = false;
    if (initialPresetId && presets.some((p) => p.id === initialPresetId)) {
      setPresetId(initialPresetId);
    } else if (presets[0]) {
      setPresetId(presets[0].id);
    }
  }, [isOpen, initialPresetId, session, presets]);

  useEffect(() => {
    if (hasEditedTimerRef.current) return;
    setTurnTimerSeconds(visibility === "public" && botCount === 0 ? 30 : 0);
  }, [visibility, botCount]);

  useEffect(() => {
    if (!isOpen) return;
    const selectedBtn = presetListRef.current?.querySelector(
      '[data-selected="true"]'
    ) as HTMLElement | null;
    if (selectedBtn && typeof selectedBtn.scrollIntoView === "function") {
      selectedBtn.scrollIntoView({ block: "nearest" });
    }
  }, [isOpen, presetId]);

  useFocusTrap(dialogRef, isOpen, onClose);

  useEffect(() => {
    setBotCount((prev) => Math.min(prev, maxBots));
  }, [maxBots]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsSubmitting(true);
    const parsedChips = Number.parseInt(startingChipsInput, 10);
    const hasCustomChips =
      Boolean(selectedStartingChipsRule) &&
      Number.isFinite(parsedChips) &&
      parsedChips >= (selectedStartingChipsRule?.min ?? 100) &&
      parsedChips <= (selectedStartingChipsRule?.max ?? 100000);
    const overrides: Record<string, boolean | number | string> = {};
    if (hasCustomChips) {
      overrides.startingChips = parsedChips;
    }
    if (selectedMatchEndRule) {
      overrides.matchEndMode = matchEndMode;
      if (matchEndMode === "target_points" && selectedTargetPointsRule) {
        const parsedGoal = Number.parseInt(targetPointsInput, 10);
        if (Number.isFinite(parsedGoal)) {
          overrides.targetPoints = Math.max(
            selectedTargetPointsRule.min ?? 5,
            Math.min(selectedTargetPointsRule.max ?? 100, parsedGoal)
          );
        }
      } else if (matchEndMode === "fixed_rounds" && selectedRoundsRule) {
        overrides.rounds = Number.parseInt(fixedRoundsInput, 10) || 3;
      }
    }
    const ok = await createRoom({
      name: trimmed,
      presetId,
      visibility,
      requiresApproval: visibility === "public" ? requiresApproval : false,
      teamsEnabled: selectedSupportsTeams ? teamsEnabled : false,
      ...(Object.keys(overrides).length > 0 ? { houseRuleOverrides: overrides } : {}),
      ...(botCount > 0 ? { botCount, botDifficulty } : {}),
      turnTimerSeconds
    });
    setIsSubmitting(false);
    if (ok) {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-room-title"
      >
        <div className="flex items-center justify-between">
          <h2
            id="create-room-title"
            className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]"
          >
            Create Game Room
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label
              htmlFor="room-name-input"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
            >
              Room Name
            </label>
            <input
              id="room-name-input"
              type="text"
              maxLength={40}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Game Preset
            </span>
            <div
              ref={presetListRef}
              className="grid max-h-60 gap-2.5 overflow-y-auto pr-1"
            >
              {presets.map((preset) => {
                const selected = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-selected={selected ? "true" : undefined}
                    onClick={() => setPresetId(preset.id)}
                    className={`rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--accent-primary)]/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {preset.name}
                        </span>
                        {preset.source === "custom" && (
                          <span className="rounded-full border border-[var(--status-success)]/40 bg-[var(--status-success)]/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--status-success)]">
                            Custom
                          </span>
                        )}
                      </div>
                      <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]">
                        {preset.minPlayers}–{preset.maxPlayers} players
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                      {preset.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Room Visibility
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setVisibility("public")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                  visibility === "public"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Globe className="h-4 w-4" />
                <span>Public</span>
              </button>
              <button
                type="button"
                onClick={() => setVisibility("private")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-medium transition ${
                  visibility === "private"
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Lock className="h-4 w-4" />
                <span>Private (Code Only)</span>
              </button>
            </div>
          </div>

          {visibility === "public" && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2.5 text-xs">
              <div>
                <span className="block font-semibold text-[var(--text-primary)]">
                  Require Host Approval
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Approve players before they join or swap into a bot seat
                </span>
              </div>
              <input
                type="checkbox"
                checked={requiresApproval}
                onChange={(e) => setRequiresApproval(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          )}

          {selectedSupportsTeams && (
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3.5 py-2.5 text-xs">
              <div>
                <span className="block font-semibold text-[var(--text-primary)]">
                  2v2 Teams Mode
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Pair players across from each other with private team chat
                </span>
              </div>
              <input
                type="checkbox"
                checked={teamsEnabled}
                onChange={(e) => setTeamsEnabled(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-primary)]"
              />
            </label>
          )}

          {selectedMatchEndRule && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-primary)]">
                  Win Condition
                </span>
                <div className="inline-flex gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                  <button
                    type="button"
                    aria-pressed={matchEndMode === "target_points"}
                    onClick={() => setMatchEndMode("target_points")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      matchEndMode === "target_points"
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Target Points
                  </button>
                  <button
                    type="button"
                    aria-pressed={matchEndMode === "fixed_rounds"}
                    onClick={() => setMatchEndMode("fixed_rounds")}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      matchEndMode === "fixed_rounds"
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    Fixed Rounds
                  </button>
                </div>
              </div>

              {matchEndMode === "target_points" && selectedTargetPointsRule ? (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(selectedTargetPointsRule.options ?? []).map((opt) => (
                      <button
                        key={String(opt.value)}
                        type="button"
                        onClick={() => setTargetPointsInput(String(opt.value))}
                        className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                          Number(targetPointsInput) === Number(opt.value)
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]"
                            : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {opt.label} pts
                      </button>
                    ))}
                  </div>
                  <input
                    type="number"
                    aria-label="Target Points"
                    min={selectedTargetPointsRule.min ?? 5}
                    max={selectedTargetPointsRule.max ?? 100}
                    value={targetPointsInput}
                    onChange={(e) => setTargetPointsInput(e.target.value)}
                    className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-center font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
              ) : selectedRoundsRule ? (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {(selectedRoundsRule.options ?? []).map((opt) => (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => setFixedRoundsInput(String(opt.value))}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                        Number(fixedRoundsInput) === Number(opt.value)
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {selectedStartingChipsRule && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    Starting Chips (Custom Buy-In)
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {selectedStartingChipsRule.min?.toLocaleString() ?? 100} –{" "}
                    {selectedStartingChipsRule.max?.toLocaleString() ?? "100,000"} play-money chips
                  </span>
                </div>
                <input
                  type="number"
                  aria-label="Starting Chips"
                  min={selectedStartingChipsRule.min ?? 100}
                  max={selectedStartingChipsRule.max ?? 100000}
                  step={selectedStartingChipsRule.step ?? 100}
                  value={startingChipsInput}
                  onChange={(e) => setStartingChipsInput(e.target.value)}
                  className="w-28 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-center font-mono text-xs font-bold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
              </div>
              {selectedStartingChipsRule.options && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {selectedStartingChipsRule.options.map((opt) => (
                    <button
                      key={String(opt.value)}
                      type="button"
                      onClick={() => setStartingChipsInput(String(opt.value))}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition ${
                        Number(startingChipsInput) === Number(opt.value)
                          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bot className="h-4 w-4 text-[var(--accent-primary)]" />
                <div>
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    AI Bot Seats
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Fill open seats automatically ({maxBots} max)
                  </span>
                </div>
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
                <button
                  type="button"
                  aria-label="Decrease AI bots"
                  disabled={botCount <= 0}
                  onClick={() => setBotCount((c) => Math.max(0, c - 1))}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-35"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-7 text-center font-mono text-xs font-bold text-[var(--text-primary)]">
                  {botCount}
                </span>
                <button
                  type="button"
                  aria-label="Increase AI bots"
                  disabled={botCount >= maxBots}
                  onClick={() => setBotCount((c) => Math.min(maxBots, c + 1))}
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-35"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
              <span className="text-[var(--text-muted)]">Bot Difficulty</span>
              <div className="inline-flex gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                {(["casual", "standard"] as const).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    aria-pressed={botDifficulty === diff}
                    onClick={() => setBotDifficulty(diff)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                      botDifficulty === diff
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-[var(--accent-primary)]" />
                <div>
                  <span className="block text-xs font-semibold text-[var(--text-primary)]">
                    Turn Timer
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    {!hasEditedTimerRef.current
                      ? visibility === "public" && botCount === 0
                        ? "Auto-set to 30s for public human tables"
                        : botCount > 0
                          ? "Auto-set to Off when bots are added"
                          : "Auto-set to Off for private tables"
                      : "Auto-acts if a seated player goes AFK"}
                  </span>
                </div>
              </div>

              <div
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
                role="group"
                aria-label="Turn timer duration"
              >
                {TURN_TIMER_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    aria-pressed={turnTimerSeconds === opt}
                    onClick={() => {
                      hasEditedTimerRef.current = true;
                      setTurnTimerSeconds(opt);
                    }}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      turnTimerSeconds === opt
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {opt === 0 ? "Off" : `${opt}s`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || name.trim().length === 0}
              className="rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {isSubmitting ? "Creating..." : "Create Room"}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
