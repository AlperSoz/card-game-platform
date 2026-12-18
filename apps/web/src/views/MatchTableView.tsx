import {
  DoorOpen,
  RotateCcw,
  RotateCw,
  SlidersHorizontal
} from "lucide-react";
import { useMemo, useState } from "react";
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

  const toggleCardSelection = useAppStore((s) => s.toggleCardSelection);
  const setSelectedCardIds = useAppStore((s) => s.setSelectedCardIds);
  const clearSelectedCards = useAppStore((s) => s.clearSelectedCards);
  const setHandSortMode = useAppStore((s) => s.setHandSortMode);
  const submitIntent = useAppStore((s) => s.submitIntent);
  const dismissPostMatch = useAppStore((s) => s.dismissPostMatch);
  const leaveRoom = useAppStore((s) => s.leaveRoom);

  const [wildPickerTarget, setWildPickerTarget] = useState<
    "color" | "suit" | null
  >(null);
  const [showRulesPopover, setShowRulesPopover] = useState(false);

  const displayState = matchState ?? postMatchResult?.finalState ?? null;
  const definition = displayState
    ? (presetDefinitions[displayState.presetId] ?? null)
    : null;

  const sortedHand = useMemo(
    () =>
      displayState
        ? sortHand(displayState.viewerHand, handSortMode)
        : [],
    [displayState, handSortMode]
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

  if (!displayState) return null;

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
            Round {displayState.roundNumber}/{displayState.totalRounds}
          </span>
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
        </div>

        <div className="flex items-center gap-2">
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
            onClick={() => void leaveRoom()}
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

      {/* Oval Felt Arena + Opponents */}
      <div className="mx-auto my-3 flex w-full max-w-6xl flex-1 flex-col justify-center">
        {/* Top Row Opponents (works seamlessly for 1–5 opponents) */}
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

        {/* Felt Table */}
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
          openingRequiredCardId={openingRequiredCardId}
          highlightedCardIds={exchangeHighestIds}
          highlightBadge="Highest"
          onToggleCard={toggleCardSelection}
          onClearSelection={clearSelectedCards}
          onChangeSortMode={setHandSortMode}
        />
      </div>

      <WildPickerModal
        isOpen={wildPickerTarget !== null}
        target={wildPickerTarget}
        choices={
          wildPickerTarget
            ? getDeclarationChoices(wildPickerTarget, definition)
            : []
        }
        onSelect={handleWildSelect}
        onCancel={() => setWildPickerTarget(null)}
      />

      {postMatchResult && (
        <MatchResultsOverlay
          matchResult={postMatchResult.matchResult}
          viewerPlayerId={postMatchResult.finalState.viewerPlayerId}
          onReturnToLobby={dismissPostMatch}
        />
      )}
    </div>
  );
}
