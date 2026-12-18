import { X } from "lucide-react";
import { motion } from "motion/react";
import { formatSuitSymbol } from "../../lib/hand-utils.js";

interface WildPickerModalProps {
  isOpen: boolean;
  target: "color" | "suit" | null;
  choices: readonly string[];
  onSelect: (choice: string) => void;
  onCancel: () => void;
}

const COLOR_SWATCHES: Record<string, string> = {
  red: "border-[#D64550] bg-[#D64550]/20 text-[#FCA5A5] hover:bg-[#D64550]/35",
  blue: "border-[#3B82F6] bg-[#3B82F6]/20 text-[#93C5FD] hover:bg-[#3B82F6]/35",
  green: "border-[#10B981] bg-[#10B981]/20 text-[#6EE7B7] hover:bg-[#10B981]/35",
  gold: "border-[#E5B869] bg-[#E5B869]/20 text-[#FDE68A] hover:bg-[#E5B869]/35",
  purple: "border-[#8B5CF6] bg-[#8B5CF6]/20 text-[#C4B5FD] hover:bg-[#8B5CF6]/35",
  orange: "border-[#F97316] bg-[#F97316]/20 text-[#FDBA74] hover:bg-[#F97316]/35",
  teal: "border-[#14B8A6] bg-[#14B8A6]/20 text-[#5EEAD4] hover:bg-[#14B8A6]/35",
  pink: "border-[#EC4899] bg-[#EC4899]/20 text-[#F9A8D4] hover:bg-[#EC4899]/35"
};

export function WildPickerModal({
  isOpen,
  target,
  choices,
  onSelect,
  onCancel
}: WildPickerModalProps) {
  if (!isOpen || !target) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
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
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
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
                ? (COLOR_SWATCHES[choice] ??
                  "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]")
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]";

            return (
              <button
                key={choice}
                type="button"
                onClick={() => onSelect(choice)}
                className={`rounded-xl border px-4 py-3 text-sm font-semibold capitalize transition ${swatchClass}`}
              >
                {target === "suit"
                  ? `${formatSuitSymbol(choice)} ${choice}`
                  : choice}
              </button>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}
