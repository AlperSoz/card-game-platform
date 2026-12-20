import type { PublicPlayerView } from "@talo/engine";
import type { TableReaction, TurnDeadline } from "@talo/protocol";
import { Award, Ban, Bot, WifiOff } from "lucide-react";
import { getTeamMeta } from "../../lib/team-utils.js";
import { SeatReactionBubble } from "../social/SeatReactionBubble.js";
import { TurnTimerBadge } from "../social/TurnTimerBadge.js";

interface OpponentSeatProps {
  player: PublicPlayerView;
  isCurrentTurn: boolean;
  isConnected: boolean;
  isBot?: boolean | undefined;
  isPartner?: boolean | undefined;
  turnDeadline?: TurnDeadline | null | undefined;
  reaction?: TableReaction | null | undefined;
}

export function getDisplayInitials(displayName: string): string {
  const words = displayName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length >= 2) {
    return `${words[0]![0]!}${words[1]![0]!}`.toUpperCase();
  }
  return displayName.trim().slice(0, 2).toUpperCase() || "?";
}

export function OpponentSeat({
  player,
  isCurrentTurn,
  isConnected,
  isBot = false,
  isPartner = false,
  turnDeadline = null,
  reaction = null
}: OpponentSeatProps) {
  const initials = getDisplayInitials(player.displayName);
  const teamMeta = getTeamMeta(player.teamId);
  const activeDeadline =
    turnDeadline && turnDeadline.playerId === player.playerId
      ? turnDeadline
      : null;

  return (
    <div
      className={`relative flex min-w-[156px] max-w-[214px] items-center gap-2.5 rounded-2xl border px-3 py-2.5 transition ${
        isCurrentTurn
          ? "border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-[0_0_24px_rgba(229,184,105,0.22)]"
          : teamMeta
            ? `${teamMeta.ringClass} bg-[var(--bg-surface)]/92`
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/92"
      }`}
    >
      <SeatReactionBubble reaction={reaction} />
      {/* Avatar with active turn ring */}
      <div
        className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
          isCurrentTurn
            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
            : teamMeta
              ? `${teamMeta.ringClass} bg-[var(--bg-elevated)] ${teamMeta.textClass}`
              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
        }`}
      >
        {initials}
        {isBot && (
          <span
            className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--accent-primary)]/60 bg-[var(--bg-canvas)] text-[var(--accent-primary)]"
            title="AI Bot"
          >
            <Bot className="h-2.5 w-2.5" aria-hidden="true" />
          </span>
        )}
        {isCurrentTurn && (
          <span
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--accent-primary)] ring-2 ring-[var(--bg-surface)]"
            aria-hidden="true"
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
            {player.displayName}
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-[var(--text-muted)]">
            {player.score}pt
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-1 overflow-hidden">
          {/* Card count chip */}
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)]">
            <span className="inline-block h-2.5 w-2 rounded-[2px] border border-[var(--accent-primary)]/60 bg-[var(--bg-canvas)]" />
            {player.handCount}
          </span>

          {teamMeta && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${teamMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${teamMeta.dotClass}`} />
              {isPartner ? "Partner" : teamMeta.shortLabel}
            </span>
          )}

          {isBot && (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              Bot
            </span>
          )}

          {player.finishedPlacement !== null && (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-[var(--status-success)]/40 bg-[var(--status-success)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-success)]">
              <Award className="h-2.5 w-2.5" />#{player.finishedPlacement}
            </span>
          )}

          {player.finishedPlacement === null && player.hasPassed && (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
              <Ban className="h-2.5 w-2.5" />
              Pass
            </span>
          )}

          {!isConnected && (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-danger)]">
              <WifiOff className="h-2.5 w-2.5" />
              Off
            </span>
          )}
        </div>

        {/* Fixed-height status line so "Thinking..." never shifts seat height */}
        <div className="mt-0.5 flex h-4 items-center justify-between gap-1.5">
          {isBot && isCurrentTurn ? (
            <span className="animate-pulse text-[10px] font-medium text-[var(--accent-hover)]">
              Thinking…
            </span>
          ) : isCurrentTurn ? (
            <span className="text-[10px] font-medium text-[var(--accent-primary)]">
              Acting…
            </span>
          ) : isPartner && player.hasPassed && player.finishedPlacement === null ? (
            <span className="text-[10px] font-medium text-[var(--text-muted)]">
              Partner passed
            </span>
          ) : (
            <span className="text-[10px] text-transparent" aria-hidden="true">
              &nbsp;
            </span>
          )}
          {activeDeadline && (
            <TurnTimerBadge deadline={activeDeadline} compact />
          )}
        </div>
      </div>
    </div>
  );
}
