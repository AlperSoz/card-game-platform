import { Globe, Lock, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import type { RoomVisibility } from "@talo/protocol";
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
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setName(session ? `${session.displayName}'s Table` : "Card Table");
    if (initialPresetId && presets.some((p) => p.id === initialPresetId)) {
      setPresetId(initialPresetId);
      return;
    }
    const firstPreset = presets[0];
    if (firstPreset && !presets.some((p) => p.id === presetId)) {
      setPresetId(firstPreset.id);
    }
  }, [isOpen, session, presets, presetId, initialPresetId]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setIsSubmitting(true);
    const ok = await createRoom({
      name: trimmed,
      presetId,
      visibility
    });
    setIsSubmitting(false);
    if (ok) {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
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
              className="rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[#0E0F12] transition hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              {isSubmitting ? "Creating..." : "Create Room"}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
