import {
  BookOpen,
  DoorOpen,
  Eye,
  MessageSquare,
  RotateCcw,
  RotateCw,
  ScrollText,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { PendingJoinRequestsBanner } from "../components/lobby/PendingJoinRequestsBanner.js";
import {
  getQuickReactionLabel,
  QuickReactionsBar
} from "../components/social/QuickReactionsBar.js";
import { TurnTimerBadge } from "../components/social/TurnTimerBadge.js";
import { ActionBar } from "../components/table/ActionBar.js";
import { CardExchangePanel } from "../components/table/CardExchangePanel.js";
import { CenterPile } from "../components/table/CenterPile.js";
import { MatchResultsOverlay } from "../components/table/MatchResultsOverlay.js";
import { OpponentSeat } from "../components/table/OpponentSeat.js";
import { PlayerHand } from "../components/table/PlayerHand.js";
import type { TableInfoTab } from "../components/table/TableInfoDrawer.js";
import { WildPickerModal } from "../components/table/WildPickerModal.js";
import { useFocusTrap } from "../hooks/useFocusTrap.js";
import { useTableShortcuts } from "../hooks/useTableShortcuts.js";
import {
  formatActivityLogEntry,
  getDeclarationChoices,
  getHighestRankCardIds,
  getOpeningRequiredCardId,
  getWildDeclarationTarget,
  isColorOnlyHand,
  orderOpponentsRelativeToViewer,
  sortHand,
  type HandSortMode
} from "../lib/hand-utils.js";
import {
  getOpponentSeatPositions,
  getSeatAnchorStyle
} from "../lib/table-layout.js";
import { getTeamMeta } from "../lib/team-utils.js";
import { useAppStore } from "../store/useAppStore.js";

const BlackjackTable = lazy(() =>
  import("../components/casino/BlackjackTable.js").then((m) => ({
    default: m.BlackjackTable
  }))
);

const PokerTable = lazy(() =>
  import("../components/casino/PokerTable.js").then((m) => ({
    default: m.PokerTable
  }))
);

const TableInfoDrawer = lazy(() =>
  import("../components/table/TableInfoDrawer.js").then((m) => ({
    default: m.TableInfoDrawer
  }))
);

const SORT_CYCLE: readonly HandSortMode[] = ["rank_asc", "rank_desc", "suit"];

function TableLoadingFallback() {
  return (
    <div className="flex flex-1 items-center justify-center py-12 text-xs text-[var(--text-muted)]">
      Preparing table…
    </div>
  );
}

export function MatchTableView() {
  const session = useAppStore((s) => s.session);
  const room = useAppStore((s) => s.room);
  const matchState = useAppStore((s) => s.matchState);
  const postMatchResult = useAppStore((s) => s.postMatchResult);
  const presetDefinitions = useAppStore((s) => s.presetDefinitions);
  const recentEvents = useAppStore((s) => s.recentEvents);
  const selectedCardIds = useAppStore((s) => s.selectedCardIds);
  const handSortMode = useAppStore((s) => s.handSortMode);
  const isSubmittingIntent = useAppStore((s) => s.isSubmittingIntent);
  const playtestOrigin = useAppStore((s) => s.playtestOrigin);
  const builderSession = useAppStore((s) => s.builderSession);
  const isThemeDrawerOpen = useAppStore((s) => s.isThemeDrawerOpen);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const unreadChatCount = useAppStore((s) => s.unreadChatCount);
  const activeReactions = useAppStore((s) => s.activeReactions);
  const activeTurnDeadline = useAppStore((s) => s.activeTurnDeadline);

  const toggleCardSelection = useAppStore((s) => s.toggleCardSelection);
  const setSelectedCardIds = useAppStore((s) => s.setSelectedCardIds);
  const clearSelectedCards = useAppStore((s) => s.clearSelectedCards);
  const setHandSortMode = useAppStore((s) => s.setHandSortMode);
  const submitIntent = useAppStore((s) => s.submitIntent);
  const dismissPostMatch = useAppStore((s) => s.dismissPostMatch);
  const rematch = useAppStore((s) => s.rematch);
  const leaveRoom = useAppStore((s) => s.leaveRoom);
  const leaveRoomAndReturnToBuilder = useAppStore(
    (s) => s.leaveRoomAndReturnToBuilder
  );
  const respondJoinRequest = useAppStore((s) => s.respondJoinRequest);
  const toggleSoundMuted = useAppStore((s) => s.toggleSoundMuted);
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const sendChatMessage = useAppStore((s) => s.sendChatMessage);
  const sendReaction = useAppStore((s) => s.sendReaction);

  const [wildPickerTarget, setWildPickerTarget] = useState<
    "color" | "suit" | null
  >(null);
  const [tableInfoTab, setTableInfoTab] = useState<TableInfoTab | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showEndSessionConfirm, setShowEndSessionConfirm] = useState(false);
  const leaveDialogRef = useRef<HTMLDivElement>(null);
  const endSessionDialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setChatOpen(tableInfoTab === "chat");
  }, [tableInfoTab, setChatOpen]);

  useEffect(() => {
    return () => setChatOpen(false);
  }, [setChatOpen]);

  const displayState = matchState ?? postMatchResult?.finalState ?? null;
  const definition = displayState
    ? (presetDefinitions[displayState.presetId] ?? null)
    : null;

  const isColorOnly = useMemo(
    () =>
      displayState
        ? isColorOnlyHand(displayState.viewerHand, definition)
        : false,
    [displayState, definition]
  );

  const sortedHand = useMemo(
    () =>
      displayState
        ? sortHand(displayState.viewerHand, handSortMode, isColorOnly)
        : [],
    [displayState, handSortMode, isColorOnly]
  );

  const opponents = useMemo(
    () =>
      displayState
        ? orderOpponentsRelativeToViewer(
            displayState.players,
            displayState.viewerPlayerId
          )
        : [],
    [displayState]
  );

  const logCount = useMemo(() => {
    if (!displayState) return 0;
    let count = 0;
    for (const ev of recentEvents) {
      if (formatActivityLogEntry(ev, displayState.players)) count += 1;
    }
    return count;
  }, [recentEvents, displayState]);

  const wildRemainingCounts = useMemo(() => {
    if (!displayState || !wildPickerTarget) return undefined;
    const selectedSet = new Set(selectedCardIds);
    const counts: Record<string, number> = {};
    for (const card of displayState.viewerHand) {
      if (selectedSet.has(card.instanceId)) continue;
      const key = wildPickerTarget === "color" ? card.color : card.suit;
      if (key) {
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }
    return counts;
  }, [displayState, wildPickerTarget, selectedCardIds]);

  useFocusTrap(leaveDialogRef, showLeaveConfirm, () => setShowLeaveConfirm(false));
  useFocusTrap(endSessionDialogRef, showEndSessionConfirm, () =>
    setShowEndSessionConfirm(false)
  );

  const isCasinoMode = Boolean(displayState?.casino);
  const isSpectator = Boolean(
    displayState &&
      !displayState.players.some(
        (p) => p.playerId === displayState.viewerPlayerId
      )
  );
  const spectatorReactions = useMemo(() => {
    if (!displayState) return [];
    const seatedIds = new Set(displayState.players.map((p) => p.playerId));
    return Object.values(activeReactions).filter(
      (rx) => !seatedIds.has(rx.senderPlayerId)
    );
  }, [activeReactions, displayState]);

  const isAnyModalOpen =
    showLeaveConfirm ||
    showEndSessionConfirm ||
    isThemeDrawerOpen ||
    tableInfoTab !== null ||
    wildPickerTarget !== null ||
    postMatchResult !== null;

  const isViewerTurn = Boolean(
    displayState &&
      !isSpectator &&
      displayState.phase === "playing" &&
      displayState.currentTurnPlayerId === displayState.viewerPlayerId
  );

  const selectedCards = useMemo(
    () =>
      displayState
        ? displayState.viewerHand.filter((c) =>
            selectedCardIds.includes(c.instanceId)
          )
        : [],
    [displayState, selectedCardIds]
  );

  const handlePlayClick = () => {
    if (selectedCardIds.length === 0) return;
    const target = getWildDeclarationTarget(selectedCards, definition);
    if (target) {
      setWildPickerTarget(target);
      return;
    }
    void submitIntent({
      type: "play_cards",
      cardIds: selectedCardIds
    });
  };

  useTableShortcuts({
    disabled:
      showLeaveConfirm ||
      isThemeDrawerOpen ||
      wildPickerTarget !== null ||
      postMatchResult !== null,
    onToggleMute: toggleSoundMuted,
    onToggleChat: () =>
      setTableInfoTab((cur) => (cur === "chat" ? null : "chat")),
    onToggleLog: () =>
      setTableInfoTab((cur) => (cur === "log" ? null : "log")),
    onToggleShortcuts: () =>
      setTableInfoTab((cur) => (cur === "shortcuts" ? null : "shortcuts")),
    onEscape: () => {
      if (tableInfoTab !== null) {
        setTableInfoTab(null);
      } else if (selectedCardIds.length > 0) {
        clearSelectedCards();
      }
    },
    onConfirm:
      !isCasinoMode && !isSpectator && tableInfoTab === null && displayState
        ? () => {
            if (isSubmittingIntent) return;
            if (displayState.phase === "card_exchange") {
              const activeExchange = displayState.pendingExchanges.find(
                (ex) =>
                  (ex.step === "low_gives_highest" &&
                    ex.lowPlayerId === displayState.viewerPlayerId) ||
                  (ex.step === "high_returns_any" &&
                    ex.highPlayerId === displayState.viewerPlayerId)
              );
              if (
                activeExchange &&
                selectedCardIds.length === activeExchange.count
              ) {
                void submitIntent({
                  type: "exchange_cards",
                  cardIds: selectedCardIds
                });
              }
            } else if (isViewerTurn && selectedCardIds.length > 0) {
              handlePlayClick();
            }
          }
        : undefined,
    onKey:
      !isCasinoMode && !isSpectator && tableInfoTab === null && displayState
        ? (lower) => {
            if (lower === "s") {
              const idx = SORT_CYCLE.indexOf(handSortMode);
              setHandSortMode(SORT_CYCLE[(idx + 1) % SORT_CYCLE.length]!);
              return true;
            }
            if (isSubmittingIntent || !isViewerTurn) return false;
            if (lower === "p") {
              void submitIntent({ type: "pass" });
              return true;
            }
            if (lower === "d") {
              void submitIntent({ type: "draw_card" });
              return true;
            }
            return false;
          }
        : undefined
  });

  const seatPositions = useMemo(
    () => getOpponentSeatPositions(opponents.length),
    [opponents.length]
  );

  if (!displayState) return null;

  const canReturnToBuilder =
    playtestOrigin === "builder" && builderSession !== null;

  const openingRequiredCardId = getOpeningRequiredCardId(
    displayState,
    definition
  );

  const activeLowExchange =
    displayState.phase === "card_exchange"
      ? displayState.pendingExchanges.find(
          (ex) =>
            ex.step === "low_gives_highest" &&
            ex.lowPlayerId === displayState.viewerPlayerId
        )
      : undefined;

  const exchangeHighestIds = activeLowExchange
    ? getHighestRankCardIds(displayState.viewerHand, activeLowExchange.count)
    : [];

  const handleWildSelect = (choice: string) => {
    if (!wildPickerTarget) return;
    const intent: {
      type: "play_cards";
      cardIds: string[];
      declaredColor?: string;
      declaredSuit?: string;
    } = {
      type: "play_cards",
      cardIds: selectedCardIds
    };
    if (wildPickerTarget === "color") {
      intent.declaredColor = choice;
    } else {
      intent.declaredSuit = choice;
    }
    setWildPickerTarget(null);
    void submitIntent(intent);
  };

  const handleLeaveClick = () => {
    if (isSpectator) {
      void leaveRoom();
      return;
    }
    if (matchState && !postMatchResult) {
      setShowLeaveConfirm(true);
    } else {
      void leaveRoom();
    }
  };

  const isPlayerConnected = (playerId: string): boolean => {
    const lobbyPlayer = room?.players.find((p) => p.playerId === playerId);
    return lobbyPlayer ? lobbyPlayer.isConnected : true;
  };

  const isHost = Boolean(
    room && session && room.hostPlayerId === session.playerId
  );
  const teams = displayState.teams ?? [];
  const hasTeams = teams.length >= 2;
  const viewerTeamId =
    displayState.players.find(
      (p) => p.playerId === displayState.viewerPlayerId
    )?.teamId ?? null;
  const hasTopPerimeterSeat = seatPositions.some(
    (p) =>
      p.slot === "top-center" ||
      p.slot === "upper-left" ||
      p.slot === "upper-right"
  );
  const hasSidePerimeterSeat = seatPositions.some(
    (p) => p.slot !== "top-center"
  );

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col justify-between bg-[var(--bg-canvas)] px-3 pb-3 pt-3 sm:px-6">
      {/* Compact Table HUD */}
      <div className="relative mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)]">
            {displayState.presetName}
          </span>
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
            {isCasinoMode ? "Hand" : "Round"} {displayState.roundNumber}
            {displayState.sessionEndMode === "unlimited" ||
            displayState.sessionEndMode === "elimination"
              ? ""
              : `/${displayState.totalRounds}`}
          </span>
          {hasTeams && (
            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px]"
              aria-label="Team scoreboard"
            >
              {teams.map((team, idx) => {
                const meta = getTeamMeta(team.teamId);
                return (
                  <span
                    key={team.teamId}
                    className="inline-flex items-center gap-1 font-semibold"
                  >
                    {idx > 0 && (
                      <span className="text-[var(--text-muted)]">·</span>
                    )}
                    <span
                      className={`h-2 w-2 rounded-full ${meta?.dotClass ?? "bg-[var(--accent-primary)]"}`}
                    />
                    <span className={meta?.textClass ?? "text-[var(--text-primary)]"}>
                      {meta?.shortLabel ?? team.name}
                    </span>
                    <span className="font-mono text-[var(--text-primary)]">
                      {team.score}
                    </span>
                  </span>
                );
              })}
            </div>
          )}
          {!isCasinoMode && (
            <span
              className="inline-flex items-center gap-1 text-xs text-[var(--text-muted)]"
              title={
                displayState.direction === 1
                  ? "Turn order: Clockwise"
                  : "Turn order: Counter-clockwise"
              }
            >
              {displayState.direction === 1 ? (
                <RotateCw className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              )}
              <span className="hidden sm:inline">
                {displayState.direction === 1 ? "Clockwise" : "Reversed"}
              </span>
            </span>
          )}
          {isSpectator && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--status-success)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
              Spectating Live
            </span>
          )}
          {(isSpectator || (room?.spectators.length ?? 0) > 0) && (
            <span
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]"
              title="Spectators watching"
            >
              <Eye className="h-3 w-3 text-[var(--accent-primary)]" />
              {room?.spectators.length ?? 0}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <QuickReactionsBar compact onSend={sendReaction} />

          <button
            type="button"
            onClick={() =>
              setTableInfoTab((cur) => (cur === "chat" ? null : "chat"))
            }
            aria-label="Table Chat"
            className="relative inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] sm:px-2.5"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">Chat</span>
            {unreadChatCount > 0 && (
              <span className="rounded-full bg-[var(--status-danger)] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-white">
                {unreadChatCount > 9 ? "9+" : unreadChatCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setTableInfoTab((cur) => (cur === "log" ? null : "log"))
            }
            aria-label="Activity Log"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] sm:px-2.5"
          >
            <ScrollText className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">Log</span>
            {logCount > 0 && (
              <span className="rounded-full bg-[var(--bg-canvas)] px-1.5 py-0.5 font-mono text-[9px] font-bold leading-none text-[var(--accent-primary)]">
                {logCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              setTableInfoTab((cur) => (cur === "rules" ? null : "rules"))
            }
            aria-label="Rules"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] sm:px-2.5"
          >
            <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">Rules</span>
          </button>

          {isCasinoMode && isHost && !isSpectator && matchState && !postMatchResult && (
            <button
              type="button"
              disabled={isSubmittingIntent || Boolean(displayState.casino?.endAfterCurrentHand)}
              onClick={() => setShowEndSessionConfirm(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-2.5 py-1 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/22 disabled:opacity-55"
            >
              <span>
                {displayState.casino?.endAfterCurrentHand
                  ? "Ending…"
                  : "End Session"}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLeaveClick}
            aria-label="Leave match"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[#FCA5A5]"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>

      {/* Host Join Request Banner (live mid-match moderation) */}
      {isHost && room && room.pendingJoinRequests.length > 0 && (
        <div className="mx-auto mt-2 w-full max-w-6xl">
          <PendingJoinRequestsBanner
            requests={room.pendingJoinRequests}
            onRespond={(targetId, approve) =>
              void respondJoinRequest(targetId, approve)
            }
            compact
          />
        </div>
      )}

      {/* Floating reactions from spectators */}
      {spectatorReactions.length > 0 && (
        <div
          className="pointer-events-none fixed left-1/2 top-28 z-30 flex -translate-x-1/2 flex-wrap items-center justify-center gap-1.5"
          aria-live="polite"
        >
          {spectatorReactions.map((rx) => (
            <motion.span
              key={rx.id}
              initial={{ opacity: 0, y: 8, scale: 0.85 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/50 bg-[var(--bg-surface)]/95 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-hover)] shadow-xl"
            >
              <Eye className="h-3 w-3 text-[var(--accent-primary)]" />
              <span className="text-[var(--text-muted)]">
                {rx.senderDisplayName}:
              </span>
              <span>{getQuickReactionLabel(rx.reactionId)}</span>
            </motion.span>
          ))}
        </div>
      )}

      {/* Mode-Specific Table Arena */}
      {displayState.casino?.mode === "blackjack_table" ? (
        <Suspense fallback={<TableLoadingFallback />}>
          <BlackjackTable
            state={displayState}
            room={room}
            definition={definition}
            isSubmitting={isSubmittingIntent}
            shortcutsEnabled={!isAnyModalOpen && !isSpectator}
            isSpectator={isSpectator}
            turnDeadline={activeTurnDeadline}
            activeReactions={activeReactions}
            onSubmitIntent={submitIntent}
          />
        </Suspense>
      ) : displayState.casino?.mode === "betting_showdown" ? (
        <Suspense fallback={<TableLoadingFallback />}>
          <PokerTable
            state={displayState}
            room={room}
            isSubmitting={isSubmittingIntent}
            shortcutsEnabled={!isAnyModalOpen && !isSpectator}
            isSpectator={isSpectator}
            turnDeadline={activeTurnDeadline}
            activeReactions={activeReactions}
            onSubmitIntent={submitIntent}
          />
        </Suspense>
      ) : (
        <>
          {/* Classic Oval Felt Arena + Perimeter Seating */}
          <div className="mx-auto my-3 flex w-full max-w-6xl flex-1 flex-col justify-center">
            {/* Mobile / Tablet compact opponent row (< lg avoids cramped 768px side overlaps) */}
            <div className="mb-2 flex flex-wrap items-center justify-center gap-2 lg:hidden">
              {opponents.map((opp) => {
                const lobbyPlayer = room?.players.find(
                  (p) => p.playerId === opp.playerId
                );
                return (
                  <OpponentSeat
                    key={opp.playerId}
                    player={opp}
                    isCurrentTurn={displayState.currentTurnPlayerId === opp.playerId}
                    isConnected={isPlayerConnected(opp.playerId)}
                    isBot={lobbyPlayer?.isBot ?? false}
                    isPartner={Boolean(hasTeams && viewerTeamId && opp.teamId === viewerTeamId)}
                    turnDeadline={activeTurnDeadline}
                    reaction={activeReactions[opp.playerId]}
                  />
                );
              })}
            </div>

            {/* Desktop Perimeter Oval Stage (lg+) */}
            <div
              className={`relative mx-auto flex w-full max-w-6xl items-center justify-center ${
                hasTopPerimeterSeat ? "lg:pt-18" : "lg:pt-6"
              } ${
                hasSidePerimeterSeat ? "lg:px-48" : "lg:px-8"
              } lg:pb-8`}
            >
              {opponents.map((opp, idx) => {
                const lobbyPlayer = room?.players.find(
                  (p) => p.playerId === opp.playerId
                );
                const coord = seatPositions[idx];
                if (!coord) return null;
                return (
                  <div
                    key={opp.playerId}
                    data-seat-slot={coord.slot}
                    style={getSeatAnchorStyle(coord)}
                    className="absolute z-20 hidden lg:block"
                  >
                    <OpponentSeat
                      player={opp}
                      isCurrentTurn={
                        displayState.currentTurnPlayerId === opp.playerId
                      }
                      isConnected={isPlayerConnected(opp.playerId)}
                      isBot={lobbyPlayer?.isBot ?? false}
                      isPartner={Boolean(hasTeams && viewerTeamId && opp.teamId === viewerTeamId)}
                      turnDeadline={activeTurnDeadline}
                      reaction={activeReactions[opp.playerId]}
                    />
                  </div>
                );
              })}

              <div className="table-felt table-felt-rim relative mx-auto flex min-h-[210px] w-full max-w-4xl items-center justify-center rounded-[48px] px-4 py-5 sm:min-h-[260px] sm:rounded-[112px]">
                {!isSpectator && displayState.phase === "card_exchange" ? (
                  <CardExchangePanel
                    state={displayState}
                    selectedCardIds={selectedCardIds}
                    isSubmitting={isSubmittingIntent}
                    onSelectHighest={(ids) => setSelectedCardIds(ids)}
                    onConfirmExchange={() =>
                      void submitIntent({
                        type: "exchange_cards",
                        cardIds: selectedCardIds
                      })
                    }
                  />
                ) : (
                  <CenterPile
                    state={displayState}
                    definition={definition}
                    recentEvents={recentEvents}
                    isViewerTurn={isViewerTurn}
                    onDrawCard={() => void submitIntent({ type: "draw_card" })}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Bottom Action Bar + Arched Player Hand (or Spectator Bar) */}
          {isSpectator ? (
            <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--status-success)]/35 bg-[var(--bg-surface)]/95 px-4 py-3 text-xs shadow-xl">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--status-success)]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
                  Spectating Live
                </span>
                <span className="text-[var(--text-muted)]">
                  Read-only live table · {displayState.players.length} players
                </span>
              </div>
              <div className="flex items-center gap-2">
                {displayState.currentTurnPlayerId && (
                  <span className="text-[var(--text-muted)]">
                    Turn:{" "}
                    <strong className="text-[var(--text-primary)]">
                      {displayState.players.find(
                        (p) => p.playerId === displayState.currentTurnPlayerId
                      )?.displayName ?? "Player"}
                    </strong>
                  </span>
                )}
                {activeTurnDeadline && (
                  <TurnTimerBadge deadline={activeTurnDeadline} />
                )}
              </div>
            </div>
          ) : (
            <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2">
              {displayState.phase === "playing" && (
                <div className="w-full max-w-3xl">
                  <ActionBar
                    state={displayState}
                    definition={definition}
                    selectedCount={selectedCardIds.length}
                    isSubmitting={isSubmittingIntent}
                    turnDeadline={activeTurnDeadline}
                    viewerReaction={activeReactions[displayState.viewerPlayerId]}
                    onPlay={handlePlayClick}
                    onPass={() => void submitIntent({ type: "pass" })}
                    onDraw={() => void submitIntent({ type: "draw_card" })}
                  />
                </div>
              )}

              <PlayerHand
                cards={sortedHand}
                selectedCardIds={selectedCardIds}
                sortMode={handSortMode}
                colorOnly={isColorOnly}
                openingRequiredCardId={openingRequiredCardId}
                highlightedCardIds={exchangeHighestIds}
                highlightBadge="Highest"
                onToggleCard={toggleCardSelection}
                onSetSelectedCardIds={setSelectedCardIds}
                onClearSelection={clearSelectedCards}
                onChangeSortMode={setHandSortMode}
              />
            </div>
          )}
        </>
      )}

      <Suspense fallback={null}>
        <TableInfoDrawer
          activeTab={tableInfoTab}
          onChangeTab={setTableInfoTab}
          onClose={() => setTableInfoTab(null)}
          state={displayState}
          definition={definition}
          room={room}
          recentEvents={recentEvents}
          chatMessages={chatMessages}
          unreadChatCount={unreadChatCount}
          viewerPlayerId={displayState.viewerPlayerId}
          onSendChat={sendChatMessage}
        />
      </Suspense>

      <WildPickerModal
        isOpen={wildPickerTarget !== null}
        target={wildPickerTarget}
        choices={
          wildPickerTarget
            ? getDeclarationChoices(wildPickerTarget, definition)
            : []
        }
        remainingCounts={wildRemainingCounts}
        onSelect={handleWildSelect}
        onCancel={() => setWildPickerTarget(null)}
      />

      {showLeaveConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLeaveConfirm(false);
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            ref={leaveDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-match-title"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="leave-match-title"
                className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]"
              >
                Leave Active Match?
              </h2>
              <button
                type="button"
                onClick={() => setShowLeaveConfirm(false)}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                aria-label="Cancel leaving match"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              Leaving now will end this table session for you immediately.
              {canReturnToBuilder
                ? " Your unsaved draft in Game Studio will be preserved if you return to the builder."
                : ""}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowLeaveConfirm(false)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
              >
                Stay at Table
              </button>
              {canReturnToBuilder && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLeaveConfirm(false);
                    void leaveRoomAndReturnToBuilder();
                  }}
                  className="rounded-xl border border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/14 px-4 py-2.5 text-xs font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/22"
                >
                  Return to Builder
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setShowLeaveConfirm(false);
                  void leaveRoom();
                }}
                className="rounded-xl bg-[var(--status-danger)] px-4 py-2.5 text-xs font-bold text-white hover:opacity-90"
              >
                Leave Match
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {showEndSessionConfirm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowEndSessionConfirm(false);
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
            ref={endSessionDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="end-session-title"
          >
            <h2
              id="end-session-title"
              className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]"
            >
              End Casino Session?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
              {displayState.phase === "playing"
                ? "The current hand will finish normally, then final standings will be recorded for everyone."
                : "Final standings will be calculated and saved to Match History right away."}
            </p>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setShowEndSessionConfirm(false)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowEndSessionConfirm(false);
                  void submitIntent({ type: "end_session" });
                }}
                className="rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
              >
                End &amp; Record Results
              </button>
            </div>
          </motion.div>
        </div>
      )}

      {postMatchResult && (
        <MatchResultsOverlay
          matchResult={postMatchResult.matchResult}
          viewerPlayerId={postMatchResult.finalState.viewerPlayerId}
          isCasino={Boolean(postMatchResult.finalState.casino)}
          scoringMode={postMatchResult.finalState.scoringMode}
          onPlayAgain={isHost ? () => void rematch() : undefined}
          onReturnToLobby={dismissPostMatch}
          onReturnToBuilder={
            canReturnToBuilder
              ? () => void leaveRoomAndReturnToBuilder()
              : undefined
          }
        />
      )}
    </div>
  );
}
