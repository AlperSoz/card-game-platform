import { useEffect, useState } from "react";
import type { TableViewMode, TableViewPreference } from "../config/themes.js";
import { useAppStore } from "../store/useAppStore.js";

export interface EffectiveTableViewState {
  effectiveView: TableViewMode;
  preference: TableViewPreference;
  canUseLounge3d: boolean;
  isNarrowMobile: boolean;
  isPortraitPhone: boolean;
  isMobileLandscape: boolean;
  isDesktop: boolean;
}

function readMediaMatch(query: string, fallback: boolean): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return fallback;
  }
  return window.matchMedia(query).matches;
}

export function resolveEffectiveTableView(
  preference: TableViewPreference,
  _isTabletOrUp: boolean,
  isDesktop: boolean
): TableViewMode {
  if (preference === "lounge-3d") return "lounge-3d";
  if (preference === "classic") return "classic";
  // "auto": desktop (>= 1024px) defaults to 3D Lounge; phones/tablets stay ultra-fast Classic by default
  // with 1-tap opt-in to 3D Lounge (landscape-only on phones).
  return isDesktop ? "lounge-3d" : "classic";
}

function readEffectiveViewport(): { width: number; height: number } {
  if (typeof window === "undefined") {
    return { width: 1024, height: 768 };
  }
  const innerW = window.innerWidth || 0;
  const clientW = document.documentElement?.clientWidth || 0;
  const width =
    innerW > 0 && clientW > 0 ? Math.min(innerW, clientW) : innerW || clientW || 1024;
  const height = window.innerHeight || document.documentElement?.clientHeight || 768;
  return { width, height };
}

export function useEffectiveTableView(): EffectiveTableViewState {
  const preference = useAppStore((s) => s.tableViewPreference);
  const [viewport, setViewport] = useState<{ width: number; height: number }>(() =>
    readEffectiveViewport()
  );

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const update = () => {
      setViewport(readEffectiveViewport());
    };
    update();

    const mqTablet = window.matchMedia?.("(min-width: 768px)");
    const mqDesktop = window.matchMedia?.("(min-width: 1024px)");
    const mqOrient = window.matchMedia?.("(orientation: landscape)");
    mqTablet?.addEventListener?.("change", update);
    mqDesktop?.addEventListener?.("change", update);
    mqOrient?.addEventListener?.("change", update);
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      mqTablet?.removeEventListener?.("change", update);
      mqDesktop?.removeEventListener?.("change", update);
      mqOrient?.removeEventListener?.("change", update);
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  const isTabletOrUp =
    viewport.width >= 768 && readMediaMatch("(min-width: 768px)", true);
  const isDesktop =
    viewport.width >= 1024 && readMediaMatch("(min-width: 1024px)", true);
  const isPortraitPhone =
    viewport.width < 768 && viewport.height > viewport.width;
  const isMobileLandscape =
    viewport.height <= 520 &&
    viewport.width > viewport.height &&
    viewport.width < 1024;

  return {
    effectiveView: resolveEffectiveTableView(preference, isTabletOrUp, isDesktop),
    preference,
    canUseLounge3d: true,
    isNarrowMobile: !isTabletOrUp,
    isPortraitPhone,
    isMobileLandscape,
    isDesktop
  };
}
