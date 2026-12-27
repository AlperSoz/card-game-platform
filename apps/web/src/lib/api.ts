import type { GameDefinition } from "@talo/engine";
import {
  AdminListUsersResponseSchema,
  AdminUserSummarySchema,
  AuthSessionProfileResponseSchema,
  CosmeticCatalogItemSchema,
  CreateGuestSessionResponseSchema,
  FriendsListResponseSchema,
  ListLobbiesResponseSchema,
  ListMatchResultsResponseSchema,
  ListPresetsResponseSchema,
  MatchResultRecordSchema,
  PresetRecordSchema,
  ProfileMeResponseSchema,
  PublicPlayerProfileResponseSchema,
  RotateRecoveryCodeResponseSchema,
  TogglePresetLikeResponseSchema,
  UpdateProfileResponseSchema,
  type AdminUserSummary,
  type AuthSessionProfileResponse,
  type ChangePasswordRequest,
  type CosmeticCatalogItem,
  type CreateGuestSessionResponse,
  type FriendsListResponse,
  type LoginAccountRequest,
  type MatchResultRecord,
  type PresetRecord,
  type PresetSummary,
  type ProfileMeResponse,
  type PublicLobbySummary,
  type PublicPlayerProfileResponse,
  type RegisterAccountRequest,
  type ResetPasswordRequest,
  type RotateRecoveryCodeResponse,
  type TogglePresetLikeResponse,
  type UpdateProfileRequest,
  type UpdateProfileResponse,
  type UserRole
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

function buildHeaders(
  token?: string | null,
  withJson = false
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) {
    headers["Content-Type"] = "application/json";
  }
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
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
      headers: buildHeaders(null, true),
      body: JSON.stringify({ displayName })
    }
  );
}

export async function registerAccountApi(
  input: RegisterAccountRequest,
  upgradeToken?: string | null
): Promise<AuthSessionProfileResponse> {
  return fetchJson(
    "/api/auth/register",
    (raw) => AuthSessionProfileResponseSchema.parse(raw),
    {
      method: "POST",
      headers: buildHeaders(upgradeToken, true),
      body: JSON.stringify(input)
    }
  );
}

export async function loginAccountApi(
  input: LoginAccountRequest
): Promise<AuthSessionProfileResponse> {
  return fetchJson(
    "/api/auth/login",
    (raw) => AuthSessionProfileResponseSchema.parse(raw),
    {
      method: "POST",
      headers: buildHeaders(null, true),
      body: JSON.stringify(input)
    }
  );
}

export async function getProfileMeApi(
  token: string
): Promise<ProfileMeResponse> {
  return fetchJson(
    "/api/profile/me",
    (raw) => ProfileMeResponseSchema.parse(raw),
    {
      method: "GET",
      headers: buildHeaders(token, false)
    }
  );
}

export async function updateProfileMeApi(
  patch: UpdateProfileRequest,
  token: string
): Promise<UpdateProfileResponse> {
  return fetchJson(
    "/api/profile/me",
    (raw) => UpdateProfileResponseSchema.parse(raw),
    {
      method: "PATCH",
      headers: buildHeaders(token, true),
      body: JSON.stringify(patch)
    }
  );
}

export async function changePasswordApi(
  input: ChangePasswordRequest,
  token: string
): Promise<{ changed: boolean; session?: CreateGuestSessionResponse }> {
  return fetchJson(
    "/api/profile/change-password",
    (raw) => raw as { changed: boolean; session?: CreateGuestSessionResponse },
    {
      method: "POST",
      headers: buildHeaders(token, true),
      body: JSON.stringify(input)
    }
  );
}

export async function resetPasswordApi(
  input: ResetPasswordRequest
): Promise<AuthSessionProfileResponse> {
  return fetchJson(
    "/api/auth/reset-password",
    (raw) => AuthSessionProfileResponseSchema.parse(raw),
    {
      method: "POST",
      headers: buildHeaders(null, true),
      body: JSON.stringify(input)
    }
  );
}

export async function rotateRecoveryCodeApi(
  token: string
): Promise<RotateRecoveryCodeResponse> {
  return fetchJson(
    "/api/profile/recovery-code",
    (raw) => RotateRecoveryCodeResponseSchema.parse(raw),
    {
      method: "POST",
      headers: buildHeaders(token, false)
    }
  );
}

export async function deleteMyAccountApi(
  password: string | undefined,
  token: string
): Promise<{ deleted: boolean }> {
  return fetchJson(
    "/api/profile/me",
    (raw) => raw as { deleted: boolean },
    {
      method: "DELETE",
      headers: buildHeaders(token, true),
      body: JSON.stringify(password !== undefined ? { password } : {})
    }
  );
}

export async function adminListUsersApi(
  token: string
): Promise<AdminUserSummary[]> {
  const res = await fetchJson(
    "/api/admin/users",
    (raw) => AdminListUsersResponseSchema.parse(raw),
    {
      method: "GET",
      headers: buildHeaders(token, false)
    }
  );
  return res.users;
}

export async function adminUpdateUserRoleApi(
  playerId: string,
  role: UserRole,
  token: string
): Promise<AdminUserSummary> {
  return fetchJson(
    `/api/admin/users/${encodeURIComponent(playerId)}/role`,
    (raw) => {
      if (raw === null || typeof raw !== "object" || !("user" in raw)) {
        throw new Error("Missing user field");
      }
      return AdminUserSummarySchema.parse((raw as { user: unknown }).user);
    },
    {
      method: "PATCH",
      headers: buildHeaders(token, true),
      body: JSON.stringify({ role })
    }
  );
}

export async function adminDeleteUserApi(
  playerId: string,
  deletePresets: boolean,
  token: string
): Promise<{ deleted: boolean; playerId: string; deletePresets: boolean }> {
  return fetchJson(
    `/api/admin/users/${encodeURIComponent(playerId)}?deletePresets=${deletePresets ? "true" : "false"}`,
    (raw) =>
      raw as { deleted: boolean; playerId: string; deletePresets: boolean },
    {
      method: "DELETE",
      headers: buildHeaders(token, false)
    }
  );
}

export async function listPresetsApi(
  token?: string | null
): Promise<PresetSummary[]> {
  const res = await fetchJson(
    "/api/presets",
    (raw) => ListPresetsResponseSchema.parse(raw),
    token ? { headers: buildHeaders(token, false) } : undefined
  );
  return res.presets;
}

export async function getPresetApi(
  idOrCode: string,
  token?: string | null
): Promise<PresetRecord> {
  return fetchJson(
    `/api/presets/${encodeURIComponent(idOrCode)}`,
    (raw) => {
      if (raw === null || typeof raw !== "object" || !("preset" in raw)) {
        throw new Error("Missing preset field");
      }
      return PresetRecordSchema.parse((raw as { preset: unknown }).preset);
    },
    token ? { headers: buildHeaders(token, false) } : undefined
  );
}

export async function togglePresetLikeApi(
  presetId: string,
  token: string
): Promise<TogglePresetLikeResponse> {
  return fetchJson(
    `/api/presets/${encodeURIComponent(presetId)}/like`,
    (raw) => TogglePresetLikeResponseSchema.parse(raw),
    {
      method: "POST",
      headers: buildHeaders(token, false)
    }
  );
}

export async function fetchFriendsApi(
  token: string
): Promise<FriendsListResponse> {
  return fetchJson(
    "/api/friends",
    (raw) => FriendsListResponseSchema.parse(raw),
    {
      headers: buildHeaders(token, false)
    }
  );
}

export async function sendFriendRequestApi(
  username: string,
  token: string
): Promise<{ status: "pending" | "accepted" }> {
  return fetchJson(
    "/api/friends/request",
    (raw) => {
      if (raw === null || typeof raw !== "object" || !("status" in raw)) {
        throw new Error("Missing status field");
      }
      return {
        status:
          (raw as { status: string }).status === "accepted"
            ? "accepted"
            : "pending"
      };
    },
    {
      method: "POST",
      headers: buildHeaders(token, true),
      body: JSON.stringify({ username })
    }
  );
}

export async function acceptFriendRequestApi(
  requestId: string,
  token: string
): Promise<{ status: "accepted" }> {
  return fetchJson(
    `/api/friends/requests/${encodeURIComponent(requestId)}/accept`,
    () => ({ status: "accepted" as const }),
    {
      method: "POST",
      headers: buildHeaders(token, false)
    }
  );
}

export async function removeFriendApi(
  targetId: string,
  token: string
): Promise<{ removed: boolean }> {
  return fetchJson(
    `/api/friends/${encodeURIComponent(targetId)}`,
    () => ({ removed: true }),
    {
      method: "DELETE",
      headers: buildHeaders(token, false)
    }
  );
}

export async function fetchPlayerProfileApi(
  username: string,
  token?: string | null
): Promise<PublicPlayerProfileResponse> {
  return fetchJson(
    `/api/users/${encodeURIComponent(username.trim().replace(/^@/, ""))}/profile`,
    (raw) => PublicPlayerProfileResponseSchema.parse(raw),
    token ? { headers: buildHeaders(token, false) } : undefined
  );
}

export async function createPresetApi(
  definition: GameDefinition,
  token?: string | null
): Promise<{ preset: PresetRecord; newlyUnlocked: CosmeticCatalogItem[] }> {
  return fetchJson(
    "/api/presets",
    (raw) => {
      if (raw === null || typeof raw !== "object" || !("preset" in raw)) {
        throw new Error("Missing preset field");
      }
      const obj = raw as { preset: unknown; newlyUnlocked?: unknown };
      return {
        preset: PresetRecordSchema.parse(obj.preset),
        newlyUnlocked: CosmeticCatalogItemSchema.array()
          .default([])
          .parse(obj.newlyUnlocked)
      };
    },
    {
      method: "POST",
      headers: buildHeaders(token, true),
      body: JSON.stringify({ definition })
    }
  );
}

export async function updatePresetApi(
  id: string,
  definition: GameDefinition,
  token?: string | null
): Promise<PresetRecord> {
  return fetchJson(
    `/api/presets/${encodeURIComponent(id)}`,
    (raw) => {
      if (raw === null || typeof raw !== "object" || !("preset" in raw)) {
        throw new Error("Missing preset field");
      }
      return PresetRecordSchema.parse((raw as { preset: unknown }).preset);
    },
    {
      method: "PUT",
      headers: buildHeaders(token, true),
      body: JSON.stringify({ definition })
    }
  );
}

export async function deletePresetApi(
  id: string,
  token?: string | null
): Promise<{ deleted: boolean; id: string }> {
  return fetchJson(
    `/api/presets/${encodeURIComponent(id)}`,
    (raw) => {
      if (
        raw === null ||
        typeof raw !== "object" ||
        !("deleted" in raw) ||
        !("id" in raw)
      ) {
        throw new Error("Missing delete response fields");
      }
      return raw as { deleted: boolean; id: string };
    },
    {
      method: "DELETE",
      headers: buildHeaders(token, false)
    }
  );
}

export async function getPulseApi(): Promise<{
  activeHumanPlayers: number;
  openPublicRooms: number;
}> {
  return fetchJson("/api/pulse", (raw) => {
    const obj = (raw ?? {}) as {
      activeHumanPlayers?: unknown;
      openPublicRooms?: unknown;
    };
    return {
      activeHumanPlayers:
        typeof obj.activeHumanPlayers === "number" ? obj.activeHumanPlayers : 0,
      openPublicRooms:
        typeof obj.openPublicRooms === "number" ? obj.openPublicRooms : 0
    };
  });
}

export async function listLobbiesWithPulseApi(): Promise<{
  lobbies: PublicLobbySummary[];
  activeHumanPlayers: number;
}> {
  const res = await fetchJson("/api/lobbies", (raw) =>
    ListLobbiesResponseSchema.parse(raw)
  );
  return {
    lobbies: res.lobbies,
    activeHumanPlayers: res.activeHumanPlayers ?? 0
  };
}

export async function listLobbiesApi(): Promise<PublicLobbySummary[]> {
  const res = await listLobbiesWithPulseApi();
  return res.lobbies;
}

export async function listMatchResultsApi(options?: {
  presetId?: string | undefined;
  limit?: number | undefined;
  scope?: "all" | "mine" | undefined;
  token?: string | null | undefined;
}): Promise<MatchResultRecord[]> {
  const params = new URLSearchParams();
  if (options?.presetId && options.presetId !== "all") {
    params.set("presetId", options.presetId);
  }
  if (options?.scope === "mine") {
    params.set("scope", "mine");
  }
  params.set("limit", String(options?.limit ?? 100));
  const query = params.toString();
  const res = await fetchJson(
    `/api/matches/results${query ? `?${query}` : ""}`,
    (raw) => ListMatchResultsResponseSchema.parse(raw),
    options?.token
      ? { method: "GET", headers: buildHeaders(options.token, false) }
      : undefined
  );
  return res.results;
}

export async function getMatchResultApi(
  matchId: string
): Promise<MatchResultRecord> {
  return fetchJson(
    `/api/matches/results/${encodeURIComponent(matchId)}`,
    (raw) => {
      if (raw === null || typeof raw !== "object" || !("result" in raw)) {
        throw new Error("Missing result field");
      }
      return MatchResultRecordSchema.parse(
        (raw as { result: unknown }).result
      );
    }
  );
}
