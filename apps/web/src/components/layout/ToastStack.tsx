import { AlertCircle, CheckCircle2, Info, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useAppStore, type ToastTone } from "../../store/useAppStore.js";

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

export function ToastStack() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  return (
    <div
      className="pointer-events-none fixed right-4 top-16 z-50 flex w-full max-w-sm flex-col gap-2"
      aria-live="polite"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = TONE_STYLES[toast.tone];
          const Icon = style.Icon;
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.96 }}
              transition={{ duration: 0.18 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${style.border} bg-[var(--bg-surface)]/95 p-3.5 shadow-2xl backdrop-blur-md`}
              role="status"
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
                onClick={() => dismissToast(toast.id)}
                className="rounded p-0.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                aria-label="Dismiss notification"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
