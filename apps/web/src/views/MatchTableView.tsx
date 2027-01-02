import {
  canBeatCombo,
  cardHasEffect,
  evaluateCombo,
  getEligibleHighReturnCards
} from "@talo/engine";
import {
  Armchair,
  BookOpen,
  DoorOpen,
  Eye,
  LayoutGrid,
  Maximize2,
  MessageSquare,
  Minimize2,
  Palette,
  RotateCcw,
  RotateCw,
  ScrollText,
  UserRound,
  Volume2,
  VolumeX,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PendingJoinRequestsBanner } from "../components/lobby/PendingJoinRequestsBanner.js";
import {
  getQuickReactionLabel,
  QuickReactionsBar
} from "../components/social/QuickReactionsBar.js";
import { TurnTimerBadge } from "../components/social/TurnTimerBadge.js";
import { ActionBar } from "../components/table/ActionBar.js";
import { CardExchangePanel } from "../components/table/CardExchangePanel.js";
import { DealingOverlay } from "../components/table/DealingOverlay.js";
import { DeckCutOverlay } from "../components/table/DeckCutOverlay.js";
import { RoundSummaryOverlay } from "../components/table/RoundSummaryOverlay.js";
import { DEFAULT_AVATAR_CONFIG } from "@talo/protocol";
import { preloadLoungeGlbAssets } from "../components/lounge3d/glb-assets.js";
import { PlayingCard } from "../components/cards/PlayingCard.js";
import { CenterPile } from "../components/table/CenterPile.js";
import type { LoungeSeatViewModel } from "../components/table/LoungeSeatOverlay.js";
import { LoungeTableStage } from "../components/table/LoungeTableStage.js";
import { MatchResultsOverlay } from "../components/table/MatchResultsOverlay.js";
import { OpponentSeat } from "../components/table/OpponentSeat.js";
import { PlayerHand } from "../components/table/PlayerHand.js";
import type { TableInfoTab } from "../components/table/TableInfoDrawer.js";
import { WildPickerModal } from "../components/table/WildPickerModal.js";
import { getCardColorHex } from "../config/themes.js";
import { useEffectiveTableView } from "../hooks/useEffectiveTableView.js";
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

const SORT_CYCLE: readonly HandSortMode[] = [
  "rank_asc",
  "rank_desc",
  "suit",
  "custom"
];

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
  const customCardOrder = useAppStore((s) => s.customCardOrder);
  const isSubmittingIntent = useAppStore((s) => s.isSubmittingIntent);
  const playtestOrigin = useAppStore((s) => s.playtestOrigin);
  const builderSession = useAppStore((s) => s.builderSession);
  const isThemeDrawerOpen = useAppStore((s) => s.isThemeDrawerOpen);
  const isMatchFullscreen = useAppStore((s) => s.isMatchFullscreen);
  const setMatchFullscreen = useAppStore((s) => s.setMatchFullscreen);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const unreadChatCount = useAppStore((s) => s.unreadChatCount);
  const latestFloatingChat = useAppStore((s) => s.latestFloatingChat);
  const dismissFloatingChat = useAppStore((s) => s.dismissFloatingChat);
  const openPlayerProfile = useAppStore((s) => s.openPlayerProfile);
  const activeReactions = useAppStore((s) => s.activeReactions);
  const activeTurnDeadline = useAppStore((s) => s.activeTurnDeadline);

  const toggleCardSelection = useAppStore((s) => s.toggleCardSelection);
  const setSelectedCardIds = useAppStore((s) => s.setSelectedCardIds);
  const clearSelectedCards = useAppStore((s) => s.clearSelectedCards);
  const setHandSortMode = useAppStore((s) => s.setHandSortMode);
  const setCustomCardOrder = useAppStore((s) => s.setCustomCardOrder);
  const submitIntent = useAppStore((s) => s.submitIntent);
  const dismissPostMatch = useAppStore((s) => s.dismissPostMatch);
  const rematch = useAppStore((s) => s.rematch);
  const toggleRematchReady = useAppStore((s) => s.toggleRematchReady);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const leaveRoom = useAppStore((s) => s.leaveRoom);
  const leaveRoomAndReturnToBuilder = useAppStore(
    (s) => s.leaveRoomAndReturnToBuilder
  );
  const respondJoinRequest = useAppStore((s) => s.respondJoinRequest);
  const toggleSoundMuted = useAppStore((s) => s.toggleSoundMuted);
  const soundMuted = useAppStore((s) => s.sound.muted);
  const openThemeDrawer = useAppStore((s) => s.openThemeDrawer);
  const toggleTableView = useAppStore((s) => s.toggleTableView);
  const theme = useAppStore((s) => s.theme);
  const viewerAvatar = useAppStore((s) => s.avatar);
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const sendChatMessage = useAppStore((s) => s.sendChatMessage);
  const sendReaction = useAppStore((s) => s.sendReaction);

  const { effectiveView, canUseLounge3d, isNarrowMobile, isMobileLandscape } =
    useEffectiveTableView();

  useEffect(() => {
    if (effectiveView === "lounge-3d") {
      preloadLoungeGlbAssets();
    }
  }, [effectiveView]);

  const [wildPickerTarget, setWildPickerTarget] = useState<
    "color" | "suit" | null
  >(null);
  const [tableInfoTab, setTableInfoTab] = useState<TableInfoTab | null>(null);
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);
  const [showEndSessionConfirm, setShowEndSessionConfirm] = useState(false);
  const [isSelfView, setIsSelfView] = useState(false);
  const [trickHoveredOrTapped, setTrickHoveredOrTapped] = useState(false);
  const [mobileHandCollapsed, setMobileHandCollapsed] = useState(false);
  const enteredNativeFsRef = useRef(false);

  const toggleMatchFullscreen = useCallback(() => {
    if (useAppStore.getState().isMatchFullscreen) {
      setMatchFullscreen(false);
      enteredNativeFsRef.current = false;
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } else {
      setMatchFullscreen(true);
      if (typeof document !== "undefined") {
        document.documentElement
          .requestFullscreen?.()
          .then(() => {
            enteredNativeFsRef.current = true;
          })
          .catch(() => {});
      }
    }
  }, [setMatchFullscreen]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFsChange = () => {
      if (!document.fullscreenElement && enteredNativeFsRef.current) {
        enteredNativeFsRef.current = false;
        setMatchFullscreen(false);
      }
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFsChange);
      setMatchFullscreen(false);
      if (enteredNativeFsRef.current && document.fullscreenElement) {
        enteredNativeFsRef.current = false;
        document.exitFullscreen?.().catch(() => {});
      }
    };
  }, [setMatchFullscreen]);
  const [isPeekingHand, setIsPeekingHand] = useState(false);
  const [localWebGLFallback, setLocalWebGLFallback] = useState(false);
  const [skippedPlayerId, setSkippedPlayerId] = useState<string | null>(null);
  const [bombedPlayerId, setBombedPlayerId] = useState<string | null>(null);
  const [bombedNonces, setBombedNonces] = useState<Record<string, number>>({});
  const [viewerBombedFlash, setViewerBombedFlash] = useState(false);
  const [dealAnimNonce, setDealAnimNonce] = useState(0);
  const [showRoundSummaryPanel, setShowRoundSummaryPanel] = useState(false);
  const [heldTrickWin, setHeldTrickWin] = useState<{
    cards: NonNullable<typeof matchState>["activeTrick"]["plays"][number]["cards"];
    combo: NonNullable<typeof matchState>["activeTrick"]["plays"][number]["combo"];
    winnerId: string;
    winnerName: string;
  } | null>(null);
  const [exchangeBanner, setExchangeBanner] = useState<{
    id: string;
    kind: "exemption" | "reveal";
    title: string;
    subtitle: string;
    givenCards?: NonNullable<typeof matchState>["viewerHand"];
    returnedCards?: NonNullable<typeof matchState>["viewerHand"];
  } | null>(null);
  const [slamByPlaySig, setSlamByPlaySig] = useState<Record<string, number>>({});
  const lastTrackedLastPlayedByRef = useRef<string | null>(null);
  const lastTrickSnapshotRef = useRef<{
    cards: NonNullable<typeof matchState>["activeTrick"]["plays"][number]["cards"];
    combo: NonNullable<typeof matchState>["activeTrick"]["plays"][number]["combo"];
    winnerId: string;
    winnerName: string;
  } | null>(null);
  const bombTimerRef = useRef<number | null>(null);
  const trickHoldTimerRef = useRef<number | null>(null);
  const summaryBeatTimerRef = useRef<number | null>(null);
  const exchangeBannerTimerRef = useRef<number | null>(null);
  const lastShownExchangeKeyRef = useRef<string>("");
  const lastDealtRoundRef = useRef<number>(0);
  const [heldClearPlays3d, setHeldClearPlays3d] = useState<
    Array<{
      playKey: string;
      actorId: string;
      cards: NonNullable<typeof matchState>["activeTrick"]["plays"][number]["cards"];
    }> | null
  >(null);
  const [discardHistory3d, setDiscardHistory3d] = useState<
    Array<{
      playKey: string;
      actorId: string;
      cards: NonNullable<typeof matchState>["activeTrick"]["plays"][number]["cards"];
    }>
  >([]);
  const lastDiscardLenRef = useRef<number>(recentEvents.length);
  const lastDiscardRoundRef = useRef<string>("");
  const lastSkipLenRef = useRef<number>(recentEvents.length);
  const clearHoldTimerRef = useRef<number | null>(null);
  const skipTimerRef = useRef<number | null>(null);
  const leaveDialogRef = useRef<HTMLDivElement>(null);
  const endSessionDialogRef = useRef<HTMLDivElement>(null);
  const selfViewToggleRef = useRef<HTMLButtonElement>(null);
  const prevSelfViewRef = useRef(false);
  const displayState = matchState ?? postMatchResult?.finalState ?? null;

  useEffect(() => {
    if (displayState?.phase !== "playing") {
      setMobileHandCollapsed(false);
    }
  }, [displayState?.phase]);

  useEffect(() => {
    if (prevSelfViewRef.current && !isSelfView) {
      selfViewToggleRef.current?.focus();
    }
    prevSelfViewRef.current = isSelfView;
  }, [isSelfView]);

  useEffect(() => {
    // Maintain a rolling scattered discard pile for Color Rush / match_top 3D!
    const roundKey = displayState ? `${displayState.matchId}:${displayState.roundNumber}` : "";
    if (roundKey && roundKey !== lastDiscardRoundRef.current) {
      lastDiscardRoundRef.current = roundKey;
      lastDiscardLenRef.current = recentEvents.length;
      setDiscardHistory3d([]);
    }
    if (recentEvents.length < lastDiscardLenRef.current) {
      lastDiscardLenRef.current = recentEvents.length;
    } else if (recentEvents.length > lastDiscardLenRef.current) {
      const freshPlays = recentEvents
        .slice(lastDiscardLenRef.current)
        .filter((ev) => ev.type === "cards_played");
      lastDiscardLenRef.current = recentEvents.length;
      if (freshPlays.length > 0) {
        setDiscardHistory3d((prev) => {
          const next = [...prev];
          for (const ev of freshPlays) {
            if (ev.type !== "cards_played") continue;
            next.push({
              playKey: `disc:${ev.playerId}:${ev.cards.map((c) => c.instanceId).join(",")}:${next.length}`,
              actorId: ev.playerId,
              cards: ev.cards
            });
          }
          return next.slice(-8);
        });
      }
    }

    if (recentEvents.length < lastSkipLenRef.current) {
      lastSkipLenRef.current = recentEvents.length;
      return;
    }
    const added = recentEvents.slice(lastSkipLenRef.current);
    lastSkipLenRef.current = recentEvents.length;

    // Detect Deck Cut / Deal triggers, Slam metadata, Bomb victim Eye-Pop & Trick-Clear Hold
    for (const ev of added) {
      if (ev.type === "deck_cut") {
        setDealAnimNonce((n) => n + 1);
      }
      if (ev.type === "cards_played") {
        if ((ev.slamIntensity ?? 0) > 0) {
          const sig = `${ev.playerId}:${ev.cards.map((c) => c.instanceId).join(",")}`;
          setSlamByPlaySig((prev) => ({ ...prev, [sig]: ev.slamIntensity! }));
        }
        if (ev.combo) {
          const pName =
            displayState?.players.find((p) => p.playerId === ev.playerId)
              ?.displayName ?? "Player";
          lastTrickSnapshotRef.current = {
            cards: ev.cards,
            combo: ev.combo,
            winnerId: ev.playerId,
            winnerName: pName
          };
        }
        const prevVictim = lastTrackedLastPlayedByRef.current;
        lastTrackedLastPlayedByRef.current = ev.playerId;
        if (
          ev.combo &&
          ev.combo.overrideTier >= 1 &&
          prevVictim &&
          prevVictim !== ev.playerId
        ) {
          setBombedPlayerId(prevVictim);
          setBombedNonces((prev) => ({
            ...prev,
            [prevVictim]: (prev[prevVictim] ?? 0) + 1
          }));
          if (displayState && prevVictim === displayState.viewerPlayerId) {
            setViewerBombedFlash(true);
          }
          if (bombTimerRef.current !== null) {
            window.clearTimeout(bombTimerRef.current);
          }
          bombTimerRef.current = window.setTimeout(() => {
            bombTimerRef.current = null;
            setBombedPlayerId(null);
            setViewerBombedFlash(false);
          }, 1500);
        }
      }
      if (ev.type === "trick_cleared") {
        lastTrackedLastPlayedByRef.current = null;
        if (lastTrickSnapshotRef.current) {
          const snap = lastTrickSnapshotRef.current;
          setHeldTrickWin(snap);
          setHeldClearPlays3d([
            {
              playKey: `winhold:${snap.winnerId}:${snap.cards.map((c) => c.instanceId).join(",")}`,
              actorId: snap.winnerId,
              cards: snap.cards
            }
          ]);
          if (trickHoldTimerRef.current !== null) {
            window.clearTimeout(trickHoldTimerRef.current);
          }
          trickHoldTimerRef.current = window.setTimeout(() => {
            trickHoldTimerRef.current = null;
            setHeldTrickWin(null);
            setHeldClearPlays3d(null);
          }, 1450);
        }
      }
      if (ev.type === "exchange_exempted") {
        const key = `exempt:${ev.roundNumber}:${ev.lowPlayerId}`;
        if (key !== lastShownExchangeKeyRef.current) {
          lastShownExchangeKeyRef.current = key;
          const lowName =
            displayState?.players.find((p) => p.playerId === ev.lowPlayerId)
              ?.displayName ?? "Player";
          const leadName =
            displayState?.players.find(
              (p) => p.playerId === (ev.leaderPlayerId ?? ev.highPlayerId)
            )?.displayName ?? "King";
          setExchangeBanner({
            id: key,
            kind: "exemption",
            title: `${ev.label}!`,
            subtitle: `${lowName} was dealt both Jokers — no exchange! ${leadName} leads.`
          });
          if (exchangeBannerTimerRef.current !== null) {
            window.clearTimeout(exchangeBannerTimerRef.current);
          }
          exchangeBannerTimerRef.current = window.setTimeout(() => {
            exchangeBannerTimerRef.current = null;
            setExchangeBanner(null);
          }, 5500);
        }
      }
    }

    const didClear = added.some(
      (ev) =>
        ev.type === "effect_triggered" &&
        (ev.effectType === "clear_pile" ||
          ev.effectType === "burn_on_four_of_rank")
    );
    if (didClear) {
      const lastPlayedEv = [...added]
        .reverse()
        .find((ev) => ev.type === "cards_played");
      if (lastPlayedEv && lastPlayedEv.type === "cards_played") {
        if (clearHoldTimerRef.current !== null) {
          window.clearTimeout(clearHoldTimerRef.current);
        }
        setHeldClearPlays3d([
          {
            playKey: `hold:${lastPlayedEv.playerId}:${lastPlayedEv.cards.map((c) => c.instanceId).join(",")}`,
            actorId: lastPlayedEv.playerId,
            cards: lastPlayedEv.cards
          }
        ]);
        clearHoldTimerRef.current = window.setTimeout(() => {
          clearHoldTimerRef.current = null;
          setHeldClearPlays3d(null);
        }, 700);
      }
    }
    const skipEv = added.find(
      (ev) => ev.type === "effect_triggered" && ev.effectType === "skip_next"
    );
    if (skipEv && skipEv.type === "effect_triggered") {
      const actingIdx =
        displayState?.players.findIndex((p) => p.playerId === skipEv.playerId) ?? -1;
      if (actingIdx >= 0 && displayState && displayState.players.length > 1) {
        const targetIdx =
          (actingIdx + displayState.direction + displayState.players.length) %
          displayState.players.length;
        const target = displayState.players[targetIdx];
        if (target) {
          setSkippedPlayerId(target.playerId);
          if (skipTimerRef.current !== null) {
            window.clearTimeout(skipTimerRef.current);
          }
          skipTimerRef.current = window.setTimeout(() => {
            skipTimerRef.current = null;
            setSkippedPlayerId(null);
          }, 1100);
        }
      }
    }
  }, [recentEvents, displayState]);

  useEffect(() => {
    setChatOpen(tableInfoTab === "chat");
  }, [tableInfoTab, setChatOpen]);

  useEffect(() => {
    return () => setChatOpen(false);
  }, [setChatOpen]);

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
        ? sortHand(
            displayState.viewerHand,
            handSortMode,
            isColorOnly,
            customCardOrder
          )
        : [],
    [displayState, handSortMode, isColorOnly, customCardOrder]
  );

  // Brief ~850ms beat on final play before showing RoundSummaryOverlay
  useEffect(() => {
    if (displayState?.phase === "round_summary") {
      setShowRoundSummaryPanel(false);
      if (summaryBeatTimerRef.current !== null) {
        window.clearTimeout(summaryBeatTimerRef.current);
      }
      summaryBeatTimerRef.current = window.setTimeout(() => {
        summaryBeatTimerRef.current = null;
        setShowRoundSummaryPanel(true);
      }, 850);
    } else {
      if (summaryBeatTimerRef.current !== null) {
        window.clearTimeout(summaryBeatTimerRef.current);
        summaryBeatTimerRef.current = null;
      }
      setShowRoundSummaryPanel(false);
    }
  }, [displayState?.phase, displayState?.roundNumber]);

  // Show public King/Beggar exchange reveal banner right after exchange completes
  useEffect(() => {
    const reveals = displayState?.lastExchangeReveals ?? [];
    if (!displayState || reveals.length === 0) return;
    if (
      displayState.phase !== "hand_arrange" &&
      displayState.phase !== "playing"
    ) {
      return;
    }
    const latest = reveals[reveals.length - 1]!;
    const key = `reveal:${latest.exchangeId}:${latest.roundNumber}`;
    if (key === lastShownExchangeKeyRef.current) return;
    lastShownExchangeKeyRef.current = key;
    const lowName =
      displayState.players.find((p) => p.playerId === latest.lowPlayerId)
        ?.displayName ?? "Beggar";
    const highName =
      displayState.players.find((p) => p.playerId === latest.highPlayerId)
        ?.displayName ?? "King";
    setExchangeBanner({
      id: key,
      kind: "reveal",
      title: `Round ${latest.roundNumber} Exchange`,
      subtitle: `${lowName} ↔ ${highName}`,
      givenCards: latest.transferredToHigh,
      returnedCards: latest.returnedToLow
    });
    if (exchangeBannerTimerRef.current !== null) {
      window.clearTimeout(exchangeBannerTimerRef.current);
    }
    exchangeBannerTimerRef.current = window.setTimeout(() => {
      exchangeBannerTimerRef.current = null;
      setExchangeBanner(null);
    }, 6500);
  }, [displayState?.lastExchangeReveals, displayState?.phase, displayState?.roundNumber]);

  // Trigger dealing animation on Round 1 when deckCut is disabled
  useEffect(() => {
    if (!displayState || Boolean(displayState.casino)) return;
    if (
      (displayState.phase === "playing" || displayState.phase === "hand_arrange") &&
      displayState.roundNumber > lastDealtRoundRef.current &&
      !displayState.deckCut
    ) {
      lastDealtRoundRef.current = displayState.roundNumber;
      setDealAnimNonce((n) => n + 1);
    } else if (displayState.deckCut?.completedCutIndex != null) {
      lastDealtRoundRef.current = displayState.roundNumber;
    }
  }, [displayState?.roundNumber, displayState?.phase, displayState?.deckCut, displayState?.casino]);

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

  const handlePlayClick = (slamIntensity = 0) => {
    if (selectedCardIds.length === 0) return;
    const target = getWildDeclarationTarget(selectedCards, definition);
    if (target) {
      setWildPickerTarget(target);
      return;
    }
    void submitIntent({
      type: "play_cards",
      cardIds: selectedCardIds,
      ...(slamIntensity >= 0.25 ? { slamIntensity } : {})
    });
  };

  useTableShortcuts({
    disabled:
      showLeaveConfirm ||
      showEndSessionConfirm ||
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
      if (isMatchFullscreen) {
        toggleMatchFullscreen();
      } else if (isSelfView) {
        setIsSelfView(false);
      } else if (tableInfoTab !== null) {
        setTableInfoTab(null);
      } else if (selectedCardIds.length > 0) {
        clearSelectedCards();
      }
    },
    onConfirm:
      !isCasinoMode && !isSpectator && tableInfoTab === null && displayState
        ? () => {
            if (isSubmittingIntent) return;
            if (displayState.phase === "hand_arrange") {
              if (
                !displayState.handArrange?.readyPlayerIds.includes(
                  displayState.viewerPlayerId
                )
              ) {
                void submitIntent({ type: "ready_hand" });
              }
            } else if (displayState.phase === "round_summary") {
              if (
                !displayState.roundSummary?.readyPlayerIds.includes(
                  displayState.viewerPlayerId
                )
              ) {
                void submitIntent({ type: "continue_round" });
              }
            } else if (displayState.phase === "card_exchange") {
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

  const openingRequiredCardId = displayState
    ? getOpeningRequiredCardId(displayState, definition)
    : null;

  const isPlayerConnected = (playerId: string): boolean => {
    const lobbyPlayer = room?.players.find((p) => p.playerId === playerId);
    return lobbyPlayer ? lobbyPlayer.isConnected : true;
  };

  const teams = displayState?.teams ?? [];
  const hasTeams = teams.length >= 2;
  const viewerTeamId =
    displayState?.players.find(
      (p) => p.playerId === displayState.viewerPlayerId
    )?.teamId ?? null;

  // Compute directional entry slot for CenterPile card animation
  const lastActorSlot = useMemo(() => {
    if (!displayState) return null;
    const lastPlay =
      displayState.activeTrick.plays.length > 0
        ? displayState.activeTrick.plays[displayState.activeTrick.plays.length - 1]
        : null;
    if (!lastPlay) return null;
    if (lastPlay.playerId === displayState.viewerPlayerId) return "viewer" as const;
    const oppIdx = opponents.findIndex((o) => o.playerId === lastPlay.playerId);
    return oppIdx >= 0 ? (seatPositions[oppIdx]?.slot ?? null) : null;
  }, [displayState, opponents, seatPositions]);

  // Compute declarative rank title badges from previous round placements for exchange-enabled games
  const rankTitleByPlayerId = useMemo(() => {
    const map: Record<string, string> = {};
    if (
      !displayState ||
      !definition?.roundRules.betweenRoundsExchange.enabled ||
      displayState.roundNumber < 2
    ) {
      return map;
    }
    const placed = displayState.players
      .map((p) => ({
        playerId: p.playerId,
        placement: p.roundPlacements[p.roundPlacements.length - 1] ?? null
      }))
      .filter((entry): entry is { playerId: string; placement: number } => entry.placement !== null)
      .sort((a, b) => a.placement - b.placement);
    if (placed.length < 2) return map;

    const lastIdx = placed.length - 1;
    map[placed[0]!.playerId] = "King";
    map[placed[lastIdx]!.playerId] = "Beggar";
    if (placed.length >= 4) {
      map[placed[1]!.playerId] = "Noble";
      map[placed[lastIdx - 1]!.playerId] = "Squire";
    }
    return map;
  }, [definition, displayState]);

  // Compute live combo validity preview above ActionBar
  const selectionPreview = useMemo<{ label: string; valid: boolean } | null>(() => {
    if (!displayState || !isViewerTurn || selectedCardIds.length === 0 || !definition) {
      return null;
    }
    const selectedSet = new Set(selectedCardIds);
    const chosen = sortedHand.filter((c) => selectedSet.has(c.instanceId));
    if (chosen.length === 0) return null;

    if (
      openingRequiredCardId &&
      !chosen.some((c) => c.templateId === openingRequiredCardId)
    ) {
      return { label: "Must include opening card", valid: false };
    }

    if (definition.playRules.mode === "climb_combo") {
      const evaluated = evaluateCombo(chosen, definition.playRules);
      if (!evaluated) {
        return { label: "Not a valid combo", valid: false };
      }
      const shapeName =
        evaluated.kind === "four_of_a_kind"
          ? "Four of a Kind"
          : evaluated.kind === "straight_flush"
            ? "Straight Flush"
            : evaluated.kind === "flanked_triple"
              ? "Triple Bridge"
              : evaluated.kind.charAt(0).toUpperCase() + evaluated.kind.slice(1);
      const label =
        evaluated.overrideTier >= 1
          ? `Bomb · ${shapeName}`
          : `${shapeName} (${chosen.length})`;
      if (displayState.activeTrick.combo) {
        const beats = canBeatCombo(
          evaluated,
          displayState.activeTrick.combo,
          definition.playRules
        );
        if (beats) return { label, valid: true };
        const matchedRule = definition.playRules.combos.find(
          (c) => c.id === evaluated.ruleId
        );
        const stepHint =
          matchedRule?.overrideComparison === "step_by_one" &&
          evaluated.kind === displayState.activeTrick.combo.kind &&
          evaluated.compareValue > displayState.activeTrick.combo.compareValue + 1
            ? "must be +1 rank"
            : "too low";
        return { label: `${label} · ${stepHint}`, valid: false };
      }
      return { label, valid: true };
    }

    if (definition.playRules.mode === "match_top") {
      const matchRules = definition.playRules;
      const top = displayState.topPlayCard;
      const sameRank = chosen.every((c) => c.rank === chosen[0]!.rank);
      if (chosen.length > 1 && (!matchRules.allowMultiSameRank || !sameRank)) {
        return { label: "Select matching rank cards", valid: false };
      }
      const lead = chosen[0]!;
      const isWild = cardHasEffect(lead, "wild");
      const isPenaltyCounter =
        displayState.pendingDrawPenalty > 0
          ? lead.effects.some((e) => e.type === "force_draw" && e.stackable)
          : true;
      if (!isPenaltyCounter) {
        return { label: `Draw +${displayState.pendingDrawPenalty} or stack`, valid: false };
      }
      if (!top || isWild) {
        return { label: isWild ? "Wild ✓" : `${lead.rank}`, valid: true };
      }
      const suitMatch =
        matchRules.matchBy.includes("suit") &&
        lead.suit !== null &&
        lead.suit === (displayState.activeSuit ?? top.suit);
      const colorMatch =
        matchRules.matchBy.includes("color") &&
        lead.color !== null &&
        lead.color === (displayState.activeColor ?? top.color);
      const rankMatch =
        matchRules.matchBy.includes("rank") && lead.rank === top.rank;
      return suitMatch || colorMatch || rankMatch
        ? { label: chosen.length > 1 ? `${chosen.length}× ${lead.rank}` : `Play ${lead.rank}`, valid: true }
        : { label: "Doesn't match top card", valid: false };
    }

    return null;
  }, [
    displayState,
    isViewerTurn,
    selectedCardIds,
    definition,
    sortedHand,
    openingRequiredCardId
  ]);

  // Subtly dim unplayable cards in match_top (Color Rush / Crazy Eights) on viewer's turn
  const dimmedCardIds = useMemo<string[]>(() => {
    if (
      !displayState ||
      !isViewerTurn ||
      !definition ||
      definition.playRules.mode !== "match_top" ||
      !displayState.topPlayCard
    ) {
      return [];
    }
    const matchRules = definition.playRules;
    const top = displayState.topPlayCard;
    const activeSuit = displayState.activeSuit ?? top.suit;
    const activeColor = displayState.activeColor ?? top.color;
    return sortedHand
      .filter((card) => {
        if (displayState.pendingDrawPenalty > 0) {
          return !card.effects.some((e) => e.type === "force_draw" && e.stackable);
        }
        if (cardHasEffect(card, "wild")) return false;
        const suitMatch =
          matchRules.matchBy.includes("suit") &&
          card.suit !== null &&
          card.suit === activeSuit;
        const colorMatch =
          matchRules.matchBy.includes("color") &&
          card.color !== null &&
          card.color === activeColor;
        const rankMatch =
          matchRules.matchBy.includes("rank") && card.rank === top.rank;
        return !(suitMatch || colorMatch || rankMatch);
      })
      .map((c) => c.instanceId);
  }, [displayState, isViewerTurn, definition, sortedHand]);

  useEffect(() => {
    return () => {
      if (clearHoldTimerRef.current !== null) {
        window.clearTimeout(clearHoldTimerRef.current);
      }
      if (skipTimerRef.current !== null) {
        window.clearTimeout(skipTimerRef.current);
      }
      if (bombTimerRef.current !== null) {
        window.clearTimeout(bombTimerRef.current);
      }
      if (trickHoldTimerRef.current !== null) {
        window.clearTimeout(trickHoldTimerRef.current);
      }
      if (summaryBeatTimerRef.current !== null) {
        window.clearTimeout(summaryBeatTimerRef.current);
      }
      if (exchangeBannerTimerRef.current !== null) {
        window.clearTimeout(exchangeBannerTimerRef.current);
      }
    };
  }, []);

  const trickPileTableCards = useMemo(() => {
    if (effectiveView !== "lounge-3d" || !displayState || isCasinoMode) {
      return null;
    }
    const isMatchTop = definition?.playRules.mode === "match_top";
    const activePlays =
      displayState.activeTrick.plays.length > 0
        ? displayState.activeTrick.plays.map((p, idx) => {
            const sig = `${p.playerId}:${p.cards.map((c) => c.instanceId).join(",")}`;
            return {
              playKey: `${displayState.roundNumber}:${idx}:${sig}`,
              actorId: p.playerId,
              cards: p.cards,
              slamIntensity: slamByPlaySig[sig]
            };
          })
        : heldClearPlays3d && heldClearPlays3d.length > 0
          ? heldClearPlays3d
          : isMatchTop && discardHistory3d.length > 0
            ? discardHistory3d
            : displayState.topPlayCard
              ? [
                  {
                    playKey: `top:${displayState.topPlayCard.instanceId}`,
                    actorId: displayState.currentTurnPlayerId ?? "",
                    cards: [displayState.topPlayCard]
                  }
                ]
              : [];
    return {
      mode: "trick_pile" as const,
      plays: activePlays,
      drawPileCount: isMatchTop ? displayState.drawPileCount : 0,
      drawPileClickable:
        isMatchTop &&
        isViewerTurn &&
        !(
          displayState.hasDrawnThisTurn &&
          displayState.pendingDrawPenalty === 0
        ),
      dealAnim:
        dealAnimNonce > 0
          ? {
              nonce: dealAnimNonce,
              seatOrder: [...opponents.map((o) => o.playerId), "viewer"],
              cardsPerSeat: 3
            }
          : null
    };
  }, [
    effectiveView,
    displayState,
    isCasinoMode,
    heldClearPlays3d,
    discardHistory3d,
    definition?.playRules.mode,
    isViewerTurn,
    slamByPlaySig,
    dealAnimNonce,
    opponents
  ]);

  const seatActionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const ev of recentEvents) {
      if (
        ev.type === "cards_played" ||
        ev.type === "player_passed" ||
        ev.type === "card_drawn"
      ) {
        counts.set(ev.playerId, (counts.get(ev.playerId) ?? 0) + 1);
      }
    }
    return counts;
  }, [recentEvents]);

  const lounge3dSeats = useMemo<LoungeSeatViewModel[]>(() => {
    if (effectiveView !== "lounge-3d" || !displayState || isCasinoMode) {
      return [];
    }
    const lowCardMode =
      definition?.playRules.mode === "match_top" ||
      definition?.playRules.mode === "climb_combo";
    return opponents.map<LoungeSeatViewModel>((opp) => {
      const lobbyPlayer = room?.players.find(
        (p) => p.playerId === opp.playerId
      );
      return {
        id: opp.playerId,
        displayName: opp.displayName,
        avatar: lobbyPlayer?.avatar ?? { ...DEFAULT_AVATAR_CONFIG },
        isCurrentTurn: displayState.currentTurnPlayerId === opp.playerId,
        isConnected: lobbyPlayer ? lobbyPlayer.isConnected : true,
        isBot: lobbyPlayer?.isBot ?? false,
        isBotTakeover: lobbyPlayer?.isBotTakeover ?? false,
        isPartner: Boolean(
          hasTeams && viewerTeamId && opp.teamId === viewerTeamId
        ),
        teamId: opp.teamId,
        username: lobbyPlayer?.username ?? null,
        primaryMetric: `${opp.handCount}`,
        isFoldedOrPassed: opp.finishedPlacement === null && opp.hasPassed,
        isLowCardAlert: Boolean(lowCardMode && opp.handCount === 1),
        isSkipped: skippedPlayerId === opp.playerId,
        isBombed: bombedPlayerId === opp.playerId,
        bombedNonce: bombedNonces[opp.playerId] ?? 0,
        handCount: opp.handCount,
        lastActionNonce: seatActionCounts.get(opp.playerId) ?? 0,
        secondarySummary: `${opp.score} pts · ${opp.handCount} card${opp.handCount === 1 ? "" : "s"}`,
        rankTitle: rankTitleByPlayerId[opp.playerId] ?? null,
        finishedPlacement: opp.finishedPlacement,
        turnDeadline: activeTurnDeadline,
        reaction: activeReactions[opp.playerId],
        onClickProfile: (u) => void openPlayerProfile(u)
      };
    });
  }, [
    effectiveView,
    displayState,
    isCasinoMode,
    definition?.playRules.mode,
    opponents,
    room?.players,
    hasTeams,
    viewerTeamId,
    skippedPlayerId,
    bombedPlayerId,
    bombedNonces,
    seatActionCounts,
    rankTitleByPlayerId,
    activeTurnDeadline,
    activeReactions,
    openPlayerProfile
  ]);

  // Keep WebGL failure local instead of permanently overwriting saved `lounge-3d` preference!
  const handleWebGLFallback = useCallback(() => {
    setLocalWebGLFallback(true);
  }, []);

  if (!displayState) return null;

  const canReturnToBuilder =
    playtestOrigin === "builder" && builderSession !== null;

  const activeLowExchange =
    displayState.phase === "card_exchange"
      ? displayState.pendingExchanges.find(
          (ex) =>
            ex.step === "low_gives_highest" &&
            ex.lowPlayerId === displayState.viewerPlayerId
        )
      : undefined;

  const activeHighExchange =
    displayState.phase === "card_exchange"
      ? displayState.pendingExchanges.find(
          (ex) =>
            ex.step === "high_returns_any" &&
            ex.highPlayerId === displayState.viewerPlayerId
        )
      : undefined;

  const exchangeHighestIds = activeLowExchange
    ? getHighestRankCardIds(displayState.viewerHand, activeLowExchange.count)
    : [];

  const exchangeDisabledIds: string[] = (() => {
    if (
      !activeHighExchange ||
      activeHighExchange.highGivesMaxRankValue === null ||
      activeHighExchange.highGivesMaxRankValue === undefined
    ) {
      return [];
    }
    const eligible = new Set(
      getEligibleHighReturnCards(
        displayState.viewerHand,
        activeHighExchange.count,
        activeHighExchange.highGivesMaxRankValue
      ).map((c) => c.instanceId)
    );
    return displayState.viewerHand
      .filter((c) => !eligible.has(c.instanceId))
      .map((c) => c.instanceId);
  })();

  const viewerArrangeReady = Boolean(
    displayState.handArrange?.readyPlayerIds.includes(
      displayState.viewerPlayerId
    )
  );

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

  const isHost = Boolean(
    room && session && room.hostPlayerId === session.playerId
  );
  const hasTopPerimeterSeat = seatPositions.some(
    (p) =>
      p.slot === "top-center" ||
      p.slot === "upper-left" ||
      p.slot === "upper-right"
  );
  const hasSidePerimeterSeat = seatPositions.some(
    (p) => p.slot !== "top-center"
  );

  const viewerActionNonce =
    seatActionCounts.get(displayState.viewerPlayerId) ?? 0;

  const viewerSpectatorEntry = isSpectator
    ? room?.spectators.find((s) => s.playerId === session?.playerId)
    : undefined;

  return (
    <div
      data-fullscreen={isMatchFullscreen ? "true" : undefined}
      className={
        isMatchFullscreen
          ? "talo-match-shell flex h-[100dvh] w-full max-w-full flex-col overflow-hidden bg-[var(--bg-canvas)] p-0"
          : "talo-match-shell flex min-h-[calc(100vh-2.75rem)] w-full max-w-full flex-col justify-between overflow-x-clip bg-[var(--bg-canvas)] px-2 pb-2 pt-2 sm:min-h-[calc(100vh-3.5rem)] sm:px-6 sm:pb-3 sm:pt-3"
      }
    >
      {/* Floating exit control when in Fullscreen / Immersive mode */}
      {isMatchFullscreen && (
        <button
          type="button"
          data-testid="exit-fullscreen-btn"
          aria-label="Exit fullscreen"
          title="Exit fullscreen"
          onClick={toggleMatchFullscreen}
          className="fixed right-2.5 top-2.5 z-40 rounded-full border border-[var(--border-subtle)]/70 bg-[#0f1117]/75 p-2 text-[var(--text-muted)] opacity-70 backdrop-blur-sm transition hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] hover:opacity-100"
        >
          <Minimize2 className="h-4 w-4" />
        </button>
      )}

      {/* Compact Single-Row Table HUD */}
      {!isMatchFullscreen && (
      <div className="talo-match-hud relative mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1.5 sm:px-3.5 lg:flex-nowrap">
        <div
          className={`flex min-w-0 items-center gap-1.5 sm:gap-2 ${
            isMobileLandscape
              ? "flex-nowrap overflow-hidden"
              : "flex-wrap lg:flex-nowrap"
          }`}
        >
          <span className="max-w-[140px] truncate font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)]">
            {displayState.presetName}
          </span>
          <span className="shrink-0 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-primary)]">
            {isCasinoMode ? "Hand" : "Rd"} {displayState.roundNumber}
            {displayState.sessionEndMode === "unlimited" ||
            displayState.sessionEndMode === "elimination"
              ? ""
              : displayState.sessionEndMode === "target_points"
                ? ` · Goal ${displayState.targetPoints} pts`
                : `/${displayState.totalRounds}`}
          </span>
          {hasTeams && (
            <div
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] sm:px-2.5"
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
              <span className="talo-landscape-hide hidden sm:inline">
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

        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-1 sm:w-auto sm:shrink-0 sm:justify-end sm:gap-1.5 lg:flex-nowrap">
          {canUseLounge3d && (
            <button
              type="button"
              onClick={() => {
                setIsSelfView(false);
                setLocalWebGLFallback(false);
                const switchingTo3d = effectiveView !== "lounge-3d";
                toggleTableView(effectiveView);
                if (switchingTo3d && isNarrowMobile) {
                  const orient = screen.orientation as
                    | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
                    | undefined;
                  orient?.lock?.("landscape")?.catch?.(() => {});
                }
              }}
              data-testid="toggle-table-view-btn"
              aria-label={
                effectiveView === "lounge-3d"
                  ? "Switch to Classic Top-Down view"
                  : "Switch to 3D Lounge view"
              }
              title={
                effectiveView === "lounge-3d"
                  ? "Switch to Classic Top-Down"
                  : "Switch to 3D Lounge"
              }
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                effectiveView === "lounge-3d"
                  ? "border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/14 text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/22"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
              }`}
            >
              {effectiveView === "lounge-3d" ? (
                <>
                  <Armchair className="h-3.5 w-3.5" />
                  <span>3D</span>
                </>
              ) : (
                <>
                  <LayoutGrid className="h-3.5 w-3.5" />
                  <span>Classic</span>
                </>
              )}
            </button>
          )}

          {effectiveView === "lounge-3d" && !localWebGLFallback && (
            <button
              ref={selfViewToggleRef}
              type="button"
              onClick={() => setIsSelfView((cur) => !cur)}
              data-testid="lounge-self-view-toggle"
              aria-pressed={isSelfView}
              aria-label={
                isSelfView
                  ? "Return to first-person view"
                  : "View your own 3D character"
              }
              title={isSelfView ? "Return to First-Person View" : "Self View (3D Mirror)"}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold transition ${
                isSelfView
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
              }`}
            >
              <UserRound className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">{isSelfView ? "Table" : "Self"}</span>
            </button>
          )}

          <div className="talo-landscape-hide hidden sm:inline-flex">
            <QuickReactionsBar compact onSend={sendReaction} />
          </div>

          {isMobileLandscape && (
            <>
              <button
                type="button"
                onClick={toggleSoundMuted}
                aria-label={soundMuted ? "Unmute sound" : "Mute sound"}
                title={soundMuted ? "Unmute sound" : "Mute sound"}
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
              >
                {soundMuted ? (
                  <VolumeX className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                )}
              </button>
              <button
                type="button"
                onClick={openThemeDrawer}
                aria-label="Table Appearance"
                title="Table Appearance"
                className="inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
              >
                <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() =>
              setTableInfoTab((cur) => (cur === "chat" ? null : "chat"))
            }
            aria-label="Table Chat"
            className="relative inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] sm:px-2.5"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="talo-landscape-hide hidden sm:inline">Chat</span>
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
            <span className="talo-landscape-hide hidden sm:inline">Log</span>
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
            <span className="talo-landscape-hide hidden sm:inline">Rules</span>
          </button>

          {isCasinoMode && isHost && !isSpectator && matchState && !postMatchResult && (
            <button
              type="button"
              disabled={isSubmittingIntent || Boolean(displayState.casino?.endAfterCurrentHand)}
              onClick={() => setShowEndSessionConfirm(true)}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-2 py-1 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/22 disabled:opacity-65 xl:px-2.5"
            >
              <span>
                {displayState.casino?.endAfterCurrentHand ? (
                  "Ending…"
                ) : (
                  <>
                    <span className="sm:hidden">End</span>
                    <span className="hidden sm:inline">End Session</span>
                  </>
                )}
              </span>
            </button>
          )}

          <button
            type="button"
            data-testid="toggle-fullscreen-btn"
            onClick={toggleMatchFullscreen}
            aria-label="Enter fullscreen"
            title="Fullscreen"
            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
          >
            <Maximize2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
          </button>

          <button
            type="button"
            onClick={handleLeaveClick}
            aria-label="Leave match"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[#FCA5A5]"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span className="talo-landscape-hide hidden sm:inline">Leave</span>
          </button>
        </div>
      </div>
      )}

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

      {/* Floating 3s chat preview when drawer is closed */}
      {latestFloatingChat && tableInfoTab !== "chat" && (
        <button
          type="button"
          onClick={() => {
            dismissFloatingChat();
            setTableInfoTab("chat");
          }}
          className="fixed bottom-20 left-3 z-30 flex max-w-[280px] items-center gap-2 rounded-2xl border border-[var(--accent-primary)]/45 bg-[var(--bg-surface)]/95 px-3.5 py-2 text-left text-xs shadow-2xl backdrop-blur-md transition hover:border-[var(--accent-primary)] sm:bottom-5 sm:left-4"
        >
          <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
          <span className="truncate">
            <strong className="text-[var(--accent-primary)]">
              {latestFloatingChat.senderDisplayName}:
            </strong>{" "}
            <span className="text-[var(--text-primary)]">
              {latestFloatingChat.text}
            </span>
          </span>
        </button>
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

      {/* Hoisted WebGL Fallback Notice visible across Classic, Color Rush, Blackjack & Poker */}
      {localWebGLFallback && (
        <div
          role="status"
          className="mx-auto mt-1 rounded-full border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-3 py-1 text-[11px] text-[var(--text-muted)]"
        >
          3D view paused due to WebGL availability. Your 3D preference is saved.
        </div>
      )}

      {/* Viewer Bomb Victim Comic Flash */}
      {viewerBombedFlash && (
        <div
          data-testid="viewer-bombed-flash"
          aria-live="assertive"
          className="pointer-events-none fixed left-1/2 top-24 z-50 -translate-x-1/2 animate-bounce rounded-full border-2 border-[#EF4444] bg-[#FAF8F4] px-5 py-1.5 font-['Space_Grotesk'] text-sm font-black uppercase tracking-wider text-[#D64550] shadow-2xl"
        >
          !? BOMBED!
        </div>
      )}

      {/* Public Exchange Reveal / Double-Joker Immunity Banner */}
      {exchangeBanner && (
        <div
          data-testid="public-exchange-banner"
          className="mx-auto mt-2 flex w-full max-w-2xl flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-primary)]/50 bg-[var(--bg-surface)]/95 px-4 py-2.5 shadow-xl backdrop-blur-md"
        >
          <div className="min-w-0">
            <p className="font-['Space_Grotesk'] text-xs font-bold uppercase tracking-wider text-[var(--accent-primary)]">
              {exchangeBanner.title}
            </p>
            <p className="text-xs text-[var(--text-primary)]">
              {exchangeBanner.subtitle}
            </p>
          </div>
          {exchangeBanner.kind === "reveal" && (
            <div className="flex items-center gap-2">
              {exchangeBanner.givenCards?.map((c) => (
                <PlayingCard key={c.instanceId} card={c} size="sm" />
              ))}
              <span className="text-xs font-bold text-[var(--accent-primary)]">
                ↔
              </span>
              {exchangeBanner.returnedCards?.map((c) => (
                <PlayingCard key={c.instanceId} card={c} size="sm" />
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setExchangeBanner(null)}
            aria-label="Dismiss exchange reveal"
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 2D Clockwise 1-by-1 Dealing Animation */}
      {effectiveView !== "lounge-3d" && !isCasinoMode && (
        <DealingOverlay
          dealNonce={dealAnimNonce}
          seatCoords={seatPositions}
        />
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
            tableViewMode={effectiveView}
            feltId={theme.feltId}
            cardBackId={theme.cardBackId}
            cardFaceId={theme.cardFaceId}
            viewerAvatar={viewerAvatar}
            isSelfView={isSelfView}
            onToggleSelfView={() => setIsSelfView(false)}
            onWebGLFallback={handleWebGLFallback}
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
            tableViewMode={effectiveView}
            feltId={theme.feltId}
            cardBackId={theme.cardBackId}
            cardFaceId={theme.cardFaceId}
            viewerAvatar={viewerAvatar}
            isSelfView={isSelfView}
            onToggleSelfView={() => setIsSelfView(false)}
            onWebGLFallback={handleWebGLFallback}
            turnDeadline={activeTurnDeadline}
            activeReactions={activeReactions}
            onSubmitIntent={submitIntent}
          />
        </Suspense>
      ) : (
        <>
          {effectiveView === "lounge-3d" ? (
            <div
              className={`mx-auto flex w-full min-h-0 flex-1 flex-col justify-center ${
                isMatchFullscreen
                  ? "max-w-none"
                  : isMobileLandscape
                    ? "mt-1 max-w-6xl"
                    : "my-1.5 max-w-6xl gap-2"
              }`}
            >
              <LoungeTableStage
                feltId={theme.feltId}
                cardBackId={theme.cardBackId}
                cardFaceId={theme.cardFaceId}
                feltSlotMode={
                  definition?.playRules.mode === "match_top"
                    ? "match_top"
                    : "trick_pile"
                }
                wildColorHex={(() => {
                  if (definition?.playRules.mode !== "match_top") return null;
                  const top = displayState.topPlayCard;
                  const activeCol = displayState.activeColor;
                  if (
                    !top ||
                    !activeCol ||
                    (!cardHasEffect(top, "wild") && activeCol === top.color)
                  ) {
                    return null;
                  }
                  return getCardColorHex(activeCol);
                })()}
                viewerAvatar={viewerAvatar}
                fpHandsMode={isSpectator ? "hidden" : "table_rest"}
                fanCardCount={sortedHand.length}
                isPeekingHand={isPeekingHand}
                viewerActionNonce={viewerActionNonce}
                isSelfView={isSelfView}
                onToggleSelfView={() => setIsSelfView(false)}
                tableCards={trickPileTableCards}
                drawPileBadge={
                  displayState.pendingDrawPenalty > 0
                    ? `+${displayState.pendingDrawPenalty}`
                    : undefined
                }
                drawPileClickable={Boolean(trickPileTableCards?.drawPileClickable)}
                onClickDrawPile={() => void submitIntent({ type: "draw_card" })}
                onWebGLFallback={handleWebGLFallback}
                seats={lounge3dSeats}
                trickHudSlot={
                  displayState.phase === "playing" ? (
                    definition?.playRules.mode === "match_top" ? (
                      <CenterPile
                        state={displayState}
                        definition={definition}
                        recentEvents={recentEvents}
                        isViewerTurn={isViewerTurn}
                        lastActorSlot={lastActorSlot}
                        compact3dMode
                        heldTrickWin={heldTrickWin}
                        onDrawCard={() => void submitIntent({ type: "draw_card" })}
                      />
                    ) : (
                      <div className="pointer-events-none relative flex flex-col items-center">
                        <div className="pointer-events-none absolute bottom-full mb-1.5">
                          <CenterPile
                            state={displayState}
                            definition={definition}
                            recentEvents={recentEvents}
                            isViewerTurn={isViewerTurn}
                            lastActorSlot={lastActorSlot}
                            compact3dMode
                            hoverInfoOnly={!trickHoveredOrTapped}
                            heldTrickWin={heldTrickWin}
                            onDrawCard={() => void submitIntent({ type: "draw_card" })}
                          />
                        </div>
                        <button
                          type="button"
                          data-testid="trick-cards-hotspot"
                          aria-label="Inspect played cards"
                          onMouseEnter={() => setTrickHoveredOrTapped(true)}
                          onMouseLeave={() => setTrickHoveredOrTapped(false)}
                          onFocus={() => setTrickHoveredOrTapped(true)}
                          onBlur={() => setTrickHoveredOrTapped(false)}
                          onClick={() => setTrickHoveredOrTapped((v) => !v)}
                          className="pointer-events-auto h-20 w-44 cursor-pointer rounded-full bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]/60"
                        />
                      </div>
                    )
                  ) : undefined
                }
                tableSurfaceSlot={
                  displayState.phase === "deck_cut" && !isSpectator ? (
                    <div className="pointer-events-auto mx-auto">
                      <DeckCutOverlay
                        state={displayState}
                        isSubmitting={isSubmittingIntent}
                        onCutDeck={(cutIndex) =>
                          void submitIntent({ type: "cut_deck", cutIndex })
                        }
                      />
                    </div>
                  ) : displayState.phase === "hand_arrange" && !isSpectator ? (
                    <div
                      data-testid="hand-arrange-banner"
                      className="pointer-events-auto mx-auto flex flex-wrap items-center justify-center gap-3 rounded-2xl border border-[var(--accent-primary)]/45 bg-[#12141a]/92 px-4 py-2.5 text-xs shadow-2xl backdrop-blur-md"
                    >
                      <span className="font-semibold text-[var(--text-primary)]">
                        Arrange your hand before Round {displayState.roundNumber} starts
                      </span>
                      {activeTurnDeadline?.playerId === "__phase_arrange__" && (
                        <TurnTimerBadge deadline={activeTurnDeadline} compact />
                      )}
                      <button
                        type="button"
                        disabled={viewerArrangeReady || isSubmittingIntent}
                        data-testid="hand-arrange-ready-btn"
                        onClick={() => void submitIntent({ type: "ready_hand" })}
                        className="rounded-xl bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-60"
                      >
                        {viewerArrangeReady ? "Ready ✓" : "Ready to Play"}
                      </button>
                    </div>
                  ) : displayState.phase === "round_summary" && showRoundSummaryPanel ? (
                    <div className="pointer-events-auto mx-auto">
                      <RoundSummaryOverlay
                        state={displayState}
                        isSubmitting={isSubmittingIntent}
                        onContinue={() =>
                          void submitIntent({ type: "continue_round" })
                        }
                      />
                    </div>
                  ) : !isSpectator && displayState.phase === "card_exchange" ? (
                    <div className="pointer-events-auto mx-auto">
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
                    </div>
                  ) : undefined
                }
                bottomHandSlot={
                  !isSpectator ? (
                    <div className="pointer-events-none flex w-full max-w-5xl flex-col items-center gap-1">
                      <PlayerHand
                        cards={sortedHand}
                        selectedCardIds={selectedCardIds}
                        sortMode={handSortMode}
                        colorOnly={isColorOnly}
                        firstPersonMode
                        hideSortBar={isMobileLandscape && displayState.phase === "playing"}
                        compactLandscape={isMobileLandscape}
                        collapsed={isMobileLandscape && mobileHandCollapsed}
                        onPeekChange={setIsPeekingHand}
                        openingRequiredCardId={openingRequiredCardId}
                        highlightedCardIds={exchangeHighestIds}
                        highlightBadge="Highest"
                        dimmedCardIds={dimmedCardIds}
                        disabledCardIds={exchangeDisabledIds}
                        onToggleCard={(cardId) => {
                          if (isMobileLandscape && mobileHandCollapsed) {
                            setMobileHandCollapsed(false);
                          }
                          toggleCardSelection(cardId);
                        }}
                        onSetSelectedCardIds={setSelectedCardIds}
                        onReorderCards={setCustomCardOrder}
                        onClearSelection={clearSelectedCards}
                        onChangeSortMode={setHandSortMode}
                      />
                    </div>
                  ) : undefined
                }
                bottomDockSlot={
                  !isSpectator && displayState.phase === "playing" ? (
                    <div className={`mx-auto w-full ${isMobileLandscape ? "max-w-full" : "max-w-3xl"}`}>
                      <ActionBar
                        embedded3d
                        embeddedSortControls={
                          isMobileLandscape
                            ? {
                                sortMode: handSortMode,
                                colorOnly: isColorOnly,
                                handCollapsed: mobileHandCollapsed,
                                onToggleHandCollapsed: () =>
                                  setMobileHandCollapsed((v) => !v),
                                onChangeSortMode: setHandSortMode,
                                onClearSelection: clearSelectedCards
                              }
                            : undefined
                        }
                        state={displayState}
                        definition={definition}
                        selectedCount={selectedCardIds.length}
                        isSubmitting={isSubmittingIntent}
                        selectionPreview={selectionPreview}
                        turnDeadline={activeTurnDeadline}
                        viewerReaction={activeReactions[displayState.viewerPlayerId]}
                        onPlay={handlePlayClick}
                        onPass={() => void submitIntent({ type: "pass" })}
                        onDraw={() => void submitIntent({ type: "draw_card" })}
                      />
                    </div>
                  ) : undefined
                }
              />
            </div>
          ) : (
            /* Classic Oval Felt Arena + Perimeter Seating */
            <div className="mx-auto my-1.5 flex w-full max-w-6xl flex-1 flex-col justify-center sm:my-3">
            {/* Mobile / Tablet compact opponent row (< lg avoids cramped 768px side overlaps) */}
            <div className="mb-1.5 flex flex-wrap items-center justify-center gap-1.5 sm:mb-2 sm:gap-2 lg:hidden">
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
                    isBotTakeover={lobbyPlayer?.isBotTakeover ?? false}
                    isPartner={Boolean(hasTeams && viewerTeamId && opp.teamId === viewerTeamId)}
                    username={lobbyPlayer?.username ?? null}
                    rankTitle={rankTitleByPlayerId[opp.playerId] ?? null}
                    isLowCardAlert={definition?.playRules.mode === "match_top" || definition?.playRules.mode === "climb_combo"}
                    isSkipped={skippedPlayerId === opp.playerId}
                    isBombed={bombedPlayerId === opp.playerId}
                    turnDeadline={activeTurnDeadline}
                    reaction={activeReactions[opp.playerId]}
                    avatar={lobbyPlayer?.avatar ?? null}
                    onClickProfile={(u) => void openPlayerProfile(u)}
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
                      isBotTakeover={lobbyPlayer?.isBotTakeover ?? false}
                      isPartner={Boolean(hasTeams && viewerTeamId && opp.teamId === viewerTeamId)}
                      username={lobbyPlayer?.username ?? null}
                      rankTitle={rankTitleByPlayerId[opp.playerId] ?? null}
                      isLowCardAlert={definition?.playRules.mode === "match_top" || definition?.playRules.mode === "climb_combo"}
                      isSkipped={skippedPlayerId === opp.playerId}
                      isBombed={bombedPlayerId === opp.playerId}
                      turnDeadline={activeTurnDeadline}
                      reaction={activeReactions[opp.playerId]}
                      avatar={lobbyPlayer?.avatar ?? null}
                      onClickProfile={(u) => void openPlayerProfile(u)}
                    />
                  </div>
                );
              })}

              <div className="table-felt table-felt-rim relative mx-auto flex min-h-[210px] w-full max-w-4xl items-center justify-center rounded-[48px] px-4 py-5 sm:min-h-[260px] sm:rounded-[112px]">
                {displayState.phase === "deck_cut" && !isSpectator ? (
                  <DeckCutOverlay
                    state={displayState}
                    isSubmitting={isSubmittingIntent}
                    onCutDeck={(cutIndex) =>
                      void submitIntent({ type: "cut_deck", cutIndex })
                    }
                  />
                ) : displayState.phase === "hand_arrange" && !isSpectator ? (
                  <div
                    data-testid="hand-arrange-banner"
                    className="flex flex-col items-center gap-3 rounded-2xl border border-[var(--accent-primary)]/45 bg-[var(--bg-surface)]/95 px-6 py-5 text-center shadow-2xl"
                  >
                    <p className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
                      Arrange Your Hand
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Sort or drag cards into your preferred order before Round{" "}
                      {displayState.roundNumber} begins.
                    </p>
                    {activeTurnDeadline?.playerId === "__phase_arrange__" && (
                      <TurnTimerBadge deadline={activeTurnDeadline} variant="bar" />
                    )}
                    <button
                      type="button"
                      disabled={viewerArrangeReady || isSubmittingIntent}
                      data-testid="hand-arrange-ready-btn"
                      onClick={() => void submitIntent({ type: "ready_hand" })}
                      className="rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:opacity-60"
                    >
                      {viewerArrangeReady ? "Ready ✓" : "Ready to Play"}
                    </button>
                  </div>
                ) : displayState.phase === "round_summary" && showRoundSummaryPanel ? (
                  <RoundSummaryOverlay
                    state={displayState}
                    isSubmitting={isSubmittingIntent}
                    onContinue={() =>
                      void submitIntent({ type: "continue_round" })
                    }
                  />
                ) : !isSpectator && displayState.phase === "card_exchange" ? (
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
                    lastActorSlot={lastActorSlot}
                    heldTrickWin={heldTrickWin}
                    onDrawCard={() => void submitIntent({ type: "draw_card" })}
                  />
                )}
              </div>
            </div>
          </div>
          )}

          {/* Bottom Action Bar + Arched Player Hand (Classic mode only; integrated into Hero 3D Stage in 3D mode!) */}
          {isSpectator ? (
            <div className="mx-auto flex w-full max-w-4xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--status-success)]/35 bg-[var(--bg-surface)]/95 px-4 py-3 text-xs shadow-xl">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--status-success)]/45 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-[var(--status-success)]">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
                  Spectating Live
                </span>
                {viewerSpectatorEntry?.queuedForSeat ? (
                  <span className="rounded-full border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-hover)]">
                    Joining next hand/round
                  </span>
                ) : (
                  <span className="text-[var(--text-muted)]">
                    Read-only live table · {displayState.players.length} players
                  </span>
                )}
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
          ) : effectiveView !== "lounge-3d" ? (
            <div className="mx-auto flex w-full min-w-0 max-w-6xl max-w-full flex-col items-center gap-2">
              {displayState.phase === "playing" && (
                <div className="w-full max-w-3xl">
                  <ActionBar
                    state={displayState}
                    definition={definition}
                    selectedCount={selectedCardIds.length}
                    isSubmitting={isSubmittingIntent}
                    selectionPreview={selectionPreview}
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
                dimmedCardIds={dimmedCardIds}
                disabledCardIds={exchangeDisabledIds}
                onToggleCard={toggleCardSelection}
                onSetSelectedCardIds={setSelectedCardIds}
                onReorderCards={setCustomCardOrder}
                onClearSelection={clearSelectedCards}
                onChangeSortMode={setHandSortMode}
              />
            </div>
          ) : null}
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
          sessionWins={room?.sessionWins}
          rematchReadyPlayerIds={room?.rematchReadyPlayerIds}
          isGuest={session?.accountKind !== "registered"}
          playerUsernames={Object.fromEntries(
            (room?.players ?? []).map((p) => [p.playerId, p.username ?? null])
          )}
          playerAvatars={Object.fromEntries(
            (room?.players ?? []).map((p) => [p.playerId, p.avatar])
          )}
          onClickProfile={(u) => void openPlayerProfile(u)}
          onToggleRematchReady={() => void toggleRematchReady()}
          onOpenUpgradeModal={() => openAuthModal("upgrade")}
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
