import type { AvatarConfig, TableReaction, TurnDeadline } from "@talo/protocol";
import { Award, Ban, Bot, WifiOff } from "lucide-react";
import { memo, useEffect, useState, type ReactNode } from "react";
import { getTeamMeta } from "../../lib/team-utils.js";
import { SeatReactionBubble } from "../social/SeatReactionBubble.js";
import { TurnTimerBadge } from "../social/TurnTimerBadge.js";

export interface LoungeSeatViewModel {
  id: string;
  displayName: string;
  avatar: AvatarConfig;
  isDealer?: boolean | undefined;
  isCurrentTurn: boolean;
  isConnected?: boolean | undefined;
  isBot?: boolean | undefined;
  isBotTakeover?: boolean | undefined;
  isPartner?: boolean | undefined;
  teamId?: string | null | undefined;
  username?: string | null | undefined;
  /** Compact metric shown inside the slim pill (e.g. "14" cards or "980" chips) */
  primaryMetric: string;
  /** Optional inline chip badge (e.g. "D", "SB", "BB", "ALL-IN", "#1") */
  inlineTag?: string | undefined;
  isFoldedOrPassed?: boolean | undefined;
  isLowCardAlert?: boolean | undefined;
  isSkipped?: boolean | undefined;
  isBombed?: boolean | undefined;
  bombedNonce?: number | undefined;
  handCount: number;
  chipBet?: number | undefined;
  chipStack?: number | undefined;
  isPeeking?: boolean | undefined;
  restingHands?: boolean | undefined;
  lastActionNonce?: number | undefined;
  /** Hover/click popover detail fields (never cluttering the 3D chest area) */
  secondarySummary?: string | undefined;
  rankTitle?: string | null | undefined;
  finishedPlacement?: number | null | undefined;
  turnDeadline?: TurnDeadline | null | undefined;
  reaction?: TableReaction | null | undefined;
  /** Optional revealed showdown cards strip displayed compactly below the pill */
  revealedContent?: ReactNode | undefined;
  /** Keep revealedContent hidden until hover/tap even when the player pill is visible by default (e.g. Blackjack bets on desktop) */
  revealContentOnHoverOnly?: boolean | undefined;
  onClickProfile?: ((username: string) => void) | undefined;
}

export interface LoungeSeatOverlayProps {
  seats: readonly LoungeSeatViewModel[];
  registerPillRef: (id: string, el: HTMLDivElement | null) => void;
  fallbackMode?: boolean | undefined;
  /** When true (mobile viewports), hide overhead pills until the player's hitbox is hovered/tapped */
  hoverOnlyPills?: boolean | undefined;
}

/**
 * Slim Liar's Bar-style floating overhead nameplates projected live above each
 * seated 3D character's head. Hovering/clicking reveals full score/rank details
 * without ever placing bulky boxes over the characters' outfits.
 */
export const LoungeSeatOverlay = memo(function LoungeSeatOverlay({
  seats,
  registerPillRef,
  fallbackMode = false,
  hoverOnlyPills = false
}: LoungeSeatOverlayProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [tappedId, setTappedId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!expandedId && !tappedId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setExpandedId(null);
        setTappedId(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [expandedId, tappedId]);

  return (
    <div
      className={
        fallbackMode
          ? "relative z-20 flex flex-wrap items-center justify-center gap-2 px-3 pt-4"
          : "pointer-events-none absolute inset-0 z-[22] overflow-hidden"
      }
      data-testid="lounge-seat-overlay"
    >
      {seats.map((seat) => {
        const isExpanded = expandedId === seat.id;
        const isHoveredOrTapped =
          hoveredId === seat.id || tappedId === seat.id || isExpanded;
        const showPill =
          fallbackMode || !hoverOnlyPills || isHoveredOrTapped;
        const showRevealedContent = seat.revealContentOnHoverOnly
          ? isHoveredOrTapped
          : showPill;
        const teamMeta = getTeamMeta(seat.teamId ?? null);
        const activeDeadline =
          seat.turnDeadline && seat.turnDeadline.playerId === seat.id
            ? seat.turnDeadline
            : null;
        const isConnected = seat.isConnected ?? true;

        return (
          <div
            key={seat.id}
            ref={(el) => registerPillRef(seat.id, el)}
            data-seat-pill={seat.id}
            data-pill-visible={showPill ? "true" : "false"}
            data-dealer-bust={seat.isDealer ? "true" : undefined}
            className={
              fallbackMode
                ? "pointer-events-auto relative flex flex-col items-center"
                : "pointer-events-none absolute left-0 top-0 flex flex-col items-center will-change-transform"
            }
            style={
              fallbackMode
                ? undefined
                : {
                    left: "0",
                    top: "0",
                    opacity: 0,
                    visibility: "hidden",
                    transform: "translate(-50%, -100%)"
                  }
            }
          >
            {!fallbackMode && (
              <div
                data-seat-hitbox={seat.id}
                role="button"
                tabIndex={-1}
                aria-label={`Inspect ${seat.displayName}`}
                onMouseEnter={() => setHoveredId(seat.id)}
                onMouseLeave={() =>
                  setHoveredId((c) => (c === seat.id ? null : c))
                }
                onClick={(e) => {
                  e.stopPropagation();
                  setTappedId((c) => (c === seat.id ? null : seat.id));
                }}
                className="pointer-events-auto absolute left-1/2 top-full h-24 w-24 -translate-x-1/2 cursor-pointer rounded-2xl bg-transparent sm:h-36 sm:w-28"
              />
            )}

            <SeatReactionBubble reaction={seat.reaction} />

            {seat.isBombed && (
              <div
                data-testid="bombed-eyes-badge-3d"
                aria-live="assertive"
                className="pointer-events-none mb-1 flex animate-bounce items-center gap-1 whitespace-nowrap rounded-full border-2 border-[#EF4444] bg-[#FAF8F4] px-2.5 py-0.5 shadow-2xl"
              >
                <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                  <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border-[1.5px] border-[#1B1E26] bg-white">
                    <span className="h-1 w-1 rounded-full bg-[#1B1E26]" />
                  </span>
                  <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full border-[1.5px] border-[#1B1E26] bg-white">
                    <span className="h-1 w-1 rounded-full bg-[#1B1E26]" />
                  </span>
                </span>
                <span className="font-['Space_Grotesk'] text-[10px] font-black text-[#D64550]">
                  !?
                </span>
              </div>
            )}

            {seat.isSkipped && !seat.isBombed && (
              <span className="pointer-events-none mb-1 animate-bounce whitespace-nowrap rounded-full border border-[var(--status-danger)]/60 bg-[var(--status-danger)] px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow-lg">
                Skipped!
              </span>
            )}

            {/* Slim single-line overhead pill — revealed only on hover/tap in 3D mode */}
            <div
              onMouseEnter={() => setHoveredId(seat.id)}
              onMouseLeave={() =>
                setHoveredId((c) => (c === seat.id ? null : c))
              }
              className={`flex flex-col items-center transition-all duration-150 ${
                showPill
                  ? "pointer-events-auto translate-y-0 opacity-100"
                  : "pointer-events-none translate-y-1 opacity-0"
              }`}
            >
              {seat.isDealer ? (
                <div
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-[var(--accent-primary)]/60 bg-[#12141a]/90 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)] shadow-lg backdrop-blur-md sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]"
                >
                  {seat.inlineTag && (
                    <span className="rounded bg-[var(--accent-primary)] px-1 py-0.5 text-[8px] font-black uppercase leading-none text-[var(--accent-contrast)]">
                      {seat.inlineTag}
                    </span>
                  )}
                  <span className="max-w-[68px] truncate sm:max-w-[116px]">{seat.displayName}</span>
                  {seat.primaryMetric && (
                    <>
                      <span className="opacity-35" aria-hidden="true">
                        ·
                      </span>
                      <span className="font-mono text-[9px] font-bold text-[var(--text-primary)] sm:text-[10px]">
                        {seat.primaryMetric}
                      </span>
                    </>
                  )}
                </div>
              ) : (
              <button
                type="button"
                tabIndex={fallbackMode ? 0 : -1}
                onClick={() => setExpandedId((cur) => (cur === seat.id ? null : seat.id))}
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? `seat-dialog-${seat.id}` : undefined}
                className={`group inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-semibold shadow-lg backdrop-blur-md transition sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px] ${
                  seat.isCurrentTurn
                    ? "border-[var(--accent-primary)] bg-[#14171f]/95 text-[var(--text-primary)] shadow-[0_0_20px_rgba(229,184,105,0.4)]"
                    : seat.isFoldedOrPassed
                      ? "border-[var(--border-subtle)]/75 bg-[#101218]/90 text-[var(--text-muted)]"
                      : teamMeta
                        ? `${teamMeta.ringClass} bg-[#12141a]/88 text-[var(--text-primary)]`
                        : "border-[var(--accent-primary)]/35 bg-[#12141a]/88 text-[var(--text-primary)] hover:border-[var(--accent-primary)]/75"
                }`}
              >
                {seat.isCurrentTurn && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[var(--accent-primary)] sm:h-2 sm:w-2"
                    aria-hidden="true"
                  />
                )}

                {seat.inlineTag && (
                  <span
                    className={
                      seat.inlineTag === "FOLD"
                        ? "rounded border border-[var(--status-danger)]/45 bg-[#2a1d22] px-1 py-0.5 text-[7px] font-black uppercase leading-none text-[#FCA5A5] sm:text-[8px]"
                        : "rounded bg-[var(--accent-primary)] px-1 py-0.5 text-[7px] font-black uppercase leading-none text-[var(--accent-contrast)] sm:text-[8px]"
                    }
                  >
                    {seat.inlineTag}
                  </span>
                )}

                <span className="max-w-[66px] truncate sm:max-w-[116px]">{seat.displayName}</span>

                <span className="opacity-35" aria-hidden="true">
                  ·
                </span>
                <span
                  className={`font-mono text-[9px] font-bold sm:text-[10px] ${
                    seat.isLowCardAlert
                      ? "animate-pulse text-[#FCA5A5]"
                      : "text-[var(--accent-primary)]"
                  }`}
                >
                  {seat.primaryMetric}
                </span>

                {seat.finishedPlacement !== null && seat.finishedPlacement !== undefined && (
                  <span className="inline-flex items-center gap-0.5 text-[9px] font-bold text-[var(--status-success)]">
                    <Award className="h-2.5 w-2.5" />#{seat.finishedPlacement}
                  </span>
                )}

                {seat.isFoldedOrPassed && (
                  <Ban className="h-2.5 w-2.5 text-[var(--text-muted)]" aria-label="Passed or Folded" />
                )}

                {!isConnected && !seat.isBotTakeover && (
                  <WifiOff className="h-2.5 w-2.5 text-[var(--status-danger)]" aria-label="Disconnected" />
                )}

                {activeDeadline && (
                  <TurnTimerBadge deadline={activeDeadline} compact />
                )}
              </button>
              )}

              {/* Tiny status micro-pill only when acting */}
              {!seat.isDealer && seat.isCurrentTurn && (seat.isBot || seat.isBotTakeover) && (
                <span className="mt-0.5 animate-pulse rounded-full bg-black/70 px-1.5 py-0.5 text-[8px] font-semibold text-[var(--accent-hover)]">
                  Thinking…
                </span>
              )}

              {/* Revealed cards/bets strip (e.g. Poker Showdown / Blackjack tablemate hand/bet) */}
              {showRevealedContent && seat.revealedContent && (
                <div className="mt-1">{seat.revealedContent}</div>
              )}

              {/* Hover / Click compact detail popover */}
              {isExpanded && !seat.isDealer && (
                <div
                  id={`seat-dialog-${seat.id}`}
                  role="dialog"
                  aria-label={`${seat.displayName} details`}
                  className="mt-1 flex min-w-[152px] flex-col gap-1 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)]/95 p-2 text-left text-[10px] shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center justify-between gap-2">
                    {seat.username && seat.onClickProfile && !seat.isBot ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          seat.onClickProfile!(seat.username!);
                        }}
                        className="font-bold text-[var(--accent-primary)] hover:underline"
                      >
                        @{seat.username}
                      </button>
                    ) : (
                      <span className="font-bold text-[var(--text-primary)]">
                        {seat.displayName}
                      </span>
                    )}
                    {(seat.isBot || seat.isBotTakeover) && (
                      <span className="inline-flex items-center gap-0.5 rounded border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-1 py-0.5 text-[8px] font-bold uppercase text-[var(--accent-primary)]">
                        <Bot className="h-2.5 w-2.5" />
                        {seat.isBotTakeover ? "Sub" : "Bot"}
                      </span>
                    )}
                  </div>

                  {seat.secondarySummary && (
                    <span className="font-mono text-[var(--text-muted)]">
                      {seat.secondarySummary}
                    </span>
                  )}

                  <div className="flex flex-wrap gap-1">
                    {seat.rankTitle && (
                      <span className="rounded border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-1.5 py-0.5 text-[8px] font-bold uppercase text-[var(--accent-hover)]">
                        {seat.rankTitle}
                      </span>
                    )}
                    {teamMeta && (
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[8px] font-semibold ${teamMeta.badgeClass}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${teamMeta.dotClass}`} />
                        {seat.isPartner ? "Partner" : teamMeta.shortLabel}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});
