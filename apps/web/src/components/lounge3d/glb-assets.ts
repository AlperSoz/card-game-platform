import { Group, Mesh } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export interface LoungeGlbAssets {
  clubChair: Group | null;
  characterBust: Group | null;
  headHuman: Group | null;
  headFox: Group | null;
  headDoberman: Group | null;
  headPanther: Group | null;
  hairStyles: Group | null;
  loungeRoom: Group | null;
  fpHands: Group | null;
  /** Optional high-detail custom actor GLBs (e.g. from scripts/blender/import_meshy.py). */
  customActors: Record<string, Group>;
}

const MODEL_BASE = "/models/lounge";

let cachedPromise: Promise<LoungeGlbAssets | null> | null = null;
let cachedAssets: LoungeGlbAssets | null = null;

function canUseGlbLoader(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof document !== "undefined" &&
    typeof fetch === "function"
  );
}

function loadOne(loader: GLTFLoader, url: string): Promise<Group> {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (gltf) => resolve(gltf.scene),
      undefined,
      (err) => reject(err)
    );
  });
}

function fulfilledOrNull(res: PromiseSettledResult<Group>): Group | null {
  return res.status === "fulfilled" ? res.value : null;
}

async function loadOptionalCustomActors(
  loader: GLTFLoader
): Promise<Record<string, Group>> {
  const map: Record<string, Group> = {};
  try {
    const res = await fetch(`${MODEL_BASE}/custom/manifest.json`);
    if (!res.ok) return map;
    const json = (await res.json()) as { actors?: Record<string, unknown> };
    const entries = Object.entries(json.actors ?? {}).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === "string" &&
        /^\/models\/[a-z0-9/_-]+\.glb$/i.test(entry[1]) &&
        !entry[1].includes("..") &&
        !entry[1].includes("//")
    );
    if (entries.length === 0) return map;
    const loaded = await Promise.allSettled(
      entries.map(([, url]) => loadOne(loader, url))
    );
    entries.forEach(([slot, url], idx) => {
      const item = loaded[idx];
      if (item && item.status === "fulfilled") {
        map[slot] = item.value;
      } else if (item && item.status === "rejected") {
        console.warn(`[lounge3d] Failed to load custom actor ${slot} (${url}):`, item.reason);
      }
    });
  } catch {
    // No custom overrides installed — zero impact on built-in models
  }
  return map;
}

/**
 * Loads and caches all Blender-generated `.glb` prototypes once per session using
 * `Promise.allSettled` so one transient asset failure never drops the other 8 models.
 * Also supports optional Meshy AI custom actor overrides declared in `custom/manifest.json`.
 */
export function loadLoungeGlbAssets(): Promise<LoungeGlbAssets | null> {
  if (cachedAssets) return Promise.resolve(cachedAssets);
  if (!canUseGlbLoader()) return Promise.resolve(null);
  if (cachedPromise) return cachedPromise;

  const loader = new GLTFLoader();
  cachedPromise = Promise.all([
    Promise.allSettled([
      loadOne(loader, `${MODEL_BASE}/club-chair.glb`),
      loadOne(loader, `${MODEL_BASE}/character-bust.glb`),
      loadOne(loader, `${MODEL_BASE}/head-human.glb`),
      loadOne(loader, `${MODEL_BASE}/head-fox.glb`),
      loadOne(loader, `${MODEL_BASE}/head-doberman.glb`),
      loadOne(loader, `${MODEL_BASE}/head-panther.glb`),
      loadOne(loader, `${MODEL_BASE}/hair-styles.glb`),
      loadOne(loader, `${MODEL_BASE}/lounge-room.glb`),
      loadOne(loader, `${MODEL_BASE}/fp-hands.glb`)
    ]),
    loadOptionalCustomActors(loader)
  ])
    .then(([results, customActors]) => {
      const modelNames = [
        "club-chair.glb",
        "character-bust.glb",
        "head-human.glb",
        "head-fox.glb",
        "head-doberman.glb",
        "head-panther.glb",
        "hair-styles.glb",
        "lounge-room.glb",
        "fp-hands.glb"
      ];
      results.forEach((r, i) => {
        if (r.status === "rejected") {
          console.warn(`[lounge3d] Failed to load ${modelNames[i]}:`, r.reason);
        }
      });
      const assets: LoungeGlbAssets = {
        clubChair: fulfilledOrNull(results[0]!),
        characterBust: fulfilledOrNull(results[1]!),
        headHuman: fulfilledOrNull(results[2]!),
        headFox: fulfilledOrNull(results[3]!),
        headDoberman: fulfilledOrNull(results[4]!),
        headPanther: fulfilledOrNull(results[5]!),
        hairStyles: fulfilledOrNull(results[6]!),
        loungeRoom: fulfilledOrNull(results[7]!),
        fpHands: fulfilledOrNull(results[8]!),
        customActors
      };
      const anyLoaded = results.some((r) => r.status === "fulfilled");
      if (anyLoaded) {
        cachedAssets = assets;
      } else {
        cachedPromise = null;
      }
      return assets;
    })
    .catch(() => {
      cachedPromise = null;
      return null;
    });

  return cachedPromise;
}

export function getCachedLoungeGlbAssets(): LoungeGlbAssets | null {
  return cachedAssets;
}

/**
 * Schedules a non-blocking background preload of Blender `.glb` prototypes
 * (e.g. when entering a lobby) so 3D Lounge mounts without a fallback-to-GLB rebuild hitch.
 */
export function preloadLoungeGlbAssets(): void {
  if (cachedAssets || cachedPromise || !canUseGlbLoader()) return;
  const run = () => {
    void loadLoungeGlbAssets();
  };
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(run, { timeout: 1500 });
  } else {
    globalThis.setTimeout(run, 120);
  }
}

/**
 * Clones a cached GLB scene tree while SHARING GPU `BufferGeometry` buffers across instances.
 * Materials are cloned only when requested (for per-seat dynamic cosmetic recoloring).
 */
export function cloneSharedGlb(
  proto: Group,
  options?: { cloneMaterials?: boolean }
): Group {
  const clone = proto.clone(true);
  if (options?.cloneMaterials) {
    clone.traverse((obj) => {
      if (obj instanceof Mesh) {
        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map((m) => m.clone());
        } else if (obj.material) {
          obj.material = obj.material.clone();
        }
      }
    });
  }
  return clone;
}
