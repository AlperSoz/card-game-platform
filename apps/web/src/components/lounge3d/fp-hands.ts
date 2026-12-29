import type { CardInstance } from "@talo/engine";
import type { AvatarConfig } from "@talo/protocol";
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  Texture
} from "three";
import type { CardFaceId } from "../../config/themes.js";
import { cloneSharedGlb, type LoungeGlbAssets } from "./glb-assets.js";
import type { ProceduralTextureSet } from "./procedural-textures.js";
import { renderCardFaceTexture } from "./table-cards.js";

export type FirstPersonHandsMode = "hold_cards" | "table_rest" | "hidden";

export interface FirstPersonHandsRig {
  group: Group;
  setAvatar: (avatar: AvatarConfig) => void;
  setMode: (mode: FirstPersonHandsMode) => void;
  setPeeking: (peeking: boolean) => void;
  setWideCamera: (isWide: boolean) => void;
  setFanCardCount: (count: number) => void;
  /** Mounts up to 5 real 3D cards physically INSIDE the left hand's thumb/finger grip! */
  setHeldCards: (
    cards: readonly CardInstance[],
    cardFaceId: CardFaceId,
    maxAnisotropy?: number,
    emblemImages?: ReadonlyMap<string, HTMLImageElement>
  ) => void;
  triggerActionReach: () => void;
  triggerChipTrick: () => void;
  update: (dt: number, elapsed: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

const SKIN_HEX: Readonly<Record<string, number>> = {
  "base-warm-ivory": 0xd9ad86,
  "base-cool-porcelain": 0xe2c4b4,
  "base-golden-olive": 0xbe8b60,
  "base-amber-bronze": 0x96613d,
  "base-rich-espresso": 0x633e2a,
  "base-noir-fox": 0xd1611c,
  "base-noir-hound": 0x2a2428,
  "base-noir-panther": 0x262d3d
};

const OUTFIT_SLEEVE_HEX: Readonly<Record<string, number>> = {
  "outfit-charcoal-blazer": 0x262c3a,
  "outfit-ivory-vest": 0xdcd1b8,
  "outfit-noir-turtleneck": 0x2a2f3d,
  "outfit-emerald-jacket": 0x0b4233,
  "outfit-crimson-tux": 0x621321,
  "outfit-gilded-coat": 0x221c15
};

const EMPTY_EMBLEMS = new Map<string, HTMLImageElement>();

/**
 * Camera-mounted contiguous 3D First-Person Left & Right Hands + Tailored Outfit Sleeves.
 * - Uses 6 distinct Blender hand rigs: `LeftHold` (3/4 cradling pose), `LeftRest` (palm-down
 *   for Blackjack), and `Right` (palm-down + reach animation), across Human & Clawed Animal variants.
 * - In `hold_cards` with 1–5 cards (e.g. Texas Hold'em), renders real `512×720` 3D playing cards
 *   physically parented inside the Left Hand's grip — thumb pinning the front card!
 */
export function createFirstPersonHandsRig(
  initialAvatar: AvatarConfig,
  glbAssets?: LoungeGlbAssets | null,
  textures?: ProceduralTextureSet
): FirstPersonHandsRig {
  const group = new Group();
  const leftAnchor = new Group();
  const rightAnchor = new Group();
  const heldCardsGroup = new Group();
  group.add(leftAnchor);
  group.add(rightAnchor);

  const skinMat = new MeshPhysicalMaterial({
    color: SKIN_HEX[initialAvatar.base] ?? 0xe2be9f,
    roughness: 0.78,
    metalness: 0.01,
    sheen: 0.06,
    sheenRoughness: 0.80,
    bumpMap: null,
    bumpScale: 0.014
  });
  const clawMat = new MeshPhysicalMaterial({
    color: 0x16141a,
    roughness: 0.36,
    metalness: 0.08,
    clearcoat: 0.28
  });
  const sleeveMat = new MeshPhysicalMaterial({
    color: OUTFIT_SLEEVE_HEX[initialAvatar.outfit] ?? 0x262c3a,
    roughness: 0.76,
    metalness: 0.03,
    sheen: 0.14,
    sheenRoughness: 0.82,
    bumpMap: textures?.fabricBump ?? null,
    bumpScale: 0.012
  });
  const cuffMat = new MeshStandardMaterial({
    color: 0xdcd4c6,
    roughness: 0.78,
    metalness: 0.01
  });
  const brassMat = new MeshStandardMaterial({
    color: 0xe5b869,
    roughness: 0.22,
    metalness: 0.92
  });
  const cardEdgeMat = new MeshStandardMaterial({
    color: 0xdfd8c9,
    roughness: 0.88
  });

  const heldCardGeo = new BoxGeometry(0.104, 0.148, 0.0035);
  const trickChipGeo = new CylinderGeometry(0.022, 0.022, 0.0055, 18);
  const ownedGeos: Array<{ dispose: () => void }> = [heldCardGeo, trickChipGeo];
  const heldCardTextures: Texture[] = [];
  const heldCardMats: MeshStandardMaterial[] = [];

  // Miniature 3-chip knuckle-roll stack mounted on Right Hand for `triggerChipTrick()`
  const chipTrickGroup = new Group();
  chipTrickGroup.visible = false;
  chipTrickGroup.position.set(0.0, 0.032, -0.055);
  const trickColors = [0xe5b44a, 0xc82538, 0x0f8a5b];
  const trickMats: MeshStandardMaterial[] = [];
  const trickChips: Mesh[] = [];
  trickColors.forEach((hex, idx) => {
    const m = new MeshStandardMaterial({
      color: hex,
      roughness: 0.34,
      metalness: idx === 0 ? 0.32 : 0.12
    });
    trickMats.push(m);
    const chip = new Mesh(trickChipGeo, m);
    chip.position.set((idx - 1) * 0.016, idx * 0.006, 0);
    trickChips.push(chip);
    chipTrickGroup.add(chip);
  });
  rightAnchor.add(chipTrickGroup);

  let humanLeftHold: Group | null = null;
  let humanLeftRest: Group | null = null;
  let humanRightHold: Group | null = null;
  let humanRight: Group | null = null;
  let animalLeftHold: Group | null = null;
  let animalLeftRest: Group | null = null;
  let animalRightHold: Group | null = null;
  let animalRight: Group | null = null;

  const vcCache = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  const ownedVcMats: MeshStandardMaterial[] = [];
  const getVcMat = <T extends MeshStandardMaterial>(base: T, hasCol: boolean): T => {
    if (!hasCol) return base;
    const hit = vcCache.get(base);
    if (hit) return hit as T;
    const c = base.clone();
    c.vertexColors = true;
    vcCache.set(base, c);
    ownedVcMats.push(c);
    return c;
  };
  const getExistingVc = <T extends MeshStandardMaterial>(base: T): T | undefined =>
    vcCache.get(base) as T | undefined;

  const swapMaterialSlots = (root: Group) => {
    root.traverse((obj) => {
      if (obj instanceof Mesh) {
        const hasCol = Boolean(obj.geometry.attributes.color);
        const swap = (m: unknown) => {
          if (m instanceof MeshStandardMaterial) {
            if (m.name.includes("Mat_FPSkin")) return getVcMat(skinMat, hasCol);
            if (m.name.includes("Mat_FPClaw")) return clawMat;
            if (m.name.includes("Mat_FPSleeve")) return getVcMat(sleeveMat, hasCol);
            if (m.name.includes("Mat_FPCuff")) return getVcMat(cuffMat, hasCol);
            if (m.name.includes("Mat_FPBrass")) return brassMat;
          }
          return m;
        };
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(swap) as typeof obj.material;
        } else {
          obj.material = swap(obj.material) as typeof obj.material;
        }
      }
    });
  };

  if (glbAssets?.fpHands) {
    const clone = cloneSharedGlb(glbAssets.fpHands);
    swapMaterialSlots(clone);

    const wrap = (obj: ReturnType<Group["getObjectByName"]>): Group | null => {
      if (!obj) return null;
      const g = new Group();
      g.add(obj);
      return g;
    };

    humanLeftHold = wrap(clone.getObjectByName("FP_Human_LeftHold"));
    humanLeftRest = wrap(clone.getObjectByName("FP_Human_LeftRest"));
    humanRightHold = wrap(clone.getObjectByName("FP_Human_RightHold"));
    humanRight = wrap(clone.getObjectByName("FP_Human_Right"));
    animalLeftHold = wrap(clone.getObjectByName("FP_Animal_LeftHold"));
    animalLeftRest = wrap(clone.getObjectByName("FP_Animal_LeftRest"));
    animalRightHold = wrap(clone.getObjectByName("FP_Animal_RightHold"));
    animalRight = wrap(clone.getObjectByName("FP_Animal_Right"));

    if (humanLeftHold) leftAnchor.add(humanLeftHold);
    if (humanLeftRest) leftAnchor.add(humanLeftRest);
    if (animalLeftHold) leftAnchor.add(animalLeftHold);
    if (animalLeftRest) leftAnchor.add(animalLeftRest);
    if (humanRightHold) rightAnchor.add(humanRightHold);
    if (humanRight) rightAnchor.add(humanRight);
    if (animalRightHold) rightAnchor.add(animalRightHold);
    if (animalRight) rightAnchor.add(animalRight);
  } else {
    // Lightweight fallback hands (jsdom / pre-GLB load)
    const armGeo = new CylinderGeometry(0.052, 0.064, 0.34, 10);
    const palmGeo = new SphereGeometry(0.050, 12, 10);
    const cuffGeo = new BoxGeometry(0.10, 0.036, 0.07);
    ownedGeos.push(armGeo, palmGeo, cuffGeo);

    const makeFallback = (isLeft: boolean): Group => {
      const g = new Group();
      const sleeve = new Mesh(armGeo, sleeveMat);
      sleeve.rotation.x = Math.PI * 0.42;
      sleeve.position.set(isLeft ? -0.04 : 0.04, -0.08, 0.16);
      g.add(sleeve);
      const cuff = new Mesh(cuffGeo, cuffMat);
      cuff.position.set(0, -0.02, 0.04);
      g.add(cuff);
      const palm = new Mesh(palmGeo, skinMat);
      palm.scale.set(1.02, 0.46, 1.15);
      g.add(palm);
      return g;
    };

    humanLeftHold = makeFallback(true);
    humanLeftRest = makeFallback(true);
    humanRightHold = makeFallback(false);
    humanRight = makeFallback(false);
    leftAnchor.add(humanLeftHold);
    leftAnchor.add(humanLeftRest);
    rightAnchor.add(humanRightHold);
    rightAnchor.add(humanRight);
  }

  // Query Blender CardAnchor Empty directly for exact pinch placement (thumb on near-left lower bezel!)
  let anchorPosX = 0.068;
  let anchorPosY = 0.112;
  let anchorPosZ = -0.068;
  const loadedAnchor =
    humanLeftHold?.getObjectByName("FP_Human_LeftHold_CardAnchor") ??
    animalLeftHold?.getObjectByName("FP_Animal_LeftHold_CardAnchor");
  if (loadedAnchor) {
    anchorPosX = loadedAnchor.position.x + 0.004;
    anchorPosY = loadedAnchor.position.y + 0.018;
    anchorPosZ = loadedAnchor.position.z - 0.004;
  }
  heldCardsGroup.position.set(anchorPosX - 0.005, anchorPosY + 0.004, anchorPosZ - 0.016);
  leftAnchor.add(heldCardsGroup);

  let currentMode: FirstPersonHandsMode = "hidden";
  let currentIsAnimal = false;
  let lastHadBump = false;
  let isPeeking = false;
  let isWideCamera = false;
  let fanCardCount = 13;
  let reachProgress = 0;
  let chipTrickProgress = 0;
  let heldCardsSig = "";
  let hasHeld3dCards = false;

  const clearHeldCards = () => {
    heldCardsGroup.clear();
    for (const m of heldCardMats.splice(0)) m.dispose();
    for (const t of heldCardTextures.splice(0)) t.dispose();
    hasHeld3dCards = false;
  };

  const syncHandVisibilities = () => {
    const isHold = currentMode === "hold_cards";
    const isTwoHandHold = isHold && !hasHeld3dCards;
    if (humanLeftHold) humanLeftHold.visible = !currentIsAnimal && isHold;
    if (humanLeftRest) humanLeftRest.visible = !currentIsAnimal && !isHold;
    if (animalLeftHold) animalLeftHold.visible = currentIsAnimal && isHold;
    if (animalLeftRest) animalLeftRest.visible = currentIsAnimal && !isHold;
    if (humanRightHold) humanRightHold.visible = !currentIsAnimal && isTwoHandHold;
    if (animalRightHold) animalRightHold.visible = currentIsAnimal && isTwoHandHold;
    if (humanRight) humanRight.visible = !currentIsAnimal && !isTwoHandHold;
    if (animalRight) animalRight.visible = currentIsAnimal && !isTwoHandHold;
    heldCardsGroup.visible = isHold && hasHeld3dCards;
  };

  const applyAvatar = (avatar: AvatarConfig) => {
    const isAnimal =
      avatar.base === "base-noir-fox" ||
      avatar.base === "base-noir-hound" ||
      avatar.base === "base-noir-panther";
    currentIsAnimal = isAnimal;

    skinMat.color.setHex(SKIN_HEX[avatar.base] ?? 0xd9ad86);
    const nextBump = isAnimal ? (textures?.furBump ?? null) : null;
    const hasBump = Boolean(nextBump);
    skinMat.bumpMap = nextBump;
    skinMat.roughness = isAnimal ? 0.90 : 0.86;
    skinMat.sheen = isAnimal ? 0.34 : 0.04;
    skinMat.sheenRoughness = isAnimal ? 0.78 : 0.85;
    const skinVc = getExistingVc(skinMat);
    if (skinVc) {
      skinVc.color.copy(skinMat.color);
      skinVc.roughness = skinMat.roughness;
      skinVc.sheen = skinMat.sheen;
      skinVc.sheenRoughness = skinMat.sheenRoughness;
      skinVc.bumpMap = nextBump;
      if (hasBump !== lastHadBump) skinVc.needsUpdate = true;
    }
    if (hasBump !== lastHadBump) {
      lastHadBump = hasBump;
      skinMat.needsUpdate = true;
    }

    sleeveMat.color.setHex(OUTFIT_SLEEVE_HEX[avatar.outfit] ?? 0x262c3a);
    sleeveMat.sheen =
      avatar.outfit === "outfit-crimson-tux" || avatar.outfit === "outfit-emerald-jacket"
        ? 0.20
        : 0.14;
    cuffMat.visible = avatar.outfit !== "outfit-noir-turtleneck";
    const sleeveVc = getExistingVc(sleeveMat);
    if (sleeveVc) {
      sleeveVc.color.copy(sleeveMat.color);
      sleeveVc.sheen = sleeveMat.sheen;
    }
    const cuffVc = getExistingVc(cuffMat);
    if (cuffVc) {
      cuffVc.visible = cuffMat.visible;
    }

    syncHandVisibilities();
  };
  applyAvatar(initialAvatar);

  const setHeldCards = (
    cards: readonly CardInstance[],
    cardFaceId: CardFaceId,
    maxAnisotropy = 4,
    emblemImages?: ReadonlyMap<string, HTMLImageElement>
  ) => {
    const limited = cards.length > 0 && cards.length <= 5 ? cards : [];
    const embSize = emblemImages?.size ?? 0;
    const sig = `${cardFaceId}:${embSize}:${limited.map((c) => c.instanceId).join(",")}`;
    if (sig === heldCardsSig) return;
    heldCardsSig = sig;
    clearHeldCards();

    if (limited.length === 0) {
      syncHandVisibilities();
      return;
    }

    const n = limited.length;
    limited.forEach((card, idx) => {
      const tex = renderCardFaceTexture(
        card,
        cardFaceId,
        emblemImages ?? EMPTY_EMBLEMS,
        maxAnisotropy
      );
      const faceMat = new MeshStandardMaterial({
        map: tex,
        color: 0xffffff,
        emissive: 0x26231e,
        emissiveMap: tex,
        emissiveIntensity: 0.28,
        roughness: 0.88,
        metalness: 0.0,
        envMapIntensity: 0.16
      });
      heldCardTextures.push(tex);
      heldCardMats.push(faceMat);

      const mesh = new Mesh(heldCardGeo, [
        cardEdgeMat,
        cardEdgeMat,
        cardEdgeMat,
        cardEdgeMat,
        faceMat,
        cardEdgeMat
      ]);
      const t = n > 1 ? idx - (n - 1) / 2 : 0;
      mesh.position.set(t * 0.082, -Math.abs(t) * 0.010, idx * 0.005);
      mesh.rotation.z = -t * 0.14;
      mesh.rotation.x = -0.18;
      heldCardsGroup.add(mesh);
    });
    hasHeld3dCards = true;
    syncHandVisibilities();
  };

  const applyBasePose = (mode: FirstPersonHandsMode, elapsed: number, reducedMotion: boolean) => {
    if (mode === "hidden") {
      group.visible = false;
      return;
    }
    group.visible = true;

    const swayX = reducedMotion ? 0 : Math.sin(elapsed * 1.1) * 0.006;
    const swayY = reducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.005;

    if (mode === "hold_cards") {
      const peekLiftY = isPeeking ? 0.055 : 0;
      const peekCloseZ = isPeeking ? 0.12 : 0;

      const reachArc = reducedMotion ? 0 : Math.sin(reachProgress * Math.PI);
      if (hasHeld3dCards) {
        // Real 3D cards lifted cleanly left of Flop Slot 0 with visible supporting seamless palm!
        leftAnchor.position.set(
          (isWideCamera ? -0.32 : -0.28) + swayX,
          (isWideCamera ? -0.205 : -0.195) + swayY + peekLiftY,
          -0.66 + peekCloseZ
        );
        leftAnchor.rotation.set(0.08 + (isPeeking ? 0.08 : 0), 0.16, -0.04);
        leftAnchor.scale.setScalar(isWideCamera ? 0.72 : 0.76);

        const rightY = isWideCamera ? -0.165 : -0.16;
        const rightX = isWideCamera ? 0.34 : 0.32;
        rightAnchor.position.set(
          rightX - swayX * 0.6,
          rightY + swayY * 0.6 + reachArc * 0.10,
          -0.65 - reachArc * 0.22
        );
        rightAnchor.rotation.set(0.08 - reachArc * 0.20, -0.18, 0.04);
        rightAnchor.scale.setScalar(isWideCamera ? 0.78 : 0.82);
      } else {
        // Polished seamless two-hand fan edge grip cradling left-most & right-most cards!
        const c = Math.max(1, fanCardCount);
        const halfSpanNorm = Math.min(1, 0.10 + Math.pow((c - 1) / 23, 0.68) * 0.90);
        const gripX = 0.095 + halfSpanNorm * 0.195;

        leftAnchor.position.set(
          -gripX + swayX,
          -0.195 + swayY + peekLiftY * 0.35,
          -0.64
        );
        leftAnchor.rotation.set(0.10, 0.24, -0.12);
        leftAnchor.scale.setScalar(0.80);

        rightAnchor.position.set(
          gripX - swayX,
          -0.195 + swayY + peekLiftY * 0.35 + reachArc * 0.08,
          -0.64 - reachArc * 0.16
        );
        rightAnchor.rotation.set(0.10, -0.24, 0.12);
        rightAnchor.scale.setScalar(0.80);
      }
    } else {
      // table_rest (Blackjack): inside frustum flanking the compact bottom dock!
      const reachArc = reducedMotion ? 0 : Math.sin(reachProgress * Math.PI);
      const restScale = isWideCamera ? 0.78 : 0.82;
      const restY = isWideCamera ? -0.165 : -0.158;
      const restX = isWideCamera ? 0.33 : 0.305;
      leftAnchor.position.set(-restX + swayX, restY + swayY, -0.64);
      leftAnchor.rotation.set(0.08, 0.16, -0.03);
      leftAnchor.scale.setScalar(restScale);

      rightAnchor.position.set(
        restX - swayX * 0.7,
        restY + swayY * 0.7 + reachArc * 0.11,
        -0.64 - reachArc * 0.24
      );
      rightAnchor.rotation.set(0.08 - reachArc * 0.22, -0.16, 0.03);
      rightAnchor.scale.setScalar(restScale);
    }
  };

  return {
    group,
    setAvatar: applyAvatar,
    setMode(mode) {
      currentMode = mode;
      group.visible = mode !== "hidden";
      syncHandVisibilities();
    },
    setPeeking(peeking) {
      isPeeking = peeking;
    },
    setWideCamera(wide) {
      isWideCamera = wide;
    },
    setFanCardCount(count) {
      fanCardCount = Number.isFinite(count) ? Math.max(0, Math.min(30, count)) : 0;
    },
    setHeldCards,
    triggerActionReach() {
      reachProgress = 1;
    },
    triggerChipTrick() {
      chipTrickProgress = 1;
    },
    update(dt, elapsed, reducedMotion) {
      if (reachProgress > 0) {
        reachProgress = Math.max(0, reachProgress - dt * 2.4);
      }
      applyBasePose(currentMode, elapsed, reducedMotion);

      // Smooth 1.1s knuckle-roll chip trick fidget on right hand
      if (chipTrickProgress > 0 && !reducedMotion && currentMode !== "hidden") {
        chipTrickProgress = Math.max(0, chipTrickProgress - dt / 1.1);
        const p = 1 - chipTrickProgress;
        const arc = Math.sin(p * Math.PI);
        chipTrickGroup.visible = true;
        rightAnchor.position.y += arc * 0.055;
        rightAnchor.rotation.z += Math.sin(p * Math.PI * 2) * 0.12;
        trickChips.forEach((chip, i) => {
          const phase = p * Math.PI * 2 + i * (Math.PI * 0.66);
          chip.position.set(
            Math.sin(phase) * 0.028,
            0.014 + Math.abs(Math.cos(phase)) * 0.026,
            Math.cos(phase) * 0.016
          );
          chip.rotation.z = phase * 0.9;
          chip.rotation.x = Math.sin(phase) * 0.6;
        });
      } else {
        if (reducedMotion) chipTrickProgress = 0;
        chipTrickGroup.visible = false;
      }
    },
    dispose() {
      clearHeldCards();
      for (const g of ownedGeos) g.dispose();
      for (const vm of ownedVcMats) vm.dispose();
      for (const tm of trickMats) tm.dispose();
      skinMat.dispose();
      clawMat.dispose();
      sleeveMat.dispose();
      cuffMat.dispose();
      brassMat.dispose();
      cardEdgeMat.dispose();
    }
  };
}
