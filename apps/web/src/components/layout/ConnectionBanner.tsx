import { AlertTriangle, RefreshCw, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { useAppStore } from "../../store/useAppStore.js";

export function ConnectionBanner() {
  const session = useAppStore((s) => s.session);
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const room = useAppStore((s) => s.room);
  const disconnectedPlayers = useAppStore((s) => s.disconnectedPlayers);
  const reconnect = useAppStore((s) => s.reconnect);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isOffline, setIsOffline] = useState(() =>
    typeof navigator !== "undefined" ? !navigator.onLine : false
  );

  const disconnectedEntries = Object.entries(disconnectedPlayers);
  const hasDisconnected = disconnectedEntries.length > 0;

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    if (!hasDisconnected) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [hasDisconnected]);

  const showSelfDisconnect =
    isOffline ||
    (session !== null &&
      (connectionStatus === "reconnecting" ||
        connectionStatus === "disconnected"));

  if (!showSelfDisconnect && !hasDisconnected) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-4 py-2 text-xs text-[var(--text-primary)]"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-3">
        {isOffline ? (
          <div className="flex items-center gap-2 font-medium text-[#FCA5A5]">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>You appear to be offline — waiting for network...</span>
          </div>
        ) : connectionStatus === "reconnecting" ? (
          <div className="flex items-center gap-2 font-medium text-[var(--accent-primary)]">
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            <span>Connection interrupted — attempting to restore your seat...</span>
          </div>
        ) : connectionStatus === "disconnected" ? (
          <div className="flex items-center gap-2 font-medium text-[#FCA5A5]">
            <WifiOff className="h-3.5 w-3.5 shrink-0" />
            <span>Disconnected from server.</span>
            <button
              type="button"
              onClick={() => reconnect()}
              className="ml-1 inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary)]/50 bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--bg-elevated)]"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        ) : null}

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
