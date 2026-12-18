import { LayoutGrid, LogOut, Sparkles, Wifi, WifiOff } from "lucide-react";
import { BRAND } from "../../config/brand.js";
import { useAppStore } from "../../store/useAppStore.js";

export function TopBar() {
  const session = useAppStore((s) => s.session);
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const room = useAppStore((s) => s.room);
  const matchState = useAppStore((s) => s.matchState);
  const postMatchResult = useAppStore((s) => s.postMatchResult);
  const activeMainView = useAppStore((s) => s.activeMainView);
  const setActiveMainView = useAppStore((s) => s.setActiveMainView);
  const signOut = useAppStore((s) => s.signOut);

  const inMatchView = matchState !== null || postMatchResult !== null;
  const showMainNav = Boolean(session && !room && !inMatchView);

  const statusMeta = {
    connected: {
      label: "Connected",
      dotClass: "bg-[var(--status-success)]",
      textClass: "text-[var(--status-success)]",
      icon: Wifi
    },
    connecting: {
      label: "Connecting",
      dotClass: "bg-[var(--accent-primary)] animate-pulse",
      textClass: "text-[var(--accent-primary)]",
      icon: Wifi
    },
    reconnecting: {
      label: "Reconnecting",
      dotClass: "bg-[var(--accent-primary)] animate-pulse",
      textClass: "text-[var(--accent-primary)]",
      icon: Wifi
    },
    disconnected: {
      label: "Offline",
      dotClass: "bg-[var(--text-muted)]",
      textClass: "text-[var(--text-muted)]",
      icon: WifiOff
    }
  }[connectionStatus];

  const StatusIcon = statusMeta.icon;

  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)] shadow-sm">
              {BRAND.monogram}
            </div>
            <div className="flex items-baseline gap-2.5">
              <span className="font-['Space_Grotesk'] text-base font-bold tracking-tight text-[var(--text-primary)]">
                {BRAND.name}
              </span>
              <span className="hidden text-xs text-[var(--text-muted)] md:inline">
                {BRAND.tagline}
              </span>
            </div>
          </div>

          {showMainNav && (
            <nav
              aria-label="Primary navigation"
              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
            >
              <button
                type="button"
                onClick={() => setActiveMainView("lobbies")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  activeMainView === "lobbies"
                    ? "bg-[var(--accent-primary)] text-[#0E0F12]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span>Lobbies</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMainView("studio")}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-semibold transition ${
                  activeMainView === "studio"
                    ? "bg-[var(--accent-primary)] text-[#0E0F12]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Game Studio</span>
              </button>
            </nav>
          )}
        </div>

        <div className="flex items-center gap-3">
          {session && (
            <div className="flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1 text-xs">
              <span
                className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`}
                aria-hidden="true"
              />
              <StatusIcon
                className={`h-3.5 w-3.5 ${statusMeta.textClass}`}
                aria-hidden="true"
              />
              <span className="hidden text-[var(--text-muted)] sm:inline">
                {statusMeta.label}
              </span>
              <span className="text-[var(--border-subtle)]">·</span>
              <span className="font-medium text-[var(--text-primary)]">
                {session.displayName}
              </span>
            </div>
          )}

          {session && !room && (
            <button
              type="button"
              onClick={signOut}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/40 hover:text-[var(--text-primary)]"
              title="Switch guest name"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Switch Name</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
