import { memo } from "react";
import type { PublicPlayerView } from "@talo/engine";
import type { AvatarConfig, TableReaction, TurnDeadline } from "@talo/protocol";
import { Award, Ban, Bot, WifiOff } from "lucide-react";
import { getTeamMeta } from "../../lib/team-utils.js";
import { AvatarPortrait } from "../avatar/AvatarPortrait.js";
import { SeatReactionBubble } from "../social/SeatReactionBubble.js";
import { TurnTimerBadge } from "../social/TurnTimerBadge.js";

interface OpponentSeatProps {
  player: PublicPlayerView;
  isCurrentTurn: boolean;
  isConnected: boolean;
  isBot?: boolean | undefined;
  isBotTakeover?: boolean | undefined;
  isPartner?: boolean | undefined;
  username?: string | null | undefined;
  rankTitle?: string | null | undefined;
  isLowCardAlert?: boolean | undefined;
  isSkipped?: boolean | undefined;
  isBombed?: boolean | undefined;
  turnDeadline?: TurnDeadline | null | undefined;
  reaction?: TableReaction | null | undefined;
  avatar?: AvatarConfig | null | undefined;
  onClickProfile?: ((username: string) => void) | undefined;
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

export const OpponentSeat = memo(function OpponentSeat({
  player,
  isCurrentTurn,
  isConnected,
  isBot = false,
  isBotTakeover = false,
  isPartner = false,
  username = null,
  rankTitle = null,
  isLowCardAlert = false,
  isSkipped = false,
  isBombed = false,
  turnDeadline = null,
  reaction = null,
  avatar = null,
  onClickProfile
}: OpponentSeatProps) {
  const teamMeta = getTeamMeta(player.teamId);
  const activeDeadline =
    turnDeadline && turnDeadline.playerId === player.playerId
      ? turnDeadline
      : null;

  return (
    <div
      className={`relative flex min-w-[156px] max-w-[214px] items-center gap-2.5 rounded-2xl border px-3 py-2.5 transition ${
        isBombed
          ? "animate-bounce border-[var(--status-danger)] bg-[#281519] shadow-[0_0_28px_rgba(239,68,68,0.55)]"
          : isCurrentTurn
          ? "border-[var(--accent-primary)] bg-[var(--bg-surface)] shadow-[0_0_24px_rgba(229,184,105,0.22)]"
          : teamMeta
            ? `${teamMeta.ringClass} bg-[var(--bg-surface)]/92`
            : "border-[var(--border-subtle)] bg-[var(--bg-surface)]/92"
      }`}
    >
      <SeatReactionBubble reaction={reaction} />
      {isBombed && (
        <div
          data-testid="bombed-eyes-badge"
          aria-live="assertive"
          className="pointer-events-none absolute -top-9 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-full border-2 border-[#EF4444] bg-[#FAF8F4] px-2.5 py-0.5 shadow-2xl"
        >
          <span className="inline-flex items-center gap-0.5" aria-hidden="true">
            <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#1B1E26] bg-white">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1B1E26]" />
            </span>
            <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-[#1B1E26] bg-white">
              <span className="h-1.5 w-1.5 rounded-full bg-[#1B1E26]" />
            </span>
          </span>
          <span className="font-['Space_Grotesk'] text-[11px] font-black text-[#D64550]">
            !?
          </span>
        </div>
      )}
      {isSkipped && !isBombed && (
        <span className="pointer-events-none absolute -top-3 left-1/2 z-30 -translate-x-1/2 animate-bounce whitespace-nowrap rounded-full border border-[var(--status-danger)]/60 bg-[var(--status-danger)] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow-lg">
          Skipped!
        </span>
      )}
      {/* Compact AvatarPortrait with active turn ring */}
      <div
        className={`relative h-10 w-10 shrink-0 rounded-full border transition ${
          isCurrentTurn
            ? "border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)]/35"
            : teamMeta
              ? `${teamMeta.ringClass}`
              : "border-[var(--border-subtle)]"
        }`}
      >
        <AvatarPortrait
          avatar={avatar}
          variant="compact"
          isActiveTurn={isCurrentTurn}
          className="h-full w-full rounded-full"
        />
        {(isBot || isBotTakeover) && (
          <span
            className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[var(--accent-primary)]/60 bg-[var(--bg-canvas)] text-[var(--accent-primary)]"
            title={isBotTakeover ? "Bot covering seat" : "AI Bot"}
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
          {username && onClickProfile && !isBot ? (
            <button
              type="button"
              onClick={() => onClickProfile(username)}
              className="truncate text-left text-xs font-semibold text-[var(--text-primary)] transition hover:text-[var(--accent-primary)] hover:underline"
              title={`View @${username}'s profile`}
            >
              {player.displayName}
            </button>
          ) : (
            <span className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {player.displayName}
            </span>
          )}
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-[var(--text-muted)]">
            {player.score}pt
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-1 overflow-hidden">
          {/* Card count chip */}
          <span
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
              isLowCardAlert && player.handCount === 1
                ? "animate-pulse border-[var(--status-danger)]/60 bg-[var(--status-danger)]/20 text-[#FCA5A5]"
                : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            }`}
          >
            <span className="inline-block h-2.5 w-2 rounded-[2px] border border-[var(--accent-primary)]/60 bg-[var(--bg-canvas)]" />
            {player.handCount}
            {isLowCardAlert && player.handCount === 1 ? " · 1 CARD!" : ""}
          </span>

          {rankTitle && (
            <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-md border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--accent-hover)]">
              {rankTitle}
            </span>
          )}

          {teamMeta && (
            <span
              className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${teamMeta.badgeClass}`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${teamMeta.dotClass}`} />
              {isPartner ? "Partner" : teamMeta.shortLabel}
            </span>
          )}

          {isBotTakeover ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-amber-300">
              Bot Sub
            </span>
          ) : isBot ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
              Bot
            </span>
          ) : null}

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

          {!isConnected && !isBotTakeover && (
            <span className="inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-md border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-danger)]">
              <WifiOff className="h-2.5 w-2.5" />
              Off
            </span>
          )}
        </div>

        {/* Fixed-height status line so "Thinking..." never shifts seat height */}
        <div className="mt-0.5 flex h-4 items-center justify-between gap-1.5">
          {(isBot || isBotTakeover) && isCurrentTurn ? (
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
});
