import {
  AvatarConfigSchema,
  DEFAULT_AVATAR_CONFIG,
  GuestSessionSchema,
  type AvatarConfig,
  type GuestSession
} from "@talo/protocol";
import { BRAND } from "../config/brand.js";
import {
  isGraphicsQualityPreference,
  type GraphicsQualityPreference
} from "../config/graphics.js";
import {
  DEFAULT_THEME_PREFERENCES,
  isCardBackId,
  isCardFaceId,
  isTableFeltId,
  type TableViewPreference,
  type ThemePreferences
} from "../config/themes.js";

import {
  DEFAULT_SOUND_PREFERENCES,
  type SoundPreferences
} from "./sound.js";

const SESSION_KEY = `${BRAND.storagePrefix}:session`;
const ACCOUNT_SESSION_KEY = `${BRAND.storagePrefix}:accountSession`;
const DISPLAY_NAME_KEY = `${BRAND.storagePrefix}:displayName`;
const THEME_KEY = `${BRAND.storagePrefix}:theme`;
const TABLE_VIEW_KEY = `${BRAND.storagePrefix}:tableView`;
const GRAPHICS_QUALITY_KEY = `${BRAND.storagePrefix}:graphicsQuality`;
const AVATAR_KEY = `${BRAND.storagePrefix}:avatar`;
const SOUND_KEY = `${BRAND.storagePrefix}:sound`;
const FAVORITES_KEY = `${BRAND.storagePrefix}:favorites`;

function parseStoredSessionFrom(
  storage: Storage,
  key: string
): GuestSession | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  const parsedJson: unknown = JSON.parse(raw);
  const parsed = GuestSessionSchema.safeParse(parsedJson);
  if (!parsed.success) {
    storage.removeItem(key);
    return null;
  }
  return parsed.data;
}

export function loadStoredSession(): GuestSession | null {
  try {
    const tabSession = parseStoredSessionFrom(
      window.sessionStorage,
      SESSION_KEY
    );
    if (tabSession) return tabSession;
  } catch {
    // Ignore sessionStorage errors and try localStorage.
  }

  try {
    return parseStoredSessionFrom(window.localStorage, ACCOUNT_SESSION_KEY);
  } catch {
    return null;
  }
}

export function saveStoredSession(session: GuestSession): void {
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }

  try {
    if (session.accountKind === "registered") {
      window.localStorage.setItem(ACCOUNT_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // Ignore storage quota errors in restricted webviews.
  }
}

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // Ignore storage access errors.
  }
  try {
    window.localStorage.removeItem(ACCOUNT_SESSION_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

export function loadRememberedDisplayName(): string {
  try {
    return window.localStorage.getItem(DISPLAY_NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveRememberedDisplayName(displayName: string): void {
  try {
    window.localStorage.setItem(DISPLAY_NAME_KEY, displayName);
  } catch {
    // Ignore storage access errors.
  }
}

export function loadStoredThemePreferences(): ThemePreferences {
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    if (!raw) return { ...DEFAULT_THEME_PREFERENCES };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_THEME_PREFERENCES };
    }
    const candidate = parsed as Record<string, unknown>;
    return {
      feltId: isTableFeltId(candidate.feltId)
        ? candidate.feltId
        : DEFAULT_THEME_PREFERENCES.feltId,
      cardBackId: isCardBackId(candidate.cardBackId)
        ? candidate.cardBackId
        : DEFAULT_THEME_PREFERENCES.cardBackId,
      cardFaceId: isCardFaceId(candidate.cardFaceId)
        ? candidate.cardFaceId
        : DEFAULT_THEME_PREFERENCES.cardFaceId
    };
  } catch {
    return { ...DEFAULT_THEME_PREFERENCES };
  }
}

export function saveStoredThemePreferences(prefs: ThemePreferences): void {
  try {
    window.localStorage.setItem(THEME_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage access errors in restricted webviews.
  }
}

export function loadStoredTableViewPreference(): TableViewPreference {
  try {
    const raw = window.localStorage.getItem(TABLE_VIEW_KEY);
    if (raw === "classic" || raw === "lounge-3d" || raw === "auto") {
      return raw;
    }
    // Seamless migration from legacy CSS 2.5D prototype preference
    if (raw === "lounge-25d") {
      return "lounge-3d";
    }
    return "auto";
  } catch {
    return "auto";
  }
}

export function saveStoredTableViewPreference(pref: TableViewPreference): void {
  try {
    window.localStorage.setItem(TABLE_VIEW_KEY, pref);
  } catch {
    // Ignore storage access errors.
  }
}

export function loadStoredGraphicsQuality(): GraphicsQualityPreference {
  try {
    const raw = window.localStorage.getItem(GRAPHICS_QUALITY_KEY);
    return isGraphicsQualityPreference(raw) ? raw : "auto";
  } catch {
    return "auto";
  }
}

export function saveStoredGraphicsQuality(pref: GraphicsQualityPreference): void {
  try {
    window.localStorage.setItem(GRAPHICS_QUALITY_KEY, pref);
  } catch {
    // Ignore storage access errors.
  }
}

export function loadStoredAvatarConfig(): AvatarConfig {
  try {
    const raw = window.localStorage.getItem(AVATAR_KEY);
    if (!raw) return { ...DEFAULT_AVATAR_CONFIG };
    const parsedJson: unknown = JSON.parse(raw);
    const parsed = AvatarConfigSchema.safeParse(parsedJson);
    if (!parsed.success) return { ...DEFAULT_AVATAR_CONFIG };
    return parsed.data;
  } catch {
    return { ...DEFAULT_AVATAR_CONFIG };
  }
}

export function saveStoredAvatarConfig(avatar: AvatarConfig): void {
  try {
    window.localStorage.setItem(AVATAR_KEY, JSON.stringify(avatar));
  } catch {
    // Ignore storage access errors.
  }
}

export function loadStoredSoundPreferences(): SoundPreferences {
  try {
    const raw = window.localStorage.getItem(SOUND_KEY);
    if (!raw) return { ...DEFAULT_SOUND_PREFERENCES };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_SOUND_PREFERENCES };
    }
    const candidate = parsed as Record<string, unknown>;
    const muted =
      typeof candidate.muted === "boolean"
        ? candidate.muted
        : DEFAULT_SOUND_PREFERENCES.muted;
    const rawVolume = candidate.volume;
    const volume =
      typeof rawVolume === "number" && Number.isFinite(rawVolume)
        ? Math.max(0, Math.min(1, rawVolume))
        : DEFAULT_SOUND_PREFERENCES.volume;
    return { muted, volume };
  } catch {
    return { ...DEFAULT_SOUND_PREFERENCES };
  }
}

export function saveStoredSoundPreferences(prefs: SoundPreferences): void {
  try {
    window.localStorage.setItem(SOUND_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage access errors in restricted webviews.
  }
}

export function loadStoredFavoritePresetIds(): string[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (trimmed.length > 0 && !seen.has(trimmed)) {
          seen.add(trimmed);
          result.push(trimmed);
        }
      }
    }
    return result;
  } catch {
    return [];
  }
}

export function saveStoredFavoritePresetIds(ids: string[]): void {
  try {
    const deduped = Array.from(
      new Set(ids.map((id) => id.trim()).filter((id) => id.length > 0))
    );
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(deduped));
  } catch {
    // Ignore storage access errors in restricted webviews.
  }
}

export function readInviteCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("invite")?.trim().toUpperCase();
    if (!raw) return null;
    return raw.slice(0, 12);
  } catch {
    return null;
  }
}

export function clearInviteCodeFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("invite")) return;
    url.searchParams.delete("invite");
    const nextSearch = url.searchParams.toString();
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ""}${url.hash}`;
    window.history.replaceState(null, "", nextUrl);
  } catch {
    // Ignore history errors.
  }
}

export function buildInviteShareUrl(inviteCode: string): string {
  const normalized = inviteCode.trim().toUpperCase();
  const origin = window.location.origin;
  const path = window.location.pathname;
  return `${origin}${path}?invite=${encodeURIComponent(normalized)}`;
}

export function readPresetCodeFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("preset")?.trim();
    if (!raw) return null;
    return raw.slice(0, 64);
  } catch {
    return null;
  }
}

export function clearPresetCodeFromUrl(): void {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("preset")) return;
    url.searchParams.delete("preset");
    const nextSearch = url.searchParams.toString();
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ""}${url.hash}`;
    window.history.replaceState(null, "", nextUrl);
  } catch {
    // Ignore history errors.
  }
}

export function buildPresetShareUrl(shareCodeOrId: string): string {
  const normalized = shareCodeOrId.trim();
  const origin = window.location.origin;
  const path = window.location.pathname;
  return `${origin}${path}?preset=${encodeURIComponent(normalized)}`;
}

export async function shareUrlOrCopy(
  url: string,
  title: string,
  text: string
): Promise<"shared" | "copied" | "failed"> {
  const isTouchDevice =
    typeof window !== "undefined" &&
    (window.matchMedia?.("(pointer: coarse)").matches ?? false);
  if (isTouchDevice && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text, url });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "failed";
      }
      // Fall through to clipboard copy
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    return "failed";
  }
}
