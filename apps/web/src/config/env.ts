const rawServerUrl =
  (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim() ?? "";

export const SERVER_URL = rawServerUrl.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${SERVER_URL}${normalizedPath}`;
}

export function socketUrl(): string | undefined {
  return SERVER_URL.length > 0 ? SERVER_URL : undefined;
}
