import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  useAppStore,
  type ToastItem,
  type ToastTone
} from "../../store/useAppStore.js";

const TONE_STYLES: Record<
  ToastTone,
  {
    border: string;
    iconClass: string;
    Icon: typeof Info;
  }
> = {
  info: {
    border: "border-[var(--border-subtle)]",
    iconClass: "text-[var(--accent-primary)]",
    Icon: Info
  },
  success: {
    border: "border-[var(--status-success)]/40",
    iconClass: "text-[var(--status-success)]",
    Icon: CheckCircle2
  },
  warning: {
    border: "border-[var(--accent-primary)]/50",
    iconClass: "text-[var(--accent-primary)]",
    Icon: AlertCircle
  },
  error: {
    border: "border-[var(--status-danger)]/50",
    iconClass: "text-[var(--status-danger)]",
    Icon: AlertCircle
  }
};

function ToastCard({
  toast,
  onDismiss
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const style = TONE_STYLES[toast.tone];
  const Icon = style.Icon;
  const defaultDuration =
    toast.tone === "error" || toast.tone === "warning" ? 6500 : 4200;
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef<number>(toast.durationMs ?? defaultDuration);
  const startedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, Math.max(0, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [paused, toast.id, onDismiss]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 6, scale: 0.96 }}
      transition={{ duration: 0.18 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${style.border} bg-[var(--bg-surface)]/95 p-3.5 shadow-2xl backdrop-blur-md`}
      role={toast.tone === "error" ? "alert" : "status"}
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${style.iconClass}`} />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          {toast.title}
        </p>
        {toast.message && (
          <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-muted)]">
            {toast.message}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </motion.div>
  );
}

export function ToastStack() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  return (
    <div
      className="pointer-events-none fixed inset-x-3 bottom-20 z-[80] flex flex-col gap-2 sm:inset-x-auto sm:bottom-5 sm:right-4 sm:top-auto sm:w-full sm:max-w-sm"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </AnimatePresence>
    </div>
  );
}
