import { Coins } from "lucide-react";

export function formatChips(amount: number): string {
  return Math.trunc(amount).toLocaleString("en-US");
}

interface ChipBadgeProps {
  amount: number;
  label?: string;
  size?: "sm" | "md";
  tone?: "gold" | "muted" | "success" | "danger";
  className?: string;
}

const TONE_CLASSES = {
  gold: "border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14 text-[var(--accent-primary)]",
  muted: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]",
  success: "border-[var(--status-success)]/45 bg-[var(--status-success)]/14 text-[var(--status-success)]",
  danger: "border-[var(--status-danger)]/45 bg-[var(--status-danger)]/14 text-[var(--status-danger)]"
} as const;

export function ChipBadge({
  amount,
  label,
  size = "sm",
  tone = "gold",
  className = ""
}: ChipBadgeProps) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-mono font-bold ${
        size === "sm" ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs"
      } ${TONE_CLASSES[tone]} ${className}`}
    >
      <Coins className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden="true" />
      {label && <span className="font-sans text-[10px] font-semibold uppercase tracking-wider opacity-80">{label}</span>}
      <span>{formatChips(amount)}</span>
    </span>
  );
}

const CHIP_DENOM_STYLES: Record<number, string> = {
  10: "border-slate-400/70 bg-slate-800 text-slate-100 hover:bg-slate-700",
  20: "border-emerald-400/70 bg-emerald-950/90 text-emerald-200 hover:bg-emerald-900",
  50: "border-sky-400/70 bg-sky-950/90 text-sky-200 hover:bg-sky-900",
  100: "border-[var(--accent-primary)] bg-[#2A2212] text-[var(--accent-hover)] hover:bg-[#3A2E17]",
  250: "border-rose-400/70 bg-rose-950/90 text-rose-200 hover:bg-rose-900"
};

interface ChipButtonProps {
  value: number;
  disabled?: boolean;
  onClick: () => void;
}

export function ChipButton({ value, disabled = false, onClick }: ChipButtonProps) {
  const style =
    CHIP_DENOM_STYLES[value] ??
    "border-[var(--accent-primary)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-dashed font-mono text-[11px] font-bold shadow-md transition hover:-translate-y-0.5 active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0 ${style}`}
      aria-label={`Add ${value} chips`}
    >
      +{value}
    </button>
  );
}
