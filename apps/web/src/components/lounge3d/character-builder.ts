import type { AvatarConfig } from "@talo/protocol";
import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TorusGeometry,
  TubeGeometry,
  Vector3
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cloneSharedGlb, type LoungeGlbAssets } from "./glb-assets.js";
import type { ProceduralTextureSet } from "./procedural-textures.js";

/**
 * Swap-ready 3D seat actor interface.
 * Loads sculpted Blender 5.3 `.glb` models (`character-bust.glb`, `head-*.glb`, `hair-styles.glb`)
 * when available, with a seamless procedural fallback for jsdom/pre-load frames.
 */
export interface SeatActorRig {
  root: Group;
  torsoGroup: Group;
  headGroup: Group;
  eyelidsGroup: Group;
  shockGroup: Group;
  shockEyesGroup: Group;
  shockBadgeSprite: Sprite | null;
  leftArmGroup: Group;
  rightArmGroup: Group;
  cardFanGroup: Group;
  nameplateAnchor: Object3D;
  seed: number;
  lastActionNonce: number;
  lastBombedNonce: number;
  flickProgress: number;
  passProgress: number;
  shockProgress: number;
  setHandCount: (count: number) => void;
  setRestingPose: (resting: boolean) => void;
  setCardBackUrl: (url: string) => void;
  dispose: () => void;
}

export interface SeatActorAnimationParams {
  isCurrentTurn: boolean;
  isFoldedOrPassed: boolean;
  isPeeking?: boolean | undefined;
  lookYawTarget: number;
  lookPitchTarget: number;
  reducedMotion: boolean;
}

const SKIN_HEX: Readonly<Record<string, { base: number; dark: number; lip: number }>> = {
  "base-warm-ivory": { base: 0xd9ad86, dark: 0xac7d5a, lip: 0xad665a },
  "base-cool-porcelain": { base: 0xe2c4b4, dark: 0xb28e80, lip: 0xb26660 },
  "base-golden-olive": { base: 0xbe8b60, dark: 0x895b38, lip: 0x945446 },
  "base-amber-bronze": { base: 0x96613d, dark: 0x673d22, lip: 0x763e30 },
  "base-rich-espresso": { base: 0x633e2a, dark: 0x3f2517, lip: 0x512c22 }
};

const OUTFIT_COLORS: Readonly<
  Record<
    string,
    {
      jacket: number;
      lapel: number;
      shirt: number;
      tie: number | null;
      bowTie: number | null;
      trim: number | null;
      roughness: number;
      sheen: number;
      isTurtleneck?: boolean;
      isVest?: boolean;
    }
  >
> = {
  "outfit-charcoal-blazer": {
    jacket: 0x262c3a,
    lapel: 0x171b24,
    shirt: 0xf0eadf,
    tie: 0x303647,
    bowTie: null,
    trim: 0xd4aa5f,
    roughness: 0.74,
    sheen: 0.16
  },
  "outfit-ivory-vest": {
    jacket: 0xc8bba0,
    lapel: 0xd9ceb6,
    shirt: 0xe4dccb,
    tie: 0x362a24,
    bowTie: null,
    trim: 0xd4aa5f,
    roughness: 0.74,
    sheen: 0.12,
    isVest: true
  },
  "outfit-noir-turtleneck": {
    jacket: 0x202430,
    lapel: 0x282d3b,
    shirt: 0x1a1d26,
    tie: null,
    bowTie: null,
    trim: null,
    roughness: 0.86,
    sheen: 0.06,
    isTurtleneck: true
  },
  "outfit-emerald-jacket": {
    jacket: 0x0b4233,
    lapel: 0x07211a,
    shirt: 0xefe8d8,
    tie: null,
    bowTie: 0x101318,
    trim: 0xd9ad5e,
    roughness: 0.72,
    sheen: 0.18
  },
  "outfit-crimson-tux": {
    jacket: 0x621321,
    lapel: 0x141118,
    shirt: 0xf2ece0,
    tie: null,
    bowTie: 0x131116,
    trim: 0xd9ad5e,
    roughness: 0.7,
    sheen: 0.18
  },
  "outfit-gilded-coat": {
    jacket: 0x221c15,
    lapel: 0xc99646,
    shirt: 0xf4efe4,
    tie: 0x661624,
    bowTie: null,
    trim: 0xe8bd6f,
    roughness: 0.56,
    sheen: 0.18
  }
};

const sharedCardBackLoader = new TextureLoader();
const sharedCardBackCache = new Map<
  string,
  { tex: Texture; refs: number; ready: boolean; waiters: Array<(t: Texture) => void> }
>();

function acquireSharedCardBackTexture(
  url: string,
  onReady: (tex: Texture) => void
): () => void {
  let entry = sharedCardBackCache.get(url);
  if (!entry) {
    const waiters: Array<(t: Texture) => void> = [];
    const createdTex = sharedCardBackLoader.load(
      url,
      (loaded) => {
        loaded.colorSpace = SRGBColorSpace;
        const cur = sharedCardBackCache.get(url);
        if (!cur || cur.tex !== loaded) {
          loaded.dispose();
          return;
        }
        cur.ready = true;
        for (const w of cur.waiters.splice(0)) w(loaded);
      },
      undefined,
      () => {
        const cur = sharedCardBackCache.get(url);
        if (cur && cur.tex === createdTex) {
          cur.waiters.length = 0;
          cur.tex.dispose();
          sharedCardBackCache.delete(url);
        }
      }
    );
    createdTex.colorSpace = SRGBColorSpace;
    entry = { tex: createdTex, refs: 0, ready: false, waiters };
    sharedCardBackCache.set(url, entry);
  }
  entry.refs += 1;
  let released = false;
  if (entry.ready) {
    onReady(entry.tex);
  } else {
    entry.waiters.push(onReady);
  }
  return () => {
    if (released) return;
    released = true;
    const cur = sharedCardBackCache.get(url);
    if (!cur) return;
    cur.refs -= 1;
    const idx = cur.waiters.indexOf(onReady);
    if (idx >= 0) cur.waiters.splice(idx, 1);
    if (cur.refs <= 0) {
      cur.tex.dispose();
      sharedCardBackCache.delete(url);
    }
  };
}

const HAIR_HEX: Readonly<Record<string, number>> = {
  "hair-slicked-back": 0x231d19,
  "hair-cropped-fade": 0x1b1816,
  "hair-wavy-bob": 0x563225,
  "hair-swept-quiff": 0x3c291f,
  "hair-shoulder-waves": 0x1f1926,
  "hair-silver-pompadour": 0x7c8492,
  "hair-deco-waves": 0x8a5628
};

const HAIR_OBJECT_NAME: Readonly<Record<string, string>> = {
  "hair-slicked-back": "Hair_SlickedBack",
  "hair-cropped-fade": "Hair_CroppedFade",
  "hair-wavy-bob": "Hair_WavyBob",
  "hair-swept-quiff": "Hair_SweptQuiff",
  "hair-shoulder-waves": "Hair_ShoulderWaves",
  "hair-silver-pompadour": "Hair_SilverPompadour",
  "hair-deco-waves": "Hair_DecoWaves"
};

function makeMat(
  color: number,
  roughness = 0.74,
  metalness = 0.03,
  bumpMap?: Texture | null,
  bumpScale = 0.008
): MeshStandardMaterial {
  return new MeshStandardMaterial({
    color,
    roughness,
    metalness,
    envMapIntensity: 0.2,
    bumpMap: bumpMap ?? null,
    bumpScale
  });
}

function makeFabricMat(
  color: number,
  roughness: number,
  sheen: number,
  bumpMap?: Texture | null
): MeshPhysicalMaterial {
  return new MeshPhysicalMaterial({
    color,
    roughness: Math.max(0.66, roughness),
    metalness: 0.03,
    sheen: Math.min(0.16, sheen),
    sheenRoughness: 0.82,
    sheenColor: color,
    envMapIntensity: 0.13,
    bumpMap: bumpMap ?? null,
    bumpScale: 0.012
  });
}

function addExpressiveEyes(
  parent: Group,
  eyelidsGroup: Group,
  irisColor: number,
  scleraColor: number,
  lidColor: number,
  y: number,
  z: number,
  localCreatedGeos: Array<{ dispose: () => void }>,
  localCreatedMats: Array<{ dispose: () => void }>,
  spread = 0.082,
  slitPupil = false,
  browColor?: number,
  scleraScaleY?: number
): void {
  const scleraMat = makeMat(scleraColor, 0.16, 0.03);
  const irisMat = new MeshPhysicalMaterial({
    color: irisColor,
    roughness: 0.10,
    metalness: 0.12,
    clearcoat: 0.92,
    clearcoatRoughness: 0.08
  });
  const pupilMat = makeMat(0x0d0e12, 0.08, 0.1);
  const glintMat = new MeshBasicMaterial({ color: 0xfffaf0 });
  const lidMat = makeMat(lidColor, 0.8, 0.02);
  const browMat = browColor !== undefined ? makeMat(browColor, 0.78, 0.02) : null;

  localCreatedMats.push(scleraMat, irisMat, pupilMat, glintMat, lidMat);
  if (browMat) localCreatedMats.push(browMat);

  const scleraGeo = new SphereGeometry(0.036, 14, 10);
  const irisGeo = new SphereGeometry(0.021, 12, 8);
  const pupilGeo = new SphereGeometry(0.011, 8, 8);
  const glintGeo = new SphereGeometry(0.0052, 6, 6);
  const lidGeo = new RoundedBoxGeometry(0.084, 0.066, 0.024, 2, 0.01);
  const rimGeo = new TorusGeometry(0.038, 0.0055, 6, 18, Math.PI * 1.05);
  localCreatedGeos.push(scleraGeo, irisGeo, pupilGeo, glintGeo, lidGeo, rimGeo);

  let browGeo: RoundedBoxGeometry | null = null;
  if (browMat) {
    browGeo = new RoundedBoxGeometry(0.084, 0.013, 0.018, 2, 0.006);
    localCreatedGeos.push(browGeo);
  }

  const resolvedScleraY = scleraScaleY ?? (slitPupil ? 0.78 : 0.66);
  for (const side of [-1, 1]) {
    const sclera = new Mesh(scleraGeo, scleraMat);
    sclera.scale.set(1.14, resolvedScleraY, 0.56);
    sclera.position.set(side * spread, y, z);
    parent.add(sclera);

    const iris = new Mesh(irisGeo, irisMat);
    iris.scale.set(1, slitPupil ? 1.12 : 1, 0.45);
    iris.position.set(side * spread, y, z + 0.021);
    parent.add(iris);

    const pupil = new Mesh(pupilGeo, pupilMat);
    pupil.scale.set(slitPupil ? 0.44 : 1, slitPupil ? 1.38 : 1, 0.44);
    pupil.position.set(side * spread, y, z + 0.027);
    parent.add(pupil);

    const glint = new Mesh(glintGeo, glintMat);
    glint.position.set(side * spread + 0.007, y + 0.008, z + 0.033);
    parent.add(glint);

    // Subtle upper eyelid rim for grounded almond eye contour (zero Playmobil stare!)
    const upperRim = new Mesh(rimGeo, lidMat);
    upperRim.scale.set(1.06, slitPupil ? 0.76 : 0.62, 0.85);
    upperRim.position.set(side * spread, y + (slitPupil ? 0.006 : 0.008), z + 0.016);
    upperRim.rotation.z = side * -0.05;
    parent.add(upperRim);

    const lid = new Mesh(lidGeo, lidMat);
    lid.position.set(side * spread, y, z + 0.018);
    eyelidsGroup.add(lid);

    if (browMat && browGeo) {
      const brow = new Mesh(browGeo, browMat);
      brow.position.set(side * spread, y + 0.049, z + 0.012);
      brow.rotation.z = side * -0.035;
      parent.add(brow);
    }
  }
}

export function buildProceduralSeatActor(
  avatar: AvatarConfig,
  options: {
    cardBackUrl: string;
    isDealer?: boolean;
    handCount: number;
    seed: number;
    hideLowerBody?: boolean | undefined;
    onTextureLoaded?: (() => void) | undefined;
    textures?: ProceduralTextureSet | undefined;
    glbAssets?: LoungeGlbAssets | null | undefined;
  }
): SeatActorRig {
  const root = new Group();
  const torsoGroup = new Group();
  const headGroup = new Group();
  const eyelidsGroup = new Group();
  const shockGroup = new Group();
  const shockEyesGroup = new Group();
  let shockBadgeSprite: Sprite | null = null;
  const leftArmGroup = new Group();
  const rightArmGroup = new Group();
  const cardFanGroup = new Group();
  const nameplateAnchor = new Object3D();

  const localCreatedGeos: Array<{ dispose: () => void }> = [];
  const localCreatedMats: Array<{ dispose: () => void }> = [];
  const localCreatedInstanced: InstancedMesh[] = [];
  const tex = options.textures;
  const glb = options.glbAssets ?? null;

  let disposed = false;
  let releaseCardBack: (() => void) | null = null;
  let currentCardBackUrl = options.cardBackUrl;

  const isFox = !options.isDealer && avatar.base === "base-noir-fox";
  const isHound = !options.isDealer && avatar.base === "base-noir-hound";
  const isPanther = !options.isDealer && avatar.base === "base-noir-panther";
  const isAnimal = isFox || isHound || isPanther;

  const customActorProto = !options.isDealer
    ? glb?.customActors?.[avatar.base]
    : undefined;
  if (customActorProto) {
    const customClone = cloneSharedGlb(customActorProto);
    customClone.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
    torsoGroup.add(customClone);
    root.add(torsoGroup);
    nameplateAnchor.position.set(0, 1.48, 0.05);
    root.add(nameplateAnchor);
    return {
      root,
      torsoGroup,
      headGroup,
      eyelidsGroup,
      shockGroup,
      shockEyesGroup,
      shockBadgeSprite,
      leftArmGroup,
      rightArmGroup,
      cardFanGroup,
      nameplateAnchor,
      seed: options.seed,
      lastActionNonce: 0,
      lastBombedNonce: 0,
      flickProgress: 0,
      passProgress: 0,
      shockProgress: 0,
      setHandCount() {},
      setRestingPose() {},
      setCardBackUrl() {},
      dispose() {
        disposed = true;
      }
    };
  }

  const skinColors = SKIN_HEX[avatar.base] ?? SKIN_HEX["base-warm-ivory"]!;
  const limbColor = isFox
    ? 0x3b2217
    : isHound
      ? 0x262024
      : isPanther
        ? 0x1a1d26
        : skinColors.base;

  const outfitCfg = options.isDealer
    ? {
        jacket: 0x181b24,
        lapel: 0x0f1117,
        shirt: 0xf2ece0,
        tie: null,
        bowTie: 0x13151b,
        trim: 0xd9ad5e,
        roughness: 0.68,
        sheen: 0.16
      }
    : OUTFIT_COLORS[avatar.outfit] ?? OUTFIT_COLORS["outfit-charcoal-blazer"]!;

  const trousersColor = options.isDealer
    ? 0x14161c
    : avatar.outfit === "outfit-emerald-jacket"
      ? 0x08281f
      : avatar.outfit === "outfit-crimson-tux" || avatar.outfit === "outfit-gilded-coat"
        ? 0x141218
        : 0x1c2029;

  const goldMat = makeMat(0xe5b869, 0.22, 0.92);
  const jacketMat = makeFabricMat(
    outfitCfg.jacket,
    outfitCfg.roughness,
    outfitCfg.sheen,
    tex?.fabricBump
  );
  const lapelMat = makeFabricMat(
    outfitCfg.lapel,
    Math.max(0.45, outfitCfg.roughness * 0.78),
    Math.min(0.2, outfitCfg.sheen + 0.04),
    tex?.fabricBump
  );
  const shirtMat = makeMat(
    outfitCfg.shirt === 0xf0eadf ? 0xe0d8c8 : outfitCfg.shirt,
    0.84,
    0.01,
    tex?.fabricBump,
    0.004
  );
  const tieMat = makeFabricMat(
    outfitCfg.bowTie ?? outfitCfg.tie ?? 0x181a22,
    0.55,
    0.16,
    tex?.fabricBump
  );
  const trousersMat = makeFabricMat(trousersColor, 0.78, 0.08, tex?.fabricBump);
  const shoeMat = new MeshPhysicalMaterial({
    color: 0x16110f,
    roughness: 0.30,
    metalness: 0.08,
    clearcoat: 0.42
  });
  const limbMat = makeMat(
    limbColor,
    isAnimal ? 0.78 : 0.72,
    0.02,
    isAnimal ? tex?.furBump : null,
    isAnimal ? 0.01 : 0.003
  );
  localCreatedMats.push(
    goldMat,
    jacketMat,
    lapelMat,
    shirtMat,
    tieMat,
    trousersMat,
    shoeMat,
    limbMat
  );

  const usedGlbHead = Boolean(
    glb &&
      (isFox
        ? glb.headFox
        : isHound
          ? glb.headDoberman
          : isPanther
            ? glb.headPanther
            : glb.headHuman)
  );

  // ---- TORSO & ARMS (Blender GLB when available, clipping-free fallback otherwise) ----
  const vcMatCache = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  const withVertexColor = (
    baseMat: MeshStandardMaterial,
    hasColor: boolean
  ): MeshStandardMaterial => {
    if (!hasColor) return baseMat;
    const cached = vcMatCache.get(baseMat);
    if (cached) return cached;
    const cloned = baseMat.clone();
    cloned.vertexColors = true;
    vcMatCache.set(baseMat, cloned);
    localCreatedMats.push(cloned);
    return cloned;
  };

  if (glb?.characterBust) {
    const bust = cloneSharedGlb(glb.characterBust);
    bust.traverse((obj) => {
      if (obj.name === "LowerBody") {
        obj.visible = !options.hideLowerBody;
      } else if (obj.name.startsWith("Turtleneck")) {
        obj.visible = Boolean(outfitCfg.isTurtleneck);
      } else if (obj.name === "Shirt_Front" || obj.name.startsWith("Collar_")) {
        obj.visible = !outfitCfg.isTurtleneck;
      } else if (obj.name.startsWith("Lapel_")) {
        obj.visible = !outfitCfg.isTurtleneck;
        if (obj.name.startsWith("Lapel_Trim_")) {
          obj.visible = !outfitCfg.isTurtleneck && outfitCfg.trim !== null;
        }
      } else if (obj.name === "Tie") {
        obj.visible = !outfitCfg.isTurtleneck && outfitCfg.tie !== null;
      } else if (obj.name.startsWith("BowTie")) {
        obj.visible = !outfitCfg.isTurtleneck && outfitCfg.bowTie !== null;
      } else if (obj.name === "PocketSquare") {
        obj.visible = !outfitCfg.isTurtleneck && outfitCfg.trim !== null;
      }

      if (obj instanceof Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const hasCol = Boolean(obj.geometry.attributes.color);
        const swapMat = (m: unknown) => {
          if (m instanceof MeshStandardMaterial) {
            // Crisp contrasting shirt sleeves on outfit-ivory-vest (vest-over-shirt!)
            if (m.name.includes("Mat_Jacket")) {
              if (outfitCfg.isVest && obj.name.startsWith("Sleeve_")) {
                return withVertexColor(shirtMat, hasCol);
              }
              return withVertexColor(jacketMat, hasCol);
            }
            if (m.name.includes("Mat_Lapel")) return withVertexColor(lapelMat, hasCol);
            if (m.name.includes("Mat_Shirt")) return withVertexColor(shirtMat, hasCol);
            if (m.name.includes("Mat_Tie")) return withVertexColor(tieMat, hasCol);
            if (m.name.includes("Mat_Trim")) return goldMat;
            if (m.name.includes("Mat_Trousers")) return withVertexColor(trousersMat, hasCol);
            if (m.name.includes("Mat_Shoe")) return shoeMat;
            if (m.name.includes("Mat_Limb")) return withVertexColor(limbMat, hasCol);
          }
          return m;
        };
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(swapMat) as typeof obj.material;
        } else {
          obj.material = swapMat(obj.material) as typeof obj.material;
        }
      }
    });

    const armL = bust.getObjectByName("Arm_Left");
    const armLRest = bust.getObjectByName("Arm_Left_Rest");
    const armR = bust.getObjectByName("Arm_Right");
    if (armL) {
      leftArmGroup.position.copy(armL.position);
      armL.position.set(0, 0, 0);
      leftArmGroup.add(armL);
      torsoGroup.add(leftArmGroup);
    }
    if (armLRest) {
      armLRest.position.set(0, 0, 0);
      armLRest.visible = false;
      leftArmGroup.add(armLRest);
    }
    if (armR) {
      rightArmGroup.position.copy(armR.position);
      armR.position.set(0, 0, 0);
      rightArmGroup.add(armR);
      torsoGroup.add(rightArmGroup);
    }
    // Held card fan mounts right inside Left hand's 40mm thumb/finger slot (zero clipping!)
    const oppCardAnchor = bust.getObjectByName("Opponent_CardAnchor");
    if (oppCardAnchor) {
      cardFanGroup.position.copy(oppCardAnchor.position);
    } else {
      cardFanGroup.position.set(0.090, -0.096, 0.502);
    }
    cardFanGroup.rotation.y = 0.14;
    leftArmGroup.add(cardFanGroup);
    torsoGroup.add(bust);
  } else {
    // Clipping-free procedural fallback (used in jsdom unit tests)
    const chestGeo = new CylinderGeometry(0.32, 0.27, 0.84, 22);
    chestGeo.scale(1.1, 1, 0.68);
    localCreatedGeos.push(chestGeo);
    const chest = new Mesh(chestGeo, jacketMat);
    chest.position.set(0, 0.06, 0);
    chest.castShadow = true;
    torsoGroup.add(chest);

    if (!outfitCfg.isTurtleneck) {
      // Shirt recessed cleanly BEHIND proud lapels (fixing v2 white 'M' clip!)
      const shirtVGeo = new BoxGeometry(0.12, 0.34, 0.02);
      localCreatedGeos.push(shirtVGeo);
      const shirtV = new Mesh(shirtVGeo, shirtMat);
      shirtV.position.set(0, 0.3, 0.192);
      torsoGroup.add(shirtV);

      const lapelGeo = new RoundedBoxGeometry(0.088, 0.38, 0.036, 2, 0.01);
      localCreatedGeos.push(lapelGeo);
      for (const side of [-1, 1]) {
        const lapel = new Mesh(lapelGeo, lapelMat);
        lapel.position.set(side * 0.095, 0.31, 0.214);
        lapel.rotation.z = side * -0.22;
        torsoGroup.add(lapel);
      }
    }

    const neckGeo = new CylinderGeometry(0.092, 0.115, 0.22, 16);
    localCreatedGeos.push(neckGeo);
    const neck = new Mesh(neckGeo, limbMat);
    neck.position.set(0, 0.56, 0.01);
    torsoGroup.add(neck);

    const armGeo = new CylinderGeometry(0.072, 0.058, 0.42, 12);
    localCreatedGeos.push(armGeo);
    leftArmGroup.position.set(-0.34, 0.38, 0.02);
    const lArm = new Mesh(armGeo, jacketMat);
    lArm.position.set(0.04, -0.22, 0.2);
    lArm.rotation.x = Math.PI * 0.35;
    leftArmGroup.add(lArm);
    cardFanGroup.position.set(0.14, -0.14, 0.42);
    leftArmGroup.add(cardFanGroup);
    torsoGroup.add(leftArmGroup);

    rightArmGroup.position.set(0.34, 0.38, 0.02);
    const rArm = new Mesh(armGeo, jacketMat);
    rArm.position.set(-0.04, -0.22, 0.2);
    rArm.rotation.x = Math.PI * 0.38;
    rightArmGroup.add(rArm);
    torsoGroup.add(rightArmGroup);
  }

  // ---- JEWELRY (flush draped Cuban-link chain, lapel pins, ruby cravat, brooch) ----
  if (!options.isDealer) {
    if (avatar.jewelry === "jewelry-gold-lapel") {
      const g = new ConeGeometry(0.03, 0.062, 6);
      localCreatedGeos.push(g);
      const pin = new Mesh(g, goldMat);
      pin.position.set(-0.14, 0.37, 0.245);
      torsoGroup.add(pin);
    } else if (avatar.jewelry === "jewelry-signet-chain") {
      // Flush draped gold Cuban-link chain with subtle beveled link beads
      const chainPts: Vector3[] = [];
      const steps = 16;
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ang = Math.PI * (0.1 + t * 0.8);
        chainPts.push(
          new Vector3(
            Math.cos(ang) * 0.145,
            0.505 - Math.sin(ang) * 0.135,
            0.095 + Math.sin(ang) * 0.138
          )
        );
      }
      const curve = new CatmullRomCurve3(chainPts);
      const tubeGeo = new TubeGeometry(curve, 24, 0.0085, 8, false);
      const linkGeo = new TorusGeometry(0.013, 0.0045, 6, 10);
      localCreatedGeos.push(tubeGeo, linkGeo);
      const chain = new Mesh(tubeGeo, goldMat);
      torsoGroup.add(chain);
      const linkInst = new InstancedMesh(linkGeo, goldMat, 13);
      const tmp = new Object3D();
      for (let i = 1; i < 14; i++) {
        const p = curve.getPointAt(i / 14);
        tmp.position.copy(p);
        tmp.rotation.set(i % 2 === 0 ? 0.35 : -0.35, i * 0.25, Math.PI * 0.15);
        tmp.updateMatrix();
        linkInst.setMatrixAt(i - 1, tmp.matrix);
      }
      linkInst.instanceMatrix.needsUpdate = true;
      localCreatedInstanced.push(linkInst);
      torsoGroup.add(linkInst);
    } else if (avatar.jewelry === "jewelry-ruby-cravat") {
      const rubyMat = new MeshPhysicalMaterial({
        color: 0xd63644,
        roughness: 0.1,
        metalness: 0.15,
        clearcoat: 1.0
      });
      localCreatedMats.push(rubyMat);
      const bg = new RoundedBoxGeometry(0.088, 0.012, 0.016, 2, 0.004);
      const gg = new SphereGeometry(0.022, 12, 10);
      localCreatedGeos.push(bg, gg);
      const bar = new Mesh(bg, goldMat);
      bar.position.set(0, 0.36, 0.246);
      torsoGroup.add(bar);
      const gem = new Mesh(gg, rubyMat);
      gem.scale.set(0.92, 1.22, 0.52);
      gem.position.set(0, 0.36, 0.252);
      torsoGroup.add(gem);
    } else if (avatar.jewelry === "jewelry-deco-brooch") {
      const diaMat = new MeshPhysicalMaterial({
        color: 0xe8f3ff,
        roughness: 0.06,
        metalness: 0.5,
        clearcoat: 1.0
      });
      localCreatedMats.push(diaMat);
      const bg = new SphereGeometry(0.032, 10, 10);
      localCreatedGeos.push(bg);
      const brooch = new Mesh(bg, diaMat);
      brooch.scale.set(1, 1.25, 0.44);
      brooch.position.set(-0.155, 0.37, 0.245);
      torsoGroup.add(brooch);
    }
  }

  // ---- HEAD (Blender sculpted GLB heads + hair when available) ----
  headGroup.position.set(0, 0.82, 0.035);
  eyelidsGroup.visible = false;
  eyelidsGroup.scale.y = 0.001;
  headGroup.add(eyelidsGroup);

  const glbHeadProto = glb
    ? isFox
      ? glb.headFox
      : isHound
        ? glb.headDoberman
        : isPanther
          ? glb.headPanther
          : glb.headHuman
    : null;

  if (glb && glbHeadProto && usedGlbHead) {
    const headMesh = cloneSharedGlb(glbHeadProto);

    const foxMat = makeMat(0xd1611c, 0.78, 0.02, tex?.furBump, 0.014);
    const creamMat = makeMat(0xf2e4ce, 0.84, 0.01, tex?.furBump, 0.012);
    const darkFurMat = makeMat(0x1f1714, 0.82, 0.02);
    const houndMat = makeMat(0x252127, 0.66, 0.05, tex?.furBump, 0.01);
    const tanMat = makeMat(0x9e5e32, 0.72, 0.03, tex?.furBump, 0.01);
    const pantherMat = makeMat(0x242a38, 0.68, 0.08, tex?.furBump, 0.012);
    const pantherPadMat = makeMat(0x363d50, 0.64, 0.05, tex?.furBump, 0.008);
    // Rich PBR vertex-color fur material reading Blender's baked feathered fur & raycast AO!
    const animalFurVcMat = new MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: isHound ? 0.66 : 0.78,
      metalness: 0.02,
      sheen: 0.28,
      sheenRoughness: 0.72,
      envMapIntensity: 0.24,
      bumpMap: tex?.furBump ?? null,
      bumpScale: 0.014
    });
    const whiskerMat = new MeshStandardMaterial({
      color: isFox ? 0xe6ddd0 : 0x9aa2b4,
      roughness: 0.42,
      metalness: 0.12
    });
    const skinMat = makeMat(skinColors.base, 0.84, 0.01);
    const lipMat = makeMat(skinColors.lip, 0.72, 0.02);
    const noseMat = new MeshPhysicalMaterial({
      color: 0x151212,
      roughness: 0.14,
      metalness: 0.12,
      clearcoat: 0.85
    });
    localCreatedMats.push(
      foxMat,
      creamMat,
      darkFurMat,
      houndMat,
      tanMat,
      pantherMat,
      pantherPadMat,
      animalFurVcMat,
      whiskerMat,
      skinMat,
      lipMat,
      noseMat
    );

    headMesh.traverse((obj) => {
      if (obj instanceof Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        const hasCol = Boolean(obj.geometry.attributes.color);
        const swap = (m: unknown) => {
          if (m instanceof MeshStandardMaterial) {
            if (m.name.includes("Mat_Skin")) return withVertexColor(skinMat, hasCol);
            if (m.name.includes("Mat_Lip")) return lipMat;
            if (m.name.includes("Mat_Nose")) return noseMat;
            if (m.name.includes("Mat_Whisker")) return whiskerMat;
            if (m.name.includes("Mat_FurDark")) return darkFurMat;
            if (m.name.includes("Mat_FurPrimary")) {
              if (hasCol) return animalFurVcMat;
              return isFox ? foxMat : isHound ? houndMat : pantherMat;
            }
            if (m.name.includes("Mat_FurSecondary")) {
              return isFox ? creamMat : isHound ? tanMat : pantherPadMat;
            }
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
    headGroup.add(headMesh);

    if (isFox) {
      addExpressiveEyes(
        headGroup,
        eyelidsGroup,
        0xf2b84b,
        0xfaf4e6,
        0xb64b17,
        0.052,
        0.214,
        localCreatedGeos,
        localCreatedMats,
        0.086,
        true,
        0x7c310d
      );
    } else if (isHound) {
      addExpressiveEyes(
        headGroup,
        eyelidsGroup,
        0xe3a13b,
        0xe2d8c8,
        0x221d23,
        0.054,
        0.206,
        localCreatedGeos,
        localCreatedMats,
        0.078,
        false,
        undefined,
        0.54
      );
    } else if (isPanther) {
      addExpressiveEyes(
        headGroup,
        eyelidsGroup,
        0x9be870,
        0xeae3cf,
        0x1a1d26,
        0.050,
        0.228,
        localCreatedGeos,
        localCreatedMats,
        0.088,
        true
      );
    } else {
      // Human eyes + pearl studs + Blender sculpted hairstyle (never marshmallow sphere!)
      const hairId = options.isDealer ? "hair-silver-pompadour" : avatar.hair;
      const hairColor = HAIR_HEX[hairId] ?? 0x231d19;
      const hairMat = makeMat(
        hairColor,
        hairId === "hair-silver-pompadour" ? 0.48 : 0.62,
        hairId === "hair-silver-pompadour" ? 0.14 : 0.08,
        tex?.furBump,
        0.008
      );
      localCreatedMats.push(hairMat);

      if (glb.hairStyles) {
        const targetHairName =
          HAIR_OBJECT_NAME[hairId] ?? "Hair_SlickedBack";
        const hairAll = cloneSharedGlb(glb.hairStyles);
        hairAll.traverse((obj) => {
          const isMatch =
            obj.name === targetHairName || obj.name.startsWith(`${targetHairName}_`);
          if (obj.parent === hairAll && !isMatch) {
            obj.visible = false;
          }
          if (obj instanceof Mesh && isMatch) {
            obj.castShadow = true;
            obj.material = withVertexColor(
              hairMat,
              Boolean(obj.geometry.attributes.color)
            );
          }
        });
        headGroup.add(hairAll);
      }

      if (!options.isDealer && avatar.jewelry === "jewelry-pearl-studs") {
        const pearlMat = new MeshPhysicalMaterial({
          color: 0xfaf6ec,
          roughness: 0.14,
          metalness: 0.12,
          clearcoat: 0.9
        });
        const pg = new SphereGeometry(0.02, 10, 8);
        localCreatedMats.push(pearlMat);
        localCreatedGeos.push(pg);
        for (const side of [-1, 1]) {
          const pearl = new Mesh(pg, pearlMat);
          pearl.position.set(side * 0.190, -0.016, -0.024);
          headGroup.add(pearl);
        }
      }

      addExpressiveEyes(
        headGroup,
        eyelidsGroup,
        0x2c3442,
        0xdcd4c8,
        skinColors.dark,
        0.048,
        0.192,
        localCreatedGeos,
        localCreatedMats,
        0.076,
        false,
        hairColor,
        0.50
      );
    }
  } else {
    // Lightweight fallback head (used in jsdom unit tests)
    const fallbackGeo = new SphereGeometry(0.22, 18, 14);
    localCreatedGeos.push(fallbackGeo);
    const hMesh = new Mesh(fallbackGeo, limbMat);
    hMesh.castShadow = true;
    headGroup.add(hMesh);
    addExpressiveEyes(
      headGroup,
      eyelidsGroup,
      isAnimal ? 0xf2b84b : 0x2c3442,
      0xf4eee4,
      limbColor,
      0.048,
      0.205,
      localCreatedGeos,
      localCreatedMats,
      0.082,
      isFox || isPanther
    );
  }

  // ---- EYEWEAR (seated close to nasal bridges + nose pads + slender temple arms!) ----
  const eyewearId = options.isDealer ? "eyewear-gold-rounds" : avatar.eyewear;
  const eyeglassZ = isFox ? 0.232 : isHound ? 0.228 : isPanther ? 0.268 : 0.204;
  const eyeglassY = isHound ? 0.052 : 0.048;
  const eyeSpread = isPanther ? 0.09 : isFox ? 0.088 : 0.08;

  const templeGoldMat = new MeshStandardMaterial({
    color: 0xc9a05c,
    roughness: 0.44,
    metalness: 0.72
  });
  localCreatedMats.push(templeGoldMat);

  const addTempleArms = (armLen: number, armMat: MeshStandardMaterial, yOff = 0.01) => {
    const ag = new CylinderGeometry(0.004, 0.0035, armLen, 6);
    const padGeo = new BoxGeometry(0.010, 0.012, 0.018);
    localCreatedGeos.push(ag, padGeo);
    for (const side of [-1, 1]) {
      const arm = new Mesh(ag, armMat);
      arm.rotation.x = Math.PI / 2;
      arm.rotation.z = side * -0.14;
      arm.position.set(
        side * (eyeSpread + 0.056),
        eyeglassY + yOff,
        eyeglassZ - armLen * 0.5 - 0.006
      );
      headGroup.add(arm);

      const pad = new Mesh(padGeo, templeGoldMat);
      pad.position.set(side * 0.032, eyeglassY - 0.006, eyeglassZ - 0.012);
      headGroup.add(pad);
    }
  };

  if (eyewearId === "eyewear-gold-rounds") {
    const fg = new TorusGeometry(0.052, 0.008, 10, 24);
    const bg = new BoxGeometry(0.056, 0.008, 0.008);
    localCreatedGeos.push(fg, bg);
    for (const side of [-1, 1]) {
      const frame = new Mesh(fg, goldMat);
      frame.position.set(side * eyeSpread, eyeglassY, eyeglassZ);
      headGroup.add(frame);
    }
    const bridge = new Mesh(bg, goldMat);
    bridge.position.set(0, eyeglassY + 0.006, eyeglassZ);
    headGroup.add(bridge);
    addTempleArms(isAnimal ? 0.22 : 0.20, templeGoldMat, 0.006);
  } else if (eyewearId === "eyewear-tortoise-browline") {
    const tortMat = makeMat(0x562f1a, 0.3, 0.16);
    const bg = new RoundedBoxGeometry(0.114, 0.022, 0.018, 2, 0.006);
    const rg = new TorusGeometry(0.052, 0.007, 10, 22);
    const brg = new BoxGeometry(0.058, 0.009, 0.009);
    localCreatedMats.push(tortMat);
    localCreatedGeos.push(bg, rg, brg);
    for (const side of [-1, 1]) {
      const brow = new Mesh(bg, tortMat);
      brow.position.set(side * eyeSpread, eyeglassY + 0.042, eyeglassZ);
      headGroup.add(brow);
      const rim = new Mesh(rg, goldMat);
      rim.position.set(side * eyeSpread, eyeglassY, eyeglassZ);
      headGroup.add(rim);
    }
    const bridge = new Mesh(brg, goldMat);
    bridge.position.set(0, eyeglassY + 0.024, eyeglassZ);
    headGroup.add(bridge);
    addTempleArms(isAnimal ? 0.22 : 0.20, tortMat, 0.036);
  } else if (eyewearId === "eyewear-amber-aviators") {
    const lensMat = new MeshPhysicalMaterial({
      color: 0xe3a23a,
      roughness: 0.06,
      metalness: 0.22,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      clearcoat: 1.0
    });
    const lg = new SphereGeometry(0.056, 16, 12);
    const rg = new TorusGeometry(0.056, 0.008, 10, 24);
    const barG = new BoxGeometry(0.16, 0.0085, 0.0085);
    localCreatedMats.push(lensMat);
    localCreatedGeos.push(lg, rg, barG);
    for (const side of [-1, 1]) {
      const lens = new Mesh(lg, lensMat);
      lens.scale.set(1.06, 0.9, 0.14);
      lens.position.set(side * eyeSpread, eyeglassY - 0.004, eyeglassZ);
      headGroup.add(lens);
      const frame = new Mesh(rg, goldMat);
      frame.position.set(side * eyeSpread, eyeglassY - 0.004, eyeglassZ);
      headGroup.add(frame);
    }
    const topBar = new Mesh(barG, goldMat);
    topBar.position.set(0, eyeglassY + 0.04, eyeglassZ);
    headGroup.add(topBar);
    addTempleArms(isAnimal ? 0.24 : 0.21, templeGoldMat, 0.022);
  } else if (eyewearId === "eyewear-brass-monocle") {
    const rg = new TorusGeometry(0.056, 0.0095, 10, 24);
    const chainCurve = new CatmullRomCurve3([
      new Vector3(eyeSpread + 0.054, eyeglassY, eyeglassZ),
      new Vector3(eyeSpread + 0.082, eyeglassY - 0.08, eyeglassZ - 0.015),
      new Vector3(eyeSpread + 0.072, eyeglassY - 0.19, eyeglassZ - 0.025),
      new Vector3(eyeSpread + 0.032, eyeglassY - 0.28, eyeglassZ - 0.008)
    ]);
    const cg = new TubeGeometry(chainCurve, 18, 0.004, 6, false);
    localCreatedGeos.push(rg, cg);
    const rim = new Mesh(rg, goldMat);
    rim.position.set(eyeSpread, eyeglassY, eyeglassZ + 0.004);
    headGroup.add(rim);
    headGroup.add(new Mesh(cg, goldMat));
  } else if (eyewearId === "eyewear-masquerade-mask") {
    // Curved Art-Deco Venetian velvet & gold filigree mask (zero boxy visor bar!)
    const maskMat = makeFabricMat(0x521526, 0.48, 0.22);
    const ringGeo = new TorusGeometry(0.052, 0.014, 10, 24);
    const bridgeGeo = new RoundedBoxGeometry(0.068, 0.032, 0.018, 2, 0.008);
    const wingGeo = new ConeGeometry(0.034, 0.095, 6);
    const crestGeo = new ConeGeometry(0.016, 0.052, 4);
    localCreatedMats.push(maskMat);
    localCreatedGeos.push(ringGeo, bridgeGeo, wingGeo, crestGeo);

    for (const side of [-1, 1]) {
      const eyeLoop = new Mesh(ringGeo, maskMat);
      eyeLoop.scale.set(1.18, 0.78, 0.52);
      eyeLoop.position.set(side * eyeSpread, eyeglassY, eyeglassZ - 0.014);
      eyeLoop.rotation.y = side * -0.18;
      headGroup.add(eyeLoop);

      const trimLoop = new Mesh(ringGeo, goldMat);
      trimLoop.scale.set(1.22, 0.82, 0.22);
      trimLoop.position.set(side * eyeSpread, eyeglassY, eyeglassZ - 0.006);
      trimLoop.rotation.y = side * -0.18;
      headGroup.add(trimLoop);

      const wing = new Mesh(wingGeo, maskMat);
      wing.scale.set(0.95, 1.0, 0.36);
      wing.position.set(side * (eyeSpread + 0.072), eyeglassY + 0.022, eyeglassZ - 0.026);
      wing.rotation.z = side * -0.95;
      wing.rotation.y = side * -0.35;
      headGroup.add(wing);
    }
    const bridge = new Mesh(bridgeGeo, maskMat);
    bridge.position.set(0, eyeglassY + 0.006, eyeglassZ - 0.004);
    headGroup.add(bridge);
    const crest = new Mesh(crestGeo, goldMat);
    crest.position.set(0, eyeglassY + 0.044, eyeglassZ + 0.004);
    headGroup.add(crest);
  }

  torsoGroup.add(headGroup);

  // ---- CARTOON "EYES POP OUT" BOMB SHOCK RIG (hidden until bombed!) ----
  if (!options.isDealer) {
    shockGroup.visible = false;
    const popScleraMat = new MeshBasicMaterial({ color: 0xffffff });
    const popPupilMat = new MeshBasicMaterial({ color: 0x0e1015 });
    const popStalkMat = new MeshStandardMaterial({
      color: 0xe84855,
      roughness: 0.45,
      metalness: 0.05
    });
    const shockScleraGeo = new SphereGeometry(0.068, 16, 12);
    const shockPupilGeo = new SphereGeometry(0.019, 10, 8);
    const shockStalkGeo = new CylinderGeometry(0.018, 0.024, 0.24, 10);
    const shockMouthGeo = new SphereGeometry(0.058, 14, 10);
    const shockMouthMat = new MeshBasicMaterial({ color: 0x160c10 });
    localCreatedMats.push(popScleraMat, popPupilMat, popStalkMat, shockMouthMat);
    localCreatedGeos.push(shockScleraGeo, shockPupilGeo, shockStalkGeo, shockMouthGeo);

    for (const side of [-1, 1]) {
      const stalk = new Mesh(shockStalkGeo, popStalkMat);
      stalk.rotation.x = Math.PI / 2;
      stalk.position.set(side * eyeSpread, eyeglassY, eyeglassZ + 0.09);
      shockEyesGroup.add(stalk);

      const eyeBall = new Mesh(shockScleraGeo, popScleraMat);
      eyeBall.scale.set(1.0, 1.15, 0.92);
      eyeBall.position.set(side * eyeSpread, eyeglassY + 0.008, eyeglassZ + 0.22);
      shockEyesGroup.add(eyeBall);

      const pupil = new Mesh(shockPupilGeo, popPupilMat);
      pupil.position.set(side * eyeSpread, eyeglassY + 0.01, eyeglassZ + 0.28);
      shockEyesGroup.add(pupil);
    }
    shockGroup.add(shockEyesGroup);

    const shockMouth = new Mesh(shockMouthGeo, shockMouthMat);
    shockMouth.scale.set(0.92, 1.35, 0.48);
    shockMouth.position.set(0, eyeglassY - 0.125, eyeglassZ + 0.02);
    shockGroup.add(shockMouth);

    if (typeof document !== "undefined") {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 160;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, 256, 160);
        // Starburst comic speech bubble
        ctx.save();
        ctx.translate(128, 82);
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const ang = (i / 16) * Math.PI * 2;
          const rad = i % 2 === 0 ? 74 : 52;
          const px = Math.cos(ang) * rad * 1.35;
          const py = Math.sin(ang) * rad * 0.85;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = "#FAF8F4";
        ctx.fill();
        ctx.lineWidth = 8;
        ctx.strokeStyle = "#D64550";
        ctx.stroke();

        ctx.fillStyle = "#D64550";
        ctx.font = "900 76px Space Grotesk, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("!?", 0, 6);
        ctx.restore();

        const tex = new CanvasTexture(canvas);
        tex.colorSpace = SRGBColorSpace;
        const sprMat = new SpriteMaterial({
          map: tex,
          transparent: true,
          depthTest: false
        });
        localCreatedMats.push(sprMat);
        shockBadgeSprite = new Sprite(sprMat);
        shockBadgeSprite.scale.set(0.46, 0.29, 1);
        shockBadgeSprite.position.set(0, 0.44, 0.08);
        shockGroup.add(shockBadgeSprite);
      }
    }
    headGroup.add(shockGroup);
  }

  // ---- HELD 3D CARD FAN WITH IN-PLACE SHARED `setCardBackUrl` (no rig/chair teardown!) ----
  const cardBackMat = new MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.05,
    envMapIntensity: 0.15
  });
  const cardGeo = new BoxGeometry(0.14, 0.21, 0.006);
  localCreatedGeos.push(cardGeo);
  localCreatedMats.push(cardBackMat);

  let cardBackLoaded = false;
  const loadCardBack = (url: string) => {
    cardBackLoaded = true;
    releaseCardBack?.();
    releaseCardBack = acquireSharedCardBackTexture(url, (loaded) => {
      if (disposed) return;
      cardBackMat.map = loaded;
      cardBackMat.needsUpdate = true;
      options.onTextureLoaded?.();
    });
  };

  let forceResting = false;
  const syncLeftArmPose = (visibleCardCount: number) => {
    const holdArm = leftArmGroup.getObjectByName("Arm_Left");
    const restArm = leftArmGroup.getObjectByName("Arm_Left_Rest");
    const showRest = Boolean(options.isDealer || forceResting || visibleCardCount === 0);
    if (holdArm && restArm) {
      holdArm.visible = !showRest;
      restArm.visible = showRest;
    }
    cardFanGroup.visible = !showRest && visibleCardCount > 0;
  };

  let lastVisibleCardCount = 0;
  const setHandCount = (count: number) => {
    cardFanGroup.clear();
    const visible = Math.min(5, Math.max(0, count));
    lastVisibleCardCount = visible;
    if (visible > 0 && !cardBackLoaded && !options.isDealer) {
      loadCardBack(currentCardBackUrl);
    }
    for (let i = 0; i < visible; i++) {
      const card = new Mesh(cardGeo, cardBackMat);
      const t = visible > 1 ? (i / (visible - 1)) * 2 - 1 : 0;
      const zCentered = (i - (visible - 1) / 2) * 0.0045;
      // Bottom edge rests cleanly at Opponent_CardAnchor (above Palm_Left) inside 40mm slot!
      card.position.set(t * 0.048, 0.105 + Math.abs(t) * -0.008, zCentered);
      card.rotation.z = -t * 0.22;
      card.rotation.x = -0.04;
      card.castShadow = true;
      cardFanGroup.add(card);
    }
    syncLeftArmPose(visible);
  };
  setHandCount(options.isDealer ? 0 : options.handCount);

  root.add(torsoGroup);
  nameplateAnchor.position.set(0, isFox || isHound ? 1.58 : 1.42, 0.05);
  root.add(nameplateAnchor);

  return {
    root,
    torsoGroup,
    headGroup,
    eyelidsGroup,
    shockGroup,
    shockEyesGroup,
    shockBadgeSprite,
    leftArmGroup,
    rightArmGroup,
    cardFanGroup,
    nameplateAnchor,
    seed: options.seed,
    lastActionNonce: 0,
    lastBombedNonce: 0,
    flickProgress: 0,
    passProgress: 0,
    shockProgress: 0,
    setHandCount,
    setRestingPose(resting: boolean) {
      forceResting = resting;
      syncLeftArmPose(lastVisibleCardCount);
    },
    setCardBackUrl(url: string) {
      if (url === currentCardBackUrl || disposed) return;
      currentCardBackUrl = url;
      if (cardBackLoaded) {
        loadCardBack(url);
      }
    },
    dispose() {
      disposed = true;
      releaseCardBack?.();
      releaseCardBack = null;
      cardFanGroup.clear();
      for (const g of localCreatedGeos) g.dispose();
      for (const m of localCreatedMats) m.dispose();
      for (const inst of localCreatedInstanced) inst.dispose();
    }
  };
}

export function updateSeatActorAnimation(
  rig: SeatActorRig,
  params: SeatActorAnimationParams,
  dt: number,
  elapsed: number
): void {
  if (params.reducedMotion) {
    rig.torsoGroup.position.y = 0;
    rig.torsoGroup.rotation.x = params.isCurrentTurn ? 0.05 : 0;
    rig.headGroup.rotation.y = 0;
    rig.headGroup.rotation.x = 0;
    rig.eyelidsGroup.visible = false;
    rig.eyelidsGroup.scale.y = 0.001;
    return;
  }

  const breath = Math.sin(elapsed * 1.6 + rig.seed);
  rig.torsoGroup.position.y = breath * 0.014;

  const isPeeking = Boolean(params.isPeeking);
  const targetLeanX = isPeeking
    ? 0.10
    : params.isFoldedOrPassed
      ? -0.07
      : params.isCurrentTurn
        ? 0.08
        : 0.01;
  rig.torsoGroup.rotation.x +=
    (targetLeanX - rig.torsoGroup.rotation.x) * Math.min(1, dt * 4.5);

  const blinkPeriod = 4.2 + (rig.seed % 1.8);
  const blinkPhase = (elapsed + rig.seed * 1.7) % blinkPeriod;
  const isBlinking = blinkPhase < 0.11;
  rig.eyelidsGroup.visible = isBlinking;
  rig.eyelidsGroup.scale.y = isBlinking ? 1 : 0.001;

  const idleSway = Math.sin(elapsed * 0.55 + rig.seed) * 0.05;
  const clampedYaw = Math.max(-0.55, Math.min(0.55, params.lookYawTarget + idleSway));
  const clampedPitch = Math.max(
    -0.22,
    Math.min(0.32, isPeeking ? 0.22 : params.lookPitchTarget)
  );

  rig.headGroup.rotation.y += (clampedYaw - rig.headGroup.rotation.y) * Math.min(1, dt * 3.8);
  rig.headGroup.rotation.x += (clampedPitch - rig.headGroup.rotation.x) * Math.min(1, dt * 3.8);

  if (rig.flickProgress > 0) {
    rig.flickProgress = Math.max(0, rig.flickProgress - dt * 2.6);
    const arc = Math.sin(rig.flickProgress * Math.PI);
    rig.rightArmGroup.rotation.x = -arc * 0.34;
    rig.rightArmGroup.position.z = 0.02 + arc * 0.12;
  } else {
    rig.rightArmGroup.rotation.x += (0 - rig.rightArmGroup.rotation.x) * Math.min(1, dt * 6);
    rig.rightArmGroup.position.z += (0.02 - rig.rightArmGroup.position.z) * Math.min(1, dt * 6);
  }

  if (rig.passProgress > 0) {
    rig.passProgress = Math.max(0, rig.passProgress - dt * 2.0);
    rig.headGroup.rotation.z =
      Math.sin(rig.passProgress * Math.PI * 3) * 0.075 * rig.passProgress;
  } else {
    rig.headGroup.rotation.z += (0 - rig.headGroup.rotation.z) * Math.min(1, dt * 6);
  }

  // Cartoon "Eyes Pop Out" bomb shock animation (~1.4s total)
  if (rig.shockProgress > 0) {
    rig.shockProgress = Math.max(0, rig.shockProgress - dt * 0.72);
    const p = rig.shockProgress; // 1 -> 0
    const age = 1 - p; // 0 -> 1
    rig.shockGroup.visible = true;
    const boingOut =
      age < 0.22
        ? Math.sin((age / 0.22) * (Math.PI / 2)) * 1.28
        : 1.0 + Math.sin(age * 28) * 0.16 * p;
    const popScale = age > 0.85 ? (1 - age) / 0.15 : boingOut;
    rig.shockEyesGroup.scale.set(
      0.85 + Math.max(0, popScale) * 0.35,
      0.85 + Math.max(0, popScale) * 0.35,
      Math.max(0.05, popScale * 1.45)
    );
    rig.headGroup.rotation.x -= 0.26 * p;
    rig.headGroup.rotation.z += Math.sin(age * 52) * 0.11 * p;
    if (rig.shockBadgeSprite) {
      rig.shockBadgeSprite.position.y = 0.42 + Math.sin(age * 16) * 0.04;
      rig.shockBadgeSprite.scale.setScalar(0.85 + popScale * 0.22);
      rig.shockBadgeSprite.scale.x *= 1.56;
    }
  } else if (rig.shockGroup.visible) {
    rig.shockGroup.visible = false;
    rig.shockEyesGroup.scale.set(1, 1, 1);
  }
}
