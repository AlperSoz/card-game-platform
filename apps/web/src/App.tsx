import { MotionConfig } from "motion/react";
import { lazy, Suspense, useEffect } from "react";
import { ConnectionBanner } from "./components/layout/ConnectionBanner.js";
import { ErrorBoundary } from "./components/layout/ErrorBoundary.js";
import { ToastStack } from "./components/layout/ToastStack.js";
import { TopBar } from "./components/layout/TopBar.js";
import { CreateRoomModal } from "./components/lobby/CreateRoomModal.js";
import { WaitingForApprovalModal } from "./components/lobby/WaitingForApprovalModal.js";
import { PresetPreviewModal } from "./components/studio/PresetPreviewModal.js";
import { BRAND } from "./config/brand.js";
import {
  applyFeltCssVariables,
  preloadThemeAssets
} from "./config/themes.js";
import { useAppStore } from "./store/useAppStore.js";
import { GuestEntryView } from "./views/GuestEntryView.js";
import { LobbyBrowserView } from "./views/LobbyBrowserView.js";
import { MatchTableView } from "./views/MatchTableView.js";
import { RoomLobbyView } from "./views/RoomLobbyView.js";

const CasinoFloorView = lazy(() =>
  import("./views/CasinoFloorView.js").then((m) => ({
    default: m.CasinoFloorView
  }))
);
const PresetLibraryView = lazy(() =>
  import("./views/PresetLibraryView.js").then((m) => ({
    default: m.PresetLibraryView
  }))
);
const GameBuilderView = lazy(() =>
  import("./views/GameBuilderView.js").then((m) => ({
    default: m.GameBuilderView
  }))
);
const MatchHistoryView = lazy(() =>
  import("./views/MatchHistoryView.js").then((m) => ({
    default: m.MatchHistoryView
  }))
);
const ThemePickerDrawer = lazy(() =>
  import("./components/layout/ThemePickerDrawer.js").then((m) => ({
    default: m.ThemePickerDrawer
  }))
);
const ProfileDrawer = lazy(() =>
  import("./components/layout/ProfileDrawer.js").then((m) => ({
    default: m.ProfileDrawer
  }))
);
const AdminDrawer = lazy(() =>
  import("./components/layout/AdminDrawer.js").then((m) => ({
    default: m.AdminDrawer
  }))
);
const AccountAuthModal = lazy(() =>
  import("./components/layout/AccountAuthModal.js").then((m) => ({
    default: m.AccountAuthModal
  }))
);
const FriendsDrawer = lazy(() =>
  import("./components/social/FriendsDrawer.js").then((m) => ({
    default: m.FriendsDrawer
  }))
);
const PlayerProfileModal = lazy(() =>
  import("./components/social/PlayerProfileModal.js").then((m) => ({
    default: m.PlayerProfileModal
  }))
);

function ViewLoadingFallback() {
  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] items-center justify-center">
      <p className="text-xs text-[var(--text-muted)]">Loading view…</p>
    </div>
  );
}

export function App() {
  const session = useAppStore((s) => s.session);
  const room = useAppStore((s) => s.room);
  const matchState = useAppStore((s) => s.matchState);
  const postMatchResult = useAppStore((s) => s.postMatchResult);
  const isBootstrapping = useAppStore((s) => s.isBootstrapping);
  const activeMainView = useAppStore((s) => s.activeMainView);
  const builderSession = useAppStore((s) => s.builderSession);
  const previewPreset = useAppStore((s) => s.previewPreset);
  const hostModalPresetId = useAppStore((s) => s.hostModalPresetId);
  const pendingJoinApproval = useAppStore((s) => s.pendingJoinApproval);
  const favoritePresetIds = useAppStore((s) => s.favoritePresetIds);
  const initializeApp = useAppStore((s) => s.initializeApp);
  const closePresetPreview = useAppStore((s) => s.closePresetPreview);
  const openHostModalForPreset = useAppStore((s) => s.openHostModalForPreset);
  const playtestPresetWithBots = useAppStore((s) => s.playtestPresetWithBots);
  const openBuilderClone = useAppStore((s) => s.openBuilderClone);
  const openBuilderEdit = useAppStore((s) => s.openBuilderEdit);
  const deleteCustomPreset = useAppStore((s) => s.deleteCustomPreset);
  const togglePresetLike = useAppStore((s) => s.togglePresetLike);
  const closeHostModal = useAppStore((s) => s.closeHostModal);
  const cancelPendingJoinRequest = useAppStore(
    (s) => s.cancelPendingJoinRequest
  );
  const toggleFavoritePreset = useAppStore((s) => s.toggleFavoritePreset);
  const incomingRoomInvite = useAppStore((s) => s.incomingRoomInvite);
  const acceptIncomingRoomInvite = useAppStore((s) => s.acceptIncomingRoomInvite);
  const dismissIncomingRoomInvite = useAppStore((s) => s.dismissIncomingRoomInvite);
  const openPlayerProfile = useAppStore((s) => s.openPlayerProfile);
  const pushToast = useAppStore((s) => s.pushToast);
  const profile = useAppStore((s) => s.profile);
  const theme = useAppStore((s) => s.theme);

  useEffect(() => {
    void initializeApp();
  }, [initializeApp]);

  useEffect(() => {
    applyFeltCssVariables(theme.feltId);
  }, [theme.feltId]);

  const inMatchView = matchState !== null || postMatchResult !== null;

  useEffect(() => {
    if (inMatchView || previewPreset) {
      preloadThemeAssets(theme);
    }
  }, [inMatchView, previewPreset, theme]);

  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <TopBar />
      <ConnectionBanner />
      <ToastStack />
      <Suspense fallback={null}>
        <ThemePickerDrawer />
        <ProfileDrawer />
        <AdminDrawer />
        <AccountAuthModal />
        <FriendsDrawer />
        <PlayerProfileModal />
      </Suspense>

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
      ) : activeMainView === "casino" ? (
        <Suspense fallback={<ViewLoadingFallback />}>
          <CasinoFloorView />
        </Suspense>
      ) : activeMainView === "history" ? (
        <Suspense fallback={<ViewLoadingFallback />}>
          <MatchHistoryView />
        </Suspense>
      ) : activeMainView === "studio" ? (
        <Suspense fallback={<ViewLoadingFallback />}>
          {builderSession ? <GameBuilderView /> : <PresetLibraryView />}
        </Suspense>
      ) : (
        <LobbyBrowserView />
      )}

      {session && !room && !inMatchView && (
        <>
          <PresetPreviewModal
            preset={previewPreset}
            currentPlayerId={session.playerId}
            isAdmin={(profile?.role ?? session.role) === "admin"}
            isFavorite={
              previewPreset
                ? favoritePresetIds.includes(previewPreset.id)
                : false
            }
            onToggleFavorite={(presetId) => toggleFavoritePreset(presetId)}
            onToggleLike={(presetId) => void togglePresetLike(presetId)}
            onClose={closePresetPreview}
            onHostRoom={(presetId) => openHostModalForPreset(presetId)}
            onPlaytestWithBots={(presetId) =>
              void playtestPresetWithBots(presetId, {
                presetName: previewPreset?.name
              })
            }
            onClone={(presetId) => void openBuilderClone(presetId)}
            onEdit={(presetId) => void openBuilderEdit(presetId)}
            onDelete={(presetId) => void deleteCustomPreset(presetId)}
            onClickProfile={(username) => void openPlayerProfile(username)}
            onNotifyCopy={(title, message) =>
              pushToast({ tone: "success", title, message })
            }
          />
          <CreateRoomModal
            isOpen={hostModalPresetId !== null}
            initialPresetId={hostModalPresetId}
            onClose={closeHostModal}
          />
        </>
      )}
      <WaitingForApprovalModal
        pending={pendingJoinApproval}
        onCancel={() => void cancelPendingJoinRequest()}
      />
      {incomingRoomInvite && (
        <div
          role="alert"
          className="fixed left-1/2 top-16 z-[75] flex w-[min(92vw,420px)] -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-[var(--accent-primary)]/60 bg-[var(--bg-surface)]/95 px-4 py-3 shadow-2xl backdrop-blur-md"
        >
          <div className="min-w-0 text-xs">
            <p className="font-bold text-[var(--accent-primary)]">
              Table Invite from {incomingRoomInvite.fromDisplayName}
            </p>
            <p className="truncate text-[var(--text-muted)]">
              {incomingRoomInvite.roomName} · {incomingRoomInvite.presetName}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => void acceptIncomingRoomInvite()}
              className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              Join
            </button>
            <button
              type="button"
              onClick={dismissIncomingRoomInvite}
              className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}
        </div>
      </ErrorBoundary>
    </MotionConfig>
  );
}
