import { Loader2, ShieldQuestion } from "lucide-react";
import { motion } from "motion/react";
import { useRef } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";

interface WaitingForApprovalModalProps {
  pending: { roomId: string; roomName: string } | null;
  onCancel: () => void;
}

export function WaitingForApprovalModal({
  pending,
  onCancel
}: WaitingForApprovalModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, pending !== null, onCancel);

  if (!pending) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-6 text-center shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="approval-wait-title"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
          <ShieldQuestion className="h-6 w-6" />
        </div>
        <h2
          id="approval-wait-title"
          className="mt-4 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]"
        >
          Waiting for host approval…
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
          You were previously removed from{" "}
          <strong className="text-[var(--text-primary)]">
            {pending.roomName}
          </strong>
          . The room host has been notified and can approve or decline your rejoin request.
        </p>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]" />
          <span>Request pending…</span>
        </div>

        <div className="mt-6">
          <button
            type="button"
            onClick={onCancel}
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)]"
          >
            Cancel Request
          </button>
        </div>
      </motion.div>
    </div>
  );
}
