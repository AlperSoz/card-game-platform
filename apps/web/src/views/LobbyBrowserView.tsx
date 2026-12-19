import {
  ArrowRight,
  Clock,
  Eye,
  Plus,
  RefreshCw,
  Ticket,
  Users
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { CreateRoomModal } from "../components/lobby/CreateRoomModal.js";
import { useAppStore } from "../store/useAppStore.js";

export function LobbyBrowserView() {
  const presets = useAppStore((s) => s.presets);
  const lobbies = useAppStore((s) => s.lobbies);
  const isLoadingLobbies = useAppStore((s) => s.isLoadingLobbies);
  const lobbyPresetFilter = useAppStore((s) => s.lobbyPresetFilter);
  const setLobbyPresetFilter = useAppStore((s) => s.setLobbyPresetFilter);
  const refreshLobbies = useAppStore((s) => s.refreshLobbies);
  const joinRoom = useAppStore((s) => s.joinRoom);

  const [inviteCode, setInviteCode] = useState("");
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    void refreshLobbies();
    const timer = window.setInterval(() => {
      void refreshLobbies();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [refreshLobbies]);

  const classicPresets = presets.filter((p) => p.category !== "casino");
  const classicLobbies = lobbies.filter((lobby) => lobby.category !== "casino");
  const filteredLobbies =
    lobbyPresetFilter === "all"
      ? classicLobbies
      : classicLobbies.filter((lobby) => lobby.presetId === lobbyPresetFilter);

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

      {/* Filter Pills + Refresh */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLobbyPresetFilter("all")}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              lobbyPresetFilter === "all"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            All Games ({classicLobbies.length})
          </button>
          {classicPresets.map((preset) => {
            const active = lobbyPresetFilter === preset.id;
            const count = classicLobbies.filter((l) => l.presetId === preset.id).length;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setLobbyPresetFilter(preset.id)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                {preset.name} ({count})
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => void refreshLobbies()}
          disabled={isLoadingLobbies}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoadingLobbies ? "animate-spin" : ""}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Lobby Grid */}
      {filteredLobbies.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-12 text-center">
          <Users className="mx-auto h-9 w-9 text-[var(--text-muted)]/60" />
          <h2 className="mt-3 font-['Space_Grotesk'] text-lg font-semibold text-[var(--text-primary)]">
            No public lobbies open yet
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Create a table in seconds and share your invite code with friends.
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
        initialPresetId={
          lobbyPresetFilter !== "all" ? lobbyPresetFilter : undefined
        }
        onClose={() => setIsCreateOpen(false)}
      />
    </main>
  );
}
