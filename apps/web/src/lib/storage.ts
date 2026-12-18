import { GuestSessionSchema, type GuestSession } from "@talo/protocol";
import { BRAND } from "../config/brand.js";

const SESSION_KEY = `${BRAND.storagePrefix}:session`;
const DISPLAY_NAME_KEY = `${BRAND.storagePrefix}:displayName`;

export function loadStoredSession(): GuestSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsedJson: unknown = JSON.parse(raw);
    const parsed = GuestSessionSchema.safeParse(parsedJson);
    if (!parsed.success) {
      window.sessionStorage.removeItem(SESSION_KEY);
      return null;
    }
    return parsed.data;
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
}

export function clearStoredSession(): void {
  try {
    window.sessionStorage.removeItem(SESSION_KEY);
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
