import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  LineBasicMaterial,
  LineSegments,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  RingGeometry,
  SpotLight,
  SRGBColorSpace,
  Texture,
  TextureLoader,
  TorusGeometry
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { LoungeBackdropId } from "../../config/themes.js";
import { cloneSharedGlb, type LoungeGlbAssets } from "./glb-assets.js";
import type { ProceduralTextureSet } from "./procedural-textures.js";
import {
  getScaledFeltAnchors,
  TABLE_DIMENSIONS,
  type TableDimensions
} from "./scene-layout.js";

function disposeObjectTree(
  root: Object3D,
  options?: { disposeGeometries?: boolean }
): void {
  const disposeGeos = options?.disposeGeometries ?? true;
  const seenGeos = new Set<object>();
  const seenMats = new Set<object>();
  root.traverse((obj) => {
    if (obj instanceof Mesh || obj instanceof LineSegments) {
      if (disposeGeos && !seenGeos.has(obj.geometry)) {
        seenGeos.add(obj.geometry);
        obj.geometry.dispose();
      }
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const mat of mats) {
        if (mat && !seenMats.has(mat)) {
          seenMats.add(mat);
          mat.dispose();
        }
      }
    }
  });
}

export interface LoungeRoomHandle {
  group: Group;
  setBackdropMood: (moodId: LoungeBackdropId) => void;
  setActiveSeatLight: (x: number, z: number, active: boolean) => void;
  setSelfViewLight: (active: boolean) => void;
  setCameraCutaway: (hideRearWall: boolean, hideCeiling: boolean) => void;
  updateLampGlow: (elapsed: number, reducedMotion: boolean) => boolean;
  getLightCount: () => number;
  dispose: () => void;
}

export interface CreateLoungeRoomOptions {
  shadowMapSize?: number | undefined;
  enableTurnSpot?: boolean | undefined;
}

/**
 * Real 3D Art-Deco Speakeasy room powered by Blender-exported `lounge-room.glb`
 * (replaces the blurry flat .webp dome with genuine architectural depth & parallax!).
 */
export function createLoungeRoom(
  initialMoodId: LoungeBackdropId,
  textures?: ProceduralTextureSet,
  glbAssets?: LoungeGlbAssets | null,
  options?: CreateLoungeRoomOptions
): LoungeRoomHandle {
  const shadowMapSize = options?.shadowMapSize ?? 1024;
  const enableTurnSpot = options?.enableTurnSpot ?? true;
  const group = new Group();

  // Mount real 3D Blender room (walls, brass screens, sconces, backlit bar & bottles, coffered beams)
  const roomArchGroup = new Group();
  const barGlowMats: MeshStandardMaterial[] = [];
  const sconceGlowMats: MeshStandardMaterial[] = [];
  const rearWallObjects: Object3D[] = [];
  const ceilingObjects: Object3D[] = [];

  if (glbAssets?.loungeRoom) {
    const roomMesh = cloneSharedGlb(glbAssets.loungeRoom, {
      cloneMaterials: true
    });
    roomMesh.traverse((obj) => {
      if (obj.name.includes("Front") && (obj.parent === roomMesh || obj.name.startsWith("Wall_Front") || obj.name.startsWith("Baseboard_Front") || obj.name.startsWith("Dado_Front") || obj.name.startsWith("Front") || obj.name.startsWith("DecoScreen_Front") || obj.name.startsWith("Sconce_Front"))) {
        rearWallObjects.push(obj);
      } else if (obj.name.startsWith("Ceiling_")) {
        ceilingObjects.push(obj);
      }
      if (obj instanceof Mesh) {
        obj.receiveShadow = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof MeshStandardMaterial) {
            if (m.name.includes("BarBacklight")) {
              if (textures?.barMirrorMap) {
                m.map = textures.barMirrorMap;
                m.emissiveMap = textures.barMirrorMap;
              }
              barGlowMats.push(m);
            } else if (m.name.includes("SmokedMirror") && textures?.smokedMirrorMap) {
              m.color.setHex(0xffffff);
              m.map = textures.smokedMirrorMap;
              m.roughness = 0.14;
              m.needsUpdate = true;
            } else if (m.name.includes("SconceGlow")) {
              sconceGlowMats.push(m);
            } else if (m.name.includes("RoomWood") && textures?.walnutBump) {
              m.bumpMap = textures.walnutBump;
              m.bumpScale = m.name.includes("Dark") ? 0.016 : 0.012;
            }
          }
        }
      }
    });
    roomArchGroup.add(roomMesh);
  } else {
    // Lightweight architectural fallback walls (used before GLB loads / in jsdom tests)
    const wallMat = new MeshStandardMaterial({
      color: 0x1c1410,
      roughness: 0.72
    });
    const backWall = new Mesh(new BoxGeometry(14, 5, 0.25), wallMat);
    backWall.position.set(0, 1.5, -5.8);
    roomArchGroup.add(backWall);

    const glowMat = new MeshStandardMaterial({
      color: 0xffe4ad,
      emissive: 0xd99b44,
      emissiveIntensity: 0.9,
      roughness: 0.35
    });
    barGlowMats.push(glowMat);
    const barPanel = new Mesh(new PlaneGeometry(3.8, 2.2), glowMat);
    barPanel.position.set(0, 1.35, -5.55);
    roomArchGroup.add(barPanel);
  }
  group.add(roomArchGroup);

  // Dark polished hardwood floor plane beneath table & chairs
  const floorMat = new MeshStandardMaterial({
    color: 0x1b130e,
    map: textures?.walnutMap ?? null,
    bumpMap: textures?.walnutBump ?? null,
    bumpScale: 0.008,
    roughness: 0.68,
    metalness: 0.08
  });
  const floor = new Mesh(new CircleGeometry(11.5, 48), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.92;
  floor.receiveShadow = true;
  group.add(floor);

  // Multi-tiered Art-Deco Brushed Brass & Frosted Amber Chandelier (peeks into top frame!)
  const lampGroup = new Group();
  lampGroup.position.set(0, 2.22, -0.45);

  const brassMat = new MeshStandardMaterial({
    color: 0xd6aa5f,
    roughness: 0.24,
    metalness: 0.9
  });
  const darkBronzeMat = new MeshStandardMaterial({
    color: 0x2c2015,
    roughness: 0.36,
    metalness: 0.72
  });
  const frostedGlassMat = new MeshStandardMaterial({
    color: 0xffe8b8,
    emissive: 0xdca147,
    emissiveIntensity: 0.75,
    roughness: 0.28,
    metalness: 0.05
  });

  const rod = new Mesh(new CylinderGeometry(0.02, 0.02, 1.4, 12), brassMat);
  rod.position.y = 0.78;
  lampGroup.add(rod);

  const canopy = new Mesh(new CylinderGeometry(0.24, 0.3, 0.08, 16), darkBronzeMat);
  canopy.position.y = 0.22;
  lampGroup.add(canopy);

  const tiers = [
    { rTop: 0.72, rBot: 0.74, h: 0.16, y: 0.08, ribs: 12 },
    { rTop: 0.56, rBot: 0.58, h: 0.15, y: -0.06, ribs: 10 },
    { rTop: 0.38, rBot: 0.38, h: 0.13, y: -0.18, ribs: 8 }
  ];

  const totalRibs = tiers.reduce((acc, t) => acc + t.ribs, 0);
  const ribGeo = new CylinderGeometry(0.01, 0.01, 1, 6);
  const ribInst = new InstancedMesh(ribGeo, brassMat, totalRibs);
  const ribMat4 = new Matrix4();
  let ribIdx = 0;

  for (const tier of tiers) {
    const glass = new Mesh(
      new CylinderGeometry(tier.rTop, tier.rBot, tier.h, 24, 1, true),
      frostedGlassMat
    );
    glass.position.y = tier.y;
    lampGroup.add(glass);

    const topRing = new Mesh(
      new TorusGeometry(tier.rTop + 0.012, 0.018, 10, 32),
      brassMat
    );
    topRing.rotation.x = Math.PI / 2;
    topRing.position.y = tier.y + tier.h / 2;
    lampGroup.add(topRing);

    const botRing = new Mesh(
      new TorusGeometry(tier.rBot + 0.012, 0.02, 10, 32),
      brassMat
    );
    botRing.rotation.x = Math.PI / 2;
    botRing.position.y = tier.y - tier.h / 2;
    lampGroup.add(botRing);

    for (let i = 0; i < tier.ribs; i++) {
      const ang = (i / tier.ribs) * Math.PI * 2;
      ribMat4.makeScale(1, tier.h + 0.02, 1);
      ribMat4.setPosition(
        Math.cos(ang) * (tier.rBot + 0.018),
        tier.y,
        Math.sin(ang) * (tier.rBot + 0.018)
      );
      ribInst.setMatrixAt(ribIdx++, ribMat4);
    }
  }
  ribInst.instanceMatrix.needsUpdate = true;
  lampGroup.add(ribInst);

  const diffuser = new Mesh(new CircleGeometry(0.38, 24), frostedGlassMat);
  diffuser.rotation.x = Math.PI / 2;
  diffuser.position.y = -0.24;
  lampGroup.add(diffuser);

  group.add(lampGroup);

  // Consolidated moody PBR lighting rig (6 active lights, or 7 with turnSpot — zero dead intensity=0 lights!)
  const hemiLight = new HemisphereLight(0xffe1b5, 0x1a151b, 0.56);
  group.add(hemiLight);

  const pendantSpot = new SpotLight(0xffe2a8, 12.0, 18, Math.PI * 0.46, 0.72, 1.35);
  pendantSpot.position.set(0, 2.8, -0.38);
  pendantSpot.target.position.set(0, 0, -0.1);
  pendantSpot.castShadow = true;
  pendantSpot.shadow.mapSize.width = shadowMapSize;
  pendantSpot.shadow.mapSize.height = shadowMapSize;
  pendantSpot.shadow.bias = -0.0002;
  pendantSpot.shadow.normalBias = 0.035;
  pendantSpot.shadow.radius = 2.5;
  group.add(pendantSpot);
  group.add(pendantSpot.target);

  // frontFill & backRim smoothly reposition for Self-View instead of mounting 3 permanently-dark PointLights
  const frontFill = new PointLight(0xf3d4a0, 1.85, 13, 1.55);
  frontFill.position.set(0, 1.75, 3.0);
  group.add(frontFill);

  const backRim = new PointLight(0xe5b869, 4.8, 14, 1.4);
  backRim.position.set(0, 2.15, -3.8);
  group.add(backRim);

  // Merged side rim + sconce accent lights keeping dark characters (Panther, Doberman) crisply separated
  const leftAccentLight = new PointLight(0xedc984, 3.4, 12, 1.45);
  leftAccentLight.position.set(-2.7, 1.82, -3.35);
  group.add(leftAccentLight);

  const rightAccentLight = new PointLight(0xedc984, 3.4, 12, 1.45);
  rightAccentLight.position.set(2.7, 1.82, -3.35);
  group.add(rightAccentLight);

  let turnSpot: SpotLight | null = null;
  if (enableTurnSpot) {
    turnSpot = new SpotLight(0xffcf73, 0, 10, Math.PI * 0.18, 0.78, 1.25);
    turnSpot.position.set(0, 2.7, -0.2);
    turnSpot.target.position.set(0, 0.56, -1.6);
    group.add(turnSpot);
    group.add(turnSpot.target);
  }

  let lightCount = 6 + (turnSpot ? 1 : 0);
  let targetTurnIntensity = 0;
  let targetSelfLight = 0;
  let selfBlend = 0;

  const setBackdropMood = (moodId: LoungeBackdropId) => {
    const isVelvet = moodId === "velvet-salon";
    const sconceHex = isVelvet ? 0xe09f7a : 0xedc984;
    const barTint = isVelvet ? 0xe0aa8e : 0xffdcb0;
    leftAccentLight.color.setHex(sconceHex);
    rightAccentLight.color.setHex(sconceHex);
    for (const m of barGlowMats) {
      m.emissive.setHex(barTint);
      m.color.setHex(barTint);
      m.emissiveIntensity = isVelvet ? 0.85 : 0.95;
    }
    for (const m of sconceGlowMats) {
      m.emissive.setHex(isVelvet ? 0xffb994 : 0xffc668);
    }
  };
  setBackdropMood(initialMoodId);

  let rearHidden = false;
  let ceilingHidden = false;
  const setCameraCutaway = (hideRearWall: boolean, hideCeiling: boolean) => {
    if (hideRearWall !== rearHidden) {
      rearHidden = hideRearWall;
      for (const obj of rearWallObjects) {
        obj.visible = !hideRearWall;
      }
    }
    if (hideCeiling !== ceilingHidden) {
      ceilingHidden = hideCeiling;
      for (const obj of ceilingObjects) {
        obj.visible = !hideCeiling;
      }
    }
  };

  return {
    group,
    setBackdropMood,
    setActiveSeatLight(x: number, z: number, active: boolean) {
      if (!turnSpot) return;
      turnSpot.target.position.set(x, 0.52, z);
      turnSpot.position.set(x * 0.62, 2.65, z * 0.55 + 0.5);
      targetTurnIntensity = active ? 3.8 : 0;
    },
    setSelfViewLight(active: boolean) {
      targetSelfLight = active ? 1 : 0;
    },
    setCameraCutaway,
    updateLampGlow(elapsed: number, reducedMotion: boolean): boolean {
      frostedGlassMat.emissiveIntensity = reducedMotion
        ? 0.72
        : 0.72 + Math.sin(elapsed * 2.0) * 0.04;
      let isAnimating = false;
      if (turnSpot) {
        const diff = targetTurnIntensity - turnSpot.intensity;
        if (Math.abs(diff) > 0.02) {
          turnSpot.intensity += diff * (reducedMotion ? 1 : 0.08);
          isAnimating = true;
        } else {
          turnSpot.intensity = targetTurnIntensity;
        }
      }
      const selfDiff = targetSelfLight - selfBlend;
      if (Math.abs(selfDiff) > 0.005) {
        selfBlend += selfDiff * (reducedMotion ? 1 : 0.14);
        isAnimating = true;
      } else {
        selfBlend = targetSelfLight;
      }
      frontFill.intensity = 1.85 + selfBlend * 0.95;
      frontFill.position.set(
        selfBlend * 0.4,
        1.75 - selfBlend * 0.05,
        3.0 - selfBlend * 3.5
      );
      backRim.position.set(0, 2.15 - selfBlend * 0.25, -3.8 + selfBlend * 7.5);
      return isAnimating;
    },
    getLightCount() {
      return lightCount;
    },
    dispose() {
      lightCount = 0;
      pendantSpot.shadow.map?.dispose();
      disposeObjectTree(roomArchGroup, {
        disposeGeometries: !glbAssets?.loungeRoom
      });
      disposeObjectTree(floor);
      disposeObjectTree(lampGroup);
    }
  };
}

export type FeltSlotMode = "none" | "poker" | "blackjack" | "trick_pile" | "match_top";

export interface LoungeTableHandle {
  group: Group;
  setFeltUrl: (url: string) => void;
  setTableProps: (props: {
    showPokerBoardSlots?: boolean;
    feltSlotMode?: FeltSlotMode;
    showDealerTray?: boolean;
    showBlackjackBetInlay?: boolean;
  }) => void;
  setBlackjackBetHighlight: (active: boolean) => void;
  setDealerPuckAnchor: (anchor: { x: number; z: number } | null) => void;
  setWildColorHex: (hex: number | null) => void;
  dispose: () => void;
}

export function createLoungeTable(
  initialFeltUrl: string,
  textures?: ProceduralTextureSet,
  dims: TableDimensions = TABLE_DIMENSIONS,
  options?: { onTextureLoaded?: (() => void) | undefined }
): LoungeTableHandle {
  const group = new Group();
  const loader = new TextureLoader();
  let currentFeltUrl = initialFeltUrl;
  let feltLoadToken = 0;
  let disposed = false;

  const { rx, rz, surfaceY, railHeight, railThickness } = dims;
  const anchors = getScaledFeltAnchors(dims);

  // Flat oval felt surface mapped with active TABLE_FELTS texture + micro-weave bump
  const feltGeo = new CircleGeometry(1, 72);
  const feltMat = new MeshStandardMaterial({
    color: 0x1c2620,
    bumpMap: textures?.fabricBump ?? null,
    bumpScale: 0.004,
    roughness: 0.96,
    metalness: 0.0,
    envMapIntensity: 0.08,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2
  });
  const initialToken = ++feltLoadToken;
  let feltTex: Texture | null = loader.load(
    initialFeltUrl,
    (loaded) => {
      if (disposed || feltLoadToken !== initialToken) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = SRGBColorSpace;
      feltMat.color.setHex(0xffffff);
      feltMat.map = loaded;
      feltMat.needsUpdate = true;
      feltTex = loaded;
      options?.onTextureLoaded?.();
    },
    undefined,
    () => {
      // Keep fallback color cleanly on transient felt load error
    }
  );
  feltTex.colorSpace = SRGBColorSpace;

  const feltMesh = new Mesh(feltGeo, feltMat);
  feltMesh.rotation.x = -Math.PI / 2;
  feltMesh.scale.set(rx - 0.05, rz - 0.05, 1);
  feltMesh.position.y = surfaceY;
  feltMesh.receiveShadow = true;
  group.add(feltMesh);

  // Inner brushed-brass bezel ring framing the felt
  const brassMat = new MeshStandardMaterial({
    color: 0xd6aa5f,
    roughness: 0.25,
    metalness: 0.88
  });
  const brassTrim = new Mesh(new TorusGeometry(1, 0.012, 12, 80), brassMat);
  brassTrim.rotation.x = Math.PI / 2;
  brassTrim.scale.set(rx - 0.05, rz - 0.05, 1);
  brassTrim.position.y = surfaceY + 0.012;
  group.add(brassTrim);

  // Carved walnut outer rim apron
  const walnutMat = new MeshStandardMaterial({
    color: 0x7c4e30,
    map: textures?.walnutMap ?? null,
    bumpMap: textures?.walnutBump ?? null,
    bumpScale: 0.016,
    roughness: 0.36,
    metalness: 0.1
  });
  const outerWood = new Mesh(
    new TorusGeometry(1, railThickness * 0.62, 20, 88),
    walnutMat
  );
  outerWood.rotation.x = Math.PI / 2;
  outerWood.scale.set(rx + 0.12, rz + 0.12, 0.78);
  outerWood.position.y = surfaceY + railHeight * 0.44;
  outerWood.castShadow = true;
  outerWood.receiveShadow = true;
  group.add(outerWood);

  // Plush pebbled espresso-leather armrest bolster
  const leatherRailMat = new MeshStandardMaterial({
    color: 0x2a1d17,
    bumpMap: textures?.leatherBump ?? null,
    bumpScale: 0.014,
    roughnessMap: textures?.leatherRoughness ?? null,
    roughness: 0.44,
    metalness: 0.08,
    envMapIntensity: 0.65
  });
  const leatherRail = new Mesh(
    new TorusGeometry(1, railThickness * 0.44, 18, 88),
    leatherRailMat
  );
  leatherRail.rotation.x = Math.PI / 2;
  leatherRail.scale.set(rx + 0.055, rz + 0.055, 0.72);
  leatherRail.position.y = surfaceY + railHeight * 0.88;
  leatherRail.castShadow = true;
  leatherRail.receiveShadow = true;
  group.add(leatherRail);

  // Deep sculpted walnut apron wall & pedestal
  const apronMat = new MeshStandardMaterial({
    color: 0x452816,
    map: textures?.walnutMap ?? null,
    bumpMap: textures?.walnutBump ?? null,
    bumpScale: 0.015,
    roughness: 0.46,
    metalness: 0.08,
    side: DoubleSide
  });
  const apron = new Mesh(new CylinderGeometry(1, 0.94, 0.26, 72, 1, true), apronMat);
  apron.scale.set(rx + 0.19, 1, rz + 0.19);
  apron.position.y = surfaceY - 0.1;
  apron.receiveShadow = true;
  group.add(apron);

  const plinth = new Mesh(new CylinderGeometry(0.95, 1.2, 0.78, 36), apronMat);
  plinth.position.y = -0.52;
  group.add(plinth);

  const plinthRing = new Mesh(new TorusGeometry(0.98, 0.025, 10, 48), brassMat);
  plinthRing.rotation.x = Math.PI / 2;
  plinthRing.position.y = -0.84;
  group.add(plinthRing);

  // Instanced 28 brushed-brass rim rivets (1 draw call instead of 28!)
  const rivetCount = 28;
  const rivetGeo = new CylinderGeometry(0.02, 0.024, 0.016, 10);
  const rivetInst = new InstancedMesh(rivetGeo, brassMat, rivetCount);
  const mat4 = new Matrix4();
  for (let i = 0; i < rivetCount; i++) {
    const angle = (i / rivetCount) * Math.PI * 2;
    mat4.makeTranslation(
      Math.cos(angle) * (rx + 0.145),
      surfaceY + railHeight * 0.74,
      Math.sin(angle) * (rz + 0.145)
    );
    rivetInst.setMatrixAt(i, mat4);
  }
  rivetInst.instanceMatrix.needsUpdate = true;
  group.add(rivetInst);

  // 1) Hold'em 5-card recessed felt board outlines (matched 1:1 to flat 0.34×0.48 cards!)
  const tempPlaneGeos: PlaneGeometry[] = [];
  const makeSlotOutlineGeo = (w: number, h: number) => {
    const p = new PlaneGeometry(w, h);
    tempPlaneGeos.push(p);
    return new EdgesGeometry(p);
  };

  const pokerBoardSlotsGroup = new Group();
  pokerBoardSlotsGroup.visible = false;
  const slotOutlineGeo = makeSlotOutlineGeo(0.365, 0.515);
  const slotLineMat = new LineBasicMaterial({
    color: 0xe5b869,
    transparent: true,
    opacity: 0.42
  });
  for (const slot of anchors.pokerCommunitySlots) {
    const outline = new LineSegments(slotOutlineGeo, slotLineMat);
    outline.rotation.x = -Math.PI / 2;
    outline.position.set(slot.x, surfaceY + 0.002, slot.z);
    pokerBoardSlotsGroup.add(outline);
  }
  group.add(pokerBoardSlotsGroup);

  // 2) Color Rush / Crazy Eights framed Draw & Discard boxes + subtle Wild color ring
  const matchTopSlotsGroup = new Group();
  matchTopSlotsGroup.visible = false;
  const drawBoxGeo = makeSlotOutlineGeo(0.44, 0.61);
  const drawBox = new LineSegments(drawBoxGeo, slotLineMat);
  drawBox.rotation.x = -Math.PI / 2;
  drawBox.position.set(anchors.drawPile.x, surfaceY + 0.002, anchors.drawPile.z);
  matchTopSlotsGroup.add(drawBox);

  const discardBoxGeo = makeSlotOutlineGeo(0.48, 0.65);
  const discardBox = new LineSegments(discardBoxGeo, slotLineMat);
  discardBox.rotation.x = -Math.PI / 2;
  discardBox.position.set(anchors.trickCenter.x, surfaceY + 0.002, anchors.trickCenter.z);
  matchTopSlotsGroup.add(discardBox);

  const wildColorRingGeo = new RingGeometry(0.34, 0.378, 48);
  const wildColorRingMat = new MeshBasicMaterial({
    color: 0xe5b869,
    transparent: true,
    opacity: 0.72,
    depthWrite: false
  });
  const wildColorRing = new Mesh(wildColorRingGeo, wildColorRingMat);
  wildColorRing.rotation.x = -Math.PI / 2;
  wildColorRing.position.set(anchors.trickCenter.x, surfaceY + 0.003, anchors.trickCenter.z);
  wildColorRing.visible = false;
  matchTopSlotsGroup.add(wildColorRing);
  group.add(matchTopSlotsGroup);
  // Dispose temporary PlaneGeometry inputs immediately (EdgesGeometry keeps its own vertices!)
  for (const p of tempPlaneGeos) p.dispose();

  // 4) Murlan / President subtle inlaid gold oval play-mat framing scattered combos
  const trickMatGroup = new Group();
  trickMatGroup.visible = false;
  const trickRingGeo = new RingGeometry(0.98, 1.0, 64);
  const trickRingMat = new MeshBasicMaterial({
    color: 0xe5b869,
    transparent: true,
    opacity: 0.24,
    depthWrite: false
  });
  const trickRing = new Mesh(trickRingGeo, trickRingMat);
  trickRing.rotation.x = -Math.PI / 2;
  trickRing.scale.set(0.86, 0.52, 1);
  trickRing.position.set(anchors.trickCenter.x, surfaceY + 0.002, anchors.trickCenter.z);
  trickMatGroup.add(trickRing);
  group.add(trickMatGroup);

  // Diegetic tasteful inlaid gold felt betting spot for Blackjack (zero dashed circle!)
  const bjInlayGroup = new Group();
  bjInlayGroup.visible = false;
  bjInlayGroup.position.set(anchors.viewerBet.x, surfaceY + 0.0025, anchors.viewerBet.z);
  const inlayOuterMat = new MeshBasicMaterial({
    color: 0xe5b869,
    transparent: true,
    opacity: 0.24,
    depthWrite: false
  });
  const inlayRing = new Mesh(new RingGeometry(0.155, 0.172, 40), inlayOuterMat);
  inlayRing.rotation.x = -Math.PI / 2;
  bjInlayGroup.add(inlayRing);

  const inlayFillMat = new MeshBasicMaterial({
    color: 0xe5b869,
    transparent: true,
    opacity: 0.03,
    depthWrite: false
  });
  const inlayFill = new Mesh(new CircleGeometry(0.155, 36), inlayFillMat);
  inlayFill.rotation.x = -Math.PI / 2;
  bjInlayGroup.add(inlayFill);
  group.add(bjInlayGroup);

  // Optional Blackjack House Dealer chip tray + instanced chips + acrylic dealing shoe
  const dealerPropsGroup = new Group();
  dealerPropsGroup.visible = false;

  const trayGroup = new Group();
  trayGroup.position.set(
    anchors.dealerTray.x,
    surfaceY + 0.024,
    anchors.dealerTray.z + 0.07
  );
  const trayBody = new Mesh(
    new RoundedBoxGeometry(0.76, 0.048, 0.24, 3, 0.012),
    walnutMat
  );
  trayBody.castShadow = true;
  trayBody.receiveShadow = true;
  trayGroup.add(trayBody);

  const trayTrim = new Mesh(
    new RoundedBoxGeometry(0.72, 0.052, 0.2, 2, 0.008),
    new MeshStandardMaterial({ color: 0x16171c, roughness: 0.6, metalness: 0.2 })
  );
  trayTrim.position.y = 0.005;
  trayGroup.add(trayTrim);

  // Instanced 40 dealer tray chips (1 draw call instead of 40!)
  const trayCols = [0x2a303e, 0x117a54, 0x24549e, 0xd4a24a, 0xb92d3c];
  const trayChipGeo = new CylinderGeometry(0.052, 0.052, 0.012, 16);
  trayChipGeo.rotateX(Math.PI / 2);
  const trayChipMat = new MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.44,
    metalness: 0.14
  });
  const trayChipsInst = new InstancedMesh(trayChipGeo, trayChipMat, trayCols.length * 8);
  const colColor = new Color();
  let instIdx = 0;
  trayCols.forEach((col, cIdx) => {
    colColor.setHex(col);
    const xPos = -0.26 + cIdx * 0.13;
    for (let k = 0; k < 8; k++) {
      mat4.makeTranslation(xPos, 0.026, -0.068 + k * 0.017);
      trayChipsInst.setMatrixAt(instIdx, mat4);
      trayChipsInst.setColorAt(instIdx, colColor);
      instIdx += 1;
    }
  });
  trayChipsInst.instanceMatrix.needsUpdate = true;
  if (trayChipsInst.instanceColor) trayChipsInst.instanceColor.needsUpdate = true;
  trayGroup.add(trayChipsInst);
  dealerPropsGroup.add(trayGroup);

  const shoeGroup = new Group();
  shoeGroup.position.set(
    anchors.dealerShoe.x,
    surfaceY + 0.07,
    anchors.dealerShoe.z
  );
  shoeGroup.rotation.y = -0.45;
  shoeGroup.scale.setScalar(0.86);
  const shoeMat = new MeshStandardMaterial({
    color: 0x1a1d24,
    roughness: 0.14,
    metalness: 0.35,
    envMapIntensity: 1.15
  });
  const shoeBody = new Mesh(
    new RoundedBoxGeometry(0.24, 0.14, 0.44, 3, 0.016),
    shoeMat
  );
  shoeBody.castShadow = true;
  shoeGroup.add(shoeBody);

  const shoeBrassLip = new Mesh(
    new RoundedBoxGeometry(0.25, 0.024, 0.05, 2, 0.006),
    brassMat
  );
  shoeBrassLip.position.set(0, -0.055, 0.21);
  shoeGroup.add(shoeBrassLip);

  const deckPeek = new Mesh(
    new RoundedBoxGeometry(0.19, 0.1, 0.06, 1, 0.004),
    new MeshStandardMaterial({ color: 0xefe9db, roughness: 0.65 })
  );
  deckPeek.position.set(0, -0.005, 0.19);
  shoeGroup.add(deckPeek);
  dealerPropsGroup.add(shoeGroup);

  group.add(dealerPropsGroup);

  // Crisp brushed-gold & ivory 3D Poker Dealer Button puck (`D`)
  const dealerPuckGroup = new Group();
  dealerPuckGroup.visible = false;
  let dealerPuckTex: CanvasTexture | null = null;
  if (typeof document !== "undefined") {
    const pCanvas = document.createElement("canvas");
    pCanvas.width = 128;
    pCanvas.height = 128;
    const pCtx = pCanvas.getContext("2d");
    if (pCtx) {
      pCtx.fillStyle = "#F4EFE4";
      pCtx.fillRect(0, 0, 128, 128);
      pCtx.beginPath();
      pCtx.arc(64, 64, 54, 0, Math.PI * 2);
      pCtx.strokeStyle = "#B88B36";
      pCtx.lineWidth = 8;
      pCtx.stroke();
      pCtx.fillStyle = "#181A22";
      pCtx.font = "900 72px Space Grotesk, sans-serif";
      pCtx.textAlign = "center";
      pCtx.textBaseline = "middle";
      pCtx.fillText("D", 64, 68);
      dealerPuckTex = new CanvasTexture(pCanvas);
      dealerPuckTex.colorSpace = SRGBColorSpace;
    }
  }
  const puckTopMat = new MeshStandardMaterial({
    color: 0xffffff,
    map: dealerPuckTex,
    roughness: 0.34,
    metalness: 0.12
  });
  const puckMesh = new Mesh(new CylinderGeometry(0.088, 0.092, 0.024, 24), [
    brassMat,
    puckTopMat,
    brassMat
  ]);
  puckMesh.position.y = 0.012;
  puckMesh.castShadow = true;
  puckMesh.receiveShadow = true;
  dealerPuckGroup.add(puckMesh);
  group.add(dealerPuckGroup);

  return {
    group,
    setFeltUrl(url: string) {
      if (url === currentFeltUrl || disposed) return;
      currentFeltUrl = url;
      const reqToken = ++feltLoadToken;
      loader.load(
        url,
        (loaded) => {
          if (disposed || reqToken !== feltLoadToken) {
            loaded.dispose();
            return;
          }
          loaded.colorSpace = SRGBColorSpace;
          const prev = feltTex;
          feltTex = loaded;
          feltMat.color.setHex(0xffffff);
          feltMat.map = loaded;
          feltMat.needsUpdate = true;
          prev?.dispose();
          options?.onTextureLoaded?.();
        },
        undefined,
        () => {
          // Keep current felt cleanly on transient network error
        }
      );
    },
    setTableProps({
      showPokerBoardSlots,
      feltSlotMode,
      showDealerTray,
      showBlackjackBetInlay
    }) {
      const mode: FeltSlotMode =
        feltSlotMode ?? (showPokerBoardSlots ? "poker" : "none");
      pokerBoardSlotsGroup.visible = mode === "poker";
      matchTopSlotsGroup.visible = mode === "match_top";
      trickMatGroup.visible = mode === "trick_pile";

      if (showDealerTray !== undefined) {
        dealerPropsGroup.visible = showDealerTray;
      }
      if (showBlackjackBetInlay !== undefined) {
        bjInlayGroup.visible = showBlackjackBetInlay;
      }
    },
    setBlackjackBetHighlight(active: boolean) {
      inlayOuterMat.opacity = active ? 0.72 : 0.24;
      inlayFillMat.opacity = active ? 0.16 : 0.03;
    },
    setDealerPuckAnchor(anchor) {
      if (!anchor) {
        dealerPuckGroup.visible = false;
        return;
      }
      dealerPuckGroup.visible = true;
      dealerPuckGroup.position.set(anchor.x, surfaceY + 0.002, anchor.z);
    },
    setWildColorHex(hex) {
      if (hex === null) {
        wildColorRing.visible = false;
        return;
      }
      wildColorRingMat.color.setHex(hex);
      wildColorRing.visible = true;
    },
    dispose() {
      disposed = true;
      feltLoadToken += 1;
      feltTex?.dispose();
      dealerPuckTex?.dispose();
      disposeObjectTree(group);
    }
  };
}

export interface SharedChairFactory {
  createChair: () => Group;
  dispose: () => void;
}

/**
 * Shared watertight Art-Deco wingback club chair factory.
 * Shares GPU geometries & materials across EVERY seated chair and disposes once on unmount,
 * eliminating the chair GPU memory leak completely!
 */
export function createSharedLoungeChairFactory(
  textures?: ProceduralTextureSet,
  glbAssets?: LoungeGlbAssets | null
): SharedChairFactory {
  const leatherMat = new MeshStandardMaterial({
    color: 0x261a14,
    bumpMap: textures?.leatherBump ?? null,
    bumpScale: 0.022,
    roughnessMap: textures?.leatherRoughness ?? null,
    roughness: 0.58,
    metalness: 0.05,
    envMapIntensity: 0.45
  });
  const walnutMat = new MeshStandardMaterial({
    color: 0x4b2c1a,
    map: textures?.walnutMap ?? null,
    bumpMap: textures?.walnutBump ?? null,
    bumpScale: 0.014,
    roughness: 0.36,
    metalness: 0.08
  });
  const brassMat = new MeshStandardMaterial({
    color: 0xd4a657,
    roughness: 0.24,
    metalness: 0.9
  });
  const darkMat = new MeshStandardMaterial({ color: 0x0e0907, roughness: 0.92 });

  const ownedGeometries: Array<{ dispose: () => void }> = [];

  const leatherVcMat = leatherMat.clone();
  leatherVcMat.vertexColors = true;
  const walnutVcMat = walnutMat.clone();
  walnutVcMat.vertexColors = true;

  const clubChairProto = glbAssets?.clubChair ?? null;
  if (clubChairProto) {
    return {
      createChair() {
        const chair = cloneSharedGlb(clubChairProto);
        chair.traverse((obj) => {
          if (obj instanceof Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const hasCol = Boolean(obj.geometry.attributes.color);
            const mapMat = (m: unknown) => {
              if (m instanceof MeshStandardMaterial) {
                if (m.name.includes("Leather")) return hasCol ? leatherVcMat : leatherMat;
                if (m.name.includes("Walnut")) return hasCol ? walnutVcMat : walnutMat;
                if (m.name.includes("Brass")) return brassMat;
                if (m.name.includes("Dark")) return darkMat;
              }
              return m;
            };
            if (Array.isArray(obj.material)) {
              obj.material = obj.material.map(mapMat) as typeof obj.material;
            } else {
              obj.material = mapMat(obj.material) as typeof obj.material;
            }
          }
        });
        return chair;
      },
      dispose() {
        leatherMat.dispose();
        leatherVcMat.dispose();
        walnutMat.dispose();
        walnutVcMat.dispose();
        brassMat.dispose();
        darkMat.dispose();
      }
    };
  }

  // Watertight procedural fallback geometries shared across all seats (used in jsdom/pre-GLB)
  const backGeo = new RoundedBoxGeometry(1.06, 1.08, 0.16, 3, 0.06);
  const wingGeo = new RoundedBoxGeometry(0.16, 0.88, 0.34, 3, 0.06);
  const armGeo = new RoundedBoxGeometry(0.16, 0.14, 0.56, 3, 0.055);
  const legGeo = new CylinderGeometry(0.044, 0.032, 0.72, 10);
  ownedGeometries.push(backGeo, wingGeo, armGeo, legGeo);

  return {
    createChair() {
      const chair = new Group();
      const back = new Mesh(backGeo, leatherMat);
      back.position.set(0, 0.34, -0.34);
      back.castShadow = true;
      back.receiveShadow = true;
      chair.add(back);

      for (const side of [-1, 1]) {
        const wing = new Mesh(wingGeo, leatherMat);
        wing.position.set(side * 0.48, 0.36, -0.18);
        wing.castShadow = true;
        chair.add(wing);

        const arm = new Mesh(armGeo, walnutMat);
        arm.position.set(side * 0.48, 0.08, -0.02);
        chair.add(arm);

        const leg = new Mesh(legGeo, walnutMat);
        leg.position.set(side * 0.44, -0.42, 0.1);
        chair.add(leg);
      }
      return chair;
    },
    dispose() {
      for (const g of ownedGeometries) g.dispose();
      leatherMat.dispose();
      leatherVcMat.dispose();
      walnutMat.dispose();
      walnutVcMat.dispose();
      brassMat.dispose();
      darkMat.dispose();
    }
  };
}
