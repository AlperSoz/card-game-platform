import { useEffect } from "react";
import { ConnectionBanner } from "./components/layout/ConnectionBanner.js";
import { ToastStack } from "./components/layout/ToastStack.js";
import { TopBar } from "./components/layout/TopBar.js";
import { BRAND } from "./config/brand.js";
import { useAppStore } from "./store/useAppStore.js";
import { GuestEntryView } from "./views/GuestEntryView.js";
import { LobbyBrowserView } from "./views/LobbyBrowserView.js";
import { MatchTableView } from "./views/MatchTableView.js";
import { RoomLobbyView } from "./views/RoomLobbyView.js";

export function App() {
  const session = useAppStore((s) => s.session);
  const room = useAppStore((s) => s.room);
  const matchState = useAppStore((s) => s.matchState);
  const postMatchResult = useAppStore((s) => s.postMatchResult);
  const isBootstrapping = useAppStore((s) => s.isBootstrapping);
  const initializeApp = useAppStore((s) => s.initializeApp);

  useEffect(() => {
    void initializeApp();
  }, [initializeApp]);

  const inMatchView = matchState !== null || postMatchResult !== null;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopBar />
      <ConnectionBanner />
      <ToastStack />

      {isBootstrapping ? (
        <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="flex h-11 w-11 animate-pulse items-center justify-center rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] font-['Space_Grotesk'] text-lg font-bold text-[var(--accent-primary)]">
              {BRAND.monogram}
            </div>
            <p className="text-sm text-[var(--text-muted)]">
              Restoring table session...
            </p>
          </div>
        </div>
      ) : !session ? (
        <GuestEntryView />
      ) : inMatchView ? (
        <MatchTableView />
      ) : room ? (
        <RoomLobbyView />
      ) : (
        <LobbyBrowserView />
      )}
    </div>
  );
}
