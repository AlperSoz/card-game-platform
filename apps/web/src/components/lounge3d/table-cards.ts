import type { CardInstance } from "@talo/engine";
import {
  BoxGeometry,
  CanvasTexture,
  Group,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RingGeometry,
  SRGBColorSpace,
  Texture,
  TextureLoader
} from "three";
import {
  getCardColorHex,
  ROYAL_GILDED_EMBLEMS,
  type CardFaceId
} from "../../config/themes.js";
import type { ProceduralTextureSet } from "./procedural-textures.js";
import {
  getScaledFeltAnchors,
  TABLE_DIMENSIONS,
  type FeltAnchor,
  type TableDimensions
} from "./scene-layout.js";

export type LoungeTableCardsSpec =
  | {
      mode: "trick_pile";
      plays: ReadonlyArray<{
        playKey: string;
        actorId: string;
        cards: readonly CardInstance[];
        slamIntensity?: number | undefined;
      }>;
      drawPileCount?: number | undefined;
      drawPileClickable?: boolean | undefined;
      dealAnim?: {
        nonce: number;
        seatOrder: readonly string[];
        cardsPerSeat: number;
      } | null | undefined;
    }
  | {
      mode: "blackjack";
      dealerCards: readonly CardInstance[];
      dealerCardCount?: number | undefined;
      dealerHoleHidden: boolean;
      seatHands: ReadonlyArray<{
        seatId: string;
        hands: ReadonlyArray<{
          handId: string;
          cards: readonly CardInstance[];
          isActive?: boolean | undefined;
        }>;
      }>;
      viewerHands: ReadonlyArray<{
        handId: string;
        cards: readonly CardInstance[];
        isActive?: boolean | undefined;
      }>;
    }
  | {
      mode: "poker";
      roundKey?: string | undefined;
      communityCards: readonly CardInstance[];
      winningCardIds: ReadonlySet<string>;
      viewerHoleCards?: readonly CardInstance[] | undefined;
      viewerIsPeeking?: boolean | undefined;
      activeHoleSeats?: ReadonlyArray<{
        seatId: string;
        isPeeking: boolean;
      }> | undefined;
      revealedHands: ReadonlyArray<{
        seatId: string;
        cards: readonly CardInstance[];
      }>;
      foldedSeats?: ReadonlyArray<{ seatId: string }> | undefined;
    };

export interface SeatAnchorLookup {
  cardAnchorBySeatId: ReadonlyMap<string, FeltAnchor>;
  seatOriginBySeatId: ReadonlyMap<string, FeltAnchor>;
  seatYawBySeatId?: ReadonlyMap<string, number> | undefined;
}

const CARD_W = 0.41;
const CARD_H = 0.58;
const CARD_T = 0.006;
export const POKER_CARD_SCALE = 0.86;

function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h / 0xffffffff;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getSuitSymbol(suit: string | null): string {
  switch (suit) {
    case "spades":
      return "♠";
    case "hearts":
      return "♥";
    case "diamonds":
      return "♦";
    case "clubs":
      return "♣";
    default:
      return "";
  }
}

function getColorRushHex(color: string | null): { bg: string; ink: string } {
  if (!color) return { bg: "#262A36", ink: "#E5B869" };
  if (color === "yellow") return { bg: "#D97706", ink: "#FFFFFF" };
  const hexNum = getCardColorHex(color);
  if (hexNum === null) return { bg: "#262A36", ink: "#E5B869" };
  const bg = `#${hexNum.toString(16).padStart(6, "0")}`;
  const ink = color === "gold" ? "#151820" : "#FFFFFF";
  return { bg, ink };
}

function getCardInkColor(card: CardInstance, faceId: CardFaceId): string {
  const isNoir = faceId === "noir-slate";
  const is4C = faceId === "tournament-4color";

  if (is4C && card.suit === "diamonds") return "#1D4ED8";
  if (is4C && card.suit === "clubs") return "#047857";
  if (card.suit === "hearts" || card.suit === "diamonds") {
    return isNoir ? "#FF7A85" : "#C81E2B";
  }
  if (card.suit === "spades" || card.suit === "clubs") {
    return isNoir ? "#F4F5F7" : "#11141B";
  }
  if (card.color === "red") return isNoir ? "#FF7A85" : "#C81E2B";
  if (card.color === "blue") return isNoir ? "#60A5FA" : "#1D4ED8";
  if (card.color === "green") return isNoir ? "#34D399" : "#047857";
  if (card.color === "yellow") return isNoir ? "#FBBF24" : "#B45309";
  return isNoir ? "#F0C97E" : "#11141B";
}

export function renderCardFaceTexture(
  card: CardInstance,
  faceId: CardFaceId,
  emblemImages: ReadonlyMap<string, HTMLImageElement>,
  maxAnisotropy: number,
  texWidth = 512,
  texHeight = 720
): Texture {
  if (typeof document === "undefined") {
    return new Texture();
  }
  const w = 512;
  const h = 720;
  const canvas = document.createElement("canvas");
  canvas.width = texWidth;
  canvas.height = texHeight;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Texture();
  if (texWidth !== w || texHeight !== h) {
    ctx.scale(texWidth / w, texHeight / h);
  }

  const isNoir = faceId === "noir-slate";
  const isGilded = faceId === "royal-gilded";
  const is4C = faceId === "tournament-4color";

  // Crisp warm ivory stock tuned to stay sharp & legible under pendant lighting
  const bgColor = isNoir
    ? "#1A1E28"
    : isGilded
      ? "#FBF6E8"
      : is4C
        ? "#F9F8F4"
        : "#FAF7F0";
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);

  drawRoundedRect(ctx, 10, 10, w - 20, h - 20, 32);
  ctx.strokeStyle = isNoir
    ? "rgba(229, 184, 105, 0.65)"
    : isGilded
      ? "rgba(176, 128, 48, 0.85)"
      : "rgba(18, 21, 28, 0.38)";
  ctx.lineWidth = isGilded ? 9 : 7;
  ctx.stroke();

  if (isGilded) {
    drawRoundedRect(ctx, 26, 26, w - 52, h - 52, 22);
    ctx.strokeStyle = "rgba(176, 128, 48, 0.35)";
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  const isJoker = card.rank === "BJ" || card.rank === "RJ" || card.rank === "Joker";
  const isWild = card.effects.some((e) => e.type === "wild");
  const isColorCard = card.suit === null && !isJoker;
  const suitSym = getSuitSymbol(card.suit);
  const ink = getCardInkColor(card, faceId);

  if (isJoker) {
    const isRed = card.rank === "RJ" || card.color === "red";
    const jColor = isRed
      ? isNoir
        ? "#FF7A85"
        : "#C42533"
      : isNoir
        ? "#F4F5F7"
        : "#151820";
    ctx.fillStyle = jColor;
    ctx.font = "800 108px Space Grotesk, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(isRed ? "RJ" : "BJ", 38, 124);

    const emb = emblemImages.get(isRed ? "RJ" : "BJ");
    if (emb) {
      ctx.save();
      if (!isNoir) ctx.globalCompositeOperation = "multiply";
      ctx.drawImage(emb, 106, 195, 300, 340);
      ctx.restore();
    } else {
      ctx.textAlign = "center";
      ctx.font = "bold 210px serif";
      ctx.fillText("★", w / 2, h / 2 + 80);
    }
    ctx.textAlign = "center";
    ctx.font = "800 54px Space Grotesk, sans-serif";
    ctx.fillText(isRed ? "RED JOKER" : "BLK JOKER", w / 2, h - 68);
  } else if (isColorCard) {
    const palette = getColorRushHex(isWild ? null : card.color);
    drawRoundedRect(ctx, 28, 28, w - 56, h - 56, 26);
    ctx.fillStyle = palette.bg;
    ctx.fill();

    ctx.save();
    ctx.translate(w / 2, h / 2 + 30);
    ctx.rotate(-0.28);
    ctx.beginPath();
    ctx.ellipse(0, 0, 156, 220, 0, 0, Math.PI * 2);
    ctx.fillStyle = isWild ? "#1A1D26" : "rgba(255,255,255,0.92)";
    ctx.fill();
    ctx.restore();

    const effect = card.effects[0]?.type;
    const label =
      effect === "force_draw"
        ? `+${card.effects[0]?.type === "force_draw" ? card.effects[0].count : 2}`
        : effect === "skip_next"
          ? "⊘"
          : effect === "reverse_direction"
            ? "⇄"
            : isWild
              ? "✦"
              : card.rank;

    ctx.fillStyle = palette.ink;
    ctx.font = "800 96px Space Grotesk, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(label, 48, 128);

    ctx.fillStyle = isWild ? "#F0C97E" : palette.bg;
    ctx.textAlign = "center";
    ctx.font = "800 208px Space Grotesk, sans-serif";
    ctx.fillText(label, w / 2, h / 2 + 100);
  } else {
    // High-contrast JUMBO tabletop layout: top-left vertical corner index (rank + suit directly underneath)
    // stays readable even when fanned tightly in 5–10 card straights!
    const rankStr = card.rank;
    const isTen = rankStr === "10";

    // Bold top-left rank + crisp suit pip directly below it (stays clear of court frame!)
    ctx.fillStyle = ink;
    ctx.textAlign = "left";
    ctx.font = `900 ${isTen ? 148 : 178}px Space Grotesk, Inter, sans-serif`;
    ctx.fillText(rankStr, isTen ? 24 : 34, 158);

    ctx.textAlign = "center";
    ctx.font = "bold 98px serif";
    ctx.fillText(suitSym, isTen ? 104 : 86, 254);

    // Top-right suit pip for exposed right-most cards
    ctx.textAlign = "right";
    ctx.font = "bold 148px serif";
    ctx.fillText(suitSym, w - 34, 162);

    // Subtle hairline separator beneath header band
    ctx.strokeStyle = isNoir
      ? "rgba(229, 184, 105, 0.22)"
      : "rgba(18, 21, 28, 0.10)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(188, 224);
    ctx.lineTo(w - 38, 224);
    ctx.stroke();

    // Lower body: Royal Gilded / Court emblem or crisp giant suit pip
    const courtEmb =
      rankStr === "J" || rankStr === "Q" || rankStr === "K"
        ? emblemImages.get(rankStr)
        : undefined;

    if (courtEmb) {
      ctx.save();
      drawRoundedRect(ctx, 88, 276, w - 176, 360, 20);
      ctx.clip();
      if (!isNoir) ctx.globalCompositeOperation = "multiply";
      ctx.drawImage(courtEmb, 88, 276, w - 176, 360);
      ctx.restore();
      drawRoundedRect(ctx, 88, 276, w - 176, 360, 20);
      ctx.strokeStyle = isGilded
        ? "rgba(176, 128, 48, 0.6)"
        : "rgba(21, 24, 32, 0.16)";
      ctx.lineWidth = 4;
      ctx.stroke();
    } else {
      ctx.fillStyle = ink;
      ctx.textAlign = "center";
      ctx.font = "bold 286px serif";
      ctx.fillText(suitSym, w / 2, 540);
    }

    // Crisp bottom-right corner mirror index with generous inset for angled 3D readability
    ctx.save();
    ctx.translate(w - 42, h - 40);
    ctx.rotate(Math.PI);
    ctx.fillStyle = ink;
    ctx.textAlign = "left";
    ctx.font = `800 ${isTen ? 66 : 76}px Space Grotesk, sans-serif`;
    ctx.fillText(rankStr, 0, 58);
    ctx.font = "bold 60px serif";
    ctx.fillText(suitSym, isTen ? 84 : 62, 56);
    ctx.restore();
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.magFilter = LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

interface LiveCardEntry {
  key: string;
  templateId: string;
  card: CardInstance;
  group: Group;
  mesh: Mesh;
  faceMat: MeshStandardMaterial;
  shadowMesh: Mesh | null;
  fromX: number;
  fromY: number;
  fromZ: number;
  fromYaw: number;
  fromTilt: number;
  fromFlip: number;
  toX: number;
  toY: number;
  toZ: number;
  toYaw: number;
  toTilt: number;
  toFlip: number;
  animElapsed: number;
  animDuration: number;
  animDelay: number;
  arcHeight: number;
  tintHex: number;
  isSyntheticFaceDown: boolean;
}

export interface LoungeTableCardsController {
  group: Group;
  updateSpec: (
    spec: LoungeTableCardsSpec | null,
    seats: SeatAnchorLookup,
    reducedMotion: boolean
  ) => void;
  setCardFaceId: (faceId: CardFaceId) => void;
  setCardBackUrl: (url: string) => void;
  getEmblemImages: () => ReadonlyMap<string, HTMLImageElement>;
  dispose: () => void;
  tick: (dt: number, reducedMotion: boolean) => void;
}

const SYNTHETIC_HOLE_CARD: CardInstance = {
  instanceId: "__bj_hole_placeholder__",
  templateId: "__bj_hole_placeholder__",
  name: "Hidden card",
  rank: "?",
  rankValue: 0,
  suit: null,
  color: null,
  tags: [],
  effects: []
};

const SYNTHETIC_FOLD_CARD: CardInstance = {
  instanceId: "__pk_fold_placeholder__",
  templateId: "__pk_fold_placeholder__",
  name: "Folded card",
  rank: "?",
  rankValue: 0,
  suit: null,
  color: null,
  tags: [],
  effects: []
};

export function createLoungeTableCardsController(
  initialCardFaceId: CardFaceId,
  initialCardBackUrl: string,
  textures?: ProceduralTextureSet,
  options?: {
    dimensions?: TableDimensions | undefined;
    maxAnisotropy?: number | undefined;
    texWidth?: number | undefined;
    texHeight?: number | undefined;
    onEmblemsUpdated?: (() => void) | undefined;
    onTextureLoaded?: (() => void) | undefined;
  }
): LoungeTableCardsController {
  const group = new Group();
  const cardsLayer = new Group();
  const drawPileGroup = new Group();
  group.add(cardsLayer);
  group.add(drawPileGroup);

  const dims = options?.dimensions ?? TABLE_DIMENSIONS;
  const anchors = getScaledFeltAnchors(dims);
  const maxAnisotropy = options?.maxAnisotropy ?? 4;
  const texWidth = options?.texWidth ?? 512;
  const texHeight = options?.texHeight ?? 720;

  const loader = new TextureLoader();
  let cardFaceId: CardFaceId = initialCardFaceId;
  let currentBackUrl = initialCardBackUrl;
  let backLoadToken = 0;
  let disposed = false;

  const cardGeo = new BoxGeometry(CARD_W, CARD_T, CARD_H);
  const shadowGeo = new PlaneGeometry(CARD_W * 1.18, CARD_H * 1.14);

  const edgeMat = new MeshStandardMaterial({
    color: 0xeae3d5,
    emissive: 0x3b352c,
    emissiveIntensity: 0.28,
    roughness: 0.85,
    metalness: 0.0
  });
  const backMat = new MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.06
  });

  let backTex: Texture | null = null;
  const loadBack = (url: string) => {
    const token = ++backLoadToken;
    loader.load(
      url,
      (loaded) => {
        if (disposed || token !== backLoadToken) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = SRGBColorSpace;
        loaded.anisotropy = maxAnisotropy;
        const prev = backTex;
        backTex = loaded;
        backMat.map = loaded;
        backMat.needsUpdate = true;
        prev?.dispose();
        options?.onTextureLoaded?.();
      },
      undefined,
      () => {
        // Keep current back texture cleanly on transient network errors
      }
    );
  };
  loadBack(initialCardBackUrl);

  // Clean subtle felt-only contact shadow (ZERO pale/gray halos on stacked top cards!)
  const shadowMat = new MeshBasicMaterial({
    map: textures?.cardShadowMap ?? null,
    color: 0x000000,
    transparent: true,
    opacity: textures?.cardShadowMap ? 0.34 : 0,
    depthWrite: false
  });

  // Load Royal Gilded & Joker emblems asynchronously to enrich court/joker 3D card faces
  const emblemImages = new Map<string, HTMLImageElement>();
  const emblemImgInstances: HTMLImageElement[] = [];
  const faceTexCache = new Map<string, Texture>();
  const liveCards = new Map<string, LiveCardEntry>();
  const sweepingCards: LiveCardEntry[] = [];
  const slamRings: Array<{ mesh: Mesh; mat: MeshBasicMaterial; elapsed: number; duration: number }> = [];
  const ringGeo = new RingGeometry(0.18, 0.28, 36);
  let lastDealAnimNonce = 0;

  if (typeof Image !== "undefined") {
    for (const [key, url] of Object.entries(ROYAL_GILDED_EMBLEMS)) {
      const img = new Image();
      emblemImgInstances.push(img);
      img.crossOrigin = "anonymous";
      img.onload = () => {
        if (disposed) return;
        emblemImages.set(key, img);
        // Deduplicate across liveCards AND sweepingCards so mid-sweep cards never bind a disposed texture!
        const matchesEmblem = (card: CardInstance) =>
          card.rank === key ||
          (card.rank === "Joker" &&
            ((key === "RJ" && card.color === "red") ||
              (key === "BJ" && card.color !== "red")));
        const uniqueCards = new Map<string, CardInstance>();
        for (const entry of liveCards.values()) {
          if (matchesEmblem(entry.card)) {
            const cacheKey = `${cardFaceId}:${entry.card.templateId}`;
            if (!uniqueCards.has(cacheKey)) {
              uniqueCards.set(cacheKey, entry.card);
            }
          }
        }
        for (const entry of sweepingCards) {
          if (matchesEmblem(entry.card)) {
            const cacheKey = `${cardFaceId}:${entry.card.templateId}`;
            if (!uniqueCards.has(cacheKey)) {
              uniqueCards.set(cacheKey, entry.card);
            }
          }
        }
        const replaced = new Map<string, { next: Texture; prev: Texture | undefined }>();
        for (const [cacheKey, card] of uniqueCards.entries()) {
          const prev = faceTexCache.get(cacheKey);
          const next = renderCardFaceTexture(
            card,
            cardFaceId,
            emblemImages,
            maxAnisotropy,
            texWidth,
            texHeight
          );
          faceTexCache.set(cacheKey, next);
          replaced.set(cacheKey, { next, prev });
        }
        for (const entry of liveCards.values()) {
          if (entry.isSyntheticFaceDown) continue;
          const cacheKey = `${cardFaceId}:${entry.card.templateId}`;
          const rec = replaced.get(cacheKey);
          if (rec) {
            entry.faceMat.map = rec.next;
            entry.faceMat.emissiveMap = rec.next;
            entry.faceMat.needsUpdate = true;
          }
        }
        for (const entry of sweepingCards) {
          if (entry.isSyntheticFaceDown) continue;
          const cacheKey = `${cardFaceId}:${entry.card.templateId}`;
          const rec = replaced.get(cacheKey);
          if (rec) {
            entry.faceMat.map = rec.next;
            entry.faceMat.emissiveMap = rec.next;
            entry.faceMat.needsUpdate = true;
          }
        }
        for (const rec of replaced.values()) {
          rec.prev?.dispose();
        }
        options?.onEmblemsUpdated?.();
      };
      img.src = url;
    }
  }

  const drawStackVisual = new Group();
  drawStackVisual.position.set(anchors.drawPile.x, 0, anchors.drawPile.z);
  drawPileGroup.add(drawStackVisual);

  const getFaceTexture = (card: CardInstance): Texture => {
    const cacheKey = `${cardFaceId}:${card.templateId}`;
    const existing = faceTexCache.get(cacheKey);
    if (existing) return existing;
    const created = renderCardFaceTexture(
      card,
      cardFaceId,
      emblemImages,
      maxAnisotropy,
      texWidth,
      texHeight
    );
    faceTexCache.set(cacheKey, created);
    return created;
  };

  const makeEntry = (
    key: string,
    card: CardInstance,
    start: { x: number; y: number; z: number; yaw: number; tilt: number; flip: number },
    target: { x: number; y: number; z: number; yaw: number; tilt: number; flip: number },
    opts: {
      duration: number;
      delay?: number | undefined;
      arcHeight?: number | undefined;
      tintHex?: number | undefined;
      withFeltShadow?: boolean | undefined;
      scale?: number | undefined;
      reducedMotion: boolean;
    }
  ): LiveCardEntry => {
    const cardGroup = new Group();
    if (opts.scale !== undefined) {
      cardGroup.scale.setScalar(opts.scale);
    }
    const tintHex = opts.tintHex ?? 0xffffff;
    const isSyntheticFaceDown =
      card.templateId === SYNTHETIC_HOLE_CARD.templateId ||
      card.templateId === SYNTHETIC_FOLD_CARD.templateId;
    const faceTex = isSyntheticFaceDown ? null : getFaceTexture(card);
    const faceMat = new MeshStandardMaterial({
      map: faceTex,
      emissive: tintHex === 0xffffff && faceTex ? 0x22201c : 0x000000,
      emissiveMap: faceTex,
      emissiveIntensity: tintHex === 0xffffff && faceTex ? 0.14 : 0.0,
      color: isSyntheticFaceDown ? 0x1d1f26 : tintHex,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.08
    });

    // Synthetic hole/fold cards bind `backMat` on BOTH faces so zero blank white slab can ever flash!
    const topMat = isSyntheticFaceDown ? backMat : faceMat;
    const mesh = new Mesh(cardGeo, [edgeMat, edgeMat, topMat, backMat, edgeMat, edgeMat]);
    // Cards rely on baked felt contact shadows (`cardShadowMap`) and skip shadow receiving
    // to prevent grazing-angle shadow acne / black rim flicker on thin front card edges.
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    cardGroup.add(mesh);

    // Only attach soft contact shadow when requested (bottom-layer cards directly on felt!)
    let shadowMesh: Mesh | null = null;
    if (opts.withFeltShadow) {
      shadowMesh = new Mesh(shadowGeo, shadowMat);
      shadowMesh.rotation.x = -Math.PI / 2;
      shadowMesh.position.y = -CARD_T * 0.65;
      cardGroup.add(shadowMesh);
    }

    const immediate = opts.reducedMotion || opts.duration <= 0;
    const entry: LiveCardEntry = {
      key,
      templateId: card.templateId,
      card,
      group: cardGroup,
      mesh,
      faceMat,
      shadowMesh,
      fromX: start.x,
      fromY: start.y,
      fromZ: start.z,
      fromYaw: start.yaw,
      fromTilt: start.tilt,
      fromFlip: start.flip,
      toX: target.x,
      toY: target.y,
      toZ: target.z,
      toYaw: target.yaw,
      toTilt: target.tilt,
      toFlip: target.flip,
      animElapsed: immediate ? opts.duration : 0,
      animDuration: opts.duration,
      animDelay: immediate ? 0 : (opts.delay ?? 0),
      arcHeight: opts.arcHeight ?? 0.22,
      tintHex,
      isSyntheticFaceDown
    };

    cardGroup.position.set(
      immediate ? target.x : start.x,
      immediate ? target.y : start.y,
      immediate ? target.z : start.z
    );
    cardGroup.rotation.set(
      immediate ? target.tilt : start.tilt,
      immediate ? target.yaw : start.yaw,
      immediate ? target.flip : start.flip
    );

    cardsLayer.add(cardGroup);
    return entry;
  };

  const retargetEntry = (
    entry: LiveCardEntry,
    target: { x: number; y: number; z: number; yaw: number; tilt: number; flip: number },
    opts: {
      duration: number;
      arcHeight?: number | undefined;
      tintHex?: number | undefined;
      withFeltShadow?: boolean | undefined;
      scale?: number | undefined;
      reducedMotion: boolean;
    }
  ) => {
    if (opts.scale !== undefined) {
      entry.group.scale.setScalar(opts.scale);
    }
    const tint = opts.tintHex ?? 0xffffff;
    if (!entry.isSyntheticFaceDown && entry.tintHex !== tint) {
      entry.tintHex = tint;
      entry.faceMat.color.setHex(tint);
      entry.faceMat.emissive.setHex(tint === 0xffffff ? 0x22201c : 0x000000);
      entry.faceMat.emissiveIntensity = tint === 0xffffff ? 0.14 : 0.0;
    }

    // Never keep shadow planes peeking around upper stacked cards!
    if (opts.withFeltShadow && !entry.shadowMesh) {
      const sm = new Mesh(shadowGeo, shadowMat);
      sm.rotation.x = -Math.PI / 2;
      sm.position.y = -CARD_T * 0.65;
      entry.group.add(sm);
      entry.shadowMesh = sm;
    } else if (!opts.withFeltShadow && entry.shadowMesh) {
      entry.group.remove(entry.shadowMesh);
      entry.shadowMesh = null;
    }

    const changed =
      Math.abs(entry.toX - target.x) > 0.002 ||
      Math.abs(entry.toY - target.y) > 0.002 ||
      Math.abs(entry.toZ - target.z) > 0.002 ||
      Math.abs(entry.toYaw - target.yaw) > 0.005 ||
      Math.abs(entry.toTilt - target.tilt) > 0.005 ||
      Math.abs(entry.toFlip - target.flip) > 0.005;
    if (!changed) return;

    entry.fromX = entry.group.position.x;
    entry.fromY = entry.group.position.y;
    entry.fromZ = entry.group.position.z;
    entry.fromTilt = entry.group.rotation.x;
    entry.fromYaw = entry.group.rotation.y;
    entry.fromFlip = entry.group.rotation.z;
    entry.toX = target.x;
    entry.toY = target.y;
    entry.toZ = target.z;
    entry.toTilt = target.tilt;
    entry.toYaw = target.yaw;
    entry.toFlip = target.flip;
    entry.arcHeight = opts.arcHeight ?? 0.08;

    if (opts.reducedMotion) {
      entry.animDuration = 0;
      entry.animElapsed = 0;
      entry.group.position.set(target.x, target.y, target.z);
      entry.group.rotation.set(target.tilt, target.yaw, target.flip);
    } else {
      entry.animDuration = opts.duration;
      entry.animElapsed = 0;
      entry.animDelay = 0;
    }
  };

  const disposeEntry = (entry: LiveCardEntry) => {
    cardsLayer.remove(entry.group);
    entry.faceMat.dispose();
  };

  const rebuildDrawPile = (count: number) => {
    drawStackVisual.clear();
    const show = count > 0;
    drawPileGroup.visible = show;
    if (!show) return;

    const layers = Math.min(10, Math.max(2, Math.ceil(count / 4)));
    for (let i = 0; i < layers; i++) {
      const m = new Mesh(cardGeo, [edgeMat, edgeMat, backMat, backMat, edgeMat, edgeMat]);
      m.position.set(
        Math.sin(i * 1.4) * 0.004,
        0.010 + i * 0.006,
        Math.cos(i * 1.7) * 0.004
      );
      m.rotation.y = (i % 2 === 0 ? 1 : -1) * 0.03;
      m.castShadow = false;
      m.receiveShadow = false;
      drawStackVisual.add(m);
    }
  };

  return {
    group,
    updateSpec(spec, seats, reducedMotion) {
      if (!spec) {
        for (const entry of liveCards.values()) disposeEntry(entry);
        liveCards.clear();
        rebuildDrawPile(0);
        return;
      }

      const nextKeys = new Set<string>();

      if (spec.mode === "trick_pile") {
        rebuildDrawPile(spec.drawPileCount ?? 0);

        // 1-by-1 clockwise dealing flight from center deck to each seat
        if (
          spec.dealAnim &&
          spec.dealAnim.nonce > 0 &&
          spec.dealAnim.nonce !== lastDealAnimNonce &&
          !reducedMotion
        ) {
          lastDealAnimNonce = spec.dealAnim.nonce;
          const seatIds = spec.dealAnim.seatOrder;
          const totalSeats = Math.max(1, seatIds.length);
          const cardsPer = Math.min(4, Math.max(2, spec.dealAnim.cardsPerSeat));
          const totalSteps = totalSeats * cardsPer;
          for (let step = 0; step < totalSteps; step++) {
            const targetId = seatIds[step % totalSeats]!;
            const dest =
              targetId === "viewer"
                ? anchors.viewerOrigin
                : (seats.cardAnchorBySeatId.get(targetId) ?? anchors.viewerOrigin);
            const entry = makeEntry(
              `deal:${spec.dealAnim.nonce}:${step}`,
              SYNTHETIC_FOLD_CARD,
              { x: 0, y: 0.16, z: -0.05, yaw: 0, tilt: 0, flip: Math.PI },
              { x: dest.x, y: 0.08, z: dest.z, yaw: step * 0.25, tilt: 0, flip: Math.PI },
              {
                duration: 0.34,
                delay: step * 0.06,
                arcHeight: 0.22,
                withFeltShadow: false,
                scale: 0.85,
                reducedMotion
              }
            );
            sweepingCards.push(entry);
          }
        }

        const totalPlays = spec.plays.length;
        let stackY = 0.010;

        spec.plays.forEach((play, playIdx) => {
          const isLatest = playIdx === totalPlays - 1;
          const seedX = hashString(play.playKey + "x");
          const seedZ = hashString(play.playKey + "z");
          const seedR = hashString(play.playKey + "r");
          const origin =
            seats.seatOriginBySeatId.get(play.actorId) ?? anchors.viewerOrigin;
          const count = play.cards.length;
          const spread = isLatest
            ? Math.min(0.39, count > 1 ? 1.56 / (count - 1) : 0)
            : Math.min(0.22, count > 1 ? 0.90 / (count - 1) : 0);

          // Wider natural scattered pile for older plays, ALL completely flat on felt (`tilt: 0`)!
          const scatterX = isLatest ? 0 : (seedX - 0.5) * 0.86;
          const scatterZ = isLatest ? 0.04 : (seedZ - 0.5) * 0.50;
          const scatterYaw = isLatest ? 0 : (seedR - 0.5) * 1.36;
          const baseY = stackY;
          const cardStepY = isLatest ? 0.005 : 0.003;
          stackY += Math.max(1, count) * cardStepY + 0.003;

          play.cards.forEach((card, cIdx) => {
            const key = `trick:${play.playKey}:${card.instanceId}`;
            nextKeys.add(key);

            const t = count > 1 ? cIdx - (count - 1) / 2 : 0;
            const cJitterX = isLatest ? 0 : (hashString(key + "jx") - 0.5) * 0.1;
            const cJitterZ = isLatest ? 0 : (hashString(key + "jz") - 0.5) * 0.09;
            const cJitterYaw = isLatest ? 0 : (hashString(key + "jr") - 0.5) * 0.18;

            const target = {
              x: anchors.trickCenter.x + scatterX + t * spread + cJitterX,
              y: baseY + cIdx * cardStepY,
              z:
                anchors.trickCenter.z +
                scatterZ +
                cJitterZ +
                (isLatest ? Math.abs(t) * 0.012 : 0),
              yaw: scatterYaw - t * (isLatest ? 0.06 : 0.12) + cJitterYaw,
              tilt: 0,
              flip: 0
            };

            const existing = liveCards.get(key);
            if (existing) {
              const xyMoved =
                Math.abs(existing.toX - target.x) > 0.002 ||
                Math.abs(existing.toZ - target.z) > 0.002 ||
                Math.abs(existing.toYaw - target.yaw) > 0.005;
              retargetEntry(existing, target, {
                duration: xyMoved ? 0.24 : 0.14,
                arcHeight: xyMoved ? 0.03 : 0,
                withFeltShadow: playIdx === 0 && cIdx === 0,
                tintHex: isLatest ? 0xffffff : 0x8a847a,
                reducedMotion
              });
            } else {
              const slam = isLatest ? (play.slamIntensity ?? 0) : 0;
              const isSlam = slam >= 0.25;
              if (isSlam && cIdx === 0 && !reducedMotion) {
                const ringMat = new MeshBasicMaterial({
                  color: slam >= 0.72 ? 0xe84855 : 0xe5b869,
                  transparent: true,
                  opacity: 0.9,
                  depthWrite: false
                });
                const ringMesh = new Mesh(ringGeo, ringMat);
                ringMesh.rotation.x = -Math.PI / 2;
                ringMesh.position.set(
                  anchors.trickCenter.x,
                  0.015,
                  anchors.trickCenter.z + 0.04
                );
                cardsLayer.add(ringMesh);
                slamRings.push({
                  mesh: ringMesh,
                  mat: ringMat,
                  elapsed: 0,
                  duration: 0.48
                });
              }
              liveCards.set(
                key,
                makeEntry(
                  key,
                  card,
                  {
                    x: origin.x * 0.72,
                    y: isSlam ? 0.62 + slam * 0.26 : 0.34,
                    z: origin.z * 0.72,
                    yaw: scatterYaw,
                    tilt: 0,
                    flip: 0
                  },
                  target,
                  {
                    duration: isSlam ? 0.16 : 0.32,
                    delay: cIdx * (isSlam ? 0.012 : 0.035),
                    arcHeight: isSlam ? 0.36 + slam * 0.18 : 0.20,
                    withFeltShadow: playIdx === 0 && cIdx === 0,
                    tintHex: isLatest ? 0xffffff : 0x8a847a,
                    reducedMotion
                  }
                )
              );
            }
          });
        });
      } else if (spec.mode === "blackjack") {
        rebuildDrawPile(0);

        // Stable key `"bj:dealer:slot-hole"` for index 1 so the card physically FLIPS IN PLACE!
        const dealerCardsToRender: CardInstance[] = [...spec.dealerCards];
        const expectedCount = spec.dealerCardCount ?? dealerCardsToRender.length;
        if (spec.dealerHoleHidden && expectedCount > dealerCardsToRender.length) {
          dealerCardsToRender.push(SYNTHETIC_HOLE_CARD);
        }

        const dCount = dealerCardsToRender.length;
        const dStep = dCount >= 4 ? 0.30 : dCount === 3 ? 0.37 : 0.44;
        dealerCardsToRender.forEach((card, idx) => {
          const isSyntheticHole =
            card.instanceId === SYNTHETIC_HOLE_CARD.instanceId;
          const key =
            idx === 1 ? "bj:dealer:slot-hole" : `bj:dealer:${card.instanceId}`;
          nextKeys.add(key);
          const isHole = isSyntheticHole || (spec.dealerHoleHidden && idx === 1);
          const t = dCount > 1 ? idx - (dCount - 1) / 2 : 0;
          const target = {
            x: anchors.dealerCard.x + t * dStep,
            y: 0.010 + idx * 0.006,
            z: anchors.dealerCard.z,
            yaw: 0,
            tilt: 0,
            flip: isHole ? Math.PI : 0
          };
          const existing = liveCards.get(key);
          if (existing) {
            if (existing.templateId !== card.templateId) {
              existing.templateId = card.templateId;
              existing.card = card;
              existing.isSyntheticFaceDown = isSyntheticHole;
              if (isSyntheticHole) {
                existing.faceMat.color.setHex(0x1d1f26);
                existing.faceMat.emissive.setHex(0x000000);
                existing.faceMat.emissiveIntensity = 0.0;
                existing.faceMat.map = null;
                existing.faceMat.emissiveMap = null;
                existing.faceMat.needsUpdate = true;
                existing.mesh.material = [edgeMat, edgeMat, backMat, backMat, edgeMat, edgeMat];
              } else {
                const nextFaceTex = getFaceTexture(card);
                existing.faceMat.color.setHex(0xffffff);
                existing.faceMat.emissive.setHex(0x22201c);
                existing.faceMat.emissiveIntensity = 0.14;
                existing.faceMat.map = nextFaceTex;
                existing.faceMat.emissiveMap = nextFaceTex;
                existing.faceMat.needsUpdate = true;
                existing.mesh.material = [edgeMat, edgeMat, existing.faceMat, backMat, edgeMat, edgeMat];
              }
            }
            retargetEntry(existing, target, {
              duration: 0.28,
              arcHeight: Math.abs(existing.toFlip - target.flip) > 0.1 ? 0.10 : 0.04,
              withFeltShadow: idx === 0,
              reducedMotion
            });
          } else {
            liveCards.set(
              key,
              makeEntry(
                key,
                card,
                {
                  x: anchors.dealerShoe.x,
                  y: 0.09,
                  z: anchors.dealerShoe.z,
                  yaw: -0.45,
                  tilt: 0,
                  flip: Math.PI
                },
                target,
                {
                  duration: 0.24,
                  delay: idx * 0.06,
                  arcHeight: 0.09,
                  withFeltShadow: idx === 0,
                  reducedMotion
                }
              )
            );
          }
        });

        // Tablemates' hands FLAT & angled along each seat's natural facing direction!
        for (const seatGroup of spec.seatHands) {
          const anchor = seats.cardAnchorBySeatId.get(seatGroup.seatId);
          if (!anchor) continue;
          const seatYaw = seats.seatYawBySeatId?.get(seatGroup.seatId) ?? 0;
          const rightX = Math.cos(seatYaw);
          const rightZ = -Math.sin(seatYaw);
          const hCount = seatGroup.hands.length;
          seatGroup.hands.forEach((hand, hIdx) => {
            const hOff = hCount > 1 ? (hIdx - (hCount - 1) / 2) * 0.44 : 0;
            const cCount = hand.cards.length;
            const cardStep = cCount >= 5 ? 0.125 : cCount === 4 ? 0.14 : cCount === 3 ? 0.195 : 0.24;
            hand.cards.forEach((card, cIdx) => {
              const key = `bj:seat:${seatGroup.seatId}:${hand.handId}:${card.instanceId}`;
              nextKeys.add(key);
              const t = cCount > 1 ? cIdx - (cCount - 1) / 2 : 0;
              const lateral = hOff + t * cardStep;
              const target = {
                x: anchor.x + rightX * lateral,
                y: 0.010 + cIdx * 0.006,
                z: anchor.z + rightZ * lateral,
                yaw: seatYaw - t * 0.05,
                tilt: 0,
                flip: 0
              };
              const existing = liveCards.get(key);
              if (existing) {
                retargetEntry(existing, target, {
                  duration: 0.22,
                  withFeltShadow: cIdx === 0,
                  reducedMotion
                });
              } else {
                liveCards.set(
                  key,
                  makeEntry(
                    key,
                    card,
                    {
                      x: anchors.dealerShoe.x,
                      y: 0.09,
                      z: anchors.dealerShoe.z,
                      yaw: -0.45,
                      tilt: 0,
                      flip: Math.PI
                    },
                    target,
                    {
                      duration: 0.25,
                      delay: cIdx * 0.05,
                      arcHeight: 0.09,
                      withFeltShadow: cIdx === 0,
                      reducedMotion
                    }
                  )
                );
              }
            });
          });
        }

        // Viewer hand(s) completely flat on near felt staying cleanly inside 1.18 gold box
        const vHandsCount = spec.viewerHands.length;
        spec.viewerHands.forEach((hand, hIdx) => {
          const hOff = vHandsCount > 1 ? (hIdx - (vHandsCount - 1) / 2) * 0.94 : 0;
          const cCount = hand.cards.length;
          const vStep = cCount >= 4 ? 0.30 : cCount === 3 ? 0.37 : 0.44;
          hand.cards.forEach((card, cIdx) => {
            const key = `bj:viewer:${hand.handId}:${card.instanceId}`;
            nextKeys.add(key);
            const t = cCount > 1 ? cIdx - (cCount - 1) / 2 : 0;
            const target = {
              x: anchors.viewerCard.x + hOff + t * vStep,
              y: 0.010 + cIdx * 0.006,
              z: anchors.viewerCard.z,
              yaw: -t * 0.04,
              tilt: 0,
              flip: 0
            };
            const existing = liveCards.get(key);
            if (existing) {
              retargetEntry(existing, target, {
                duration: 0.22,
                withFeltShadow: cIdx === 0,
                reducedMotion
              });
            } else {
              liveCards.set(
                key,
                makeEntry(
                  key,
                  card,
                  {
                    x: anchors.dealerShoe.x,
                    y: 0.10,
                    z: anchors.dealerShoe.z,
                    yaw: -0.45,
                    tilt: 0,
                    flip: Math.PI
                  },
                  target,
                  {
                    duration: 0.26,
                    delay: cIdx * 0.055,
                    arcHeight: 0.10,
                    withFeltShadow: cIdx === 0,
                    reducedMotion
                  }
                )
              );
            }
          });
        });
      } else if (spec.mode === "poker") {
        rebuildDrawPile(0);
        const hasWinner = spec.winningCardIds.size > 0;

        // Community cards FLAT (`tilt: 0`) aligned 1:1 with the 5 inlaid felt boxes!
        spec.communityCards.forEach((card, idx) => {
          const slot = anchors.pokerCommunitySlots[idx];
          if (!slot) return;
          const key = `pk:board:${card.instanceId}`;
          nextKeys.add(key);
          const isWin = spec.winningCardIds.has(card.instanceId);
          const target = {
            x: slot.x,
            y: isWin ? 0.018 : 0.004,
            z: slot.z,
            yaw: 0,
            tilt: 0,
            flip: 0
          };
          const tintHex = hasWinner ? (isWin ? 0xffffff : 0x8e8981) : 0xffffff;
          const existing = liveCards.get(key);
          if (existing) {
            retargetEntry(existing, target, {
              duration: 0.28,
              arcHeight: isWin ? 0.05 : 0.02,
              withFeltShadow: true,
              scale: POKER_CARD_SCALE,
              tintHex,
              reducedMotion
            });
          } else {
            liveCards.set(
              key,
              makeEntry(
                key,
                card,
                {
                  x: anchors.dealerTray.x,
                  y: 0.1,
                  z: anchors.dealerTray.z,
                  yaw: 0,
                  tilt: 0,
                  flip: Math.PI
                },
                target,
                {
                  duration: 0.34,
                  delay: idx < 3 ? idx * 0.07 : 0,
                  arcHeight: 0.18,
                  withFeltShadow: true,
                  scale: POKER_CARD_SCALE,
                  tintHex,
                  reducedMotion
                }
              )
            );
          }
        });

        // Central Muck / Fold Pile at `anchors.pokerMuck` (cleared cleanly on new roundKey!)
        const muckRoundKey = spec.roundKey ?? "r";
        let muckIdx = 0;
        for (const fold of spec.foldedSeats ?? []) {
          const startAnchor =
            fold.seatId === "viewer"
              ? anchors.pokerViewerCards
              : seats.cardAnchorBySeatId.get(fold.seatId);
          if (!startAnchor) continue;
          const startYaw =
            fold.seatId === "viewer"
              ? 0
              : (seats.seatYawBySeatId?.get(fold.seatId) ?? 0);
          for (let cIdx = 0; cIdx < 2; cIdx++) {
            const key = `pk:muck:${muckRoundKey}:${fold.seatId}:${cIdx}`;
            nextKeys.add(key);
            const sx = hashString(key + "mx") - 0.5;
            const sz = hashString(key + "mz") - 0.5;
            const sr = hashString(key + "mr") - 0.5;
            const target = {
              x: anchors.pokerMuck.x + sx * 0.16,
              y: 0.010 + muckIdx * 0.005,
              z: anchors.pokerMuck.z + sz * 0.11,
              yaw: sr * 1.1,
              tilt: 0,
              flip: Math.PI
            };
            const showShadow = muckIdx < 2;
            muckIdx += 1;
            const existing = liveCards.get(key);
            if (existing) {
              retargetEntry(existing, target, {
                duration: 0.24,
                withFeltShadow: showShadow,
                scale: POKER_CARD_SCALE,
                tintHex: 0x9c968c,
                reducedMotion
              });
            } else {
              liveCards.set(
                key,
                makeEntry(
                  key,
                  SYNTHETIC_FOLD_CARD,
                  {
                    x: startAnchor.x,
                    y: 0.05,
                    z: startAnchor.z,
                    yaw: startYaw,
                    tilt: 0,
                    flip: Math.PI
                  },
                  target,
                  {
                    duration: 0.32,
                    delay: cIdx * 0.04,
                    arcHeight: 0.14,
                    withFeltShadow: showShadow,
                    scale: POKER_CARD_SCALE,
                    tintHex: 0x9c968c,
                    reducedMotion
                  }
                )
              );
            }
          }
        }

        // Viewer lowered hole cards rest face-down flat on near felt until peeking!
        if (spec.viewerHoleCards && spec.viewerHoleCards.length > 0) {
          const vCount = spec.viewerHoleCards.length;
          spec.viewerHoleCards.forEach((card, cIdx) => {
            const key = `pk:viewer-down:${card.instanceId}`;
            nextKeys.add(key);
            const t = vCount > 1 ? cIdx - (vCount - 1) / 2 : 0;
            const target = {
              x: anchors.pokerViewerCards.x + t * 0.155,
              y: 0.010 + cIdx * 0.006,
              z: anchors.pokerViewerCards.z,
              yaw: -t * 0.10,
              tilt: 0,
              flip: Math.PI
            };
            const existing = liveCards.get(key);
            if (existing) {
              retargetEntry(existing, target, {
                duration: 0.22,
                withFeltShadow: cIdx === 0,
                scale: POKER_CARD_SCALE,
                reducedMotion
              });
            } else {
              liveCards.set(
                key,
                makeEntry(
                  key,
                  SYNTHETIC_FOLD_CARD,
                  {
                    x: anchors.pokerViewerCards.x,
                    y: 0.22,
                    z: anchors.viewerOrigin.z * 0.85,
                    yaw: 0,
                    tilt: 0.42,
                    flip: Math.PI
                  },
                  target,
                  {
                    duration: 0.22,
                    withFeltShadow: cIdx === 0,
                    scale: POKER_CARD_SCALE,
                    reducedMotion
                  }
                )
              );
            }
          });
        }

        // Active opponent face-down hole cards — smoothly LIFT & tilt toward opponent when peeking!
        const revealedIdSetForActive = new Set(
          spec.revealedHands.map((r) => r.seatId)
        );
        for (const activeSeat of spec.activeHoleSeats ?? []) {
          if (revealedIdSetForActive.has(activeSeat.seatId)) continue;
          const anchor = seats.cardAnchorBySeatId.get(activeSeat.seatId);
          if (!anchor) continue;
          const seatYaw = seats.seatYawBySeatId?.get(activeSeat.seatId) ?? 0;
          const rightX = Math.cos(seatYaw);
          const rightZ = -Math.sin(seatYaw);
          const origin = seats.seatOriginBySeatId.get(activeSeat.seatId) ?? anchor;
          const baseX = activeSeat.isPeeking
            ? anchor.x + (origin.x - anchor.x) * 0.22
            : anchor.x;
          const baseZ = activeSeat.isPeeking
            ? anchor.z + (origin.z - anchor.z) * 0.22
            : anchor.z;
          for (let cIdx = 0; cIdx < 2; cIdx++) {
            const key = `pk:hole:${activeSeat.seatId}:${cIdx}`;
            nextKeys.add(key);
            const t = cIdx - 0.5;
            const target = {
              x: baseX + rightX * (t * (activeSeat.isPeeking ? 0.10 : 0.13)),
              y: activeSeat.isPeeking ? 0.15 + cIdx * 0.005 : 0.004 + cIdx * 0.0045,
              z: baseZ + rightZ * (t * (activeSeat.isPeeking ? 0.10 : 0.13)),
              yaw: seatYaw - t * 0.10,
              tilt: activeSeat.isPeeking ? 0.55 : 0,
              flip: Math.PI
            };
            const existing = liveCards.get(key);
            if (existing) {
              retargetEntry(existing, target, {
                duration: 0.22,
                withFeltShadow: !activeSeat.isPeeking && cIdx === 0,
                scale: POKER_CARD_SCALE,
                reducedMotion
              });
            } else {
              liveCards.set(
                key,
                makeEntry(
                  key,
                  SYNTHETIC_FOLD_CARD,
                  {
                    x: anchors.dealerTray.x,
                    y: 0.09,
                    z: anchors.dealerTray.z,
                    yaw: seatYaw,
                    tilt: 0,
                    flip: Math.PI
                  },
                  target,
                  {
                    duration: 0.26,
                    delay: cIdx * 0.04,
                    arcHeight: 0.09,
                    withFeltShadow: cIdx === 0,
                    scale: POKER_CARD_SCALE,
                    reducedMotion
                  }
                )
              );
            }
          }
        }

        // Showdown revealed hands FLAT & seat-oriented
        for (const rev of spec.revealedHands) {
          const anchor = seats.cardAnchorBySeatId.get(rev.seatId);
          if (!anchor) continue;
          const seatYaw = seats.seatYawBySeatId?.get(rev.seatId) ?? 0;
          const rightX = Math.cos(seatYaw);
          const rightZ = -Math.sin(seatYaw);
          const cCount = rev.cards.length;
          rev.cards.forEach((card, cIdx) => {
            const key = `pk:rev:${rev.seatId}:${card.instanceId}`;
            nextKeys.add(key);
            const isWin = spec.winningCardIds.has(card.instanceId);
            const t = cCount > 1 ? cIdx - (cCount - 1) / 2 : 0;
            const target = {
              x: anchor.x + rightX * (t * 0.23),
              y: isWin ? 0.018 : 0.004 + cIdx * 0.0045,
              z: anchor.z + rightZ * (t * 0.23),
              yaw: seatYaw - t * 0.06,
              tilt: 0,
              flip: 0
            };
            const tintHex = hasWinner ? (isWin ? 0xffffff : 0xa59f96) : 0xffffff;
            const existing = liveCards.get(key);
            if (existing) {
              retargetEntry(existing, target, {
                duration: 0.28,
                withFeltShadow: cIdx === 0,
                scale: POKER_CARD_SCALE,
                tintHex,
                reducedMotion
              });
            } else {
              liveCards.set(
                key,
                makeEntry(
                  key,
                  card,
                  {
                    x: anchor.x + rightX * (t * 0.10),
                    y: 0.06,
                    z: anchor.z + rightZ * (t * 0.10),
                    yaw: seatYaw,
                    tilt: 0,
                    flip: Math.PI
                  },
                  target,
                  {
                    duration: 0.34,
                    delay: cIdx * 0.05,
                    arcHeight: 0.14,
                    withFeltShadow: cIdx === 0,
                    scale: POKER_CARD_SCALE,
                    tintHex,
                    reducedMotion
                  }
                )
              );
            }
          });
        }
      }

      // Sweep removed cards cleanly off the felt — EXCEPT viewer hole cards picking UP toward player!
      for (const [key, entry] of liveCards.entries()) {
        if (!nextKeys.has(key)) {
          liveCards.delete(key);
          if (reducedMotion) {
            disposeEntry(entry);
          } else if (
            key.startsWith("trick:") &&
            spec?.mode === "trick_pile" &&
            spec.plays.length > 0
          ) {
            disposeEntry(entry);
          } else if (
            key.startsWith("pk:viewer-down:") &&
            spec?.mode === "poker" &&
            spec.viewerIsPeeking === true
          ) {
            entry.fromX = entry.group.position.x;
            entry.fromY = entry.group.position.y;
            entry.fromZ = entry.group.position.z;
            entry.fromYaw = entry.group.rotation.y;
            entry.fromTilt = entry.group.rotation.x;
            entry.fromFlip = entry.group.rotation.z;
            entry.toX = entry.fromX * 0.92;
            entry.toY = 0.24;
            entry.toZ = anchors.viewerOrigin.z * 0.92;
            entry.toYaw = 0;
            entry.toTilt = 0.45;
            entry.toFlip = Math.PI;
            entry.animElapsed = 0;
            entry.animDuration = 0.22;
            entry.animDelay = 0;
            entry.arcHeight = 0.06;
            sweepingCards.push(entry);
          } else {
            entry.fromX = entry.group.position.x;
            entry.fromY = entry.group.position.y;
            entry.fromZ = entry.group.position.z;
            entry.fromYaw = entry.group.rotation.y;
            entry.fromTilt = entry.group.rotation.x;
            entry.fromFlip = entry.group.rotation.z;
            entry.toX = -1.65;
            entry.toY = 0.05;
            entry.toZ = -0.35;
            entry.toYaw = -0.65;
            entry.toTilt = 0;
            entry.toFlip = Math.PI * 0.15;
            entry.animElapsed = 0;
            entry.animDuration = 0.36;
            entry.animDelay = 0;
            entry.arcHeight = 0.06;
            sweepingCards.push(entry);
          }
        }
      }
    },
    setCardFaceId(faceId) {
      if (faceId === cardFaceId) return;
      cardFaceId = faceId;
      const oldTextures = Array.from(faceTexCache.values());
      faceTexCache.clear();
      const isSynthetic = (c: CardInstance) =>
        c.templateId === SYNTHETIC_HOLE_CARD.templateId ||
        c.templateId === SYNTHETIC_FOLD_CARD.templateId;
      for (const entry of liveCards.values()) {
        if (entry.isSyntheticFaceDown || isSynthetic(entry.card)) continue;
        const nextTex = getFaceTexture(entry.card);
        entry.faceMat.map = nextTex;
        entry.faceMat.emissiveMap = nextTex;
        entry.faceMat.needsUpdate = true;
      }
      // Also update active sweeping cards so no in-flight card ever binds a disposed texture!
      for (const entry of sweepingCards) {
        if (entry.isSyntheticFaceDown || isSynthetic(entry.card)) continue;
        const nextTex = getFaceTexture(entry.card);
        entry.faceMat.map = nextTex;
        entry.faceMat.emissiveMap = nextTex;
        entry.faceMat.needsUpdate = true;
      }
      for (const tex of oldTextures) tex.dispose();
    },
    setCardBackUrl(url) {
      if (url === currentBackUrl || disposed) return;
      currentBackUrl = url;
      loadBack(url);
    },
    getEmblemImages() {
      return emblemImages;
    },
    tick(dt, reducedMotion) {
      const updateEntry = (entry: LiveCardEntry): boolean => {
        if (entry.animDuration <= 0 || reducedMotion) {
          entry.group.position.set(entry.toX, entry.toY, entry.toZ);
          entry.group.rotation.set(entry.toTilt, entry.toYaw, entry.toFlip);
          return true;
        }
        if (entry.animDelay > 0) {
          entry.animDelay = Math.max(0, entry.animDelay - dt);
          return false;
        }
        entry.animElapsed += dt;
        const raw = Math.min(1, entry.animElapsed / entry.animDuration);
        const e = easeOutCubic(raw);

        entry.group.position.set(
          entry.fromX + (entry.toX - entry.fromX) * e,
          entry.fromY +
            (entry.toY - entry.fromY) * e +
            Math.sin(raw * Math.PI) * entry.arcHeight,
          entry.fromZ + (entry.toZ - entry.fromZ) * e
        );
        entry.group.rotation.set(
          entry.fromTilt + (entry.toTilt - entry.fromTilt) * e,
          entry.fromYaw + (entry.toYaw - entry.fromYaw) * e,
          entry.fromFlip + (entry.toFlip - entry.fromFlip) * e
        );
        return raw >= 1;
      };

      for (const entry of liveCards.values()) {
        updateEntry(entry);
      }
      for (let i = sweepingCards.length - 1; i >= 0; i--) {
        const entry = sweepingCards[i]!;
        if (updateEntry(entry)) {
          disposeEntry(entry);
          sweepingCards.splice(i, 1);
        }
      }
      for (let i = slamRings.length - 1; i >= 0; i--) {
        const sr = slamRings[i]!;
        sr.elapsed += dt;
        const t = Math.min(1, sr.elapsed / sr.duration);
        const s = 1 + t * 3.8;
        sr.mesh.scale.set(s, s, 1);
        sr.mat.opacity = Math.max(0, (1 - t) * 0.9);
        if (t >= 1) {
          cardsLayer.remove(sr.mesh);
          sr.mat.dispose();
          slamRings.splice(i, 1);
        }
      }
    },
    dispose() {
      disposed = true;
      backLoadToken += 1;
      for (const img of emblemImgInstances) {
        img.onload = null;
      }
      emblemImgInstances.length = 0;
      for (const entry of liveCards.values()) disposeEntry(entry);
      liveCards.clear();
      for (const entry of sweepingCards) disposeEntry(entry);
      sweepingCards.length = 0;
      for (const sr of slamRings) {
        cardsLayer.remove(sr.mesh);
        sr.mat.dispose();
      }
      slamRings.length = 0;
      ringGeo.dispose();
      for (const tex of faceTexCache.values()) tex.dispose();
      faceTexCache.clear();
      backTex?.dispose();
      drawStackVisual.clear();
      cardGeo.dispose();
      shadowGeo.dispose();
      edgeMat.dispose();
      backMat.dispose();
      shadowMat.dispose();
    }
  };
}
