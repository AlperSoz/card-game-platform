import type { AvatarConfig } from "@talo/protocol";
import { getCardBack } from "../../config/themes.js";
import { RotateCcw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  ACESFilmicToneMapping,
  CylinderGeometry,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Scene,
  SpotLight,
  SRGBColorSpace,
  TorusGeometry,
  WebGLRenderer
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { AvatarPortrait } from "../avatar/AvatarPortrait.js";
import {
  buildProceduralSeatActor,
  updateSeatActorAnimation,
  type SeatActorRig
} from "./character-builder.js";
import {
  getCachedLoungeGlbAssets,
  loadLoungeGlbAssets,
  type LoungeGlbAssets
} from "./glb-assets.js";
import { createProceduralTextureSet } from "./procedural-textures.js";

export interface Avatar3DPreviewProps {
  avatar: AvatarConfig;
  className?: string | undefined;
}

/**
 * Interactive drag-to-orbit 3D Turntable Avatar Preview inside ThemePickerDrawer.
 * Reuses cached Blender `.glb` prototypes + `buildProceduralSeatActor` (zero duplicate downloads),
 * with automatic fallback to `AvatarPortrait` on jsdom / WebGL failure.
 */
export default function Avatar3DPreview({
  avatar,
  className = ""
}: Avatar3DPreviewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const avatarRef = useRef(avatar);
  useEffect(() => {
    avatarRef.current = avatar;
  }, [avatar]);
  const rebuildActorRef = useRef<(() => void) | null>(null);
  const orbitRef = useRef({
    yaw: 0.16,
    pitch: 0.04,
    swayPhase: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoSpinPausedUntil: 0
  });
  const requestRenderRef = useRef<(() => void) | null>(null);
  const didMountAvatarRef = useRef(false);
  const prevNonHairKeyRef = useRef(
    `${avatar.base}|${avatar.outfit}|${avatar.eyewear}|${avatar.jewelry}`
  );
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "low-power"
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    const maxPreviewDpr =
      typeof window !== "undefined" && window.innerWidth < 768 ? 1.15 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxPreviewDpr));
    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.domElement.className = "block h-full w-full cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]";
    renderer.domElement.setAttribute("tabindex", "0");
    renderer.domElement.setAttribute("role", "img");
    renderer.domElement.setAttribute(
      "aria-label",
      "3D avatar turntable preview. Drag or use Left and Right arrow keys to rotate."
    );
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const pmrem = new PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.28;
    roomEnv.dispose();

    const width = Math.max(container.clientWidth, 240);
    const height = Math.max(container.clientHeight, 200);
    renderer.setSize(width, height);

    const camera = new PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0, 0.54, 2.38);
    camera.lookAt(0, 0.42, 0);

    // Warm speakeasy studio 3-point lighting rig + crisp rim separation
    scene.add(new HemisphereLight(0xffe6c0, 0x1a1520, 0.78));
    const keyLight = new SpotLight(0xffe0a6, 10.2, 10, Math.PI * 0.36, 0.7, 1.3);
    keyLight.position.set(1.6, 2.2, 2.4);
    keyLight.target.position.set(0, 0.52, 0);
    scene.add(keyLight);
    scene.add(keyLight.target);

    const fillLight = new PointLight(0xd9b890, 2.6, 8, 1.5);
    fillLight.position.set(-1.8, 1.1, 1.8);
    scene.add(fillLight);

    const rimLight = new PointLight(0xeec67a, 5.6, 8, 1.3);
    rimLight.position.set(0, 1.45, -1.9);
    scene.add(rimLight);

    // Subtle walnut & brushed-brass studio plinth grounding the character
    const plinthGeo = new CylinderGeometry(0.46, 0.50, 0.08, 36);
    const plinthMat = new MeshStandardMaterial({
      color: 0x241913,
      roughness: 0.52,
      metalness: 0.08
    });
    const plinthMesh = new Mesh(plinthGeo, plinthMat);
    plinthMesh.position.set(0, -0.09, 0);
    scene.add(plinthMesh);

    const brassTrimGeo = new TorusGeometry(0.465, 0.012, 10, 48);
    const brassTrimMat = new MeshStandardMaterial({
      color: 0xe5b869,
      roughness: 0.24,
      metalness: 0.9
    });
    const brassTrimMesh = new Mesh(brassTrimGeo, brassTrimMat);
    brassTrimMesh.rotation.x = Math.PI / 2;
    brassTrimMesh.position.set(0, -0.052, 0);
    scene.add(brassTrimMesh);

    const textures = createProceduralTextureSet();
    let activeGlb: LoungeGlbAssets | null = getCachedLoungeGlbAssets();
    let actor: SeatActorRig | null = null;
    let disposed = false;

    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let reducedMotion = mq?.matches ?? false;

    let rafId = 0;
    let lastTime = performance.now();
    let lastRenderAt = 0;
    const startTime = lastTime;

    const renderOnce = () => {
      if (disposed || !actor) return;
      actor.root.rotation.y = orbitRef.current.yaw;
      actor.root.rotation.x = orbitRef.current.pitch;
      updateSeatActorAnimation(
        actor,
        {
          isCurrentTurn: false,
          isFoldedOrPassed: false,
          lookYawTarget: 0,
          lookPitchTarget: 0,
          reducedMotion: true
        },
        0.016,
        (performance.now() - startTime) / 1000
      );
      renderer.render(scene, camera);
    };
    requestRenderRef.current = renderOnce;

    const mountActor = () => {
      if (disposed) return;
      if (actor) {
        scene.remove(actor.root);
        actor.dispose();
        actor = null;
      }
      actor = buildProceduralSeatActor(avatarRef.current, {
        cardBackUrl: getCardBack("talo-gold-filigree").imageUrl,
        isDealer: false,
        handCount: 0,
        seed: 1.2,
        hideLowerBody: true,
        onTextureLoaded: () => renderOnce(),
        textures,
        glbAssets: activeGlb
      });
      actor.root.position.set(0, -0.05, 0);
      scene.add(actor.root);
      if (reducedMotion) {
        renderOnce();
      }
    };
    mountActor();
    rebuildActorRef.current = mountActor;

    if (!activeGlb) {
      void loadLoungeGlbAssets().then((loaded) => {
        if (disposed || !loaded) return;
        activeGlb = loaded;
        mountActor();
      });
    }

    const tick = (now: number) => {
      if (disposed || reducedMotion) {
        rafId = 0;
        return;
      }
      rafId = requestAnimationFrame(tick);
      if (document.hidden) {
        lastTime = now;
        return;
      }
      // Cap idle turntable sway to 30fps; full 60fps while actively dragging
      if (!orbitRef.current.dragging && now - lastRenderAt < 32) {
        return;
      }
      lastRenderAt = now;
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      if (
        !orbitRef.current.dragging &&
        now > orbitRef.current.autoSpinPausedUntil
      ) {
        orbitRef.current.swayPhase += dt * 0.65;
        const targetYaw = 0.16 + Math.sin(orbitRef.current.swayPhase) * 0.46;
        orbitRef.current.yaw +=
          (targetYaw - orbitRef.current.yaw) * Math.min(1, dt * 3.0);
      }

      if (actor) {
        actor.root.rotation.y = orbitRef.current.yaw;
        actor.root.rotation.x = orbitRef.current.pitch;
        updateSeatActorAnimation(
          actor,
          {
            isCurrentTurn: false,
            isFoldedOrPassed: false,
            lookYawTarget: 0,
            lookPitchTarget: 0,
            reducedMotion: false
          },
          dt,
          elapsed
        );
      }

      renderer.render(scene, camera);
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (reducedMotion) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        renderOnce();
      } else if (!rafId && !disposed) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };
    mq?.addEventListener?.("change", handleMotionChange);

    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const rect = entries[0]?.contentRect;
            if (!rect || rect.width <= 0 || rect.height <= 0) return;
            camera.aspect = rect.width / rect.height;
            camera.updateProjectionMatrix();
            renderer.setSize(rect.width, rect.height);
            if (reducedMotion) renderOnce();
          })
        : null;
    ro?.observe(container);

    const onPointerDown = (e: PointerEvent) => {
      orbitRef.current.dragging = true;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.autoSpinPausedUntil = performance.now() + 2500;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!orbitRef.current.dragging) return;
      const dx = e.clientX - orbitRef.current.lastX;
      const dy = e.clientY - orbitRef.current.lastY;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
      orbitRef.current.yaw += dx * 0.014;
      orbitRef.current.pitch = Math.max(
        -0.25,
        Math.min(0.28, orbitRef.current.pitch + dy * 0.008)
      );
      orbitRef.current.autoSpinPausedUntil = performance.now() + 2500;
      if (reducedMotion) renderOnce();
    };
    const onPointerUp = () => {
      orbitRef.current.dragging = false;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        orbitRef.current.yaw -= 0.22;
        orbitRef.current.autoSpinPausedUntil = performance.now() + 3000;
        if (reducedMotion) renderOnce();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        orbitRef.current.yaw += 0.22;
        orbitRef.current.autoSpinPausedUntil = performance.now() + 3000;
        if (reducedMotion) renderOnce();
      } else if (e.key === "Home") {
        e.preventDefault();
        orbitRef.current.yaw = 0.16;
        orbitRef.current.pitch = 0.04;
        if (reducedMotion) renderOnce();
      }
    };
    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);

    if (reducedMotion) {
      renderOnce();
    } else {
      rafId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      rebuildActorRef.current = null;
      requestRenderRef.current = null;
      if (rafId) cancelAnimationFrame(rafId);
      ro?.disconnect();
      mq?.removeEventListener?.("change", handleMotionChange);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      if (actor) {
        scene.remove(actor.root);
        actor.dispose();
        actor = null;
      }
      plinthGeo.dispose();
      plinthMat.dispose();
      brassTrimGeo.dispose();
      brassTrimMat.dispose();
      textures.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (!didMountAvatarRef.current) {
      didMountAvatarRef.current = true;
      return;
    }
    const nonHairKey = `${avatar.base}|${avatar.outfit}|${avatar.eyewear}|${avatar.jewelry}`;
    if (nonHairKey !== prevNonHairKeyRef.current) {
      prevNonHairKeyRef.current = nonHairKey;
      orbitRef.current.yaw = 0.16;
      orbitRef.current.pitch = 0.04;
      orbitRef.current.swayPhase = 0;
      orbitRef.current.autoSpinPausedUntil = performance.now() + 1800;
    }
    rebuildActorRef.current?.();
    requestRenderRef.current?.();
  }, [avatar]);

  if (webglFailed) {
    return (
      <div className={`flex items-center justify-center ${className}`}>
        <AvatarPortrait avatar={avatar} variant="bust" className="h-40 w-36" />
      </div>
    );
  }

  return (
    <div
      data-testid="avatar-3d-preview"
      className={`relative overflow-hidden rounded-xl border border-[var(--accent-primary)]/35 ${className}`}
      style={{
        background:
          "radial-gradient(ellipse 85% 75% at 50% 35%, rgba(62,42,26,0.68), rgba(14,15,18,0.96))"
      }}
    >
      <div ref={containerRef} className="h-full w-full" />
      <button
        type="button"
        onClick={() => {
          orbitRef.current.yaw = 0.16;
          orbitRef.current.pitch = 0.04;
          orbitRef.current.swayPhase = 0;
          orbitRef.current.autoSpinPausedUntil = performance.now() + 2500;
          requestRenderRef.current?.();
        }}
        title="Reset angle"
        aria-label="Reset 3D preview angle"
        className="absolute right-2 top-2 inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[#12141a]/80 text-[var(--text-muted)] backdrop-blur-sm transition hover:border-[var(--accent-primary)]/60 hover:text-[var(--accent-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)]"
      >
        <RotateCcw className="h-3.5 w-3.5" />
      </button>
      <span className="pointer-events-none absolute bottom-1.5 right-2 whitespace-nowrap rounded-full bg-black/55 px-2 py-0.5 text-[9px] font-medium text-[var(--text-muted)] backdrop-blur-sm">
        Drag to rotate 3D
      </span>
    </div>
  );
}
