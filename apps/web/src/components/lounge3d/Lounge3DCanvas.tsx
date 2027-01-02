import type { CardInstance } from "@talo/engine";
import type { AvatarConfig } from "@talo/protocol";
import { useEffect, useLayoutEffect, useRef } from "react";
import {
  ACESFilmicToneMapping,
  Color,
  FogExp2,
  Group,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Scene,
  Vector3,
  WebGLRenderer
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  getGraphicsTierConfig,
  type GraphicsQualityPreference,
  type GraphicsQualityTier
} from "../../config/graphics.js";
import {
  getCardBack,
  getLoungeBackdropForContext,
  getTableFelt,
  type CardBackId,
  type CardFaceId,
  type TableFeltId
} from "../../config/themes.js";
import { useAppStore } from "../../store/useAppStore.js";
import {
  buildProceduralSeatActor,
  updateSeatActorAnimation,
  type SeatActorRig
} from "./character-builder.js";
import {
  createFirstPersonHandsRig,
  type FirstPersonHandsMode,
  type FirstPersonHandsRig
} from "./fp-hands.js";
import {
  getCachedLoungeGlbAssets,
  loadLoungeGlbAssets,
  type LoungeGlbAssets
} from "./glb-assets.js";
import { createProceduralTextureSet } from "./procedural-textures.js";
import {
  computeResponsiveCameraConfig,
  get3DSeatPlacements,
  getAutoTableScaleForSeatCount,
  getCameraConfigForSeatCount,
  getDealer3DPlacement,
  getScaledFeltAnchors,
  getTableDimensions,
  getViewer3DPlacement,
  LOUNGE_SELF_VIEW_CAMERA_CONFIG,
  resolveExplicitTableScaleFromUrl,
  type FeltAnchor,
  type Seat3DPlacement,
  type TableScalePresetId
} from "./scene-layout.js";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion.js";
import {
  createLoungeTableCardsController,
  type LoungeTableCardsController,
  type LoungeTableCardsSpec
} from "./table-cards.js";
import {
  createLoungeTableChipsController,
  type LoungeChipAnimation,
  type LoungeTableChipsController
} from "./table-chips.js";
import {
  createLoungeRoom,
  createLoungeTable,
  createSharedLoungeChairFactory,
  type FeltSlotMode,
  type LoungeRoomHandle,
  type LoungeTableHandle,
  type SharedChairFactory
} from "./table-and-room.js";

export interface Lounge3DSeatSpec {
  id: string;
  avatar: AvatarConfig;
  isDealer?: boolean | undefined;
  isCurrentTurn: boolean;
  isFoldedOrPassed: boolean;
  isPeeking?: boolean | undefined;
  restingHands?: boolean | undefined;
  handCount: number;
  chipBet?: number | undefined;
  chipStack?: number | undefined;
  lastActionNonce?: number | undefined;
  bombedNonce?: number | undefined;
}

export type ChipAnchorRef =
  | "viewer"
  | "viewer_stack"
  | "viewer_bet"
  | "dealer"
  | "pot"
  | { seatId: string; spot?: "bet" | "stack" | undefined };

export interface LoungeChipFlightRequest {
  id: string;
  amount: number;
  from: ChipAnchorRef;
  to: ChipAnchorRef;
  kind: "wager" | "payout" | "collect";
}

export interface Lounge3DCanvasProps {
  feltId: TableFeltId;
  cardBackId: CardBackId;
  cardFaceId: CardFaceId;
  isCasino: boolean;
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
  seats: readonly Lounge3DSeatSpec[];
  tableCards?: LoungeTableCardsSpec | null | undefined;
  viewerBetChips?: number | undefined;
  viewerStackChips?: number | undefined;
  potChips?: number | undefined;
  chipAnimations?: readonly LoungeChipFlightRequest[] | undefined;
  /** Zero-allocation primitive callback for 60fps overhead nameplate tracking */
  onUpdateAnchorElement?: (
    id: string,
    xPct: number,
    yPct: number,
    visible: boolean
  ) => void;
  /** Zero-allocation primitive callback for projected clickable 3D Draw Pile button */
  onUpdateDrawPileAnchor?: (
    xPct: number,
    yPct: number,
    visible: boolean
  ) => void;
  /** Zero-allocation primitive callback for projected Poker HUD strip above community cards */
  onUpdatePokerHudAnchor?: (
    xPct: number,
    yPct: number,
    visible: boolean
  ) => void;
  /** Zero-allocation primitive callback for projected Trick HUD pill above 3D played cards */
  onUpdateTrickHudAnchor?: (
    xPct: number,
    yPct: number,
    visible: boolean
  ) => void;
  onWebGLUnavailable?: () => void;
}

interface MountedSeatEntry {
  spec: Lounge3DSeatSpec;
  placement: Seat3DPlacement;
  avatarKey: string;
  rig: SeatActorRig;
  chair: Group;
}

export interface Lounge3DMetricsSnapshot {
  fps: number;
  frameTimeMs: number;
  calls: number;
  triangles: number;
  geometries: number;
  textures: number;
  lights: number;
  qualityTier: GraphicsQualityTier;
  dpr: number;
  mountMs: number;
  viewportWidth: number;
  viewportHeight: number;
  camX: number;
  isIdle: boolean;
}

declare global {
  interface Window {
    __TALO_3D_METRICS__?: Lounge3DMetricsSnapshot;
  }
}

const EMPTY_CHIP_ANIMS: readonly LoungeChipFlightRequest[] = [];

function avatarSignature(avatar: AvatarConfig, isDealer?: boolean): string {
  return `${isDealer ? "dealer" : "p"}:${avatar.base}|${avatar.outfit}|${avatar.hair}|${avatar.eyewear}|${avatar.jewelry}`;
}

function getFpLightProfile(
  base: string | undefined,
  isBlackjack = false
): number {
  const mult = isBlackjack ? 0.72 : 1.0;
  switch (base) {
    case "base-warm-ivory":
    case "base-cool-porcelain":
      return 0.22 * mult;
    case "base-golden-olive":
    case "base-amber-bronze":
      return 0.34 * mult;
    default:
      return 0.56 * mult;
  }
}

export default function Lounge3DCanvas({
  feltId,
  cardBackId,
  cardFaceId,
  isCasino,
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
  fanCardCount = 13,
  heldCards3d,
  isPeekingHand = false,
  viewerActionNonce = 0,
  chipTrickNonce = 0,
  dealerSeatId = null,
  isSelfView = false,
  seats,
  tableCards = null,
  viewerBetChips = 0,
  viewerStackChips = 0,
  potChips = 0,
  chipAnimations = EMPTY_CHIP_ANIMS,
  onUpdateAnchorElement,
  onUpdateDrawPileAnchor,
  onUpdatePokerHudAnchor,
  onUpdateTrickHudAnchor,
  onWebGLUnavailable
}: Lounge3DCanvasProps) {
  const nonDealerSeatCount = seats.filter((s) => !s.isDealer).length;
  const effectiveScaleId: TableScalePresetId =
    tableScaleOverride ??
    resolveExplicitTableScaleFromUrl() ??
    getAutoTableScaleForSeatCount(nonDealerSeatCount);
  const prefersReducedMotion = usePrefersReducedMotion();
  const graphicsQualityPref: GraphicsQualityPreference = useAppStore(
    (s) => s.graphicsQuality
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const seatsRef = useRef(seats);
  const feltRef = useRef(feltId);
  const cardBackRef = useRef(cardBackId);
  const cardFaceRef = useRef(cardFaceId);
  const isCasinoRef = useRef(isCasino);
  const layoutModeRef = useRef(tableLayoutMode);
  const tableCardsRef = useRef(tableCards);
  const viewerBetRef = useRef(viewerBetChips);
  const viewerStackRef = useRef(viewerStackChips);
  const dealerSeatIdRef = useRef(dealerSeatId);
  const potChipsRef = useRef(potChips);
  const chipAnimsRef = useRef(chipAnimations);
  const showPokerSlotsRef = useRef(showPokerBoardSlots);
  const effectiveSlotMode: FeltSlotMode =
    feltSlotMode ?? (showPokerBoardSlots ? "poker" : "none");
  const feltSlotModeRef = useRef<FeltSlotMode>(effectiveSlotMode);
  const showDealerTrayRef = useRef(showDealerTray);
  const showBjInlayRef = useRef(showBlackjackBetInlay);
  const bjDragOverRef = useRef(isBlackjackBetDragOver);
  const wildColorHexRef = useRef<number | null>(wildColorHex);
  const viewerAvatarRef = useRef(viewerAvatar);
  const fpHandsModeRef = useRef<FirstPersonHandsMode>(fpHandsMode);
  const fanCardCountRef = useRef<number>(fanCardCount);
  const heldCards3dRef = useRef<readonly CardInstance[] | undefined>(heldCards3d);
  const isPeekingRef = useRef(isPeekingHand);
  const isSelfViewRef = useRef(isSelfView);
  const reducedMotionRef = useRef(prefersReducedMotion);
  const anchorCbRef = useRef(onUpdateAnchorElement);
  const drawPileCbRef = useRef(onUpdateDrawPileAnchor);
  const pokerHudCbRef = useRef(onUpdatePokerHudAnchor);
  const trickHudCbRef = useRef(onUpdateTrickHudAnchor);
  const unavailableCbRef = useRef(onWebGLUnavailable);
  const shakeTraumaRef = useRef(0);
  const lastSlamPlayKeyRef = useRef("");

  useLayoutEffect(() => {
    seatsRef.current = seats;
    feltRef.current = feltId;
    cardBackRef.current = cardBackId;
    cardFaceRef.current = cardFaceId;
    isCasinoRef.current = isCasino;
    layoutModeRef.current = tableLayoutMode;
    tableCardsRef.current = tableCards;
    viewerBetRef.current = viewerBetChips;
    viewerStackRef.current = viewerStackChips;
    dealerSeatIdRef.current = dealerSeatId;
    potChipsRef.current = potChips;
    chipAnimsRef.current = chipAnimations;
    showPokerSlotsRef.current = showPokerBoardSlots;
    feltSlotModeRef.current = effectiveSlotMode;
    showDealerTrayRef.current = showDealerTray;
    showBjInlayRef.current = showBlackjackBetInlay;
    bjDragOverRef.current = isBlackjackBetDragOver;
    wildColorHexRef.current = wildColorHex;
    viewerAvatarRef.current = viewerAvatar;
    fpHandsModeRef.current = fpHandsMode;
    fanCardCountRef.current = fanCardCount;
    heldCards3dRef.current = heldCards3d;
    isPeekingRef.current = isPeekingHand;
    isSelfViewRef.current = isSelfView;
    reducedMotionRef.current = prefersReducedMotion;
    anchorCbRef.current = onUpdateAnchorElement;
    drawPileCbRef.current = onUpdateDrawPileAnchor;
    pokerHudCbRef.current = onUpdatePokerHudAnchor;
    trickHudCbRef.current = onUpdateTrickHudAnchor;
    unavailableCbRef.current = onWebGLUnavailable;
  });

  const sceneApiRef = useRef<{
    room: LoungeRoomHandle;
    table: LoungeTableHandle;
    cardsCtrl: LoungeTableCardsController;
    chipsCtrl: LoungeTableChipsController;
    fpHands: FirstPersonHandsRig | null;
    maxAnisotropy: number;
    syncSeats: (forceRebuild?: boolean) => void;
    syncViewerSelfRig: () => void;
    syncCardsAndChips: () => void;
    syncHeldCards: () => void;
    updateCardBacks: (url: string) => void;
    updateCameraTarget: () => void;
    markDirty: (withShadow?: boolean) => void;
    requestRender: () => void;
  } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const mountStartMs = performance.now();
    const initWidth = Math.max(container.clientWidth, 300);
    const initHeight = Math.max(container.clientHeight, 260);
    const tierConfig = getGraphicsTierConfig(graphicsQualityPref, {
      viewportWidth: typeof window !== "undefined" ? window.innerWidth : initWidth,
      viewportHeight: typeof window !== "undefined" ? window.innerHeight : initHeight
    });

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        antialias: tierConfig.antialias,
        powerPreference: tierConfig.tier === "performance" ? "default" : "high-performance",
        alpha: false
      });
    } catch {
      unavailableCbRef.current?.();
      return;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      unavailableCbRef.current?.();
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    let scheduleRenderFn: (() => void) | null = null;
    let currentDpr = Math.min(window.devicePixelRatio || 1, tierConfig.maxDpr);
    let shadowDirty = true;
    let anchorsDirty = true;
    let activeUntilMs = performance.now() + 1800;

    renderer.setPixelRatio(currentDpr);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.96;
    renderer.domElement.className = "block h-full w-full";
    renderer.domElement.style.touchAction = "pan-y";
    renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    scene.background = new Color("#0c0b0e");
    const roomFog = new FogExp2(0x0d0b0e, 0.042);
    scene.fog = roomFog;

    const pmrem = new PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.20;
    roomEnv.dispose();

    const width = initWidth;
    const height = initHeight;
    renderer.setSize(width, height);

    const dims = getTableDimensions(effectiveScaleId);
    const anchors = getScaledFeltAnchors(dims);

    const initialNonDealerCount = seatsRef.current.filter((s) => !s.isDealer).length;
    const initMode =
      layoutModeRef.current === "blackjack" || reserveTopCenterForDealer
        ? "blackjack"
        : "standard";
    const initAspect = width / height;
    const initWinW =
      typeof window !== "undefined" ? window.innerWidth : container.clientWidth;
    const initWinH =
      typeof window !== "undefined" ? window.innerHeight : height;
    let isCompactMobile = initWinW < 1024 || initWinH <= 520;
    const initShortLandscape = initWinH <= 520 && initAspect > 1.0;
    const baseInitCam = isSelfViewRef.current
      ? LOUNGE_SELF_VIEW_CAMERA_CONFIG
      : getCameraConfigForSeatCount(initialNonDealerCount, initMode);
    const initCam = computeResponsiveCameraConfig(baseInitCam, initAspect, {
      isSelfView: isSelfViewRef.current,
      opponentCount: initialNonDealerCount,
      mode: initMode,
      isShortLandscape: initShortLandscape
    });

    const camera = new PerspectiveCamera(
      initCam.fov,
      initAspect,
      initCam.near,
      initCam.far
    );
    camera.position.set(...initCam.position);
    camera.lookAt(...initCam.lookAt);
    scene.add(camera);

    // Single warm camera-attached fill light (hidden on portrait & short mobile landscape)
    const hideFpForCompact =
      initAspect < 0.95 ||
      (typeof window !== "undefined" ? window.innerHeight : height) <= 500;
    const initFpFill = getFpLightProfile(
      viewerAvatarRef.current?.base,
      initMode === "blackjack"
    );
    const fpHandLight = new PointLight(
      0xffdfb0,
      isSelfViewRef.current || hideFpForCompact || fpHandsModeRef.current === "hidden"
        ? 0
        : initFpFill,
      1.6,
      1.7
    );
    fpHandLight.position.set(0, 0.34, -0.28);
    camera.add(fpHandLight);

    const textures = createProceduralTextureSet();
    const initialMood = getLoungeBackdropForContext(
      feltRef.current,
      isCasinoRef.current
    ).id;
    const felt = getTableFelt(feltRef.current);
    const cardBackUrl = getCardBack(cardBackRef.current).imageUrl;
    const maxAnisotropy = Math.min(
      tierConfig.maxAnisotropy,
      renderer.capabilities.getMaxAnisotropy?.() ?? 4
    );

    let activeGlbAssets: LoungeGlbAssets | null = getCachedLoungeGlbAssets();
    let room: LoungeRoomHandle = createLoungeRoom(
      initialMood,
      textures,
      activeGlbAssets,
      {
        shadowMapSize: tierConfig.shadowMapSize,
        enableTurnSpot: tierConfig.enableTurnSpot
      }
    );
    scene.add(room.group);

    const table = createLoungeTable(felt.imageUrl, textures, dims, {
      onTextureLoaded: () => {
        activeUntilMs = Math.max(activeUntilMs, performance.now() + 250);
        scheduleRenderFn?.();
      }
    });
    table.setTableProps({
      feltSlotMode: feltSlotModeRef.current,
      showDealerTray: showDealerTrayRef.current,
      showBlackjackBetInlay: showBjInlayRef.current
    });
    table.setBlackjackBetHighlight(bjDragOverRef.current);
    table.setWildColorHex(wildColorHexRef.current);
    scene.add(table.group);

    const cardsCtrl = createLoungeTableCardsController(
      cardFaceRef.current,
      cardBackUrl,
      textures,
      {
        dimensions: dims,
        maxAnisotropy,
        texWidth: tierConfig.cardTexW,
        texHeight: tierConfig.cardTexH,
        onEmblemsUpdated: () => {
          fpHands?.setHeldCards(
            heldCards3dRef.current ?? [],
            cardFaceRef.current,
            maxAnisotropy,
            cardsCtrl.getEmblemImages()
          );
          activeUntilMs = Math.max(activeUntilMs, performance.now() + 250);
          scheduleRenderFn?.();
        },
        onTextureLoaded: () => {
          activeUntilMs = Math.max(activeUntilMs, performance.now() + 250);
          scheduleRenderFn?.();
        }
      }
    );
    scene.add(cardsCtrl.group);

    const chipsCtrl = createLoungeTableChipsController(textures, maxAnisotropy);
    scene.add(chipsCtrl.group);

    let fpHands: FirstPersonHandsRig | null = viewerAvatarRef.current
      ? createFirstPersonHandsRig(viewerAvatarRef.current, activeGlbAssets, textures)
      : null;
    if (fpHands) {
      fpHands.setMode(
        isSelfViewRef.current || hideFpForCompact
          ? "hidden"
          : fpHandsModeRef.current
      );
      fpHands.setPeeking(isPeekingRef.current);
      fpHands.setWideCamera(initialNonDealerCount >= 4);
      fpHands.setFanCardCount(fanCardCountRef.current);
      fpHands.setHeldCards(
        heldCards3dRef.current ?? [],
        cardFaceRef.current,
        maxAnisotropy,
        cardsCtrl.getEmblemImages()
      );
      camera.add(fpHands.group);
    }
    room.setSelfViewLight(isSelfViewRef.current);

    let chairFactory: SharedChairFactory = createSharedLoungeChairFactory(
      textures,
      activeGlbAssets
    );

    const seatsLayer = new Group();
    scene.add(seatsLayer);

    const viewerSelfLayer = new Group();
    scene.add(viewerSelfLayer);
    let viewerSelfRig: { rig: SeatActorRig; chair: Group; avatarKey: string } | null = null;

    const mounted = new Map<string, MountedSeatEntry>();
    const placementById = new Map<string, Seat3DPlacement>();
    const scratchWorld = new Vector3();
    const drawPileWorld = new Vector3(
      anchors.drawPile.x,
      0.1,
      anchors.drawPile.z
    );
    // Position Poker pot hover hotspot directly over the center pot chips
    const pokerHudWorld = new Vector3(
      anchors.pokerPot.x,
      0.08,
      anchors.pokerPot.z
    );
    // Position trick cards hover hotspot directly over the center played cards
    const trickHudWorld = new Vector3(
      anchors.trickCenter.x,
      0.08,
      anchors.trickCenter.z
    );

    const currentCamTarget = {
      px: initCam.position[0],
      py: initCam.position[1],
      pz: initCam.position[2],
      lx: initCam.lookAt[0],
      ly: initCam.lookAt[1],
      lz: initCam.lookAt[2],
      fov: initCam.fov
    };

    const resolveChipAnchor = (ref: ChipAnchorRef): FeltAnchor => {
      const isPoker = feltSlotModeRef.current === "poker";
      if (ref === "viewer") return anchors.viewerOrigin;
      if (ref === "viewer_stack") return anchors.viewerStack;
      if (ref === "viewer_bet")
        return isPoker ? anchors.pokerViewerBet : anchors.viewerBet;
      if (ref === "dealer") return anchors.dealerTray;
      if (ref === "pot") return anchors.pokerPot;
      const p = placementById.get(ref.seatId);
      if (p) {
        return ref.spot === "stack"
          ? { x: p.chipX, z: p.chipZ }
          : { x: p.betX, z: p.betZ };
      }
      return anchors.pokerPot;
    };

    const pointer = { targetX: 0, targetY: 0, currentX: 0, currentY: 0 };
    const dragLook = {
      active: false,
      startX: 0,
      startY: 0,
      targetYaw: 0,
      targetPitch: 0,
      yaw: 0,
      pitch: 0
    };

    const updateCameraTarget = () => {
      const nonDealerCount = seatsRef.current.filter((s) => !s.isDealer).length;
      const effectiveMode =
        layoutModeRef.current === "blackjack" || reserveTopCenterForDealer
          ? "blackjack"
          : "standard";
      const aspect = camera.aspect || 1.6;
      const winW =
        typeof window !== "undefined" ? window.innerWidth : container.clientWidth;
      const winH =
        typeof window !== "undefined" ? window.innerHeight : container.clientHeight;
      isCompactMobile = winW < 1024 || winH <= 520;
      if (isCompactMobile) {
        pointer.targetX = 0;
        pointer.targetY = 0;
        pointer.currentX = 0;
        pointer.currentY = 0;
        dragLook.active = false;
        dragLook.targetYaw = 0;
        dragLook.targetPitch = 0;
        dragLook.yaw = 0;
        dragLook.pitch = 0;
      }
      const isShortLandscape = winH <= 520 && aspect > 1.0;
      const baseTarget = isSelfViewRef.current
        ? LOUNGE_SELF_VIEW_CAMERA_CONFIG
        : getCameraConfigForSeatCount(nonDealerCount, effectiveMode);
      const targetCam = computeResponsiveCameraConfig(baseTarget, aspect, {
        isSelfView: isSelfViewRef.current,
        opponentCount: nonDealerCount,
        mode: effectiveMode,
        isShortLandscape
      });
      currentCamTarget.px = targetCam.position[0];
      currentCamTarget.py = targetCam.position[1];
      currentCamTarget.pz = targetCam.position[2];
      currentCamTarget.lx = targetCam.lookAt[0];
      currentCamTarget.ly = targetCam.lookAt[1];
      currentCamTarget.lz = targetCam.lookAt[2];
      currentCamTarget.fov = targetCam.fov;
      const compactFpHidden = aspect < 0.95 || winH <= 500;
      const fpVisible =
        !isSelfViewRef.current &&
        !compactFpHidden &&
        fpHandsModeRef.current !== "hidden";
      fpHandLight.intensity = fpVisible
        ? getFpLightProfile(
            viewerAvatarRef.current?.base,
            effectiveMode === "blackjack"
          )
        : 0;
      fpHands?.setMode(fpVisible ? fpHandsModeRef.current : "hidden");
      room.setSelfViewLight(isSelfViewRef.current);
      anchorsDirty = true;
      activeUntilMs = Math.max(activeUntilMs, performance.now() + 900);
    };

    const syncHeldCards = () => {
      fpHands?.setHeldCards(
        heldCards3dRef.current ?? [],
        cardFaceRef.current,
        maxAnisotropy,
        cardsCtrl.getEmblemImages()
      );
    };

    const syncCardsAndChips = () => {
      const cardAnchorBySeatId = new Map<string, FeltAnchor>();
      const seatOriginBySeatId = new Map<string, FeltAnchor>();
      const seatYawBySeatId = new Map<string, number>();
      for (const [id, p] of placementById.entries()) {
        cardAnchorBySeatId.set(id, { x: p.cardX, z: p.cardZ });
        seatOriginBySeatId.set(id, { x: p.x, z: p.z });
        seatYawBySeatId.set(id, p.cardYawRad);
      }
      cardsCtrl.updateSpec(
        tableCardsRef.current,
        { cardAnchorBySeatId, seatOriginBySeatId, seatYawBySeatId },
        reducedMotionRef.current
      );
      const tc = tableCardsRef.current;
      if (tc?.mode === "trick_pile" && tc.plays.length > 0 && !reducedMotionRef.current) {
        const latest = tc.plays[tc.plays.length - 1]!;
        if (latest.playKey !== lastSlamPlayKeyRef.current) {
          lastSlamPlayKeyRef.current = latest.playKey;
          if ((latest.slamIntensity ?? 0) >= 0.25) {
            shakeTraumaRef.current = Math.max(
              shakeTraumaRef.current,
              0.45 + (latest.slamIntensity ?? 0.5) * 0.55
            );
          }
        }
      }

      const isPoker = feltSlotModeRef.current === "poker";
      const stacks: Array<{
        id: string;
        anchor: FeltAnchor;
        amount: number;
        kind?: "bet" | "bankroll" | undefined;
        yaw?: number | undefined;
      }> = [];
      for (const spec of seatsRef.current) {
        if (spec.isDealer) continue;
        const p = placementById.get(spec.id);
        if (!p) continue;
        if ((spec.chipStack ?? 0) > 0) {
          stacks.push({
            id: `stack:${spec.id}`,
            anchor: { x: p.chipX, z: p.chipZ },
            amount: spec.chipStack ?? 0,
            kind: "bankroll",
            yaw: p.cardYawRad
          });
        }
        if ((spec.chipBet ?? 0) > 0) {
          stacks.push({
            id: `bet:${spec.id}`,
            anchor: { x: p.betX, z: p.betZ },
            amount: spec.chipBet ?? 0,
            kind: "bet"
          });
        }
      }
      if (viewerStackRef.current > 0) {
        stacks.push({
          id: "stack:viewer",
          anchor: anchors.viewerStack,
          amount: viewerStackRef.current,
          kind: "bankroll"
        });
      }
      if (viewerBetRef.current > 0) {
        stacks.push({
          id: "bet:viewer",
          anchor: isPoker ? anchors.pokerViewerBet : anchors.viewerBet,
          amount: viewerBetRef.current,
          kind: "bet"
        });
      }
      if (potChipsRef.current > 0) {
        stacks.push({
          id: "pot:center",
          anchor: anchors.pokerPot,
          amount: potChipsRef.current,
          kind: "bet"
        });
      }
      chipsCtrl.setStaticStacks(stacks);

      // Update 3D brushed-gold Dealer Puck (`D`) position
      const dId = dealerSeatIdRef.current;
      if (isPoker && dId) {
        const dp = placementById.get(dId);
        if (dp) {
          table.setDealerPuckAnchor({
            x: dp.cardX * 0.85 - Math.cos(dp.cardYawRad) * 0.28,
            z: dp.cardZ * 0.85 + Math.sin(dp.cardYawRad) * 0.28
          });
        } else {
          table.setDealerPuckAnchor(anchors.viewerDealerPuck);
        }
      } else {
        table.setDealerPuckAnchor(null);
      }

      const resolvedAnims: LoungeChipAnimation[] = chipAnimsRef.current.map((a) => ({
        id: a.id,
        amount: a.amount,
        from: resolveChipAnchor(a.from),
        to: resolveChipAnchor(a.to),
        kind: a.kind
      }));
      chipsCtrl.queueAnimations(resolvedAnims, reducedMotionRef.current);
    };

    const syncSeats = (forceRebuild = false) => {
      const list = seatsRef.current;
      const nonDealer = list.filter((s) => !s.isDealer);
      fpHands?.setWideCamera(nonDealer.length >= 4);
      const effectiveMode =
        layoutModeRef.current === "blackjack" || reserveTopCenterForDealer
          ? "blackjack"
          : "standard";
      const placements = get3DSeatPlacements(nonDealer.length, {
        reserveTopCenter: reserveTopCenterForDealer,
        mode: effectiveMode,
        dimensions: dims
      });

      updateCameraTarget();

      placementById.clear();
      let nonDealerIdx = 0;
      for (const spec of list) {
        if (spec.isDealer) {
          placementById.set(spec.id, getDealer3DPlacement(dims));
        } else {
          const p = placements[nonDealerIdx++];
          if (p) {
            placementById.set(spec.id, p);
          }
        }
      }

      const activeIds = new Set(list.map((s) => s.id));
      for (const [id, entry] of mounted.entries()) {
        if (!activeIds.has(id)) {
          seatsLayer.remove(entry.rig.root);
          seatsLayer.remove(entry.chair);
          entry.rig.dispose();
          mounted.delete(id);
        }
      }

      const currentBackUrl = getCardBack(cardBackRef.current).imageUrl;

      list.forEach((spec, idx) => {
        const placement = placementById.get(spec.id);
        if (!placement) return;
        const sig = avatarSignature(spec.avatar, spec.isDealer);
        const existing = mounted.get(spec.id);

        if (!forceRebuild && existing && existing.avatarKey === sig) {
          const nextNonce = spec.lastActionNonce ?? 0;
          if (nextNonce > existing.rig.lastActionNonce) {
            existing.rig.lastActionNonce = nextNonce;
            if (spec.isFoldedOrPassed) {
              existing.rig.passProgress = 1;
            } else {
              existing.rig.flickProgress = 1;
            }
          }
          const nextBombed = spec.bombedNonce ?? 0;
          if (nextBombed > existing.rig.lastBombedNonce) {
            existing.rig.lastBombedNonce = nextBombed;
            existing.rig.shockProgress = 1;
            shakeTraumaRef.current = Math.max(shakeTraumaRef.current, 0.45);
          }
          existing.spec = spec;
          existing.placement = placement;
          existing.rig.root.position.set(placement.x, -0.04, placement.z);
          existing.rig.root.rotation.y = placement.yawRad;
          existing.rig.setHandCount(spec.isDealer ? 0 : spec.handCount);
          existing.rig.setRestingPose(Boolean(spec.restingHands));
          const chairBackX =
            placement.x - Math.sin(placement.yawRad) * placement.chairOffset;
          const chairBackZ =
            placement.z - Math.cos(placement.yawRad) * placement.chairOffset;
          existing.chair.position.set(chairBackX, -0.06, chairBackZ);
          existing.chair.rotation.y = placement.yawRad;
          return;
        }

        if (existing) {
          seatsLayer.remove(existing.rig.root);
          seatsLayer.remove(existing.chair);
          existing.rig.dispose();
          mounted.delete(spec.id);
        }

        const rig = buildProceduralSeatActor(spec.avatar, {
          cardBackUrl: currentBackUrl,
          isDealer: Boolean(spec.isDealer),
          handCount: spec.handCount,
          seed: idx * 2.31 + 0.7,
          onTextureLoaded: () => scheduleRenderFn?.(),
          textures,
          glbAssets: activeGlbAssets
        });
        rig.lastActionNonce = spec.lastActionNonce ?? 0;
        rig.lastBombedNonce = spec.bombedNonce ?? 0;
        rig.setRestingPose(Boolean(spec.restingHands));
        rig.root.position.set(placement.x, -0.04, placement.z);
        rig.root.rotation.y = placement.yawRad;

        const chair = chairFactory.createChair();
        const chairBackX =
          placement.x - Math.sin(placement.yawRad) * placement.chairOffset;
        const chairBackZ =
          placement.z - Math.cos(placement.yawRad) * placement.chairOffset;
        chair.position.set(chairBackX, -0.06, chairBackZ);
        chair.rotation.y = placement.yawRad;

        seatsLayer.add(chair);
        seatsLayer.add(rig.root);

        mounted.set(spec.id, {
          spec,
          placement,
          avatarKey: sig,
          rig,
          chair
        });
      });
    };

    const syncViewerSelfRig = (forceRebuild = false) => {
      const av = viewerAvatarRef.current;
      const shouldShow = Boolean(isSelfViewRef.current && av);
      if (!shouldShow) {
        if (viewerSelfRig) {
          viewerSelfLayer.remove(viewerSelfRig.rig.root);
          viewerSelfLayer.remove(viewerSelfRig.chair);
          viewerSelfRig.rig.dispose();
          viewerSelfRig = null;
        }
        return;
      }
      const sig = avatarSignature(av!, false);
      if (!forceRebuild && viewerSelfRig && viewerSelfRig.avatarKey === sig) {
        return;
      }
      if (viewerSelfRig) {
        viewerSelfLayer.remove(viewerSelfRig.rig.root);
        viewerSelfLayer.remove(viewerSelfRig.chair);
        viewerSelfRig.rig.dispose();
        viewerSelfRig = null;
      }
      const vp = getViewer3DPlacement(dims);
      const rig = buildProceduralSeatActor(av!, {
        cardBackUrl: getCardBack(cardBackRef.current).imageUrl,
        isDealer: false,
        handCount: fpHandsModeRef.current === "hold_cards" ? 3 : 0,
        seed: 7.7,
        onTextureLoaded: () => scheduleRenderFn?.(),
        textures,
        glbAssets: activeGlbAssets
      });
      rig.root.position.set(vp.x, -0.04, vp.z);
      rig.root.rotation.y = vp.yawRad;

      const chair = chairFactory.createChair();
      chair.position.set(
        vp.x - Math.sin(vp.yawRad) * vp.chairOffset,
        -0.06,
        vp.z - Math.cos(vp.yawRad) * vp.chairOffset
      );
      chair.rotation.y = vp.yawRad;
      viewerSelfLayer.add(chair);
      viewerSelfLayer.add(rig.root);
      viewerSelfRig = { rig, chair, avatarKey: sig };
    };

    const updateCardBacks = (url: string) => {
      cardsCtrl.setCardBackUrl(url);
      for (const entry of mounted.values()) {
        entry.rig.setCardBackUrl(url);
      }
      viewerSelfRig?.rig.setCardBackUrl(url);
    };

    syncSeats();
    syncViewerSelfRig();
    const mountMs = Number((performance.now() - mountStartMs).toFixed(1));
    sceneApiRef.current = {
      room,
      table,
      cardsCtrl,
      chipsCtrl,
      fpHands,
      maxAnisotropy,
      syncSeats,
      syncViewerSelfRig,
      syncCardsAndChips,
      syncHeldCards,
      updateCardBacks,
      updateCameraTarget,
      markDirty: (withShadow = false) => {
        anchorsDirty = true;
        if (withShadow) shadowDirty = true;
        activeUntilMs = Math.max(activeUntilMs, performance.now() + 900);
      },
      requestRender: () => scheduleRenderFn?.()
    };

    // Upgrade room, chairs, FP hands, and actors seamlessly once Blender `.glb` prototypes resolve
    let disposed = false;
    if (!activeGlbAssets) {
      void loadLoungeGlbAssets().then((loaded) => {
        if (disposed || !loaded) return;
        activeGlbAssets = loaded;

        const oldRoom = room;
        room = createLoungeRoom(
          getLoungeBackdropForContext(feltRef.current, isCasinoRef.current).id,
          textures,
          activeGlbAssets,
          {
            shadowMapSize: tierConfig.shadowMapSize,
            enableTurnSpot: tierConfig.enableTurnSpot
          }
        );
        room.setSelfViewLight(isSelfViewRef.current);
        scene.remove(oldRoom.group);
        scene.add(room.group);
        oldRoom.dispose();

        if (fpHands) {
          camera.remove(fpHands.group);
          fpHands.dispose();
          fpHands = null;
        }
        if (viewerAvatarRef.current) {
          fpHands = createFirstPersonHandsRig(
            viewerAvatarRef.current,
            activeGlbAssets,
            textures
          );
          const compactNow =
            (camera.aspect || 1.6) < 0.95 ||
            (typeof window !== "undefined" ? window.innerHeight : container.clientHeight) <= 500;
          fpHands.setMode(
            isSelfViewRef.current || compactNow
              ? "hidden"
              : fpHandsModeRef.current
          );
          fpHands.setPeeking(isPeekingRef.current);
          fpHands.setWideCamera(
            seatsRef.current.filter((s) => !s.isDealer).length >= 4
          );
          fpHands.setFanCardCount(fanCardCountRef.current);
          fpHands.setHeldCards(
            heldCards3dRef.current ?? [],
            cardFaceRef.current,
            maxAnisotropy,
            cardsCtrl.getEmblemImages()
          );
          camera.add(fpHands.group);
        }

        const oldChairFactory = chairFactory;
        chairFactory = createSharedLoungeChairFactory(textures, activeGlbAssets);
        if (sceneApiRef.current) {
          sceneApiRef.current.room = room;
          sceneApiRef.current.fpHands = fpHands;
        }
        syncSeats(true);
        syncViewerSelfRig(true);
        oldChairFactory.dispose();
        shadowDirty = true;
        anchorsDirty = true;
        activeUntilMs = Math.max(activeUntilMs, performance.now() + 1200);
        scheduleRenderFn?.();
      });
    }

    const handlePointerMove = (e: PointerEvent) => {
      if (reducedMotionRef.current || isCompactMobile) return;
      if (dragLook.active) {
        const dx = (e.clientX - dragLook.startX) / 260;
        const dy = (e.clientY - dragLook.startY) / 260;
        dragLook.targetYaw = Math.max(-0.45, Math.min(0.45, dx));
        dragLook.targetPitch = Math.max(-0.16, Math.min(0.16, dy));
        activeUntilMs = Math.max(activeUntilMs, performance.now() + 700);
        return;
      }
      if (e.pointerType && e.pointerType !== "mouse") return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pointer.targetX = Math.max(-1, Math.min(1, nx));
      pointer.targetY = Math.max(-1, Math.min(1, ny));
      activeUntilMs = Math.max(activeUntilMs, performance.now() + 650);
    };
    const handlePointerDown = (e: PointerEvent) => {
      if (reducedMotionRef.current || isCompactMobile) return;
      if (e.pointerType && e.pointerType !== "mouse") return;
      if (e.button !== 0 && e.button !== 2) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        t.closest(
          "button, input, a, [role='dialog'], [role='button'], [draggable='true'], [data-testid='bj-betting-circle']"
        )
      ) {
        return;
      }
      dragLook.active = true;
      dragLook.startX = e.clientX;
      dragLook.startY = e.clientY;
      activeUntilMs = Math.max(activeUntilMs, performance.now() + 900);
      container.style.cursor = "grabbing";
    };
    const handlePointerUp = () => {
      dragLook.active = false;
      dragLook.targetYaw = 0;
      dragLook.targetPitch = 0;
      pointer.targetX = 0;
      pointer.targetY = 0;
      container.style.cursor = "";
    };
    const handlePointerLeave = () => {
      if (!dragLook.active) {
        pointer.targetX = 0;
        pointer.targetY = 0;
        activeUntilMs = Math.max(activeUntilMs, performance.now() + 650);
      }
    };
    const handleContextMenu = (e: MouseEvent) => {
      if (dragLook.active) e.preventDefault();
    };
    container.addEventListener("pointerdown", handlePointerDown);
    container.addEventListener("pointerleave", handlePointerLeave);
    container.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    window.addEventListener("blur", handlePointerUp);

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      camera.aspect = rect.width / rect.height;
      updateCameraTarget();
      camera.updateProjectionMatrix();
      renderer.setSize(rect.width, rect.height);
      scheduleRenderFn?.();
    });
    ro.observe(container);

    const smoothCam = { ...currentCamTarget };
    const lastProjCam = {
      px: Number.NaN,
      py: Number.NaN,
      pz: Number.NaN,
      qx: Number.NaN,
      qy: Number.NaN,
      qz: Number.NaN,
      qw: Number.NaN,
      fov: Number.NaN
    };
    let rafId = 0;
    let isHidden = typeof document !== "undefined" ? document.hidden : false;
    let lastTime = performance.now();
    let lastShadowUpdateMs = 0;
    let lastRenderedAtMs = 0;
    let emaFrameMs = 16.7;
    let framesSinceMetrics = 0;
    let metricsWindowStartMs = performance.now();
    let lastDprAdjustMs = performance.now();
    const startTime = lastTime;

    const animate = (now: number) => {
      if (disposed || isHidden) {
        rafId = 0;
        return;
      }
      if (reducedMotionRef.current) {
        rafId = 0;
      } else {
        rafId = window.requestAnimationFrame(animate);
      }

      const reducedMotion = reducedMotionRef.current;
      const isSceneActive =
        !reducedMotion &&
        (dragLook.active ||
          now < activeUntilMs ||
          shakeTraumaRef.current > 0.005 ||
          Math.abs(currentCamTarget.px - smoothCam.px) > 0.004 ||
          Math.abs(currentCamTarget.py - smoothCam.py) > 0.004 ||
          Math.abs(currentCamTarget.pz - smoothCam.pz) > 0.004 ||
          Math.abs(currentCamTarget.fov - smoothCam.fov) > 0.05 ||
          Math.abs(pointer.targetX - pointer.currentX) > 0.006 ||
          Math.abs(pointer.targetY - pointer.currentY) > 0.006);

      const targetFps = isSceneActive
        ? tierConfig.activeFpsCap
        : tierConfig.idleFpsCap;
      const minFrameGapMs = reducedMotion ? 0 : 1000 / Math.max(10, targetFps);
      if (!reducedMotion && !anchorsDirty && now - lastRenderedAtMs < minFrameGapMs * 0.92) {
        return;
      }
      lastRenderedAtMs = now;

      const renderWorkStart = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      let activeEntry: MountedSeatEntry | null = null;
      let anyActorBurstAnim = false;
      for (const entry of mounted.values()) {
        if (entry.spec.isCurrentTurn) {
          activeEntry = entry;
        }
        if (
          entry.rig.flickProgress > 0.005 ||
          entry.rig.passProgress > 0.005 ||
          entry.rig.shockProgress > 0.005
        ) {
          anyActorBurstAnim = true;
        }
      }

      if (activeEntry) {
        room.setActiveSeatLight(
          activeEntry.placement.spotX,
          activeEntry.placement.spotZ,
          true
        );
      } else {
        room.setActiveSeatLight(0, -1.5, false);
      }
      if (room.updateLampGlow(elapsed, reducedMotion) || anyActorBurstAnim) {
        activeUntilMs = Math.max(activeUntilMs, now + 200);
      }

      const camLerp = reducedMotion ? 1 : Math.min(1, dt * 4);
      smoothCam.px += (currentCamTarget.px - smoothCam.px) * camLerp;
      smoothCam.py += (currentCamTarget.py - smoothCam.py) * camLerp;
      smoothCam.pz += (currentCamTarget.pz - smoothCam.pz) * camLerp;
      smoothCam.lx += (currentCamTarget.lx - smoothCam.lx) * camLerp;
      smoothCam.ly += (currentCamTarget.ly - smoothCam.ly) * camLerp;
      smoothCam.lz += (currentCamTarget.lz - smoothCam.lz) * camLerp;
      if (Math.abs(smoothCam.fov - currentCamTarget.fov) > 0.02) {
        smoothCam.fov += (currentCamTarget.fov - smoothCam.fov) * camLerp;
        camera.fov = smoothCam.fov;
        camera.updateProjectionMatrix();
        anchorsDirty = true;
      }

      pointer.currentX +=
        (pointer.targetX - pointer.currentX) * Math.min(1, dt * 3.5);
      pointer.currentY +=
        (pointer.targetY - pointer.currentY) * Math.min(1, dt * 3.5);
      dragLook.yaw += (dragLook.targetYaw - dragLook.yaw) * Math.min(1, dt * 5.5);
      dragLook.pitch +=
        (dragLook.targetPitch - dragLook.pitch) * Math.min(1, dt * 5.5);
      const turnBiasX =
        !reducedMotion && !isSelfViewRef.current && !isCompactMobile && activeEntry
          ? activeEntry.placement.x * 0.05
          : 0;

      let shakeX = 0;
      let shakeY = 0;
      if (shakeTraumaRef.current > 0.005 && !reducedMotion) {
        const amp = shakeTraumaRef.current * shakeTraumaRef.current * 0.09;
        shakeX = Math.sin(elapsed * 58) * amp;
        shakeY = Math.cos(elapsed * 49) * amp * 0.7;
        shakeTraumaRef.current = Math.max(0, shakeTraumaRef.current - dt * 2.1);
      } else {
        shakeTraumaRef.current = 0;
      }

      const disableLookOffset =
        reducedMotion || isSelfViewRef.current || isCompactMobile;
      camera.position.set(
        smoothCam.px +
          shakeX +
          (disableLookOffset
            ? 0
            : pointer.currentX * 0.28 - dragLook.yaw * 0.65 + turnBiasX * 0.4),
        smoothCam.py +
          shakeY -
          (disableLookOffset
            ? 0
            : pointer.currentY * 0.08 - dragLook.pitch * 0.38),
        smoothCam.pz
      );
      camera.lookAt(
        smoothCam.lx +
          (disableLookOffset
            ? 0
            : pointer.currentX * 0.34 - dragLook.yaw * 0.95 + turnBiasX),
        smoothCam.ly -
          (disableLookOffset
            ? 0
            : pointer.currentY * 0.14 - dragLook.pitch * 0.55),
        smoothCam.lz
      );

      // Hide rear (+Z) wall & ceiling when portrait camera pulls outside room bounds so view stays unobstructed
      room.setCameraCutaway(
        !isSelfViewRef.current && camera.position.z > 4.2,
        !isSelfViewRef.current && camera.position.y > 3.05
      );
      roomFog.density = !isSelfViewRef.current && camera.position.z > 5.0 ? 0.026 : 0.042;

      cardsCtrl.tick(dt, reducedMotion);
      chipsCtrl.tick(dt, reducedMotion);
      fpHands?.update(dt, elapsed, reducedMotion);

      if (viewerSelfRig) {
        updateSeatActorAnimation(
          viewerSelfRig.rig,
          {
            isCurrentTurn: false,
            isFoldedOrPassed: false,
            lookYawTarget: Math.sin(elapsed * 0.45) * 0.18,
            lookPitchTarget: 0.04,
            reducedMotion
          },
          dt,
          elapsed
        );
      }

      for (const entry of mounted.values()) {
        let lookYaw = 0;
        let lookPitch = 0;
        if (entry.spec.isCurrentTurn) {
          lookPitch = 0.12;
          lookYaw = -0.1;
        } else if (activeEntry && activeEntry !== entry) {
          const dx = activeEntry.placement.x - entry.placement.x;
          const dz = activeEntry.placement.z - entry.placement.z;
          const worldAngle = Math.atan2(dx, dz);
          let delta = worldAngle - entry.placement.yawRad;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          lookYaw = delta * 0.55;
        }

        updateSeatActorAnimation(
          entry.rig,
          {
            isCurrentTurn: entry.spec.isCurrentTurn,
            isFoldedOrPassed: entry.spec.isFoldedOrPassed,
            isPeeking: entry.spec.isPeeking,
            lookYawTarget: lookYaw,
            lookPitchTarget: lookPitch,
            reducedMotion
          },
          dt,
          elapsed
        );
      }

      // Skip redundant DOM projection math when camera & anchor states are stationary
      const camMoved =
        anchorsDirty ||
        Math.abs(camera.position.x - lastProjCam.px) > 0.0015 ||
        Math.abs(camera.position.y - lastProjCam.py) > 0.0015 ||
        Math.abs(camera.position.z - lastProjCam.pz) > 0.0015 ||
        Math.abs(camera.quaternion.x - lastProjCam.qx) > 0.0005 ||
        Math.abs(camera.quaternion.y - lastProjCam.qy) > 0.0005 ||
        Math.abs(camera.quaternion.z - lastProjCam.qz) > 0.0005 ||
        Math.abs(camera.quaternion.w - lastProjCam.qw) > 0.0005 ||
        Math.abs(camera.fov - lastProjCam.fov) > 0.02;

      if (camMoved || anyActorBurstAnim) {
        lastProjCam.px = camera.position.x;
        lastProjCam.py = camera.position.y;
        lastProjCam.pz = camera.position.z;
        lastProjCam.qx = camera.quaternion.x;
        lastProjCam.qy = camera.quaternion.y;
        lastProjCam.qz = camera.quaternion.z;
        lastProjCam.qw = camera.quaternion.w;
        lastProjCam.fov = camera.fov;
        anchorsDirty = false;

        const cb = anchorCbRef.current;
        if (cb) {
          for (const entry of mounted.values()) {
            entry.rig.nameplateAnchor.getWorldPosition(scratchWorld);
            scratchWorld.project(camera);
            cb(
              entry.spec.id,
              (scratchWorld.x * 0.5 + 0.5) * 100,
              (-scratchWorld.y * 0.5 + 0.5) * 100,
              scratchWorld.z >= -1 && scratchWorld.z <= 1
            );
          }
        }

        const drawCb = drawPileCbRef.current;
        if (drawCb) {
          const showDraw =
            tableCardsRef.current?.mode === "trick_pile" &&
            (tableCardsRef.current.drawPileCount ?? 0) > 0;
          if (showDraw) {
            scratchWorld.copy(drawPileWorld).project(camera);
            drawCb(
              (scratchWorld.x * 0.5 + 0.5) * 100,
              (-scratchWorld.y * 0.5 + 0.5) * 100,
              scratchWorld.z >= -1 && scratchWorld.z <= 1
            );
          } else {
            drawCb(0, 0, false);
          }
        }

        const pokerHudCb = pokerHudCbRef.current;
        if (pokerHudCb) {
          const showPokerHud =
            feltSlotModeRef.current === "poker" && !isSelfViewRef.current;
          if (showPokerHud) {
            scratchWorld.copy(pokerHudWorld).project(camera);
            pokerHudCb(
              (scratchWorld.x * 0.5 + 0.5) * 100,
              (-scratchWorld.y * 0.5 + 0.5) * 100,
              scratchWorld.z >= -1 && scratchWorld.z <= 1
            );
          } else {
            pokerHudCb(0, 0, false);
          }
        }

        const trickHudCb = trickHudCbRef.current;
        if (trickHudCb) {
          const showTrickHud =
            (feltSlotModeRef.current === "trick_pile" ||
              feltSlotModeRef.current === "match_top") &&
            !isSelfViewRef.current;
          if (showTrickHud) {
            scratchWorld.copy(trickHudWorld).project(camera);
            trickHudCb(
              (scratchWorld.x * 0.5 + 0.5) * 100,
              (-scratchWorld.y * 0.5 + 0.5) * 100,
              scratchWorld.z >= -1 && scratchWorld.z <= 1
            );
          } else {
            trickHudCb(0, 0, false);
          }
        }
      }

      // Throttled manual shadow-map updates: only re-render shadows when dirty or actors actively animate
      if (
        shadowDirty ||
        ((anyActorBurstAnim || isSceneActive) &&
          now - lastShadowUpdateMs >= tierConfig.shadowIntervalMs)
      ) {
        renderer.shadowMap.needsUpdate = true;
        shadowDirty = false;
        lastShadowUpdateMs = now;
      }

      renderer.render(scene, camera);

      const renderMs = performance.now() - renderWorkStart;
      emaFrameMs = emaFrameMs * 0.88 + renderMs * 0.12;
      framesSinceMetrics += 1;

      // One-way emergency DPR step-down only under sustained severe load (prevents periodic resize flicker)
      if (
        !reducedMotion &&
        isSceneActive &&
        now - lastDprAdjustMs >= 4000 &&
        emaFrameMs > 34 &&
        currentDpr > tierConfig.minDpr + 0.01
      ) {
        currentDpr = Math.max(tierConfig.minDpr, Number((currentDpr - 0.15).toFixed(2)));
        renderer.setPixelRatio(currentDpr);
        lastDprAdjustMs = now;
      }

      // Publish live diagnostics ~once per second
      const metricsElapsed = now - metricsWindowStartMs;
      if (metricsElapsed >= 650 || reducedMotion) {
        const fps =
          metricsElapsed > 0
            ? Math.round((framesSinceMetrics * 1000) / metricsElapsed)
            : 0;
        const snapshot: Lounge3DMetricsSnapshot = {
          fps,
          frameTimeMs: Number(emaFrameMs.toFixed(2)),
          calls: renderer.info.render.calls,
          triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries,
          textures: renderer.info.memory.textures,
          lights: room.getLightCount() + (fpHandLight.intensity > 0 ? 1 : 0),
          qualityTier: tierConfig.tier,
          dpr: currentDpr,
          mountMs,
          viewportWidth: container.clientWidth,
          viewportHeight: container.clientHeight,
          camX: Number(camera.position.x.toFixed(3)),
          isIdle: !isSceneActive
        };
        if (typeof window !== "undefined") {
          window.__TALO_3D_METRICS__ = snapshot;
        }
        container.dataset.metrics = JSON.stringify(snapshot);
        framesSinceMetrics = 0;
        metricsWindowStartMs = now;
      }
    };

    const requestSingleFrame = () => {
      if (disposed || isHidden || rafId !== 0) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(animate);
    };
    scheduleRenderFn = requestSingleFrame;

    const handleVisibilityChange = () => {
      isHidden = document.hidden;
      if (!isHidden && !disposed && rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(animate);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    if (!isHidden) {
      rafId = window.requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      container.removeEventListener("pointerdown", handlePointerDown);
      container.removeEventListener("pointerleave", handlePointerLeave);
      container.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("blur", handlePointerUp);
      container.style.cursor = "";
      ro.disconnect();
      sceneApiRef.current = null;
      if (fpHands) {
        camera.remove(fpHands.group);
        fpHands.dispose();
        fpHands = null;
      }
      camera.remove(fpHandLight);
      fpHandLight.dispose();
      if (viewerSelfRig) {
        viewerSelfLayer.remove(viewerSelfRig.rig.root);
        viewerSelfLayer.remove(viewerSelfRig.chair);
        viewerSelfRig.rig.dispose();
        viewerSelfRig = null;
      }
      for (const entry of mounted.values()) {
        seatsLayer.remove(entry.rig.root);
        seatsLayer.remove(entry.chair);
        entry.rig.dispose();
      }
      mounted.clear();
      chairFactory.dispose();
      cardsCtrl.dispose();
      chipsCtrl.dispose();
      room.dispose();
      table.dispose();
      textures.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [reserveTopCenterForDealer, tableLayoutMode, effectiveScaleId, graphicsQualityPref]);

  // Live hot-swap felt texture, room mood & table props
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.room.setBackdropMood(getLoungeBackdropForContext(feltId, isCasino).id);
    api.table.setFeltUrl(getTableFelt(feltId).imageUrl);
    api.table.setTableProps({
      showPokerBoardSlots,
      feltSlotMode: feltSlotMode ?? (showPokerBoardSlots ? "poker" : "none"),
      showDealerTray,
      showBlackjackBetInlay
    });
    api.table.setBlackjackBetHighlight(isBlackjackBetDragOver);
    api.table.setWildColorHex(wildColorHex);
    api.markDirty(true);
    api.requestRender();
  }, [
    feltId,
    isCasino,
    showPokerBoardSlots,
    feltSlotMode,
    showDealerTray,
    showBlackjackBetInlay,
    isBlackjackBetDragOver,
    wildColorHex
  ]);

  // Live update viewer avatar cosmetics on FP hands + Self-View rig
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    if (viewerAvatar && api.fpHands) {
      api.fpHands.setAvatar(viewerAvatar);
    }
    api.updateCameraTarget();
    api.syncViewerSelfRig();
    api.markDirty(true);
    api.requestRender();
  }, [viewerAvatar]);

  // Live toggle Self-View camera & FP hand pose/peek
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.fpHands?.setMode(isSelfView ? "hidden" : fpHandsMode);
    api.fpHands?.setPeeking(isPeekingHand);
    api.fpHands?.setFanCardCount(fanCardCount);
    api.syncViewerSelfRig();
    api.updateCameraTarget();
    api.requestRender();
  }, [isSelfView, fpHandsMode, isPeekingHand, fanCardCount]);

  // Trigger right-hand forward reach animation on viewer play/hit/bet
  useEffect(() => {
    if (viewerActionNonce > 0) {
      sceneApiRef.current?.fpHands?.triggerActionReach();
      sceneApiRef.current?.requestRender();
    }
  }, [viewerActionNonce]);

  // Trigger right-hand knuckle-roll chip trick fidget
  useEffect(() => {
    if (chipTrickNonce > 0) {
      sceneApiRef.current?.fpHands?.triggerChipTrick();
      sceneApiRef.current?.requestRender();
    }
  }, [chipTrickNonce]);

  // Live update 3D held cards inside First-Person Left Hand
  useEffect(() => {
    sceneApiRef.current?.syncHeldCards();
    sceneApiRef.current?.requestRender();
  }, [heldCards3d, cardFaceId]);

  // Live hot-swap card face theme
  useEffect(() => {
    sceneApiRef.current?.cardsCtrl.setCardFaceId(cardFaceId);
    sceneApiRef.current?.requestRender();
  }, [cardFaceId]);

  // Live hot-swap card back theme IN-PLACE (zero rig/chair rebuilds!)
  useEffect(() => {
    sceneApiRef.current?.updateCardBacks(getCardBack(cardBackId).imageUrl);
    sceneApiRef.current?.requestRender();
  }, [cardBackId]);

  // Live hot-swap seats & equipped cosmetics
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.syncSeats();
    api.markDirty(true);
    api.requestRender();
  }, [seats]);

  // Keep WebGL animation loop synced with reactive prefers-reduced-motion preference
  useEffect(() => {
    reducedMotionRef.current = prefersReducedMotion;
    sceneApiRef.current?.requestRender();
  }, [prefersReducedMotion]);

  // Live update 3D cards & chip stacks/animations
  useEffect(() => {
    const api = sceneApiRef.current;
    if (!api) return;
    api.syncCardsAndChips();
    api.markDirty(false);
    api.requestRender();
  }, [tableCards, viewerBetChips, viewerStackChips, dealerSeatId, potChips, chipAnimations]);

  return (
    <div
      ref={containerRef}
      data-testid="lounge-3d-canvas"
      className={prefersReducedMotion ? "h-full w-full" : "h-full w-full cursor-grab"}
    />
  );
}
