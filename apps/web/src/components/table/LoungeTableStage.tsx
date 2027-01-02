import type { CardInstance } from "@talo/engine";
import type { AvatarConfig } from "@talo/protocol";
import { Smartphone, UserRound } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode
} from "react";
import {
  getLoungeBackdropForContext,
  type CardBackId,
  type CardFaceId,
  type TableFeltId
} from "../../config/themes.js";
import type { FirstPersonHandsMode } from "../lounge3d/fp-hands.js";
import type {
  Lounge3DSeatSpec,
  LoungeChipFlightRequest
} from "../lounge3d/Lounge3DCanvas.js";
import type { TableScalePresetId } from "../lounge3d/scene-layout.js";
import type { FeltSlotMode } from "../lounge3d/table-and-room.js";
import type { LoungeTableCardsSpec } from "../lounge3d/table-cards.js";
import { useEffectiveTableView } from "../../hooks/useEffectiveTableView.js";
import { useAppStore } from "../../store/useAppStore.js";
import {
  LoungeSeatOverlay,
  type LoungeSeatViewModel
} from "./LoungeSeatOverlay.js";

const LazyLounge3DCanvas = lazy(() => import("../lounge3d/Lounge3DCanvas.js"));
const EMPTY_CHIP_ANIMS: readonly LoungeChipFlightRequest[] = [];

export interface LoungeTableStageProps {
  feltId: TableFeltId;
  cardBackId: CardBackId;
  cardFaceId?: CardFaceId | undefined;
  isCasino?: boolean | undefined;
  tableLayoutMode?: "standard" | "blackjack" | undefined;
  reserveTopCenterForDealer?: boolean | undefined;
  showPokerBoardSlots?: boolean | undefined;
  feltSlotMode?: FeltSlotMode | undefined;
  showDealerTray?: boolean | undefined;
  showBlackjackBetInlay?: boolean | undefined;
  isBlackjackBetDragOver?: boolean | undefined;
  wildColorHex?: number | null | undefined;
  tableScaleOverride?: TableScalePresetId | undefined;
  viewerAvatar?: AvatarConfig | undefined;
  fpHandsMode?: FirstPersonHandsMode | undefined;
  fanCardCount?: number | undefined;
  heldCards3d?: readonly CardInstance[] | undefined;
  isPeekingHand?: boolean | undefined;
  viewerActionNonce?: number | undefined;
  chipTrickNonce?: number | undefined;
  dealerSeatId?: string | null | undefined;
  isSelfView?: boolean | undefined;
  onToggleSelfView?: (() => void) | undefined;
  seats: readonly LoungeSeatViewModel[];
  tableCards?: LoungeTableCardsSpec | null | undefined;
  viewerBetChips?: number | undefined;
  viewerStackChips?: number | undefined;
  potChips?: number | undefined;
  chipAnimations?: readonly LoungeChipFlightRequest[] | undefined;
  drawPileBadge?: string | undefined;
  drawPileClickable?: boolean | undefined;
  onClickDrawPile?: (() => void) | undefined;
  onWebGLFallback?: (() => void) | undefined;
  /** Compact upright DOM overlay positioned cleanly over the hero 3D stage */
  tableSurfaceSlot?: ReactNode | undefined;
  /** Projected Poker HUD strip positioned in the open felt directly above the community cards */
  pokerHudSlot?: ReactNode | undefined;
  /** Projected Trick HUD pill positioned cleanly above the 3D played cards */
  trickHudSlot?: ReactNode | undefined;
  /** Integrated foreground playable hand framed by the 3D first-person hands */
  bottomHandSlot?: ReactNode | undefined;
  /** Unified translucent action dock integrated inside the bottom edge of the 3D stage */
  bottomDockSlot?: ReactNode | undefined;
  /** Optional overlay layer spanning the table surface */
  overlaySlot?: ReactNode | undefined;
  /** Centered modal-like phase overlay (RoundSummary, DeckCut) bounded to the full stage */
  modalOverlaySlot?: ReactNode | undefined;
  className?: string | undefined;
}

/**
 * Real Three.js 3D First-Person Lounge stage locked to ONE unified height/aspect
 * across Murlan, Color Rush, Blackjack, and Texas Hold'em.
 * Uses GPU-composited dirty-checked `translate3d` for overhead nameplate tracking.
 */
export function LoungeTableStage({
  feltId,
  cardBackId,
  cardFaceId = "classic-ivory",
  isCasino = false,
  tableLayoutMode = "standard",
  reserveTopCenterForDealer = false,
  showPokerBoardSlots = false,
  feltSlotMode,
  showDealerTray = false,
  showBlackjackBetInlay = false,
  isBlackjackBetDragOver = false,
  wildColorHex = null,
  tableScaleOverride,
  viewerAvatar,
  fpHandsMode = "hidden",
  fanCardCount,
  heldCards3d,
  isPeekingHand = false,
  viewerActionNonce = 0,
  chipTrickNonce = 0,
  dealerSeatId = null,
  isSelfView = false,
  onToggleSelfView,
  seats,
  tableCards = null,
  viewerBetChips = 0,
  viewerStackChips = 0,
  potChips = 0,
  chipAnimations = EMPTY_CHIP_ANIMS,
  drawPileBadge,
  drawPileClickable = false,
  onClickDrawPile,
  onWebGLFallback,
  tableSurfaceSlot,
  pokerHudSlot,
  trickHudSlot,
  bottomHandSlot,
  bottomDockSlot,
  overlaySlot,
  modalOverlaySlot,
  className = ""
}: LoungeTableStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const stageSizeRef = useRef<{ w: number; h: number }>({ w: 1080, h: 605 });
  const lastCoordsRef = useRef<Map<string, { x: number; y: number; vis: boolean }>>(
    new Map()
  );
  const drawPileBtnRef = useRef<HTMLButtonElement>(null);
  const lastDrawCoordRef = useRef<{ x: number; y: number; vis: boolean }>({
    x: -1,
    y: -1,
    vis: false
  });
  const pokerHudElRef = useRef<HTMLDivElement>(null);
  const lastPokerHudCoordRef = useRef<{ x: number; y: number; vis: boolean }>({
    x: -1,
    y: -1,
    vis: false
  });
  const trickHudElRef = useRef<HTMLDivElement>(null);
  const lastTrickHudCoordRef = useRef<{ x: number; y: number; vis: boolean }>({
    x: -1,
    y: -1,
    vis: false
  });
  const [webglFailed, setWebglFailed] = useState(false);
  const { isPortraitPhone, isMobileLandscape, isNarrowMobile } =
    useEffectiveTableView();
  const isMatchFullscreen = useAppStore((s) => s.isMatchFullscreen);
  const setTableViewPreference = useAppStore((s) => s.setTableViewPreference);
  const pillRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const returnFromSelfBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (isSelfView) {
      returnFromSelfBtnRef.current?.focus();
    }
  }, [isSelfView]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    stageSizeRef.current = {
      w: el.clientWidth || 1080,
      h: el.clientHeight || 505
    };
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        stageSizeRef.current = { w: rect.width, h: rect.height };
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const registerPillRef = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      pillRefs.current.set(id, el);
    } else {
      pillRefs.current.delete(id);
      lastCoordsRef.current.delete(id);
    }
  }, []);

  const handleUpdateAnchor = useCallback(
    (id: string, xPct: number, yPct: number, visible: boolean) => {
      const el = pillRefs.current.get(id);
      if (!el) return;
      const { w, h } = stageSizeRef.current;
      const isNarrow = w < 640;
      const minPy = Math.max(isNarrow ? 28 : 36, (el.offsetHeight || (isNarrow ? 28 : 40)) + 8);
      const halfPillW = (el.offsetWidth || (isNarrow ? 84 : 112)) / 2;
      const edgePad = isNarrow ? 6 : 12;
      const rawPx = (xPct / 100) * w;
      const px = Math.max(halfPillW + edgePad, Math.min(w - halfPillW - edgePad, rawPx));
      const py = Math.max(minPy, Math.min(h * (isNarrow ? 0.62 : 0.72), (yPct / 100) * h));

      const prev = lastCoordsRef.current.get(id);
      if (
        prev &&
        prev.vis === visible &&
        Math.abs(prev.x - px) < 0.5 &&
        Math.abs(prev.y - py) < 0.5
      ) {
        return;
      }
      lastCoordsRef.current.set(id, { x: px, y: py, vis: visible });
      el.style.opacity = visible ? "1" : "0";
      el.style.visibility = visible ? "visible" : "hidden";
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
      el.querySelectorAll("button").forEach((btn) => {
        btn.tabIndex = visible ? 0 : -1;
      });
    },
    []
  );

  const handleUpdateDrawPileAnchor = useCallback(
    (xPct: number, yPct: number, visible: boolean) => {
      const btn = drawPileBtnRef.current;
      if (!btn) return;
      const { w, h } = stageSizeRef.current;
      const px = (Math.max(5, Math.min(95, xPct)) / 100) * w;
      const py = (Math.max(5, Math.min(95, yPct)) / 100) * h;
      const prev = lastDrawCoordRef.current;
      if (
        prev.vis === visible &&
        Math.abs(prev.x - px) < 0.5 &&
        Math.abs(prev.y - py) < 0.5
      ) {
        return;
      }
      lastDrawCoordRef.current = { x: px, y: py, vis: visible };
      btn.style.opacity = visible ? "1" : "0";
      btn.style.visibility = visible ? "visible" : "hidden";
      btn.tabIndex = visible ? 0 : -1;
      btn.style.pointerEvents = visible ? "auto" : "none";
      btn.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
    },
    []
  );

  const handleUpdatePokerHudAnchor = useCallback(
    (xPct: number, yPct: number, visible: boolean) => {
      const el = pokerHudElRef.current;
      if (!el) return;
      const { w, h } = stageSizeRef.current;
      const px = (Math.max(12, Math.min(88, xPct)) / 100) * w;
      const py = Math.max(36, Math.min(h * 0.65, (yPct / 100) * h));
      const prev = lastPokerHudCoordRef.current;
      if (
        prev.vis === visible &&
        Math.abs(prev.x - px) < 0.5 &&
        Math.abs(prev.y - py) < 0.5
      ) {
        return;
      }
      lastPokerHudCoordRef.current = { x: px, y: py, vis: visible };
      el.style.opacity = visible ? "1" : "0";
      el.style.visibility = visible ? "visible" : "hidden";
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
    },
    []
  );

  const handleUpdateTrickHudAnchor = useCallback(
    (xPct: number, yPct: number, visible: boolean) => {
      const el = trickHudElRef.current;
      if (!el) return;
      const { w, h } = stageSizeRef.current;
      const px = (Math.max(12, Math.min(88, xPct)) / 100) * w;
      const py = Math.max(44, Math.min(h * 0.65, (yPct / 100) * h));
      const prev = lastTrickHudCoordRef.current;
      if (
        prev.vis === visible &&
        Math.abs(prev.x - px) < 0.5 &&
        Math.abs(prev.y - py) < 0.5
      ) {
        return;
      }
      lastTrickHudCoordRef.current = { x: px, y: py, vis: visible };
      el.style.opacity = visible ? "1" : "0";
      el.style.visibility = visible ? "visible" : "hidden";
      el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -50%)`;
    },
    []
  );

  const handleWebGLUnavailable = useCallback(() => {
    setWebglFailed(true);
    onWebGLFallback?.();
  }, [onWebGLFallback]);

  const canvasSeats = useMemo<Lounge3DSeatSpec[]>(
    () =>
      seats.map((s) => ({
        id: s.id,
        avatar: s.avatar,
        isDealer: s.isDealer,
        isCurrentTurn: s.isCurrentTurn,
        isFoldedOrPassed: Boolean(s.isFoldedOrPassed),
        isPeeking: s.isPeeking,
        restingHands: s.restingHands,
        handCount: s.handCount,
        chipBet: s.chipBet,
        chipStack: s.chipStack,
        lastActionNonce: s.lastActionNonce,
        bombedNonce: s.bombedNonce
      })),
    [seats]
  );

  const showProjectedDrawBtn =
    tableCards?.mode === "trick_pile" &&
    (tableCards.drawPileCount ?? 0) > 0 &&
    Boolean(onClickDrawPile);

  const backdrop = getLoungeBackdropForContext(feltId, isCasino);

  // Portrait phones: gate 3D behind a crisp Rotate-to-Landscape prompt (zero WebGL GPU cost while portrait)
  if (isPortraitPhone) {
    return (
      <div
        ref={stageRef}
        data-table-view="lounge-3d-rotate"
        data-testid="lounge-rotate-landscape-prompt"
        data-lounge-backdrop={backdrop.id}
        className={`lounge-stage relative mx-auto flex h-[min(70dvh,500px)] min-h-[340px] w-full max-w-6xl flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--accent-primary)]/35 px-6 text-center shadow-2xl ${className}`}
      >
        <img
          src={backdrop.imageUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 85% 75% at 50% 45%, rgba(16,18,24,0.78) 0%, rgba(10,11,14,0.96) 100%)"
          }}
        />
        <div className="relative z-10 flex max-w-xs flex-col items-center gap-3.5">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 text-[var(--accent-primary)] shadow-lg">
            <Smartphone className="h-8 w-8 rotate-90 transition-transform duration-700" />
          </div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            Rotate to Landscape for 3D Lounge
          </h2>
          <p className="text-xs leading-relaxed text-[var(--text-muted)]">
            Turn your phone sideways to see all seated players, chips, and full-size cards around the 3D table.
          </p>
          <button
            type="button"
            onClick={() => setTableViewPreference("classic")}
            className="mt-1 inline-flex min-h-[42px] items-center justify-center rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)]"
          >
            Switch to Classic View
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={stageRef}
      data-table-view="lounge-3d"
      data-mobile-landscape={isMobileLandscape ? "true" : undefined}
      data-fullscreen={isMatchFullscreen ? "true" : undefined}
      data-lounge-backdrop={backdrop.id}
      className={`lounge-stage relative mx-auto w-full overflow-hidden shadow-2xl ${
        isMatchFullscreen
          ? "h-full min-h-0 flex-1 max-w-none rounded-none border-0"
          : isMobileLandscape
            ? "h-full min-h-0 max-w-6xl flex-1 rounded-xl border border-[var(--border-subtle)]/70"
            : "h-[min(80dvh,640px)] min-h-[500px] max-w-6xl rounded-xl border border-[var(--border-subtle)]/70 sm:h-[640px] sm:rounded-2xl lg:h-[685px] xl:h-[710px]"
      } ${className}`}
    >
      {/* Layer 1: Lazy-loaded Real Three.js 3D Room, Table, Blender GLB Chairs/Characters, FP Hands, Cards & Chips */}
      {!webglFailed ? (
        <div className="absolute inset-0 z-0">
          <Suspense
            fallback={
              <img
                src={backdrop.imageUrl}
                alt=""
                aria-hidden="true"
                className="h-full w-full object-cover object-center opacity-60"
              />
            }
          >
            <LazyLounge3DCanvas
              feltId={feltId}
              cardBackId={cardBackId}
              cardFaceId={cardFaceId}
              isCasino={isCasino}
              tableLayoutMode={tableLayoutMode}
              reserveTopCenterForDealer={reserveTopCenterForDealer}
              showPokerBoardSlots={showPokerBoardSlots}
              feltSlotMode={feltSlotMode}
              showDealerTray={showDealerTray}
              showBlackjackBetInlay={showBlackjackBetInlay}
              isBlackjackBetDragOver={isBlackjackBetDragOver}
              wildColorHex={wildColorHex}
              tableScaleOverride={tableScaleOverride}
              viewerAvatar={viewerAvatar}
              fpHandsMode={fpHandsMode}
              fanCardCount={fanCardCount}
              heldCards3d={heldCards3d}
              isPeekingHand={isPeekingHand}
              viewerActionNonce={viewerActionNonce}
              chipTrickNonce={chipTrickNonce}
              dealerSeatId={dealerSeatId}
              isSelfView={isSelfView}
              seats={canvasSeats}
              tableCards={tableCards}
              viewerBetChips={viewerBetChips}
              viewerStackChips={viewerStackChips}
              potChips={potChips}
              chipAnimations={chipAnimations}
              onUpdateAnchorElement={handleUpdateAnchor}
              onUpdateDrawPileAnchor={handleUpdateDrawPileAnchor}
              onUpdatePokerHudAnchor={handleUpdatePokerHudAnchor}
              onUpdateTrickHudAnchor={handleUpdateTrickHudAnchor}
              onWebGLUnavailable={handleWebGLUnavailable}
            />
          </Suspense>
        </div>
      ) : (
        <img
          src={backdrop.imageUrl}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover object-center opacity-80"
        />
      )}

      {/* Subtle warm edge vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[5]"
        style={{
          background:
            "radial-gradient(ellipse 90% 84% at 50% 42%, transparent 60%, rgba(10, 10, 14, 0.45) 100%)"
        }}
      />

      {/* Projected clickable hit button right over the physical 3D Draw Pile stack */}
      {showProjectedDrawBtn && !webglFailed && !isSelfView && (
        <button
          ref={drawPileBtnRef}
          type="button"
          data-testid="lounge-3d-draw-pile"
          disabled={!drawPileClickable}
          onClick={onClickDrawPile}
          aria-label={`Draw card (${tableCards.drawPileCount} left)${drawPileBadge ? `, ${drawPileBadge}` : ""}`}
          className="group absolute left-0 top-0 z-[24] flex h-24 w-20 cursor-pointer flex-col items-center justify-end rounded-lg border border-transparent bg-transparent pb-1 transition hover:border-[var(--accent-primary)]/60 hover:bg-[var(--accent-primary)]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] disabled:cursor-default disabled:opacity-60"
          style={{
            opacity: 0,
            visibility: "hidden",
            pointerEvents: "none",
            transform: "translate3d(0px, 0px, 0) translate(-50%, -50%)"
          }}
          tabIndex={-1}
        >
          <span className="rounded-full border border-[var(--accent-primary)]/50 bg-[#12141a]/92 px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-primary)] opacity-0 shadow transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
            {drawPileBadge ? `${drawPileBadge} · ` : ""}
            {tableCards.drawPileCount}
          </span>
        </button>
      )}

      {/* Layer 2: Slim Floating Overhead Nameplates projected via translate3d */}
      {!isSelfView && (
        <LoungeSeatOverlay
          seats={seats}
          registerPillRef={registerPillRef}
          fallbackMode={webglFailed}
          hoverOnlyPills={isMobileLandscape || isNarrowMobile}
        />
      )}

      {!isSelfView && overlaySlot && (
        <div className="pointer-events-none absolute inset-0 z-[26]">
          {overlaySlot}
        </div>
      )}

      {/* Projected Poker HUD strip anchored in the open felt directly above community cards */}
      {!isSelfView && pokerHudSlot && (
        <div
          ref={pokerHudElRef}
          data-testid="lounge-poker-hud-anchor"
          className={
            webglFailed
              ? "relative z-[24] flex justify-center pt-2"
              : "pointer-events-none absolute left-0 top-0 z-[24] flex justify-center will-change-transform"
          }
          style={
            webglFailed
              ? undefined
              : {
                  opacity: 0,
                  visibility: "hidden",
                  transform: "translate3d(540px, 240px, 0) translate(-50%, -50%)"
                }
          }
        >
          {pokerHudSlot}
        </div>
      )}

      {/* Projected Trick HUD pill anchored cleanly ABOVE the 3D played cards */}
      {!isSelfView && trickHudSlot && (
        <div
          ref={trickHudElRef}
          data-testid="lounge-trick-hud-anchor"
          className={
            webglFailed
              ? "relative z-[24] flex justify-center pt-2"
              : "pointer-events-none absolute left-0 top-0 z-[24] flex justify-center will-change-transform"
          }
          style={
            webglFailed
              ? undefined
              : {
                  opacity: 0,
                  visibility: "hidden",
                  transform: "translate3d(540px, 190px, 0) translate(-50%, -50%)"
                }
          }
        >
          {trickHudSlot}
        </div>
      )}

      {/* Layer 3: Absolute non-stretching HUD/dropzone overlay bounded strictly above hand/dock */}
      {!isSelfView && tableSurfaceSlot && (
        <div
          className={`pointer-events-none absolute inset-x-0 top-0 z-[25] flex flex-col items-center justify-center px-2 py-1.5 sm:px-4 sm:py-2 ${
            isMobileLandscape
              ? bottomHandSlot && bottomDockSlot
                ? "bottom-[148px]"
                : bottomHandSlot
                  ? "bottom-[104px]"
                  : bottomDockSlot
                    ? "bottom-[58px]"
                    : "bottom-1.5"
              : bottomHandSlot && bottomDockSlot
                ? "bottom-[246px] sm:bottom-[268px] lg:bottom-[276px]"
                : bottomHandSlot
                  ? "bottom-[158px] sm:bottom-[170px] lg:bottom-[178px]"
                  : bottomDockSlot
                    ? "bottom-[78px] sm:bottom-[70px] lg:bottom-[74px]"
                    : "bottom-2 sm:bottom-3"
          }`}
        >
          {tableSurfaceSlot}
        </div>
      )}

      {/* Layer 3b: Centered modal-like phase overlays (RoundSummary, DeckCut) clear of Exit Fullscreen (z-40) */}
      {!isSelfView && modalOverlaySlot && (
        <div
          data-testid="lounge-modal-overlay-slot"
          className="pointer-events-none absolute inset-0 z-[32] flex items-center justify-center p-2 sm:p-4"
        >
          {modalOverlaySlot}
        </div>
      )}

      {/* Layer 4: Integrated First-Person Hand + Unified Translucent In-Stage Action Dock */}
      {!isSelfView && (bottomHandSlot || bottomDockSlot) && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 z-[29] flex flex-col items-center justify-end ${
            isMobileLandscape
              ? "gap-0.5 px-2 pb-1"
              : "gap-1 px-1.5 pb-[max(0.4rem,env(safe-area-inset-bottom))] sm:gap-1.5 sm:px-4 sm:pb-2.5"
          }`}
          style={{
            background:
              "linear-gradient(to top, rgba(10,10,14,0.92) 0%, rgba(10,10,14,0.52) 55%, transparent 100%)"
          }}
        >
          {bottomHandSlot && (
            <div className="relative z-0 flex w-full justify-center">
              {bottomHandSlot}
            </div>
          )}
          {bottomDockSlot && (
            <div className="pointer-events-auto relative z-10 w-full max-w-5xl">
              {bottomDockSlot}
            </div>
          )}
        </div>
      )}

      {/* Clean Self-View pill so user can inspect their 3D character unobstructed */}
      {isSelfView && (
        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-[30] flex justify-center px-4">
          <div className="pointer-events-auto inline-flex items-center gap-3 rounded-full border border-[var(--accent-primary)]/50 bg-[#12141a]/90 px-4 py-1.5 text-xs text-[var(--text-primary)] shadow-2xl backdrop-blur-md">
            <UserRound className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            <span className="font-semibold">Viewing Yourself</span>
            {onToggleSelfView && (
              <button
                ref={returnFromSelfBtnRef}
                type="button"
                onClick={onToggleSelfView}
                className="rounded-full bg-[var(--accent-primary)] px-3 py-1 text-[11px] font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-hover)]"
              >
                Return to Table
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
