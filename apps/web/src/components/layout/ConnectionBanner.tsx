import { AlertTriangle, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppStore } from "../../store/useAppStore.js";

export function ConnectionBanner() {
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const room = useAppStore((s) => s.room);
  const disconnectedPlayers = useAppStore((s) => s.disconnectedPlayers);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const disconnectedEntries = Object.entries(disconnectedPlayers);
  const hasDisconnected = disconnectedEntries.length > 0;

  useEffect(() => {
    if (!hasDisconnected) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasDisconnected]);

  if (connectionStatus !== "reconnecting" && !hasDisconnected) {
    return null;
  }

  return (
    <div className="border-b border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-4 py-2 text-xs text-[var(--text-primary)]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3">
        {connectionStatus === "reconnecting" && (
          <div className="flex items-center gap-2 font-medium text-[var(--accent-primary)]">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            <span>Connection interrupted — attempting to restore your seat...</span>
          </div>
        )}

        {hasDisconnected &&
          room &&
          disconnectedEntries.map(([playerId, ts]) => {
            const player = room.players.find((p) => p.playerId === playerId);
            if (!player) return null;
            const targetMs = Date.parse(ts);
            const remainingSec = Number.isFinite(targetMs)
              ? Math.max(0, Math.ceil((targetMs - nowMs) / 1000))
              : null;
            const isGraceFuture =
              remainingSec !== null && targetMs > nowMs - 1000;

            return (
              <div
                key={playerId}
                className="flex items-center gap-1.5 text-[var(--accent-hover)]"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  <strong>{player.displayName}</strong> disconnected
                  {isGraceFuture
                    ? ` — ${remainingSec}s reconnect grace`
                    : " — waiting for reconnect"}
                </span>
              </div>
            );
          })}
      </div>
    </div>
  );
}
