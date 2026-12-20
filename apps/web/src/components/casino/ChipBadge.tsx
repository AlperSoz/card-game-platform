import { Coins } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { DragEvent } from "react";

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
      <Coins
        className={size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5"}
        aria-hidden="true"
      />
      {label && (
        <span className="font-sans text-[10px] font-semibold uppercase tracking-wider opacity-80">
          {label}
        </span>
      )}
      <span>{formatChips(amount)}</span>
    </span>
  );
}

const CHIP_DENOMS_DESC = [250, 100, 50, 20, 10] as const;

const CHIP_VISUALS: Record<
  number,
  {
    face: string;
    rim: string;
    text: string;
    stripe: string;
  }
> = {
  10: {
    face: "bg-gradient-to-b from-slate-600 to-slate-800",
    rim: "border-slate-200/80",
    text: "text-slate-100",
    stripe: "#E2E8F0"
  },
  20: {
    face: "bg-gradient-to-b from-emerald-600 to-emerald-900",
    rim: "border-emerald-200/85",
    text: "text-emerald-50",
    stripe: "#A7F3D0"
  },
  50: {
    face: "bg-gradient-to-b from-sky-600 to-sky-900",
    rim: "border-sky-200/85",
    text: "text-sky-50",
    stripe: "#BAE6FD"
  },
  100: {
    face: "bg-gradient-to-b from-[#3A301A] to-[#1A150B]",
    rim: "border-[var(--accent-primary)]",
    text: "text-[var(--accent-hover)]",
    stripe: "#E5B869"
  },
  250: {
    face: "bg-gradient-to-b from-rose-600 to-rose-950",
    rim: "border-rose-200/85",
    text: "text-rose-50",
    stripe: "#FECDD3"
  }
};

export function decomposeChips(amount: number, maxTokens = 6): number[] {
  const safe = Math.max(0, Math.trunc(amount));
  if (safe === 0) return [];
  const tokens: number[] = [];
  let rem = safe;
  for (const denom of CHIP_DENOMS_DESC) {
    while (rem >= denom && tokens.length < maxTokens) {
      tokens.push(denom);
      rem -= denom;
    }
  }
  if (tokens.length === 0) {
    tokens.push(10);
  }
  return tokens;
}

interface ChipStackProps {
  amount: number;
  size?: "xs" | "sm" | "md";
  showLabel?: boolean;
  label?: string;
  className?: string;
}

export function ChipStack({
  amount,
  size = "sm",
  showLabel = true,
  label,
  className = ""
}: ChipStackProps) {
  const tokens = decomposeChips(amount, size === "xs" ? 4 : 6);
  if (tokens.length === 0) return null;

  const discSize =
    size === "xs"
      ? "h-3.5 w-6"
      : size === "sm"
        ? "h-4 w-7"
        : "h-5 w-8";
  const stepY = size === "xs" ? 3 : size === "sm" ? 3.5 : 4;
  const stackHeight = 14 + (tokens.length - 1) * stepY;

  return (
    <div
      className={`inline-flex shrink-0 items-center gap-1.5 ${className}`}
      aria-label={label ? `${label} ${formatChips(amount)}` : `${formatChips(amount)} chips`}
    >
      <div
        className="relative shrink-0"
        style={{
          width: size === "xs" ? 24 : size === "sm" ? 28 : 32,
          height: stackHeight
        }}
        aria-hidden="true"
      >
        {tokens
          .slice()
          .reverse()
          .map((denom, idx) => {
            const visual = CHIP_VISUALS[denom] ?? CHIP_VISUALS[100]!;
            return (
              <span
                key={`${denom}-${idx}`}
                className={`absolute left-0 block rounded-full border-2 border-dashed shadow-[0_2px_4px_rgba(0,0,0,0.45)] ${discSize} ${visual.face} ${visual.rim}`}
                style={{
                  bottom: idx * stepY,
                  boxShadow: `inset 0 1px 0 rgba(255,255,255,0.28), 0 2px 3px rgba(0,0,0,0.5)`
                }}
              />
            );
          })}
      </div>
      {showLabel && (
        <span className="whitespace-nowrap font-mono text-[11px] font-bold text-[var(--accent-hover)] drop-shadow">
          {label ? `${label} ` : ""}
          {formatChips(amount)}
        </span>
      )}
    </div>
  );
}

export interface ChipFlightItem {
  id: string;
  amount: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  kind: "wager" | "payout";
  label?: string;
}

interface AnimatedChipFlightProps {
  flights: readonly ChipFlightItem[];
}

export function AnimatedChipFlight({ flights }: AnimatedChipFlightProps) {
  return (
    <div
      className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center overflow-visible"
      aria-hidden="true"
    >
      <AnimatePresence>
        {flights.map((flight) => (
          <motion.div
            key={flight.id}
            initial={{
              x: flight.from.x,
              y: flight.from.y,
              scale: 0.78,
              opacity: 0
            }}
            animate={{
              x: flight.to.x,
              y: flight.to.y,
              scale: 1,
              opacity: [0, 1, 1, 0.95]
            }}
            exit={{ opacity: 0, scale: 0.7 }}
            transition={{
              duration: flight.kind === "payout" ? 0.78 : 0.46,
              ease: [0.22, 1, 0.36, 1]
            }}
            className="absolute flex flex-col items-center gap-0.5"
          >
            <ChipStack
              amount={flight.amount}
              size="xs"
              showLabel={false}
            />
            <span
              className={`whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-black shadow-lg ${
                flight.kind === "payout"
                  ? "border-[var(--status-success)]/70 bg-[#0A1F18]/95 text-[var(--status-success)]"
                  : "border-[var(--accent-primary)]/60 bg-[var(--bg-canvas)]/95 text-[var(--accent-hover)]"
              }`}
            >
              {flight.label ??
                (flight.kind === "payout"
                  ? `+${formatChips(flight.amount)}`
                  : formatChips(flight.amount))}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

interface ChipButtonProps {
  value: number;
  disabled?: boolean;
  draggable?: boolean;
  onClick: () => void;
  onChipDragStart?: (value: number) => void;
  onChipDragEnd?: () => void;
}

export function ChipButton({
  value,
  disabled = false,
  draggable = false,
  onClick,
  onChipDragStart,
  onChipDragEnd
}: ChipButtonProps) {
  const visual = CHIP_VISUALS[value] ?? CHIP_VISUALS[100]!;

  const handleDragStart = (e: DragEvent<HTMLButtonElement>) => {
    if (disabled) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData("text/plain", String(value));
    e.dataTransfer.effectAllowed = "copy";
    onChipDragStart?.(value);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      draggable={draggable && !disabled}
      onDragStart={handleDragStart}
      onDragEnd={() => onChipDragEnd?.()}
      onClick={onClick}
      className={`group relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[3px] border-dashed font-mono text-[11px] font-black shadow-[0_4px_10px_rgba(0,0,0,0.45),inset_0_2px_3px_rgba(255,255,255,0.25)] transition hover:-translate-y-1 hover:shadow-[0_7px_14px_rgba(0,0,0,0.55)] active:translate-y-0 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:translate-y-0 ${
        draggable && !disabled ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
      } ${visual.face} ${visual.rim} ${visual.text}`}
      aria-label={`Add ${value} chips`}
      title={
        draggable
          ? `Click to add ${value} or drag onto the betting circle`
          : `Add ${value} chips`
      }
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-1.5 rounded-full border border-white/25"
      />
      <span className="relative z-10 drop-shadow-sm">+{value}</span>
    </button>
  );
}
