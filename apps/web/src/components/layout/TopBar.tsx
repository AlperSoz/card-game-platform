import {
  Coins,
  History,
  LayoutGrid,
  LogOut,
  Palette,
  Shield,
  ShieldCheck,
  Sparkles,
  Wifi,
  WifiOff
} from "lucide-react";
import { BRAND } from "../../config/brand.js";
import { useAppStore } from "../../store/useAppStore.js";
import { SoundControl } from "./SoundControl.js";

export function TopBar() {
  const session = useAppStore((s) => s.session);
  const profile = useAppStore((s) => s.profile);
  const connectionStatus = useAppStore((s) => s.connectionStatus);
  const room = useAppStore((s) => s.room);
  const matchState = useAppStore((s) => s.matchState);
  const postMatchResult = useAppStore((s) => s.postMatchResult);
  const activeMainView = useAppStore((s) => s.activeMainView);
  const setActiveMainView = useAppStore((s) => s.setActiveMainView);
  const openThemeDrawer = useAppStore((s) => s.openThemeDrawer);
  const openProfileDrawer = useAppStore((s) => s.openProfileDrawer);
  const openAdminDrawer = useAppStore((s) => s.openAdminDrawer);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const signOut = useAppStore((s) => s.signOut);

  const isRegistered = session?.accountKind === "registered";
  const isAdmin = (profile?.role ?? session?.role) === "admin";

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
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-3 sm:px-5 lg:px-6">
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)] shadow-sm">
              {BRAND.monogram}
            </div>
            <div className="hidden items-baseline gap-2.5 md:flex">
              <span className="font-['Space_Grotesk'] text-base font-bold tracking-tight text-[var(--text-primary)]">
                {BRAND.name}
              </span>
              <span className="hidden text-xs text-[var(--text-muted)] 2xl:inline">
                {BRAND.tagline}
              </span>
            </div>
          </div>

          {showMainNav && (
            <nav
              aria-label="Primary navigation"
              className="inline-flex min-w-0 items-center gap-0.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 sm:gap-1 sm:p-1"
            >
              <button
                type="button"
                onClick={() => setActiveMainView("lobbies")}
                aria-label="Lobbies"
                title="Lobbies"
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition md:gap-1.5 md:px-2.5 md:text-xs ${
                  activeMainView === "lobbies"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Lobbies</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMainView("casino")}
                aria-label="Casino"
                title="Casino"
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition md:gap-1.5 md:px-2.5 md:text-xs ${
                  activeMainView === "casino"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Coins className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Casino</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMainView("studio")}
                aria-label="Studio"
                title="Game Studio"
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition md:gap-1.5 md:px-2.5 md:text-xs ${
                  activeMainView === "studio"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Studio</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveMainView("history")}
                aria-label="History"
                title="Match History"
                className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1 text-[11px] font-semibold transition md:gap-1.5 md:px-2.5 md:text-xs ${
                  activeMainView === "history"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <History className="h-3.5 w-3.5" />
                <span className="hidden md:inline">History</span>
              </button>
            </nav>
          )}
        </div>

        <div className="flex min-w-0 shrink-0 items-center gap-1 sm:gap-2">
          <SoundControl />
          <button
            type="button"
            onClick={openThemeDrawer}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] xl:px-2.5"
            title="Table Appearance"
            aria-label="Table Appearance"
          >
            <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="hidden xl:inline">Theme</span>
          </button>

          {session && isAdmin && (
            <button
              type="button"
              onClick={openAdminDrawer}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 p-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 xl:px-2.5"
              title="Admin Console"
              aria-label="Admin Console"
            >
              <Shield className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Admin</span>
            </button>
          )}

          {session && !isRegistered && !room && !inMatchView && (
            <button
              type="button"
              onClick={() => openAuthModal("upgrade")}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2.5 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 lg:inline-flex"
              title="Upgrade guest session to save progress"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span className="lg:inline xl:hidden">Save</span>
              <span className="hidden xl:inline">Save Progress</span>
            </button>
          )}

          {session && (
            <button
              type="button"
              onClick={openProfileDrawer}
              title={
                isRegistered && session.username
                  ? `Open profile (@${session.username})`
                  : "Open profile & unlock progress"
              }
              aria-label="Open Profile"
              className="flex min-w-0 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-xs transition hover:border-[var(--accent-primary)]/50 sm:gap-2 sm:px-2.5"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${statusMeta.dotClass}`}
                aria-hidden="true"
              />
              {isRegistered ? (
                <ShieldCheck
                  className="hidden h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)] sm:block"
                  aria-hidden="true"
                />
              ) : (
                <StatusIcon
                  className={`hidden h-3.5 w-3.5 shrink-0 sm:block ${statusMeta.textClass}`}
                  aria-hidden="true"
                />
              )}
              <span className="max-w-[68px] truncate font-medium text-[var(--text-primary)] sm:max-w-[116px] xl:max-w-[140px]">
                {isRegistered && session.username
                  ? `@${session.username}`
                  : session.displayName}
              </span>
            </button>
          )}

          {session && !room && (
            <button
              type="button"
              onClick={signOut}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/40 hover:text-[var(--text-primary)] xl:px-2.5"
              title={isRegistered ? "Sign out" : "Switch guest name"}
              aria-label={isRegistered ? "Sign Out" : "Switch Name"}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">
                {isRegistered ? "Sign Out" : "Switch Name"}
              </span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
