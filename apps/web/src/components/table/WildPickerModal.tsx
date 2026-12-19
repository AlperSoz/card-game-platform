import { X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect } from "react";
import { CARD_COLOR_PALETTE } from "../../config/themes.js";
import { formatSuitSymbol } from "../../lib/hand-utils.js";

interface WildPickerModalProps {
  isOpen: boolean;
  target: "color" | "suit" | null;
  choices: readonly string[];
  remainingCounts?: Readonly<Record<string, number>> | undefined;
  onSelect: (choice: string) => void;
  onCancel: () => void;
}

export function WildPickerModal({
  isOpen,
  target,
  choices,
  remainingCounts,
  onSelect,
  onCancel
}: WildPickerModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen || !target) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wild-picker-title"
      >
        <div className="flex items-center justify-between">
          <h3
            id="wild-picker-title"
            className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]"
          >
            Declare {target === "color" ? "Color" : "Suit"}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Cancel wild selection"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Choose the active {target} for the next player.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2.5">
          {choices.map((choice) => {
            const swatchClass =
              target === "color"
                ? (CARD_COLOR_PALETTE[choice]?.wildSwatchClass ??
                  "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]")
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]";
            const count = remainingCounts?.[choice];

            return (
              <button
                key={choice}
                type="button"
                onClick={() => onSelect(choice)}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-3 text-sm font-semibold capitalize transition ${swatchClass}`}
              >
                <span>
                  {target === "suit"
                    ? `${formatSuitSymbol(choice)} ${choice}`
                    : choice}
                </span>
                {count !== undefined && (
                  <span
                    className="rounded-full bg-black/30 px-2 py-0.5 font-mono text-[11px] font-bold"
                    title={`${count} card${count === 1 ? "" : "s"} left in hand`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}
