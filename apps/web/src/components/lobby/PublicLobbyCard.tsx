import type { PublicLobbySummary } from "@talo/protocol";
import { ArrowRight, Clock, Eye, Star, Users } from "lucide-react";

interface PublicLobbyCardProps {
  lobby: PublicLobbySummary;
  isFavorite: boolean;
  isFriendTable?: boolean | undefined;
  onToggleFavorite: (presetId: string) => void;
  onJoin: (roomId: string) => void;
  onWatch: (roomId: string) => void;
  compact?: boolean;
}

export function PublicLobbyCard({
  lobby,
  isFavorite,
  isFriendTable = false,
  onToggleFavorite,
  onJoin,
  onWatch,
  compact = false
}: PublicLobbyCardProps) {
  const isFull = lobby.playerCount >= lobby.maxPlayers;
  const isLive = lobby.status === "in_match";

  return (
    <div
      className={`flex flex-col justify-between rounded-2xl border bg-[var(--bg-surface)] p-5 transition ${
        isFriendTable
          ? "border-[var(--accent-primary)]/55 shadow-[0_0_20px_rgba(229,184,105,0.08)] hover:border-[var(--accent-primary)]/80"
          : "border-[var(--border-subtle)] hover:border-[var(--accent-primary)]/40"
      }`}
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {isFriendTable && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/18 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                Friend
              </span>
            )}
            <span className="rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
              {lobby.presetName}
            </span>
            {isLive && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--status-success)]">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
                Live
              </span>
            )}
            {lobby.teamsEnabled && (
              <span className="rounded-full border border-sky-400/40 bg-sky-500/12 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                2v2
              </span>
            )}
            {lobby.requiresApproval && (
              <span className="rounded-full border border-amber-400/40 bg-amber-500/12 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                Approval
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
              onClick={() => onToggleFavorite(lobby.presetId)}
              aria-label={
                isFavorite
                  ? `Unfavorite ${lobby.presetName}`
                  : `Favorite ${lobby.presetName}`
              }
              aria-pressed={isFavorite}
              title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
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
          {lobby.botCount > 0 && (
            <span>
              {" "}· {Math.max(0, lobby.playerCount - lobby.botCount)}H / {lobby.botCount}B
            </span>
          )}
        </p>
        {lobby.summaryTags && lobby.summaryTags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {lobby.summaryTags.map((tag) => (
              <span
                key={tag}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {isLive ? (
        lobby.requiresApproval && lobby.botCount > 0 ? (
          <div className={`${compact ? "mt-4" : "mt-5"} flex gap-2`}>
            <button
              type="button"
              onClick={() => onJoin(lobby.roomId)}
              className={`${compact ? "py-2 text-xs" : "py-2.5 text-sm"} flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14 px-3 font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)]`}
            >
              <span>Request Seat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onWatch(lobby.roomId)}
              className={`${compact ? "py-2 text-xs" : "py-2.5 text-sm"} inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--status-success)]/45 bg-[var(--status-success)]/12 px-3 font-semibold text-[var(--status-success)] transition hover:bg-[var(--status-success)]/22`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Watch</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onWatch(lobby.roomId)}
            className={`${compact ? "mt-4 py-2 text-xs" : "mt-5 py-2.5 text-sm"} flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--status-success)]/45 bg-[var(--status-success)]/12 px-4 font-semibold text-[var(--status-success)] transition hover:bg-[var(--status-success)]/22`}
          >
            <Eye className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
            <span>Watch</span>
          </button>
        )
      ) : isFull ? (
        <button
          type="button"
          onClick={() => onWatch(lobby.roomId)}
          className={`${compact ? "mt-4 py-2 text-xs" : "mt-5 py-2.5 text-sm"} flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]`}
        >
          <Eye className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
          <span>Full · Watch</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onJoin(lobby.roomId)}
          className={`${compact ? "mt-4 py-2 text-xs" : "mt-5 py-2.5 text-sm"} flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-primary)] hover:text-[var(--accent-contrast)]`}
        >
          <span>{compact ? "Join Seat" : "Join Table"}</span>
          <ArrowRight className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
        </button>
      )}
    </div>
  );
}
