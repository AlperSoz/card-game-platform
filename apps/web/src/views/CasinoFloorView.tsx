import type { BotDifficulty, PresetSummary } from "@talo/protocol";
import {
  ArrowRight,
  Bot,
  Clock,
  Coins,
  Eye,
  Minus,
  Plus,
  RefreshCw,
  Spade,
  Star,
  Ticket,
  Users
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { useAppStore } from "../store/useAppStore.js";

interface CasinoTableCardProps {
  preset: PresetSummary;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onQuickSeat: (botCount: number, difficulty: BotDifficulty) => void;
  onHostTable: () => void;
  onPreview: () => void;
}

function CasinoGameCard({
  preset,
  isFavorite,
  onToggleFavorite,
  onQuickSeat,
  onHostTable,
  onPreview
}: CasinoTableCardProps) {
  const minBots = Math.max(0, preset.minPlayers - 1);
  const maxBots = Math.max(minBots, preset.maxPlayers - 1);
  const defaultBots = preset.minPlayers === 1 ? 0 : Math.min(2, maxBots);

  const [botCount, setBotCount] = useState(defaultBots);
  const [difficulty, setDifficulty] = useState<BotDifficulty>("standard");

  const isSolo = botCount === 0;
  const seatSummary = isSolo
    ? "Solo vs Dealer"
    : `You + ${botCount} AI Bot${botCount === 1 ? "" : "s"}`;

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-[var(--accent-primary)]/30 bg-[var(--bg-surface)] p-6 shadow-xl transition hover:border-[var(--accent-primary)]/60">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            <Coins className="h-3 w-3" />
            Virtual Chips
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={
                isFavorite
                  ? `Unfavorite ${preset.name}`
                  : `Favorite ${preset.name}`
              }
              aria-pressed={isFavorite}
              title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
              className={`rounded-lg p-1.5 transition hover:bg-[var(--bg-elevated)] ${
                isFavorite
                  ? "text-[var(--accent-primary)]"
                  : "text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
              }`}
            >
              <Star
                className={`h-4 w-4 ${isFavorite ? "fill-[var(--accent-primary)]" : ""}`}
              />
            </button>
            <span className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <Users className="h-3.5 w-3.5" />
              {preset.minPlayers}–{preset.maxPlayers} seats
            </span>
          </div>
        </div>

        <h2 className="mt-4 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {preset.name}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-muted)]">
          {preset.description}
        </p>

        {/* Quick Seat Config */}
        <div className="mt-5 space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Bot className="h-4 w-4 text-[var(--accent-primary)]" />
              <div>
                <span className="block text-xs font-semibold text-[var(--text-primary)]">
                  Quick Seat
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {seatSummary}
                </span>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1">
              <button
                type="button"
                aria-label={`Remove bot from ${preset.name}`}
                disabled={botCount <= minBots}
                onClick={() => setBotCount((c) => Math.max(minBots, c - 1))}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-35"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-7 text-center font-mono text-xs font-bold text-[var(--text-primary)]">
                {botCount}
              </span>
              <button
                type="button"
                aria-label={`Add bot to ${preset.name}`}
                disabled={botCount >= maxBots}
                onClick={() => setBotCount((c) => Math.min(maxBots, c + 1))}
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-35"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {botCount > 0 && (
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-xs">
              <span className="text-[var(--text-muted)]">Bot Difficulty</span>
              <div className="inline-flex gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                {(["casual", "standard"] as const).map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    aria-pressed={difficulty === diff}
                    onClick={() => setDifficulty(diff)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                      difficulty === diff
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => onQuickSeat(botCount, difficulty)}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
        >
          <Spade className="h-4 w-4" />
          <span>Quick Seat</span>
        </button>

        <button
          type="button"
          onClick={onHostTable}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60"
        >
          <Plus className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          <span>Host Table</span>
        </button>

        <button
          type="button"
          onClick={onPreview}
          className="inline-flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5 text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
          aria-label={`Inspect ${preset.name} rules`}
          title="Inspect rules"
        >
          <Eye className="h-4 w-4" />
        </button>
      </div>
    </article>
  );
}

export function CasinoFloorView() {
  const presets = useAppStore((s) => s.presets);
  const lobbies = useAppStore((s) => s.lobbies);
  const favoritePresetIds = useAppStore((s) => s.favoritePresetIds);
  const toggleFavoritePreset = useAppStore((s) => s.toggleFavoritePreset);
  const isLoadingLobbies = useAppStore((s) => s.isLoadingLobbies);
  const refreshLobbies = useAppStore((s) => s.refreshLobbies);
  const joinRoom = useAppStore((s) => s.joinRoom);
  const quickSeatCasino = useAppStore((s) => s.quickSeatCasino);
  const openHostModalForPreset = useAppStore((s) => s.openHostModalForPreset);
  const openPresetPreview = useAppStore((s) => s.openPresetPreview);

  const [inviteCode, setInviteCode] = useState("");

  useEffect(() => {
    void refreshLobbies();
    const timer = window.setInterval(() => {
      void refreshLobbies();
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [refreshLobbies]);

  const casinoPresets = presets.filter((p) => p.category === "casino");
  const casinoLobbies = lobbies.filter((l) => l.category === "casino");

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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
            <Coins className="h-3 w-3" />
            Virtual Chips · Play Money Only
          </span>
          <h1 className="mt-2 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Casino Floor
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Take a quick seat against AI bots and the Dealer, or host a private table with custom blinds and chip stacks.
          </p>
        </div>

        <form onSubmit={handleJoinCode} className="flex items-center gap-2">
          <div className="relative">
            <Ticket className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              maxLength={12}
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
              placeholder="TABLE CODE"
              aria-label="Casino table invite code"
              className="w-36 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2.5 pl-9 pr-3 font-mono text-xs font-semibold uppercase tracking-widest text-[var(--text-primary)] placeholder:font-sans placeholder:tracking-normal placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={inviteCode.trim().length === 0}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] disabled:opacity-40"
          >
            Join Table
          </button>
        </form>
      </div>

      {/* Featured Casino Games */}
      <section className="mt-7 grid gap-5 md:grid-cols-2">
        {casinoPresets.map((preset) => (
          <CasinoGameCard
            key={preset.id}
            preset={preset}
            isFavorite={favoritePresetIds.includes(preset.id)}
            onToggleFavorite={() => toggleFavoritePreset(preset.id)}
            onQuickSeat={(botCount, difficulty) =>
              void quickSeatCasino(preset.id, {
                presetName: preset.name,
                botCount,
                difficulty
              })
            }
            onHostTable={() => openHostModalForPreset(preset.id)}
            onPreview={() => void openPresetPreview(preset.id)}
          />
        ))}
      </section>

      {/* Live Public Casino Tables */}
      <section className="mt-10">
        <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            Open Casino Tables ({casinoLobbies.length})
          </h2>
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

        {casinoLobbies.length === 0 ? (
          <div className="mt-5 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-8 text-center text-sm text-[var(--text-muted)]">
            No public casino tables open right now. Hit <strong>Quick Seat</strong> or <strong>Host Table</strong> above to open one.
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {casinoLobbies.map((lobby) => {
              const isFull = lobby.playerCount >= lobby.maxPlayers;
              const isLive = lobby.status === "in_match";
              return (
                <div
                  key={lobby.roomId}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition hover:border-[var(--accent-primary)]/40"
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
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
                      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <button
                          type="button"
                          onClick={() => toggleFavoritePreset(lobby.presetId)}
                          aria-label={
                            favoritePresetIds.includes(lobby.presetId)
                              ? `Unfavorite ${lobby.presetName}`
                              : `Favorite ${lobby.presetName}`
                          }
                          aria-pressed={favoritePresetIds.includes(
                            lobby.presetId
                          )}
                          className={`rounded-md p-1 transition hover:bg-[var(--bg-elevated)] ${
                            favoritePresetIds.includes(lobby.presetId)
                              ? "text-[var(--accent-primary)]"
                              : "text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
                          }`}
                        >
                          <Star
                            className={`h-3.5 w-3.5 ${
                              favoritePresetIds.includes(lobby.presetId)
                                ? "fill-[var(--accent-primary)]"
                                : ""
                            }`}
                          />
                        </button>
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" />
                          {lobby.playerCount}/{lobby.maxPlayers}
                        </span>
                        {(isLive || lobby.spectatorCount > 0) && (
                          <span className="flex items-center gap-1">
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
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--status-success)]/45 bg-[var(--status-success)]/12 px-4 py-2 text-xs font-semibold text-[var(--status-success)] transition hover:bg-[var(--status-success)]/22"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Watch</span>
                    </button>
                  ) : isFull ? (
                    <button
                      type="button"
                      onClick={() =>
                        void joinRoom({ roomId: lobby.roomId, asSpectator: true })
                      }
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Full · Watch</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void joinRoom({ roomId: lobby.roomId })}
                      className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)]"
                    >
                      <span>Join Seat</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
