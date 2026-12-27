import {
  Bot,
  Coins,
  Plus,
  RefreshCw,
  Search,
  Spade,
  Star,
  Ticket,
  Users
} from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { CreateRoomModal } from "../components/lobby/CreateRoomModal.js";
import { PublicLobbyCard } from "../components/lobby/PublicLobbyCard.js";
import { useAppStore, type LobbyFilterTab } from "../store/useAppStore.js";

const QUICK_PLAY_MODES = [
  {
    id: "murlan-solo",
    presetId: "murlan",
    label: "Murlan",
    hint: "Climbing combos & bombs vs 3 bots",
    botCount: 3,
    teams: false,
    category: "classic"
  },
  {
    id: "murlan-2v2",
    presetId: "murlan",
    label: "2v2 Murlan",
    hint: "Team partner play vs bots",
    botCount: 3,
    teams: true,
    category: "classic"
  },
  {
    id: "color-rush",
    presetId: "color_rush",
    label: "Color Rush",
    hint: "Fast wild, +4 & action shedding",
    botCount: 3,
    teams: false,
    category: "classic"
  },
  {
    id: "crazy-eights",
    presetId: "crazy_eights",
    label: "Crazy Eights",
    hint: "Wild 8s & action shedding",
    botCount: 3,
    teams: false,
    category: "classic"
  },
  {
    id: "president",
    presetId: "president",
    label: "President",
    hint: "Climb 3 to 2 & pile clears",
    botCount: 3,
    teams: false,
    category: "classic"
  },
  {
    id: "blackjack",
    presetId: "blackjack",
    label: "Blackjack",
    hint: "Solo vs the House Dealer",
    botCount: 0,
    teams: false,
    category: "casino"
  },
  {
    id: "texas-holdem",
    presetId: "texas_holdem",
    label: "Texas Hold'em",
    hint: "No-Limit table vs 3 bots",
    botCount: 3,
    teams: false,
    category: "casino"
  }
] as const;

export function LobbyBrowserView() {
  const presets = useAppStore((s) => s.presets);
  const lobbies = useAppStore((s) => s.lobbies);
  const isLoadingLobbies = useAppStore((s) => s.isLoadingLobbies);
  const lobbyFilterTab = useAppStore((s) => s.lobbyFilterTab);
  const lobbySearchQuery = useAppStore((s) => s.lobbySearchQuery);
  const favoritePresetIds = useAppStore((s) => s.favoritePresetIds);
  const friends = useAppStore((s) => s.friends);
  const setLobbyFilterTab = useAppStore((s) => s.setLobbyFilterTab);
  const setLobbySearchQuery = useAppStore((s) => s.setLobbySearchQuery);
  const toggleFavoritePreset = useAppStore((s) => s.toggleFavoritePreset);
  const refreshLobbies = useAppStore((s) => s.refreshLobbies);
  const subscribeLobbyBrowser = useAppStore((s) => s.subscribeLobbyBrowser);
  const unsubscribeLobbyBrowser = useAppStore((s) => s.unsubscribeLobbyBrowser);
  const activeHumanPlayers = useAppStore((s) => s.activeHumanPlayers);
  const joinRoom = useAppStore((s) => s.joinRoom);
  const createRoom = useAppStore((s) => s.createRoom);
  const setTeamsEnabled = useAppStore((s) => s.setTeamsEnabled);
  const autoBalanceTeams = useAppStore((s) => s.autoBalanceTeams);
  const startMatch = useAppStore((s) => s.startMatch);

  const [inviteCode, setInviteCode] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [launchingModeId, setLaunchingModeId] = useState<string | null>(null);
  const [openHybridTable, setOpenHybridTable] = useState(true);

  const handleQuickPlay = async (mode: (typeof QUICK_PLAY_MODES)[number]) => {
    if (launchingModeId) return;
    setLaunchingModeId(mode.id);
    try {
      const visibility = openHybridTable ? "public" : "private";
      const created = await createRoom({
        name: openHybridTable ? `${mode.label} Table` : `${mode.label} Solo`,
        presetId: mode.presetId,
        visibility,
        requiresApproval: openHybridTable,
        teamsEnabled: mode.teams,
        botCount: mode.botCount,
        botDifficulty: "standard"
      });
      if (created) {
        if (mode.teams) {
          await setTeamsEnabled(true);
          await autoBalanceTeams();
        }
        await startMatch();
      }
    } finally {
      setLaunchingModeId(null);
    }
  };

  useEffect(() => {
    subscribeLobbyBrowser();
    void refreshLobbies();
    const timer = window.setInterval(() => {
      void refreshLobbies();
    }, 15_000);
    return () => {
      unsubscribeLobbyBrowser();
      window.clearInterval(timer);
    };
  }, [refreshLobbies, subscribeLobbyBrowser, unsubscribeLobbyBrowser]);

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

  const friendIdSet = useMemo(
    () => new Set(friends.map((f) => f.playerId)),
    [friends]
  );

  const isLobbyWithFriend = useMemo(
    () => (lobby: (typeof lobbies)[number]) =>
      (lobby.hostPlayerId !== undefined && friendIdSet.has(lobby.hostPlayerId)) ||
      (lobby.seatedPlayerIds ?? []).some((id) => friendIdSet.has(id)),
    [friendIdSet]
  );

  const classicLobbies = useMemo(
    () => lobbies.filter((lobby) => lobby.category !== "casino"),
    [lobbies]
  );

  const counts = useMemo(() => {
    let builtin = 0;
    let custom = 0;
    let favorites = 0;
    let friendCount = 0;
    for (const lobby of classicLobbies) {
      const source = presetSourceById.get(lobby.presetId) ?? "builtin";
      if (source === "custom") custom += 1;
      else builtin += 1;
      if (favoriteSet.has(lobby.presetId)) favorites += 1;
      if (isLobbyWithFriend(lobby)) friendCount += 1;
    }
    return {
      all: classicLobbies.length,
      friends: friendCount,
      builtin,
      custom,
      favorites
    };
  }, [classicLobbies, presetSourceById, favoriteSet, isLobbyWithFriend]);

  const filteredLobbies = useMemo(() => {
    const q = lobbySearchQuery.trim().toLowerCase();
    const matched = classicLobbies.filter((lobby) => {
      const source = presetSourceById.get(lobby.presetId) ?? "builtin";
      if (lobbyFilterTab === "friends" && !isLobbyWithFriend(lobby)) {
        return false;
      }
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
    // Always pin friends' tables to the top!
    return [...matched].sort((a, b) => {
      const aFriend = isLobbyWithFriend(a) ? 1 : 0;
      const bFriend = isLobbyWithFriend(b) ? 1 : 0;
      return bFriend - aFriend;
    });
  }, [
    classicLobbies,
    lobbyFilterTab,
    lobbySearchQuery,
    presetSourceById,
    favoriteSet,
    isLobbyWithFriend
  ]);

  const filterTabs: ReadonlyArray<{
    id: LobbyFilterTab;
    label: string;
    count: number;
    star?: boolean;
  }> = [
    { id: "all", label: "All", count: counts.all },
    { id: "friends", label: "Friends", count: counts.friends },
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
            {activeHumanPlayers > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-[var(--status-success)]/35 bg-[var(--status-success)]/12 px-2 py-0.5 text-[11px] font-semibold text-[var(--status-success)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
                {activeHumanPlayers} online
              </span>
            )}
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

      {/* Quick Play vs Bots Strip */}
      <section
        aria-label="Quick Play vs Bots"
        className="mt-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 p-4"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-[var(--accent-primary)]" />
            <h2 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
              Quick Play vs Bots
            </h2>
            <span className="hidden text-[11px] text-[var(--text-muted)] sm:inline">
              Instant 1-click tables
            </span>
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 px-3 py-1 text-[11px] text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={openHybridTable}
              onChange={(e) => setOpenHybridTable(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
            />
            <span className={openHybridTable ? "font-semibold text-[var(--accent-primary)]" : ""}>
              Open Table (Host Approves)
            </span>
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
          {QUICK_PLAY_MODES.map((mode) => {
            const busy = launchingModeId === mode.id;
            const disabled = launchingModeId !== null;
            return (
              <button
                key={mode.id}
                type="button"
                disabled={disabled}
                onClick={() => void handleQuickPlay(mode)}
                className="group flex flex-col justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-3 text-left transition hover:border-[var(--accent-primary)]/60 hover:bg-[var(--accent-primary)]/10 disabled:opacity-55"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="font-['Space_Grotesk'] text-xs font-bold text-[var(--text-primary)] group-hover:text-[var(--accent-primary)]">
                    {busy ? "Starting…" : mode.label}
                  </span>
                  {mode.category === "casino" ? (
                    <Coins className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                  ) : (
                    <Spade className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
                  )}
                </div>
                <span className="mt-1 text-[10px] leading-snug text-[var(--text-muted)]">
                  {mode.hint}
                </span>
              </button>
            );
          })}
        </div>
      </section>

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
            aria-label="Refresh lobbies"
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
            {lobbyFilterTab === "friends"
              ? "No friends at open tables right now"
              : lobbyFilterTab === "favorites"
                ? "No open lobbies for your favorite games"
                : "No public lobbies open yet"}
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {lobbyFilterTab === "friends"
              ? "Add friends by username to see their public tables pinned here automatically."
              : lobbyFilterTab === "favorites"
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
          {filteredLobbies.map((lobby) => (
            <PublicLobbyCard
              key={lobby.roomId}
              lobby={lobby}
              isFavorite={favoriteSet.has(lobby.presetId)}
              isFriendTable={isLobbyWithFriend(lobby)}
              onToggleFavorite={toggleFavoritePreset}
              onJoin={(roomId) => void joinRoom({ roomId })}
              onWatch={(roomId) =>
                void joinRoom({ roomId, asSpectator: true })
              }
            />
          ))}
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
