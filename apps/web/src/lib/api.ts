import {
  CreateGuestSessionResponseSchema,
  ListLobbiesResponseSchema,
  ListPresetsResponseSchema,
  PresetRecordSchema,
  type CreateGuestSessionResponse,
  type PresetRecord,
  type PresetSummary,
  type PublicLobbySummary
} from "@talo/protocol";
import { apiUrl } from "../config/env.js";

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function fetchJson<T>(
  path: string,
  parse: (raw: unknown) => T,
  init?: RequestInit
): Promise<T> {
  const response = await fetch(apiUrl(path), init);
  const rawBody: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const errObj =
      rawBody !== null && typeof rawBody === "object"
        ? (rawBody as { code?: unknown; message?: unknown })
        : {};
    const code =
      typeof errObj.code === "string" ? errObj.code : "HTTP_ERROR";
    const message =
      typeof errObj.message === "string"
        ? errObj.message
        : `Request failed with status ${response.status}`;
    throw new ApiClientError(code, message, response.status);
  }

  try {
    return parse(rawBody);
  } catch {
    throw new ApiClientError(
      "INVALID_RESPONSE",
      "Server returned an unexpected response payload",
      response.status
    );
  }
}

export async function createGuestSessionApi(
  displayName: string
): Promise<CreateGuestSessionResponse> {
  return fetchJson(
    "/api/sessions/guest",
    (raw) => CreateGuestSessionResponseSchema.parse(raw),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ displayName })
    }
  );
}

export async function listPresetsApi(): Promise<PresetSummary[]> {
  const res = await fetchJson("/api/presets", (raw) =>
    ListPresetsResponseSchema.parse(raw)
  );
  return res.presets;
}

export async function getPresetApi(idOrCode: string): Promise<PresetRecord> {
  return fetchJson(
    `/api/presets/${encodeURIComponent(idOrCode)}`,
    (raw) => {
      if (raw === null || typeof raw !== "object" || !("preset" in raw)) {
        throw new Error("Missing preset field");
      }
      return PresetRecordSchema.parse((raw as { preset: unknown }).preset);
    }
  );
}

export async function listLobbiesApi(): Promise<PublicLobbySummary[]> {
  const res = await fetchJson("/api/lobbies", (raw) =>
    ListLobbiesResponseSchema.parse(raw)
  );
  return res.lobbies;
}
