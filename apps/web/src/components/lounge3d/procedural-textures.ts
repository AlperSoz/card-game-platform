import {
  CanvasTexture,
  ClampToEdgeWrapping,
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  Texture
} from "three";

export interface ProceduralTextureSet {
  walnutMap: Texture;
  walnutBump: Texture;
  leatherBump: Texture;
  leatherRoughness: Texture;
  fabricBump: Texture;
  furBump: Texture;
  lampHaloMap: Texture;
  cardShadowMap: Texture;
  barMirrorMap: Texture;
  smokedMirrorMap: Texture;
  dispose: () => void;
}

interface ProceduralCanvasCache {
  walnutMap: HTMLCanvasElement | null;
  walnutBump: HTMLCanvasElement | null;
  leatherBump: HTMLCanvasElement | null;
  leatherRoughness: HTMLCanvasElement | null;
  fabricBump: HTMLCanvasElement | null;
  furBump: HTMLCanvasElement | null;
  lampHaloMap: HTMLCanvasElement | null;
  cardShadowMap: HTMLCanvasElement | null;
  barMirrorMap: HTMLCanvasElement | null;
  smokedMirrorMap: HTMLCanvasElement | null;
}

let cachedBitmaps: ProceduralCanvasCache | null = null;
let cachedBuildMs: number | null = null;

export function getProceduralTextureBuildMs(): number | null {
  return cachedBuildMs;
}

export function clearProceduralTextureCacheForTests(): void {
  cachedBitmaps = null;
  cachedBuildMs = null;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function makeCanvas(
  width: number,
  height: number
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  return { canvas, ctx };
}

function finishTexture(
  canvas: HTMLCanvasElement | null,
  options: {
    srgb?: boolean;
    repeat?: [number, number];
    clamp?: boolean;
  } = {}
): Texture {
  if (!canvas) {
    return new Texture();
  }
  const tex = new CanvasTexture(canvas);
  if (options.srgb) {
    tex.colorSpace = SRGBColorSpace;
  }
  if (options.clamp) {
    tex.wrapS = ClampToEdgeWrapping;
    tex.wrapT = ClampToEdgeWrapping;
    tex.minFilter = LinearFilter;
  } else {
    tex.wrapS = RepeatWrapping;
    tex.wrapT = RepeatWrapping;
    if (options.repeat) {
      tex.repeat.set(options.repeat[0], options.repeat[1]);
    }
  }
  tex.needsUpdate = true;
  return tex;
}

function createWalnutCanvases(): {
  walnutMap: HTMLCanvasElement | null;
  walnutBump: HTMLCanvasElement | null;
} {
  const colorSurf = makeCanvas(256, 256);
  const bumpSurf = makeCanvas(256, 256);
  const rand = seededRand(4109);

  if (colorSurf && bumpSurf) {
    const { ctx: cCtx } = colorSurf;
    const { ctx: bCtx } = bumpSurf;

    cCtx.fillStyle = "#3f2414";
    cCtx.fillRect(0, 0, 256, 256);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, 256, 256);

    for (let y = 0; y < 256; y++) {
      const wave =
        Math.sin(y * 0.14) * 0.45 +
        Math.sin(y * 0.37 + 1.3) * 0.3 +
        Math.sin(y * 0.05) * 0.25;
      const shade = Math.round(wave * 18);
      const r = Math.max(24, Math.min(108, 66 + shade));
      const g = Math.max(14, Math.min(68, 37 + Math.round(shade * 0.65)));
      const b = Math.max(8, Math.min(42, 21 + Math.round(shade * 0.45)));
      cCtx.fillStyle = `rgb(${r},${g},${b})`;
      cCtx.fillRect(0, y, 256, 1);

      const bv = Math.max(60, Math.min(200, 128 + Math.round(wave * 44)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, 256, 1);
    }

    for (let i = 0; i < 420; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const len = 18 + rand() * 68;
      const dark = rand() > 0.32;
      cCtx.strokeStyle = dark
        ? `rgba(20,10,5,${0.12 + rand() * 0.18})`
        : `rgba(116,72,40,${0.08 + rand() * 0.12})`;
      cCtx.lineWidth = 0.7 + rand() * 1.4;
      cCtx.beginPath();
      cCtx.moveTo(x, y);
      cCtx.bezierCurveTo(
        x + len * 0.33,
        y + (rand() - 0.5) * 4,
        x + len * 0.66,
        y + (rand() - 0.5) * 4,
        x + len,
        y
      );
      cCtx.stroke();

      bCtx.strokeStyle = dark ? "rgba(40,40,40,0.35)" : "rgba(210,210,210,0.22)";
      bCtx.lineWidth = cCtx.lineWidth;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + len, y);
      bCtx.stroke();
    }
  }

  return {
    walnutMap: colorSurf?.canvas ?? null,
    walnutBump: bumpSurf?.canvas ?? null
  };
}

function createLeatherCanvases(): {
  leatherBump: HTMLCanvasElement | null;
  leatherRoughness: HTMLCanvasElement | null;
} {
  const bumpSurf = makeCanvas(256, 256);
  const roughSurf = makeCanvas(256, 256);
  const rand = seededRand(8821);

  if (bumpSurf && roughSurf) {
    const { ctx: bCtx } = bumpSurf;
    const { ctx: rCtx } = roughSurf;

    bCtx.fillStyle = "#565656";
    bCtx.fillRect(0, 0, 256, 256);
    rCtx.fillStyle = "#989898";
    rCtx.fillRect(0, 0, 256, 256);

    // Optimized pebbled leather cells (650 cells with early edge-wrap skip)
    for (let i = 0; i < 650; i++) {
      const x = rand() * 256;
      const y = rand() * 256;
      const rad = 3.0 + rand() * 3.8;
      const peak = 165 + Math.round(rand() * 75);
      const rPeak = 108 + Math.round(rand() * 44);

      const xOffsets = x < rad ? [0, 256] : x > 256 - rad ? [-256, 0] : [0];
      const yOffsets = y < rad ? [0, 256] : y > 256 - rad ? [-256, 0] : [0];

      for (const ox of xOffsets) {
        const cx = x + ox;
        for (const oy of yOffsets) {
          const cy = y + oy;
          const grad = bCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          grad.addColorStop(0, `rgb(${peak},${peak},${peak})`);
          grad.addColorStop(0.75, "rgb(112,112,112)");
          grad.addColorStop(1, "rgba(65,65,65,0)");
          bCtx.fillStyle = grad;
          bCtx.beginPath();
          bCtx.arc(cx, cy, rad, 0, Math.PI * 2);
          bCtx.fill();

          const rGrad = rCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
          rGrad.addColorStop(0, `rgb(${rPeak},${rPeak},${rPeak})`);
          rGrad.addColorStop(1, "rgba(182,182,182,0)");
          rCtx.fillStyle = rGrad;
          rCtx.beginPath();
          rCtx.arc(cx, cy, rad, 0, Math.PI * 2);
          rCtx.fill();
        }
      }
    }
  }

  return {
    leatherBump: bumpSurf?.canvas ?? null,
    leatherRoughness: roughSurf?.canvas ?? null
  };
}

function createFabricBumpCanvas(): HTMLCanvasElement | null {
  const surf = makeCanvas(128, 128);
  const rand = seededRand(2399);
  if (surf) {
    const { ctx } = surf;
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 128, 128);

    for (let y = 0; y < 128; y += 2) {
      for (let x = 0; x < 128; x += 2) {
        const diag = ((x + y) >> 1) % 2 === 0;
        const jitter = Math.round((rand() - 0.5) * 18);
        const v = Math.max(60, Math.min(200, (diag ? 148 : 108) + jitter));
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
  }
  return surf?.canvas ?? null;
}

function createFurBumpCanvas(): HTMLCanvasElement | null {
  const surf = makeCanvas(128, 128);
  const rand = seededRand(7741);
  if (surf) {
    const { ctx } = surf;
    ctx.fillStyle = "#7c7c7c";
    ctx.fillRect(0, 0, 128, 128);

    for (let i = 0; i < 1200; i++) {
      const x = rand() * 128;
      const y = rand() * 128;
      const len = 6 + rand() * 14;
      const sway = (rand() - 0.5) * 2.5;
      const v = 90 + Math.round(rand() * 135);
      ctx.strokeStyle = `rgba(${v},${v},${v},0.48)`;
      ctx.lineWidth = 0.8 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + sway, y + len);
      ctx.stroke();
    }
  }
  return surf?.canvas ?? null;
}

function createLampHaloCanvas(): HTMLCanvasElement | null {
  const surf = makeCanvas(256, 256);
  if (surf) {
    const { ctx } = surf;
    ctx.clearRect(0, 0, 256, 256);
    const grad = ctx.createRadialGradient(128, 64, 8, 128, 118, 128);
    grad.addColorStop(0, "rgba(255, 224, 152, 0.44)");
    grad.addColorStop(0.28, "rgba(235, 190, 108, 0.20)");
    grad.addColorStop(0.62, "rgba(218, 168, 86, 0.06)");
    grad.addColorStop(1, "rgba(218, 168, 86, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  return surf?.canvas ?? null;
}

function createCardShadowCanvas(): HTMLCanvasElement | null {
  const surf = makeCanvas(128, 128);
  if (surf) {
    const { ctx } = surf;
    ctx.clearRect(0, 0, 128, 128);
    const grad = ctx.createRadialGradient(64, 64, 18, 64, 64, 62);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.48)");
    grad.addColorStop(0.55, "rgba(0, 0, 0, 0.28)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  return surf?.canvas ?? null;
}

function createBarMirrorCanvas(): HTMLCanvasElement | null {
  const surf = makeCanvas(256, 256);
  if (surf) {
    const { ctx } = surf;
    const vert = ctx.createLinearGradient(0, 0, 0, 256);
    vert.addColorStop(0.0, "#120c09");
    vert.addColorStop(0.24, "#2d1a0d");
    vert.addColorStop(0.45, "#6b3b18");
    vert.addColorStop(0.62, "#874a1c");
    vert.addColorStop(0.84, "#311b0d");
    vert.addColorStop(1.0, "#100b08");
    ctx.fillStyle = vert;
    ctx.fillRect(0, 0, 256, 256);

    for (const sy of [66, 134, 200]) {
      const band = ctx.createLinearGradient(0, sy - 18, 0, sy + 18);
      band.addColorStop(0, "rgba(255, 200, 118, 0)");
      band.addColorStop(0.5, "rgba(255, 204, 126, 0.22)");
      band.addColorStop(1, "rgba(255, 200, 118, 0)");
      ctx.fillStyle = band;
      ctx.fillRect(0, sy - 18, 256, 36);
    }

    const horiz = ctx.createLinearGradient(0, 0, 256, 0);
    horiz.addColorStop(0.0, "rgba(8,6,6,0.55)");
    horiz.addColorStop(0.2, "rgba(8,6,6,0)");
    horiz.addColorStop(0.8, "rgba(8,6,6,0)");
    horiz.addColorStop(1.0, "rgba(8,6,6,0.55)");
    ctx.fillStyle = horiz;
    ctx.fillRect(0, 0, 256, 256);
  }
  return surf?.canvas ?? null;
}

function createSmokedMirrorCanvas(): HTMLCanvasElement | null {
  const surf = makeCanvas(256, 256);
  if (surf) {
    const { ctx } = surf;
    ctx.fillStyle = "#0e0c10";
    ctx.fillRect(0, 0, 256, 256);

    const vig = ctx.createLinearGradient(0, 0, 0, 256);
    vig.addColorStop(0.0, "rgba(0,0,0,0.42)");
    vig.addColorStop(0.28, "rgba(0,0,0,0.06)");
    vig.addColorStop(0.76, "rgba(0,0,0,0.12)");
    vig.addColorStop(1.0, "rgba(0,0,0,0.48)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, 256, 256);

    ctx.save();
    ctx.translate(128, 128);
    ctx.rotate(-0.46);
    const wide = ctx.createLinearGradient(-150, 0, 150, 0);
    wide.addColorStop(0.0, "rgba(255, 224, 178, 0)");
    wide.addColorStop(0.24, "rgba(255, 224, 178, 0.03)");
    wide.addColorStop(0.42, "rgba(255, 232, 196, 0.13)");
    wide.addColorStop(0.56, "rgba(255, 224, 178, 0.04)");
    wide.addColorStop(0.78, "rgba(255, 224, 178, 0)");
    ctx.fillStyle = wide;
    ctx.fillRect(-220, -240, 440, 480);

    const thin = ctx.createLinearGradient(25, 0, 105, 0);
    thin.addColorStop(0.0, "rgba(255, 236, 206, 0)");
    thin.addColorStop(0.48, "rgba(255, 236, 206, 0.09)");
    thin.addColorStop(1.0, "rgba(255, 236, 206, 0)");
    ctx.fillStyle = thin;
    ctx.fillRect(25, -240, 80, 480);
    ctx.restore();
  }
  return surf?.canvas ?? null;
}

function getOrBuildProceduralBitmaps(): ProceduralCanvasCache {
  if (cachedBitmaps) {
    return cachedBitmaps;
  }
  const t0 = typeof performance !== "undefined" ? performance.now() : 0;
  const { walnutMap, walnutBump } = createWalnutCanvases();
  const { leatherBump, leatherRoughness } = createLeatherCanvases();
  cachedBitmaps = {
    walnutMap,
    walnutBump,
    leatherBump,
    leatherRoughness,
    fabricBump: createFabricBumpCanvas(),
    furBump: createFurBumpCanvas(),
    lampHaloMap: createLampHaloCanvas(),
    cardShadowMap: createCardShadowCanvas(),
    barMirrorMap: createBarMirrorCanvas(),
    smokedMirrorMap: createSmokedMirrorCanvas()
  };
  cachedBuildMs = typeof performance !== "undefined" ? performance.now() - t0 : 0;
  return cachedBitmaps;
}

/**
 * Generates procedural PBR micro-texture bitmaps ONCE per session and wraps them
 * in fresh disposable `CanvasTexture` instances per WebGL context so `Lounge3DCanvas`
 * and `Avatar3DPreview` never share mutable GPU texture handles across contexts.
 */
export function createProceduralTextureSet(): ProceduralTextureSet {
  const bitmaps = getOrBuildProceduralBitmaps();

  const walnutMap = finishTexture(bitmaps.walnutMap, {
    srgb: true,
    repeat: [4, 1.5]
  });
  const walnutBump = finishTexture(bitmaps.walnutBump, {
    repeat: [4, 1.5]
  });
  const leatherBump = finishTexture(bitmaps.leatherBump, { repeat: [3, 2] });
  const leatherRoughness = finishTexture(bitmaps.leatherRoughness, {
    repeat: [3, 2]
  });
  const fabricBump = finishTexture(bitmaps.fabricBump, { repeat: [4, 4] });
  const furBump = finishTexture(bitmaps.furBump, { repeat: [2, 2] });
  const lampHaloMap = finishTexture(bitmaps.lampHaloMap, {
    srgb: true,
    clamp: true
  });
  const cardShadowMap = finishTexture(bitmaps.cardShadowMap, { clamp: true });
  const barMirrorMap = finishTexture(bitmaps.barMirrorMap, {
    srgb: true,
    clamp: true
  });
  const smokedMirrorMap = finishTexture(bitmaps.smokedMirrorMap, {
    srgb: true,
    clamp: true
  });

  return {
    walnutMap,
    walnutBump,
    leatherBump,
    leatherRoughness,
    fabricBump,
    furBump,
    lampHaloMap,
    cardShadowMap,
    barMirrorMap,
    smokedMirrorMap,
    dispose() {
      walnutMap.dispose();
      walnutBump.dispose();
      leatherBump.dispose();
      leatherRoughness.dispose();
      fabricBump.dispose();
      furBump.dispose();
      lampHaloMap.dispose();
      cardShadowMap.dispose();
      barMirrorMap.dispose();
      smokedMirrorMap.dispose();
    }
  };
}
