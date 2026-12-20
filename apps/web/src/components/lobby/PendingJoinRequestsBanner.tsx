import type { PendingJoinRequest } from "@talo/protocol";
import { ShieldAlert, UserCheck, UserX } from "lucide-react";

interface PendingJoinRequestsBannerProps {
  requests: readonly PendingJoinRequest[];
  onRespond: (targetPlayerId: string, approve: boolean) => void;
  compact?: boolean;
}

export function PendingJoinRequestsBanner({
  requests,
  onRespond,
  compact = false
}: PendingJoinRequestsBannerProps) {
  if (requests.length === 0) return null;

  return (
    <div
      className={`rounded-2xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/10 ${
        compact ? "px-3.5 py-2.5" : "px-4 py-3"
      }`}
      role="region"
      aria-label="Pending rejoin requests"
    >
      <div className="space-y-2">
        {requests.map((req) => (
          <div
            key={req.playerId}
            className="flex flex-wrap items-center justify-between gap-2.5"
          >
            <div className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-primary)] sm:text-sm">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
              <span className="truncate">
                <strong className="font-semibold text-[var(--accent-hover)]">
                  {req.displayName}
                </strong>{" "}
                wants to rejoin this room
                {req.asSpectator ? " as a spectator" : ""}.
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => onRespond(req.playerId, true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--status-success)] px-3 py-1.5 text-xs font-bold text-[#0B1210] transition hover:opacity-90"
              >
                <UserCheck className="h-3.5 w-3.5" />
                <span>Approve</span>
              </button>
              <button
                type="button"
                onClick={() => onRespond(req.playerId, false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/55 bg-[var(--status-danger)]/15 px-3 py-1.5 text-xs font-bold text-[var(--status-danger)] transition hover:bg-[var(--status-danger)] hover:text-white"
              >
                <UserX className="h-3.5 w-3.5" />
                <span>Deny &amp; Block</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
