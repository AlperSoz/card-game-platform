import {
  DoorOpen,
  Palette,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { BlackjackTable } from "../components/casino/BlackjackTable.js";
import { PokerTable } from "../components/casino/PokerTable.js";
import { ActionBar } from "../components/table/ActionBar.js";
import { CardExchangePanel } from "../components/table/CardExchangePanel.js";
import { CenterPile } from "../components/table/CenterPile.js";
import { MatchResultsOverlay } from "../components/table/MatchResultsOverlay.js";
import { OpponentSeat } from "../components/table/OpponentSeat.js";
import { PlayerHand } from "../components/table/PlayerHand.js";
import { WildPickerModal } from "../components/table/WildPickerModal.js";
import {
  getDeclarationChoices,
  getHighestRankCardIds,
  getOpeningRequiredCardId,
  getWildDeclarationTarget,
  isColorOnlyHand,
  orderOpponentsRelativeToViewer,
  sortHand
} from "../lib/hand-utils.js";
import { useAppStore } from "../store/useAppStore.js";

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

  const [wildPickerTarget, setWildPickerTarget] = useState<
    "color" | "suit" | null
  >(null);
  const [showRulesPopover, setShowRulesPopover] = useState(false);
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

  if (!displayState) return null;

  const isCasinoMode = Boolean(displayState.casino);
  const canReturnToBuilder =
    playtestOrigin === "builder" && builderSession !== null;

  const selectedCards = displayState.viewerHand.filter((c) =>
    selectedCardIds.includes(c.instanceId)
  );
  const isViewerTurn =
    displayState.phase === "playing" &&
    displayState.currentTurnPlayerId === displayState.viewerPlayerId;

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

  const appliedRuleEntries = Object.entries(displayState.houseRulesApplied);

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col justify-between bg-[var(--bg-canvas)] px-3 pb-3 pt-3 sm:px-6">
      {/* Compact Table HUD */}
      <div className="relative mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-4 py-2">
        <div className="flex flex-wrap items-center gap-3">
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={openThemeDrawer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
            aria-label="Table Appearance"
          >
            <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="hidden sm:inline">Theme</span>
          </button>

          {appliedRuleEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setShowRulesPopover((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Rules</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleLeaveClick}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)]"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span>Leave</span>
          </button>
        </div>

        {showRulesPopover && (
          <div className="absolute right-4 top-12 z-40 w-64 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              Active House Rules
            </p>
            <ul className="mt-2 space-y-1.5 text-xs">
              {appliedRuleEntries.map(([key, val]) => {
                const def = room?.houseRuleDefinitions.find(
                  (d) => d.id === key
                );
                return (
                  <li
                    key={key}
                    className="flex items-center justify-between gap-2 text-[var(--text-muted)]"
                  >
                    <span className="truncate">{def?.label ?? key}</span>
                    <span className="font-mono font-semibold text-[var(--text-primary)]">
                      {typeof val === "boolean"
                        ? val
                          ? "On"
                          : "Off"
                        : String(val)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Mode-Specific Table Arena */}
      {displayState.casino?.mode === "blackjack_table" ? (
        <BlackjackTable
          state={displayState}
          room={room}
          definition={definition}
          isSubmitting={isSubmittingIntent}
          onSubmitIntent={submitIntent}
        />
      ) : displayState.casino?.mode === "betting_showdown" ? (
        <PokerTable
          state={displayState}
          room={room}
          isSubmitting={isSubmittingIntent}
          onSubmitIntent={submitIntent}
        />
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
