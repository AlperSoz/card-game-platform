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
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedPreset = presets.find((p) => p.id === presetId);
  const maxBots = Math.max(0, (selectedPreset?.maxPlayers ?? 6) - 1);
  const wasOpenRef = useRef(false);
  const hasEditedTimerRef = useRef(false);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (!isOpen || wasOpen) return;

    setName(session ? `${session.displayName}'s Table` : "Card Table");
    setVisibility("public");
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
    const ok = await createRoom(
      botCount > 0
        ? {
            name: trimmed,
            presetId,
            visibility,
            botCount,
            botDifficulty,
            turnTimerSeconds
          }
        : {
            name: trimmed,
            presetId,
            visibility,
            turnTimerSeconds
          }
    );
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
            <div className="grid max-h-60 gap-2.5 overflow-y-auto pr-1">
              {presets.map((preset) => {
                const selected = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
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
