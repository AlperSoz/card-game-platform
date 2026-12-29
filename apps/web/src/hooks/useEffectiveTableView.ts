import { useEffect, useState } from "react";
import type { TableViewMode, TableViewPreference } from "../config/themes.js";
import { useAppStore } from "../store/useAppStore.js";

export interface EffectiveTableViewState {
  effectiveView: TableViewMode;
  preference: TableViewPreference;
  canUseLounge3d: boolean;
  isNarrowMobile: boolean;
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
  isTabletOrUp: boolean,
  isDesktop: boolean
): TableViewMode {
  // Narrow mobile (< 768px) always stays Classic Top-Down for hand legibility.
  if (!isTabletOrUp) return "classic";
  if (preference === "lounge-3d") return "lounge-3d";
  if (preference === "classic") return "classic";
  // "auto": desktop (>= 1024px) defaults to 3D Lounge; tablet defaults to Classic.
  return isDesktop ? "lounge-3d" : "classic";
}

function readEffectiveWidth(): number {
  if (typeof window === "undefined") {
    return 1024;
  }
  const inner = window.innerWidth || 0;
  const client = document.documentElement?.clientWidth || 0;
  if (inner > 0 && client > 0) return Math.min(inner, client);
  return inner || client || 1024;
}

export function useEffectiveTableView(): EffectiveTableViewState {
  const preference = useAppStore((s) => s.tableViewPreference);
  const [isTabletOrUp, setIsTabletOrUp] = useState<boolean>(() => {
    const w = readEffectiveWidth();
    return w >= 768 && readMediaMatch("(min-width: 768px)", true);
  });
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    const w = readEffectiveWidth();
    return w >= 1024 && readMediaMatch("(min-width: 1024px)", true);
  });

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    const update = () => {
      const w = readEffectiveWidth();
      setIsTabletOrUp(w >= 768 && readMediaMatch("(min-width: 768px)", true));
      setIsDesktop(w >= 1024 && readMediaMatch("(min-width: 1024px)", true));
    };
    update();

    const mqTablet = window.matchMedia?.("(min-width: 768px)");
    const mqDesktop = window.matchMedia?.("(min-width: 1024px)");
    mqTablet?.addEventListener?.("change", update);
    mqDesktop?.addEventListener?.("change", update);
    window.addEventListener("resize", update);
    return () => {
      mqTablet?.removeEventListener?.("change", update);
      mqDesktop?.removeEventListener?.("change", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  return {
    effectiveView: resolveEffectiveTableView(preference, isTabletOrUp, isDesktop),
    preference,
    canUseLounge3d: isTabletOrUp,
    isNarrowMobile: !isTabletOrUp,
    isDesktop
  };
}
