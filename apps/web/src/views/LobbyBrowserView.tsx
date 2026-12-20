import {
  ArrowRight,
  Clock,
  Eye,
  Plus,
  RefreshCw,
  Search,
  Star,
  Ticket,
  Users
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CreateRoomModal } from "../components/lobby/CreateRoomModal.js";
import { useAppStore, type LobbyFilterTab } from "../store/useAppStore.js";

export function LobbyBrowserView() {
  const presets = useAppStore((s) => s.presets);
  const lobbies = useAppStore((s) => s.lobbies);
  const isLoadingLobbies = useAppStore((s) => s.isLoadingLobbies);
  const lobbyFilterTab = useAppStore((s) => s.lobbyFilterTab);
  const lobbySearchQuery = useAppStore((s) => s.lobbySearchQuery);
  const favoritePresetIds = useAppStore((s) => s.favoritePresetIds);
  const setLobbyFilterTab = useAppStore((s) => s.setLobbyFilterTab);
  const setLobbySearchQuery = useAppStore((s) => s.setLobbySearchQuery);
  const toggleFavoritePreset = useAppStore((s) => s.toggleFavoritePreset);
  const refreshLobbies = useAppStore((s) => s.refreshLobbies);
  const joinRoom = useAppStore((s) => s.joinRoom);

  const [inviteCode, setInviteCode] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    void refreshLobbies();
    const timer = window.setInterval(() => {
      void refreshLobbies();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [refreshLobbies]);

  const presetSourceById = useMemo(() => {
    const map = new Map<string, "builtin" | "custom">();
    for (const p of presets) {
      map.set(p.id, p.source);
    }
    return map;
  }, [presets]);

  const favoriteSet = useMemo(
    () => new Set(favoritePresetIds),
    [favoritePresetIds]
  );

  const classicLobbies = useMemo(
    () => lobbies.filter((lobby) => lobby.category !== "casino"),
    [lobbies]
  );

  const counts = useMemo(() => {
    let builtin = 0;
    let custom = 0;
    let favorites = 0;
    for (const lobby of classicLobbies) {
      const source = presetSourceById.get(lobby.presetId) ?? "builtin";
      if (source === "custom") custom += 1;
      else builtin += 1;
      if (favoriteSet.has(lobby.presetId)) favorites += 1;
    }
    return {
      all: classicLobbies.length,
      builtin,
      custom,
      favorites
    };
  }, [classicLobbies, presetSourceById, favoriteSet]);

  const filteredLobbies = useMemo(() => {
    const q = lobbySearchQuery.trim().toLowerCase();
    return classicLobbies.filter((lobby) => {
      const source = presetSourceById.get(lobby.presetId) ?? "builtin";
      if (lobbyFilterTab === "builtin" && source !== "builtin") return false;
      if (lobbyFilterTab === "custom" && source !== "custom") return false;
      if (lobbyFilterTab === "favorites" && !favoriteSet.has(lobby.presetId)) {
        return false;
      }
      if (!q) return true;
      return (
        lobby.name.toLowerCase().includes(q) ||
        lobby.presetName.toLowerCase().includes(q) ||
        lobby.hostDisplayName.toLowerCase().includes(q)
      );
    });
  }, [
    classicLobbies,
    lobbyFilterTab,
    lobbySearchQuery,
    presetSourceById,
    favoriteSet
  ]);

  const filterTabs: ReadonlyArray<{
    id: LobbyFilterTab;
    label: string;
    count: number;
    star?: boolean;
  }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "builtin", label: "Built-in", count: counts.builtin },
    { id: "custom", label: "Custom", count: counts.custom },
    { id: "favorites", label: "Favorites", count: counts.favorites, star: true }
  ];

  const handleJoinCode = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = inviteCode.trim().toUpperCase();
    if (!trimmed) return;
    await joinRoom({ inviteCode: trimmed });
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Game Lobbies
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Join an open public table, enter a 6-character invite code, or host your own room.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleJoinCode} className="flex items-center gap-2">
            <div className="relative">
              <Ticket className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                maxLength={12}
                value={inviteCode}
                onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                placeholder="INVITE CODE"
                aria-label="Invite code"
                className="w-36 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pl-9 pr-3 font-mono text-xs font-semibold uppercase tracking-widest text-[var(--text-primary)] placeholder:font-sans placeholder:tracking-normal placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={inviteCode.trim().length === 0}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] disabled:opacity-40"
            >
              Join Code
            </button>
          </form>

          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Create Room</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs + Search + Refresh */}
      <div className="mt-7 flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap items-center gap-2"
          role="tablist"
          aria-label="Filter lobbies"
        >
          {filterTabs.map((tab) => {
            const active = lobbyFilterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setLobbyFilterTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {tab.star && (
                  <Star
                    className={`h-3.5 w-3.5 ${
                      active
                        ? "fill-[var(--accent-primary)] text-[var(--accent-primary)]"
                        : ""
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {tab.label} ({tab.count})
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-56 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={lobbySearchQuery}
              onChange={(e) => setLobbySearchQuery(e.target.value)}
              placeholder="Search lobbies or games…"
              aria-label="Search lobbies"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => void refreshLobbies()}
            disabled={isLoadingLobbies}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isLoadingLobbies ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {/* Lobby Grid */}
      {filteredLobbies.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-12 text-center">
          <Users className="mx-auto h-9 w-9 text-[var(--text-muted)]/60" />
          <h2 className="mt-3 font-['Space_Grotesk'] text-lg font-semibold text-[var(--text-primary)]">
            {lobbyFilterTab === "favorites"
              ? "No open lobbies for your favorite games"
              : "No public lobbies open yet"}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {lobbyFilterTab === "favorites"
              ? "Star games in Game Studio or switch to All to browse every table."
              : "Create a table in seconds and share your invite code with friends."}
          </p>
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Host a Table</span>
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredLobbies.map((lobby) => {
            const isFull = lobby.playerCount >= lobby.maxPlayers;
            const isLive = lobby.status === "in_match";
            const isFavorite = favoriteSet.has(lobby.presetId);
            return (
              <div
                key={lobby.roomId}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition hover:border-[var(--accent-primary)]/40"
              >
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                        {lobby.presetName}
                      </span>
                      {isLive && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--status-success)]">
                          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
                          Live
                        </span>
                      )}
                      {lobby.turnTimerSeconds > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                          <Clock className="h-2.5 w-2.5 text-[var(--accent-primary)]" />
                          {lobby.turnTimerSeconds}s
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-xs font-medium text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() => toggleFavoritePreset(lobby.presetId)}
                        aria-label={
                          isFavorite
                            ? `Unfavorite ${lobby.presetName}`
                            : `Favorite ${lobby.presetName}`
                        }
                        aria-pressed={isFavorite}
                        title={
                          isFavorite
                            ? "Remove from Favorites"
                            : "Add to Favorites"
                        }
                        className={`rounded-md p-1 transition hover:bg-[var(--bg-elevated)] ${
                          isFavorite
                            ? "text-[var(--accent-primary)]"
                            : "text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${isFavorite ? "fill-[var(--accent-primary)]" : ""}`}
                        />
                      </button>
                      <span className="flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {lobby.playerCount}/{lobby.maxPlayers}
                      </span>
                      {(isLive || lobby.spectatorCount > 0) && (
                        <span
                          className="flex items-center gap-1"
                          title="Spectators watching"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {lobby.spectatorCount}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-3 truncate font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
                    {lobby.name}
                  </h3>
                  <p className="mt-1 text-xs text-[var(--text-muted)]">
                    Hosted by{" "}
                    <span className="font-medium text-[var(--text-primary)]">
                      {lobby.hostDisplayName}
                    </span>
                  </p>
                </div>

                {isLive ? (
                  <button
                    type="button"
                    onClick={() =>
                      void joinRoom({ roomId: lobby.roomId, asSpectator: true })
                    }
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--status-success)]/45 bg-[var(--status-success)]/12 px-4 py-2.5 text-sm font-semibold text-[var(--status-success)] transition hover:bg-[var(--status-success)]/22"
                  >
                    <Eye className="h-4 w-4" />
                    <span>Watch</span>
                  </button>
                ) : isFull ? (
                  <button
                    type="button"
                    onClick={() =>
                      void joinRoom({ roomId: lobby.roomId, asSpectator: true })
                    }
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
                  >
                    <Eye className="h-4 w-4" />
                    <span>Full · Watch</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void joinRoom({ roomId: lobby.roomId })}
                    className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)]"
                  >
                    <span>Join Table</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <CreateRoomModal
        isOpen={isCreateOpen}
        initialPresetId={undefined}
        onClose={() => setIsCreateOpen(false)}
      />
    </main>
  );
}
