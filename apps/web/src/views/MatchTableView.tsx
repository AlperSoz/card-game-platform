import {
  BookOpen,
  DoorOpen,
  Palette,
  RotateCcw,
  RotateCw,
  ScrollText,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { SoundControl } from "../components/layout/SoundControl.js";
import { ActionBar } from "../components/table/ActionBar.js";
import { CardExchangePanel } from "../components/table/CardExchangePanel.js";
import { CenterPile } from "../components/table/CenterPile.js";
import { MatchResultsOverlay } from "../components/table/MatchResultsOverlay.js";
import { OpponentSeat } from "../components/table/OpponentSeat.js";
import { PlayerHand } from "../components/table/PlayerHand.js";
import type { TableInfoTab } from "../components/table/TableInfoDrawer.js";
import { WildPickerModal } from "../components/table/WildPickerModal.js";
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

  const toggleCardSelection = useAppStore((s) => s.toggleCardSelection);
  const setSelectedCardIds = useAppStore((s) => s.setSelectedCardIds);
  const clearSelectedCards = useAppStore((s) => s.clearSelectedCards);
  const setHandSortMode = useAppStore((s) => s.setHandSortMode);
  const submitIntent = useAppStore((s) => s.submitIntent);
  const dismissPostMatch = useAppStore((s) => s.dismissPostMatch);
  const leaveRoom = useAppStore((s) => s.leaveRoom);
  const leaveRoomAndReturnToBuilder = useAppStore(
    (s) => s.leaveRoomAndReturnToBuilder
  );
  const openThemeDrawer = useAppStore((s) => s.openThemeDrawer);
  const toggleSoundMuted = useAppStore((s) => s.toggleSoundMuted);

  const [wildPickerTarget, setWildPickerTarget] = useState<
    "color" | "suit" | null
  >(null);
  const [tableInfoTab, setTableInfoTab] = useState<TableInfoTab | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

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

  useEffect(() => {
    if (!showLeaveConfirm) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowLeaveConfirm(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showLeaveConfirm]);

  const isCasinoMode = Boolean(displayState?.casino);
  const isAnyModalOpen =
    showLeaveConfirm ||
    isThemeDrawerOpen ||
    tableInfoTab !== null ||
    wildPickerTarget !== null ||
    postMatchResult !== null;

  const isViewerTurn = Boolean(
    displayState &&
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
      !isCasinoMode && tableInfoTab === null && displayState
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
      !isCasinoMode && tableInfoTab === null && displayState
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

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col justify-between bg-[var(--bg-canvas)] px-3 pb-3 pt-3 sm:px-6">
      {/* Compact Table HUD */}
      <div className="relative mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)]">
            {displayState.presetName}
          </span>
          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-xs text-[var(--text-primary)]">
            {isCasinoMode ? "Hand" : "Round"} {displayState.roundNumber}/
            {displayState.totalRounds}
          </span>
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
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <SoundControl compact />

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

          <button
            type="button"
            onClick={openThemeDrawer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] sm:px-2.5"
            aria-label="Table Appearance"
          >
            <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">Theme</span>
          </button>

          <button
            type="button"
            onClick={handleLeaveClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)] sm:px-2.5"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>

      {/* Mode-Specific Table Arena */}
      {displayState.casino?.mode === "blackjack_table" ? (
        <Suspense fallback={<TableLoadingFallback />}>
          <BlackjackTable
            state={displayState}
            room={room}
            definition={definition}
            isSubmitting={isSubmittingIntent}
            shortcutsEnabled={!isAnyModalOpen}
            onSubmitIntent={submitIntent}
          />
        </Suspense>
      ) : displayState.casino?.mode === "betting_showdown" ? (
        <Suspense fallback={<TableLoadingFallback />}>
          <PokerTable
            state={displayState}
            room={room}
            isSubmitting={isSubmittingIntent}
            shortcutsEnabled={!isAnyModalOpen}
            onSubmitIntent={submitIntent}
          />
        </Suspense>
      ) : (
        <>
          {/* Classic Oval Felt Arena + Opponents */}
          <div className="mx-auto my-3 flex w-full max-w-6xl flex-1 flex-col justify-center">
            <div className="mb-3 flex flex-wrap items-center justify-center gap-3">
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
                  />
                );
              })}
            </div>

            <div className="table-felt table-felt-rim relative mx-auto flex min-h-[210px] w-full max-w-4xl items-center justify-center rounded-[48px] px-4 py-5 sm:min-h-[240px] sm:rounded-[96px]">
              {displayState.phase === "card_exchange" ? (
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

          {/* Bottom Action Bar + Arched Player Hand */}
          <div className="mx-auto flex w-full max-w-6xl flex-col items-center gap-2">
            {displayState.phase === "playing" && (
              <div className="w-full max-w-3xl">
                <ActionBar
                  state={displayState}
                  definition={definition}
                  selectedCount={selectedCardIds.length}
                  isSubmitting={isSubmittingIntent}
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
              onClearSelection={clearSelectedCards}
              onChangeSortMode={setHandSortMode}
            />
          </div>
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

      {postMatchResult && (
        <MatchResultsOverlay
          matchResult={postMatchResult.matchResult}
          viewerPlayerId={postMatchResult.finalState.viewerPlayerId}
          isCasino={Boolean(postMatchResult.finalState.casino)}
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
