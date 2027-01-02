import {
  CanvasTexture,
  CylinderGeometry,
  Euler,
  Group,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SRGBColorSpace,
  Texture,
  Vector3
} from "three";
import type { ProceduralTextureSet } from "./procedural-textures.js";
import type { FeltAnchor } from "./scene-layout.js";

export interface LoungeChipAnimation {
  id: string;
  amount: number;
  from: FeltAnchor;
  to: FeltAnchor;
  kind: "wager" | "payout" | "collect";
}

interface ChipDenomination {
  value: number;
  bodyHex: string;
  stripeHex: string;
}

const CHIP_DENOMS: readonly ChipDenomination[] = [
  { value: 250, bodyHex: "#C82538", stripeHex: "#FAF7F0" },
  { value: 100, bodyHex: "#E5B44A", stripeHex: "#141720" },
  { value: 50, bodyHex: "#1E5FD8", stripeHex: "#FAF7F0" },
  { value: 20, bodyHex: "#0F8A5B", stripeHex: "#FAF7F0" },
  { value: 10, bodyHex: "#1E2430", stripeHex: "#F2C97D" }
] as const;

export interface BankrollColumn {
  denom: ChipDenomination;
  rows: number;
}

/**
 * Stack-proportional bankroll decomposition so every player's chip stacks
 * visibly grow and shrink across busted (0), short-stacked, average (1000),
 * and chip-leader (2500–5000+) balances.
 */
export function decomposeBankrollColumns(amount: number): BankrollColumn[] {
  const safeAmt = Math.max(0, Math.round(amount));
  if (safeAmt <= 0) return [];

  const d10 = CHIP_DENOMS[4]!;  // 10 Charcoal
  const d20 = CHIP_DENOMS[3]!;  // 20 Emerald
  const d50 = CHIP_DENOMS[2]!;  // 50 Royal Blue
  const d100 = CHIP_DENOMS[1]!; // 100 Gold
  const d250 = CHIP_DENOMS[0]!; // 250 Crimson

  const clampRows = (v: number) => Math.max(1, Math.min(12, Math.round(v)));

  if (safeAmt < 50) {
    return [{ denom: d10, rows: Math.max(1, Math.min(5, Math.ceil(safeAmt / 10))) }];
  }
  if (safeAmt < 150) {
    const t = (safeAmt - 50) / 99;
    return [
      { denom: d10, rows: clampRows(2 + t * 2) },
      { denom: d20, rows: clampRows(1 + t * 2) }
    ];
  }
  if (safeAmt < 500) {
    const t = (safeAmt - 150) / 349;
    return [
      { denom: d10, rows: clampRows(3 + t * 2) },
      { denom: d20, rows: clampRows(2 + t * 2) },
      { denom: d50, rows: clampRows(1 + t * 2) }
    ];
  }
  if (safeAmt < 1400) {
    const t = (safeAmt - 500) / 899;
    return [
      { denom: d10, rows: clampRows(3 + t * 3) },
      { denom: d20, rows: clampRows(3 + t * 2) },
      { denom: d50, rows: clampRows(2 + t * 2) },
      { denom: d100, rows: clampRows(1 + t * 2) }
    ];
  }
  const extra = Math.min(6, Math.floor(Math.log2(safeAmt / 1400) * 2.2));
  return [
    { denom: d10, rows: clampRows(6 + extra) },
    { denom: d20, rows: clampRows(6 + extra) },
    { denom: d50, rows: clampRows(5 + extra) },
    { denom: d100, rows: clampRows(4 + extra) },
    { denom: d250, rows: clampRows(2 + Math.min(8, Math.round(extra * 1.2))) }
  ];
}

/**
 * Tactile casino stack decomposition: avoids lonely single-chip wafers so bets
 * like `60` or `100` visually read as satisfying 4–6 chip stacks on the felt.
 */
export function decomposeChips(amount: number): ChipDenomination[] {
  const result: ChipDenomination[] = [];
  let remaining = Math.max(0, Math.round(amount));
  if (remaining <= 0) return result;

  for (const d of CHIP_DENOMS) {
    while (remaining >= d.value && result.length < 20) {
      result.push(d);
      remaining -= d.value;
    }
  }
  if (result.length === 0) {
    result.push(CHIP_DENOMS[CHIP_DENOMS.length - 1]!);
  }

  // Break large top denominations into smaller chips so small/medium wagers read as stacks >= 4 tall
  let safety = 0;
  while (result.length < 4 && safety < 8) {
    safety += 1;
    const idx = result.findIndex((c) => c.value >= 20);
    if (idx < 0) break;
    const big = result[idx]!;
    if (big.value === 250) {
      result.splice(idx, 1, CHIP_DENOMS[1]!, CHIP_DENOMS[1]!, CHIP_DENOMS[2]!);
    } else if (big.value === 100) {
      result.splice(idx, 1, CHIP_DENOMS[2]!, CHIP_DENOMS[3]!, CHIP_DENOMS[3]!, CHIP_DENOMS[4]!);
    } else if (big.value === 50) {
      result.splice(idx, 1, CHIP_DENOMS[3]!, CHIP_DENOMS[3]!, CHIP_DENOMS[4]!);
    } else if (big.value === 20) {
      result.splice(idx, 1, CHIP_DENOMS[4]!, CHIP_DENOMS[4]!);
    }
  }
  return result.slice(0, 22);
}

function createChipTopTexture(
  denom: ChipDenomination,
  maxAnisotropy: number
): Texture {
  if (typeof document === "undefined") {
    return new Texture();
  }
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Texture();

  ctx.scale(0.5, 0.5);
  const cx = 256;
  const cy = 256;

  ctx.fillStyle = denom.bodyHex;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle clay outer edge darkening
  const grad = ctx.createRadialGradient(cx, cy, 512 * 0.25, cx, cy, 512 * 0.52);
  grad.addColorStop(0, "rgba(255,255,255,0.08)");
  grad.addColorStop(0.75, "rgba(0,0,0,0)");
  grad.addColorStop(1, "rgba(0,0,0,0.28)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Crisp 8-spot molded clay edge inlays with thin dark borders
  for (let i = 0; i < 8; i++) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((i / 8) * Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.fillRect(-26, -256, 52, 66);
    ctx.fillStyle = denom.stripeHex;
    ctx.fillRect(-22, -256, 44, 58);
    ctx.restore();
  }

  // Double recessed inner bevel rings
  ctx.beginPath();
  ctx.arc(cx, cy, 178, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0,0,0,0.38)";
  ctx.lineWidth = 10;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 166, 0, Math.PI * 2);
  ctx.strokeStyle = denom.stripeHex;
  ctx.lineWidth = 9;
  ctx.stroke();

  // Inner denomination disc with subtle contrasting ring
  ctx.beginPath();
  ctx.arc(cx, cy, 148, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0,0,0,0.16)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, cy, 134, 0, Math.PI * 2);
  ctx.fillStyle = denom.bodyHex;
  ctx.fill();
  ctx.strokeStyle = denom.stripeHex;
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);

  // Razor-sharp bold denomination label
  ctx.fillStyle = denom.stripeHex;
  ctx.font = denom.value >= 100
    ? "800 108px Space Grotesk, Inter, sans-serif"
    : "800 128px Space Grotesk, Inter, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(denom.value), cx, cy + 4);

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createChipEdgeTexture(
  denom: ChipDenomination,
  maxAnisotropy: number
): Texture {
  if (typeof document === "undefined") {
    return new Texture();
  }
  const w = 256;
  const h = 32;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return new Texture();

  ctx.scale(0.5, 0.5);
  ctx.fillStyle = denom.bodyHex;
  ctx.fillRect(0, 0, 512, 64);

  // Subtle top/bottom bevel shadow strips on the clay edge
  ctx.fillStyle = "rgba(0,0,0,0.22)";
  ctx.fillRect(0, 0, 512, 6);
  ctx.fillRect(0, 58, 512, 6);

  for (let i = 0; i < 8; i++) {
    const x = Math.round((i / 8) * 512);
    ctx.fillStyle = "rgba(0,0,0,0.32)";
    ctx.fillRect(x, 0, 30, 64);
    ctx.fillStyle = denom.stripeHex;
    ctx.fillRect(x + 3, 0, 24, 64);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  tex.needsUpdate = true;
  return tex;
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

interface ActiveChipFlight {
  group: Group;
  from: FeltAnchor;
  to: FeltAnchor;
  elapsed: number;
  duration: number;
  arcHeight: number;
}

export interface LoungeTableChipsController {
  group: Group;
  setStaticStacks: (
    stacks: ReadonlyArray<{
      id: string;
      anchor: FeltAnchor;
      amount: number;
      kind?: "bet" | "bankroll" | undefined;
      yaw?: number | undefined;
    }>
  ) => void;
  queueAnimations: (
    animations: readonly LoungeChipAnimation[],
    reducedMotion: boolean
  ) => void;
  tick: (dt: number, reducedMotion: boolean) => void;
  dispose: () => void;
}

export function createLoungeTableChipsController(
  textures?: ProceduralTextureSet,
  maxAnisotropy = 4
): LoungeTableChipsController {
  const group = new Group();
  const staticLayer = new Group();
  const flightLayer = new Group();
  group.add(staticLayer);
  group.add(flightLayer);

  // Larger, thicker physical casino chips (~1.3x presence vs v2), optimized radial segments + felt contact shadows
  const chipGeo = new CylinderGeometry(0.082, 0.082, 0.019, 18);
  const shadowGeo = new PlaneGeometry(0.26, 0.26);
  const shadowMat = new MeshBasicMaterial({
    map: textures?.cardShadowMap ?? null,
    color: 0x000000,
    transparent: true,
    opacity: textures?.cardShadowMap ? 0.48 : 0,
    depthWrite: false
  });

  const denomResources = new Map<
    number,
    {
      topTex: Texture;
      edgeTex: Texture;
      topMat: MeshStandardMaterial;
      edgeMat: MeshStandardMaterial;
    }
  >();

  for (const denom of CHIP_DENOMS) {
    const topTex = createChipTopTexture(denom, maxAnisotropy);
    const edgeTex = createChipEdgeTexture(denom, maxAnisotropy);
    denomResources.set(denom.value, {
      topTex,
      edgeTex,
      topMat: new MeshStandardMaterial({
        map: topTex,
        roughness: 0.36,
        metalness: denom.value === 100 ? 0.28 : 0.08
      }),
      edgeMat: new MeshStandardMaterial({
        map: edgeTex,
        roughness: 0.42,
        metalness: denom.value === 100 ? 0.22 : 0.10
      })
    });
  }

  const buildStackGroup = (amount: number): Group => {
    const stack = new Group();
    if (amount <= 0) return stack;

    const chips = decomposeChips(amount);
    const columns =
      chips.length > 14 ? 3 : chips.length > 8 ? 2 : 1;

    for (let c = 0; c < columns; c++) {
      const colShadow = new Mesh(shadowGeo, shadowMat);
      colShadow.rotation.x = -Math.PI / 2;
      const colOffX = columns === 1 ? 0 : (c - (columns - 1) / 2) * 0.18;
      const colOffZ = columns === 3 && c === 1 ? -0.11 : 0;
      colShadow.position.set(colOffX, 0.002, colOffZ);
      stack.add(colShadow);
    }

    const colCounts = new Array<number>(columns).fill(0);
    chips.forEach((denom, idx) => {
      const colIdx = idx % columns;
      const row = colCounts[colIdx] ?? 0;
      colCounts[colIdx] = row + 1;

      const res = denomResources.get(denom.value)!;
      const chip = new Mesh(chipGeo, [res.edgeMat, res.topMat, res.topMat]);
      const colOffX = columns === 1 ? 0 : (colIdx - (columns - 1) / 2) * 0.18;
      const colOffZ = columns === 3 && colIdx === 1 ? -0.11 : 0;
      chip.position.set(
        colOffX + Math.sin(idx * 1.9) * 0.004,
        0.01 + row * 0.0195,
        colOffZ + Math.cos(idx * 2.3) * 0.004
      );
      chip.rotation.y = idx * 0.45;
      chip.castShadow = false;
      chip.receiveShadow = true;
      stack.add(chip);
    });

    return stack;
  };

  // Shared InstancedMesh batch for ALL bankroll chip stacks (5 draw calls instead of ~200+!)
  const MAX_BANKROLL_CHIPS_PER_DENOM = 144;
  const MAX_BANKROLL_SHADOWS = 64;
  const bankrollInstLayer = new Group();
  group.add(bankrollInstLayer);

  const bankrollInstByDenom = new Map<number, InstancedMesh>();
  for (const denom of CHIP_DENOMS) {
    const res = denomResources.get(denom.value)!;
    const inst = new InstancedMesh(
      chipGeo,
      [res.edgeMat, res.topMat, res.topMat],
      MAX_BANKROLL_CHIPS_PER_DENOM
    );
    inst.count = 0;
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = true;
    bankrollInstLayer.add(inst);
    bankrollInstByDenom.set(denom.value, inst);
  }
  const bankrollShadowInst = new InstancedMesh(
    shadowGeo,
    shadowMat,
    MAX_BANKROLL_SHADOWS
  );
  bankrollShadowInst.count = 0;
  bankrollShadowInst.frustumCulled = false;
  bankrollInstLayer.add(bankrollShadowInst);

  const tmpPos = new Vector3();
  const tmpEuler = new Euler();
  const tmpQuat = new Quaternion();
  const tmpScale = new Vector3();
  const tmpLocalMat = new Matrix4();
  const tmpParentMat = new Matrix4();
  const tmpWorldMat = new Matrix4();

  const updateBankrollInstances = (
    bankrolls: ReadonlyArray<{
      anchor: FeltAnchor;
      amount: number;
      yaw: number;
    }>
  ) => {
    const counts = new Map<number, number>();
    for (const denom of CHIP_DENOMS) {
      counts.set(denom.value, 0);
    }
    let shadowCount = 0;

    for (const stack of bankrolls) {
      const cols = decomposeBankrollColumns(stack.amount);
      if (cols.length === 0) continue;

      tmpEuler.set(0, stack.yaw, 0);
      tmpQuat.setFromEuler(tmpEuler);
      tmpPos.set(stack.anchor.x, 0, stack.anchor.z);
      tmpScale.set(1, 1, 1);
      tmpParentMat.compose(tmpPos, tmpQuat, tmpScale);

      for (let i = 0; i < cols.length; i++) {
        const col = cols[i]!;
        const denom = col.denom;
        const colRows = col.rows;
        const t = cols.length > 1 ? i - (cols.length - 1) / 2 : 0;
        const colX = t * 0.102;
        const colZ = Math.abs(t) * 0.022 - (i % 2 === 0 ? 0.018 : -0.014);

        if (shadowCount < MAX_BANKROLL_SHADOWS) {
          tmpEuler.set(-Math.PI / 2, 0, 0);
          tmpQuat.setFromEuler(tmpEuler);
          tmpPos.set(colX, 0.002, colZ);
          tmpScale.setScalar(0.70);
          tmpLocalMat.compose(tmpPos, tmpQuat, tmpScale);
          tmpWorldMat.multiplyMatrices(tmpParentMat, tmpLocalMat);
          bankrollShadowInst.setMatrixAt(shadowCount, tmpWorldMat);
          shadowCount += 1;
        }

        const inst = bankrollInstByDenom.get(denom.value);
        if (!inst) continue;
        for (let r = 0; r < colRows; r++) {
          const curIdx = counts.get(denom.value) ?? 0;
          if (curIdx >= MAX_BANKROLL_CHIPS_PER_DENOM) break;
          tmpEuler.set(0, (r + denom.value) * 0.42, 0);
          tmpQuat.setFromEuler(tmpEuler);
          tmpPos.set(
            colX + Math.sin(r * 2.1 + colX * 10) * 0.003,
            0.009 + r * 0.0165,
            colZ + Math.cos(r * 1.7 + colZ * 10) * 0.003
          );
          tmpScale.setScalar(0.68);
          tmpLocalMat.compose(tmpPos, tmpQuat, tmpScale);
          tmpWorldMat.multiplyMatrices(tmpParentMat, tmpLocalMat);
          inst.setMatrixAt(curIdx, tmpWorldMat);
          counts.set(denom.value, curIdx + 1);
        }
      }
    }

    for (const [denomVal, inst] of bankrollInstByDenom.entries()) {
      inst.count = counts.get(denomVal) ?? 0;
      inst.instanceMatrix.needsUpdate = true;
    }
    bankrollShadowInst.count = shadowCount;
    bankrollShadowInst.instanceMatrix.needsUpdate = true;
  };

  const staticStacks = new Map<
    string,
    { amount: number; group: Group }
  >();
  const seenAnimIds = new Set<string>();
  const flights: ActiveChipFlight[] = [];

  return {
    group,
    setStaticStacks(stacks) {
      const activeBetIds = new Set<string>();
      const bankrolls: Array<{
        anchor: FeltAnchor;
        amount: number;
        yaw: number;
      }> = [];

      for (const s of stacks) {
        if (s.amount <= 0) continue;
        const kind = s.kind ?? "bet";
        if (kind === "bankroll") {
          bankrolls.push({
            anchor: s.anchor,
            amount: s.amount,
            yaw: s.yaw ?? 0
          });
          continue;
        }
        activeBetIds.add(s.id);
        const existing = staticStacks.get(s.id);
        if (existing && existing.amount === s.amount) {
          existing.group.position.set(s.anchor.x, 0, s.anchor.z);
          existing.group.rotation.y = s.yaw ?? 0;
          continue;
        }
        if (existing) {
          staticLayer.remove(existing.group);
          staticStacks.delete(s.id);
        }
        const stackGroup = buildStackGroup(s.amount);
        stackGroup.position.set(s.anchor.x, 0, s.anchor.z);
        stackGroup.rotation.y = s.yaw ?? 0;
        staticLayer.add(stackGroup);
        staticStacks.set(s.id, { amount: s.amount, group: stackGroup });
      }

      for (const [id, entry] of staticStacks.entries()) {
        if (!activeBetIds.has(id)) {
          staticLayer.remove(entry.group);
          staticStacks.delete(id);
        }
      }
      updateBankrollInstances(bankrolls);
    },
    queueAnimations(animations, reducedMotion) {
      for (const anim of animations) {
        if (seenAnimIds.has(anim.id)) continue;
        seenAnimIds.add(anim.id);
        if (seenAnimIds.size > 160) {
          const oldest = seenAnimIds.values().next().value;
          if (oldest) seenAnimIds.delete(oldest);
        }
        if (reducedMotion || anim.amount <= 0) continue;

        const stackGroup = buildStackGroup(anim.amount);
        stackGroup.position.set(anim.from.x, 0.012, anim.from.z);
        flightLayer.add(stackGroup);
        flights.push({
          group: stackGroup,
          from: anim.from,
          to: anim.to,
          elapsed: 0,
          duration: anim.kind === "payout" ? 0.68 : 0.52,
          arcHeight: anim.kind === "payout" ? 0.13 : 0.09
        });
      }
    },
    tick(dt, reducedMotion) {
      for (let i = flights.length - 1; i >= 0; i--) {
        const f = flights[i]!;
        if (reducedMotion) {
          flightLayer.remove(f.group);
          flights.splice(i, 1);
          continue;
        }
        f.elapsed += dt;
        const raw = Math.min(1, f.elapsed / f.duration);
        const e = easeInOutQuad(raw);
        f.group.position.set(
          f.from.x + (f.to.x - f.from.x) * e,
          0.012 + Math.sin(raw * Math.PI) * f.arcHeight,
          f.from.z + (f.to.z - f.from.z) * e
        );
        if (raw >= 1) {
          flightLayer.remove(f.group);
          flights.splice(i, 1);
        }
      }
    },
    dispose() {
      for (const entry of staticStacks.values()) {
        staticLayer.remove(entry.group);
      }
      staticStacks.clear();
      for (const inst of bankrollInstByDenom.values()) {
        bankrollInstLayer.remove(inst);
        inst.dispose();
      }
      bankrollInstByDenom.clear();
      bankrollInstLayer.remove(bankrollShadowInst);
      bankrollShadowInst.dispose();
      for (const f of flights) {
        flightLayer.remove(f.group);
      }
      flights.length = 0;
      for (const res of denomResources.values()) {
        res.topTex.dispose();
        res.edgeTex.dispose();
        res.topMat.dispose();
        res.edgeMat.dispose();
      }
      denomResources.clear();
      chipGeo.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
    }
  };
}
