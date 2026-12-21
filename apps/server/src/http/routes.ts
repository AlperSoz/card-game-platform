import { randomUUID } from "node:crypto";
import {
  AdminUpdateUserRoleRequestSchema,
  ChangePasswordRequestSchema,
  CreateGuestSessionRequestSchema,
  CreatePresetRequestSchema,
  DeleteMyAccountRequestSchema,
  LoginAccountRequestSchema,
  RegisterAccountRequestSchema,
  ResetPasswordRequestSchema,
  UpdatePresetRequestSchema,
  UpdateProfileRequestSchema,
  type AdminUserSummary,
  type MatchResultRecord
} from "@talo/protocol";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { ZodError, z } from "zod";
import {
  DUMMY_PASSWORD_HASH,
  generateRecoveryCode,
  hashPassword,
  normalizeRecoveryCode,
  verifyPassword
} from "../auth/passwords.js";
import {
  createGuestSession,
  createSessionForUser,
  extractBearerToken,
  extractSessionFromRequest,
  type SessionTokenPayload
} from "../auth/tokens.js";
import type { ServerConfig } from "../config.js";
import {
  CosmeticsServiceError,
  DEFAULT_EQUIPPED_COSMETICS,
  type CosmeticsService
} from "../cosmetics/cosmetics-service.js";
import {
  PresetServiceError,
  type PresetService
} from "../presets/preset-service.js";
import type { RoomManager } from "../rooms/room-manager.js";
import type { StorageRepository, StoredUserRecord } from "../storage/repository.js";

const MatchResultsQuerySchema = z.object({
  presetId: z.string().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional()
});

const AdminUsersQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  q: z.string().max(64).optional()
});

const GUEST_PRESET_QUOTA = 3;
const REGISTERED_PRESET_QUOTA = 25;

function formatZodError(error: ZodError): {
  code: string;
  message: string;
  issues: ZodError["issues"];
} {
  return {
    code: "VALIDATION_ERROR",
    message: error.issues
      .map((i) => `${i.path.join(".") || "body"}: ${i.message}`)
      .join("; "),
    issues: error.issues
  };
}

function redactMatchRecord(record: MatchResultRecord): MatchResultRecord {
  return {
    ...record,
    roomId: "hidden"
  };
}

export interface RouteDependencies {
  config: ServerConfig;
  storage: StorageRepository;
  presetService: PresetService;
  cosmeticsService: CosmeticsService;
  roomManager: RoomManager;
  onUserRevoked?: (playerId: string, reason: string) => void;
}

export function registerHttpRoutes(
  app: FastifyInstance,
  deps: RouteDependencies
): void {
  const { config, storage, presetService, cosmeticsService, roomManager } =
    deps;

  const rateCfg = (max: number, timeWindow: string) =>
    config.enableRateLimit
      ? { config: { rateLimit: { max, timeWindow } } }
      : {};

  const isConfiguredAdminUsername = (username: string | null): boolean => {
    if (!username) return false;
    return config.adminUsernames.includes(username.trim().toLowerCase());
  };

  const syncConfiguredAdminRole = (playerId: string): void => {
    const user = storage.getUserById(playerId);
    if (
      user &&
      user.accountKind === "registered" &&
      user.role !== "admin" &&
      user.adminDemotedAt === null &&
      isConfiguredAdminUsername(user.username)
    ) {
      storage.updateUserRole(playerId, "admin");
    }
  };

  const resolveActiveUser = (
    request: FastifyRequest
  ): { session: SessionTokenPayload; user: StoredUserRecord } | null => {
    const callerSession = extractSessionFromRequest(
      request,
      config.tokenSecret
    );
    if (!callerSession) return null;
    const user = storage.getUserById(callerSession.playerId);
    if (!user) return null;
    const tokenVersion = callerSession.tokenVersion ?? 1;
    if (tokenVersion !== user.tokenVersion) return null;
    return { session: callerSession, user };
  };

  const requireUser = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<{ session: SessionTokenPayload; user: StoredUserRecord } | null> => {
    const resolved = resolveActiveUser(request);
    if (!resolved) {
      void reply.code(401).send({
        code: "UNAUTHENTICATED",
        message: "Valid active Bearer session token required"
      });
      return null;
    }
    return resolved;
  };

  const requireAdmin = async (
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<{ session: SessionTokenPayload; user: StoredUserRecord } | null> => {
    const auth = await requireUser(request, reply);
    if (!auth) return null;
    syncConfiguredAdminRole(auth.user.playerId);
    const liveUser = storage.getUserById(auth.user.playerId);
    if (!liveUser || liveUser.role !== "admin") {
      void reply.code(403).send({
        code: "ADMIN_ONLY",
        message: "Administrator access is required"
      });
      return null;
    }
    return { session: auth.session, user: liveUser };
  };

  const toAdminSummary = (
    u: StoredUserRecord,
    matchCounts: Record<string, number>,
    presetCounts: Record<string, number>
  ): AdminUserSummary => ({
    playerId: u.playerId,
    username: u.username,
    displayName: u.displayName,
    accountKind: u.accountKind,
    role: u.role,
    presetCount: presetCounts[u.playerId] ?? 0,
    matchesPlayed: matchCounts[u.playerId] ?? 0,
    virtualBankroll: u.virtualBankroll,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt
  });

  app.get("/health", async (_request, reply) => {
    let dbOk = true;
    try {
      const maybePing = storage as StorageRepository & { ping?: () => boolean };
      if (typeof maybePing.ping === "function") {
        dbOk = maybePing.ping();
      }
    } catch {
      dbOk = false;
    }

    const payload = {
      status: dbOk ? "ok" : "degraded",
      uptimeSeconds: Math.floor(process.uptime()),
      activeRooms: roomManager.getActiveRoomCount(),
      activeHumanPlayers: roomManager.getActiveHumanPlayerCount?.() ?? 0
    };
    return reply.code(dbOk ? 200 : 503).send(payload);
  });

  app.post(
    "/api/sessions/guest",
    rateCfg(20, "15 minutes"),
    async (request, reply) => {
      const parsed = CreateGuestSessionRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      const session = createGuestSession(
        parsed.data.displayName,
        config.tokenSecret
      );
      storage.upsertGuestUser({
        playerId: session.playerId,
        displayName: session.displayName,
        defaultCosmetics: DEFAULT_EQUIPPED_COSMETICS
      });
      return reply.code(201).send(session);
    }
  );

  app.post(
    "/api/auth/register",
    rateCfg(10, "1 hour"),
    async (request, reply) => {
      const parsed = RegisterAccountRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      const bearer = extractBearerToken(request);
      let targetPlayerId = `usr_${randomUUID()}`;

      if (bearer !== null) {
        const callerSession = extractSessionFromRequest(
          request,
          config.tokenSecret
        );
        if (!callerSession) {
          return reply.code(401).send({
            code: "INVALID_TOKEN",
            message: "Authorization token is invalid or expired"
          });
        }
        const existingCaller = storage.getUserById(callerSession.playerId);
        if (existingCaller && (callerSession.tokenVersion ?? 1) !== existingCaller.tokenVersion) {
          return reply.code(401).send({
            code: "INVALID_TOKEN",
            message: "Authorization token has been revoked"
          });
        }
        if (existingCaller?.accountKind === "registered") {
          return reply.code(409).send({
            code: "ALREADY_REGISTERED",
            message: "This session is already linked to a registered account"
          });
        }
        targetPlayerId = callerSession.playerId;
      }

      const duplicate = storage.getUserByUsername(parsed.data.username);
      if (duplicate) {
        return reply.code(409).send({
          code: "USERNAME_TAKEN",
          message: `Username '@${parsed.data.username}' is already taken`
        });
      }

      const recoveryCode = generateRecoveryCode();
      const [passwordHash, recoveryCodeHash] = await Promise.all([
        hashPassword(parsed.data.password),
        hashPassword(normalizeRecoveryCode(recoveryCode))
      ]);

      try {
        storage.registerUser({
          playerId: targetPlayerId,
          username: parsed.data.username,
          passwordHash,
          recoveryCodeHash,
          displayName: parsed.data.displayName,
          defaultCosmetics: DEFAULT_EQUIPPED_COSMETICS
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("UNIQUE constraint failed")) {
          return reply.code(409).send({
            code: "USERNAME_TAKEN",
            message: `Username '@${parsed.data.username}' is already taken`
          });
        }
        throw err;
      }

      syncConfiguredAdminRole(targetPlayerId);
      const updatedUser = storage.getUserById(targetPlayerId)!;
      const { profile, catalog, newlyUnlocked } =
        cosmeticsService.buildProfileAndCatalog(targetPlayerId);
      const session = createSessionForUser(
        {
          playerId: profile.playerId,
          displayName: profile.displayName,
          accountKind: "registered",
          username: profile.username,
          role: profile.role,
          tokenVersion: updatedUser.tokenVersion
        },
        config.tokenSecret
      );

      return reply.code(201).send({
        session,
        profile,
        catalog,
        newlyUnlocked,
        recoveryCode
      });
    }
  );

  app.post(
    "/api/auth/login",
    rateCfg(15, "15 minutes"),
    async (request, reply) => {
      const parsed = LoginAccountRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      const user = storage.getUserByUsername(parsed.data.username);
      const hashToCheck =
        user && user.accountKind === "registered" && user.passwordHash
          ? user.passwordHash
          : DUMMY_PASSWORD_HASH;
      const passwordOk = await verifyPassword(parsed.data.password, hashToCheck);

      if (
        !user ||
        user.accountKind !== "registered" ||
        !user.passwordHash ||
        !passwordOk
      ) {
        return reply.code(401).send({
          code: "INVALID_CREDENTIALS",
          message: "Invalid username or password"
        });
      }

      syncConfiguredAdminRole(user.playerId);
      const liveUser = storage.getUserById(user.playerId)!;
      const { profile, catalog, newlyUnlocked } =
        cosmeticsService.buildProfileAndCatalog(user.playerId);
      const session = createSessionForUser(
        {
          playerId: profile.playerId,
          displayName: profile.displayName,
          accountKind: "registered",
          username: profile.username,
          role: profile.role,
          tokenVersion: liveUser.tokenVersion
        },
        config.tokenSecret
      );

      return reply.code(200).send({
        session,
        profile,
        catalog,
        newlyUnlocked
      });
    }
  );

  app.post(
    "/api/auth/reset-password",
    rateCfg(10, "15 minutes"),
    async (request, reply) => {
      const parsed = ResetPasswordRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      const user = storage.getUserByUsername(parsed.data.username);
      const hashToCheck =
        user && user.accountKind === "registered" && user.recoveryCodeHash
          ? user.recoveryCodeHash
          : DUMMY_PASSWORD_HASH;
      const codeOk = await verifyPassword(
        normalizeRecoveryCode(parsed.data.recoveryCode),
        hashToCheck
      );

      if (
        !user ||
        user.accountKind !== "registered" ||
        !user.recoveryCodeHash ||
        !codeOk
      ) {
        return reply.code(401).send({
          code: "INVALID_RECOVERY_CODE",
          message: "Invalid username or recovery code"
        });
      }

      const nextRecoveryCode = generateRecoveryCode();
      const [newPasswordHash, nextRecoveryHash] = await Promise.all([
        hashPassword(parsed.data.newPassword),
        hashPassword(normalizeRecoveryCode(nextRecoveryCode))
      ]);

      const updated = storage.updateUserPassword(user.playerId, newPasswordHash, {
        bumpTokenVersion: true,
        clearRecoveryCode: true
      });
      if (!updated) {
        return reply.code(404).send({
          code: "USER_NOT_FOUND",
          message: "Account not found"
        });
      }
      storage.setRecoveryCodeHash(user.playerId, nextRecoveryHash);
      deps.onUserRevoked?.(user.playerId, "Password was reset; please sign in again");

      const { profile, catalog, newlyUnlocked } =
        cosmeticsService.buildProfileAndCatalog(user.playerId);
      const session = createSessionForUser(
        {
          playerId: profile.playerId,
          displayName: profile.displayName,
          accountKind: "registered",
          username: profile.username,
          role: profile.role,
          tokenVersion: updated.tokenVersion
        },
        config.tokenSecret
      );

      return reply.code(200).send({
        session,
        profile,
        catalog,
        newlyUnlocked,
        recoveryCode: nextRecoveryCode
      });
    }
  );

  app.get("/api/profile/me", async (request, reply) => {
    const auth = await requireUser(request, reply);
    if (!auth) return;

    syncConfiguredAdminRole(auth.user.playerId);
    const { profile, catalog, newlyUnlocked } =
      cosmeticsService.buildProfileAndCatalog(auth.user.playerId);
    return { profile, catalog, newlyUnlocked };
  });

  app.patch("/api/profile/me", async (request, reply) => {
    const auth = await requireUser(request, reply);
    if (!auth) return;

    const parsed = UpdateProfileRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(formatZodError(parsed.error));
    }

    try {
      const nextCosmetics = parsed.data.equippedCosmetics
        ? cosmeticsService.validateEquippedCosmetics(
            auth.user.playerId,
            auth.user.equippedCosmetics,
            parsed.data.equippedCosmetics
          )
        : undefined;

      const patch: {
        displayName?: string | undefined;
        equippedCosmetics?: typeof nextCosmetics;
        favoritePresetIds?: string[] | undefined;
      } = {};
      if (parsed.data.displayName !== undefined) {
        patch.displayName = parsed.data.displayName;
      }
      if (nextCosmetics !== undefined) {
        patch.equippedCosmetics = nextCosmetics;
      }
      if (parsed.data.favoritePresetIds !== undefined) {
        const seen = new Set<string>();
        const normalized: string[] = [];
        for (const rawId of parsed.data.favoritePresetIds) {
          const trimmed = rawId.trim();
          if (trimmed.length > 0 && !seen.has(trimmed)) {
            seen.add(trimmed);
            normalized.push(trimmed);
          }
        }
        patch.favoritePresetIds = normalized;
      }

      const updated = storage.updateUserProfile(auth.user.playerId, patch);
      if (!updated) {
        return reply.code(404).send({
          code: "USER_NOT_FOUND",
          message: "Profile not found"
        });
      }

      const { profile, catalog } = cosmeticsService.buildProfileAndCatalog(
        updated.playerId
      );

      if (parsed.data.displayName !== undefined) {
        const refreshedSession = createSessionForUser(
          {
            playerId: profile.playerId,
            displayName: profile.displayName,
            accountKind: profile.accountKind,
            username: profile.username,
            role: profile.role,
            tokenVersion: updated.tokenVersion
          },
          config.tokenSecret
        );
        return { profile, catalog, session: refreshedSession };
      }

      return { profile, catalog };
    } catch (error) {
      if (error instanceof CosmeticsServiceError) {
        return reply.code(error.statusCode).send({
          code: error.code,
          message: error.message
        });
      }
      throw error;
    }
  });

  app.post(
    "/api/profile/change-password",
    rateCfg(10, "15 minutes"),
    async (request, reply) => {
      const auth = await requireUser(request, reply);
      if (!auth) return;

      const parsed = ChangePasswordRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      if (auth.user.accountKind !== "registered" || !auth.user.passwordHash) {
        return reply.code(400).send({
          code: "GUEST_ACCOUNT",
          message: "Only registered accounts have a password to change"
        });
      }

      const ok = await verifyPassword(
        parsed.data.currentPassword,
        auth.user.passwordHash
      );
      if (!ok) {
        return reply.code(401).send({
          code: "INVALID_CREDENTIALS",
          message: "Current password is incorrect"
        });
      }

      const nextHash = await hashPassword(parsed.data.newPassword);
      const updated = storage.updateUserPassword(auth.user.playerId, nextHash, {
        bumpTokenVersion: true
      });
      if (!updated) {
        return reply.code(404).send({
          code: "USER_NOT_FOUND",
          message: "Account not found"
        });
      }

      const refreshedSession = createSessionForUser(
        {
          playerId: updated.playerId,
          displayName: updated.displayName,
          accountKind: updated.accountKind,
          username: updated.username,
          role: updated.role,
          tokenVersion: updated.tokenVersion
        },
        config.tokenSecret
      );
      return { changed: true, session: refreshedSession };
    }
  );

  app.post(
    "/api/profile/recovery-code",
    rateCfg(10, "15 minutes"),
    async (request, reply) => {
      const auth = await requireUser(request, reply);
      if (!auth) return;

      if (auth.user.accountKind !== "registered") {
        return reply.code(400).send({
          code: "GUEST_ACCOUNT",
          message: "Only registered accounts have a recovery code"
        });
      }

      const recoveryCode = generateRecoveryCode();
      const recoveryHash = await hashPassword(normalizeRecoveryCode(recoveryCode));
      storage.setRecoveryCodeHash(auth.user.playerId, recoveryHash);
      return { recoveryCode };
    }
  );

  app.delete("/api/profile/me", async (request, reply) => {
    const auth = await requireUser(request, reply);
    if (!auth) return;

    const parsed = DeleteMyAccountRequestSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      return reply.code(400).send(formatZodError(parsed.error));
    }

    if (auth.user.accountKind === "registered") {
      if (
        !parsed.data.password ||
        !auth.user.passwordHash ||
        !(await verifyPassword(parsed.data.password, auth.user.passwordHash))
      ) {
        return reply.code(401).send({
          code: "INVALID_CREDENTIALS",
          message: "Please confirm your current password to delete your account"
        });
      }
    }

    storage.deleteUser(auth.user.playerId, { deletePresets: false });
    deps.onUserRevoked?.(auth.user.playerId, "Account deleted");
    return { deleted: true };
  });

  app.get("/api/admin/users", async (request, reply) => {
    const admin = await requireAdmin(request, reply);
    if (!admin) return;

    const parsedQuery = AdminUsersQuerySchema.safeParse(request.query ?? {});
    if (!parsedQuery.success) {
      return reply.code(400).send(formatZodError(parsedQuery.error));
    }

    const limit = parsedQuery.data.limit ?? 100;
    const offset = parsedQuery.data.offset ?? 0;
    const search = parsedQuery.data.q;

    const matchCounts = storage.listAllUserMatchCounts();
    const presetCounts = storage.listCustomPresetCountsByAuthor();
    const users = storage
      .listUsers({ limit, offset, search })
      .map((u) => toAdminSummary(u, matchCounts, presetCounts));
    const total = storage.countUsers(search);

    return { users, total, limit, offset };
  });

  app.patch<{ Params: { playerId: string } }>(
    "/api/admin/users/:playerId/role",
    async (request, reply) => {
      const admin = await requireAdmin(request, reply);
      if (!admin) return;

      const parsed = AdminUpdateUserRoleRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      const targetId = request.params.playerId;
      if (targetId === admin.user.playerId && parsed.data.role !== "admin") {
        return reply.code(400).send({
          code: "CANNOT_DEMOTE_SELF",
          message: "You cannot remove your own administrator role"
        });
      }

      const target = storage.getUserById(targetId);
      if (!target) {
        return reply.code(404).send({
          code: "USER_NOT_FOUND",
          message: `User '${targetId}' was not found`
        });
      }

      if (target.accountKind !== "registered" && parsed.data.role === "admin") {
        return reply.code(400).send({
          code: "GUEST_CANNOT_BE_ADMIN",
          message: "Only registered accounts can be promoted to admin"
        });
      }

      const updated = storage.updateUserRole(targetId, parsed.data.role, {
        markDemoted: parsed.data.role !== "admin"
      })!;
      storage.logAdminAction({
        actorPlayerId: admin.user.playerId,
        action: "user_role_updated",
        targetId,
        details: { previousRole: target.role, nextRole: parsed.data.role }
      });

      const matchCounts = storage.listAllUserMatchCounts();
      const presetCounts = storage.listCustomPresetCountsByAuthor();
      return { user: toAdminSummary(updated, matchCounts, presetCounts) };
    }
  );

  app.delete<{
    Params: { playerId: string };
    Querystring: { deletePresets?: string };
  }>("/api/admin/users/:playerId", async (request, reply) => {
    const admin = await requireAdmin(request, reply);
    if (!admin) return;

    const targetId = request.params.playerId;
    if (targetId === admin.user.playerId) {
      return reply.code(400).send({
        code: "CANNOT_DELETE_SELF",
        message: "Use Profile settings to delete your own account"
      });
    }

    const deletePresets = request.query.deletePresets === "true";
    const deleted = storage.deleteUser(targetId, { deletePresets });
    if (!deleted) {
      return reply.code(404).send({
        code: "USER_NOT_FOUND",
        message: `User '${targetId}' was not found`
      });
    }
    storage.logAdminAction({
      actorPlayerId: admin.user.playerId,
      action: "user_deleted",
      targetId,
      details: { deletePresets }
    });
    deps.onUserRevoked?.(targetId, "Account removed by administrator");
    return { deleted: true, playerId: targetId, deletePresets };
  });

  app.get("/api/presets", async () => {
    return { presets: presetService.listPresets() };
  });

  app.get<{ Params: { idOrCode: string } }>(
    "/api/presets/:idOrCode",
    async (request, reply) => {
      const preset = presetService.getPreset(request.params.idOrCode);
      if (!preset) {
        return reply.code(404).send({
          code: "PRESET_NOT_FOUND",
          message: `Preset '${request.params.idOrCode}' was not found`
        });
      }
      return { preset };
    }
  );

  app.post(
    "/api/presets",
    rateCfg(15, "1 hour"),
    async (request, reply) => {
      const auth = await requireUser(request, reply);
      if (!auth) return;

      const parsed = CreatePresetRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      syncConfiguredAdminRole(auth.user.playerId);
      const liveUser = storage.getUserById(auth.user.playerId)!;
      if (liveUser.role !== "admin") {
        const existingCount = storage.countCustomPresetsByAuthor(
          liveUser.playerId
        );
        const quota =
          liveUser.accountKind === "registered"
            ? REGISTERED_PRESET_QUOTA
            : GUEST_PRESET_QUOTA;
        if (existingCount >= quota) {
          return reply.code(403).send({
            code: "PRESET_QUOTA_EXCEEDED",
            message:
              liveUser.accountKind === "guest"
                ? `Guest accounts can save up to ${GUEST_PRESET_QUOTA} custom games. Create an account to save up to ${REGISTERED_PRESET_QUOTA}.`
                : `You have reached the maximum of ${REGISTERED_PRESET_QUOTA} saved custom games.`
          });
        }
      }

      const author = {
        playerId: liveUser.playerId,
        displayName: liveUser.displayName
      };

      try {
        const preset = presetService.createCustomPreset(
          parsed.data.definition,
          author
        );
        const newlyUnlocked = cosmeticsService.evaluateAndGrantUnlocks(
          author.playerId
        );
        return reply.code(201).send({ preset, newlyUnlocked });
      } catch (error) {
        if (error instanceof PresetServiceError) {
          return reply.code(error.statusCode).send({
            code: error.code,
            message: error.message
          });
        }
        throw error;
      }
    }
  );

  app.put<{ Params: { id: string } }>(
    "/api/presets/:id",
    rateCfg(30, "1 hour"),
    async (request, reply) => {
      const auth = await requireUser(request, reply);
      if (!auth) return;

      const parsed = UpdatePresetRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      syncConfiguredAdminRole(auth.user.playerId);
      const isAdmin = storage.getUserById(auth.user.playerId)?.role === "admin";

      try {
        const existing = presetService.getPreset(request.params.id);
        const updated = presetService.updateCustomPreset(
          request.params.id,
          parsed.data.definition,
          auth.user.playerId,
          isAdmin
        );
        if (!updated) {
          return reply.code(404).send({
            code: "PRESET_NOT_FOUND",
            message: `Custom preset '${request.params.id}' was not found`
          });
        }
        if (isAdmin && existing && existing.authorPlayerId !== auth.user.playerId) {
          storage.logAdminAction({
            actorPlayerId: auth.user.playerId,
            action: "preset_updated",
            targetId: request.params.id,
            details: { ownerPlayerId: existing.authorPlayerId }
          });
        }
        return { preset: updated };
      } catch (error) {
        if (error instanceof PresetServiceError) {
          return reply.code(error.statusCode).send({
            code: error.code,
            message: error.message
          });
        }
        throw error;
      }
    }
  );

  app.delete<{ Params: { id: string } }>(
    "/api/presets/:id",
    rateCfg(30, "1 hour"),
    async (request, reply) => {
      const auth = await requireUser(request, reply);
      if (!auth) return;

      syncConfiguredAdminRole(auth.user.playerId);
      const isAdmin = storage.getUserById(auth.user.playerId)?.role === "admin";

      try {
        const existing = presetService.getPreset(request.params.id);
        const deleted = presetService.deleteCustomPreset(
          request.params.id,
          auth.user.playerId,
          isAdmin
        );
        if (!deleted) {
          return reply.code(404).send({
            code: "PRESET_NOT_FOUND",
            message: `Custom preset '${request.params.id}' was not found`
          });
        }
        if (isAdmin && existing && existing.authorPlayerId !== auth.user.playerId) {
          storage.logAdminAction({
            actorPlayerId: auth.user.playerId,
            action: "preset_deleted",
            targetId: request.params.id,
            details: { ownerPlayerId: existing.authorPlayerId }
          });
        }
        return { deleted: true, id: request.params.id };
      } catch (error) {
        if (error instanceof PresetServiceError) {
          return reply.code(error.statusCode).send({
            code: error.code,
            message: error.message
          });
        }
        throw error;
      }
    }
  );

  app.get("/api/lobbies", async () => {
    return { lobbies: roomManager.listPublicLobbies() };
  });

  app.get("/api/matches/results", async (request, reply) => {
    const parsed = MatchResultsQuerySchema.safeParse(request.query ?? {});
    if (!parsed.success) {
      return reply.code(400).send(formatZodError(parsed.error));
    }

    const queryOptions: { presetId?: string; limit?: number } = {};
    if (parsed.data.presetId !== undefined) {
      queryOptions.presetId = parsed.data.presetId;
    }
    if (parsed.data.limit !== undefined) {
      queryOptions.limit = parsed.data.limit;
    }

    return {
      results: storage.listMatchResults(queryOptions).map(redactMatchRecord)
    };
  });

  app.get<{ Params: { matchId: string } }>(
    "/api/matches/results/:matchId",
    async (request, reply) => {
      const record = storage.getMatchResult(request.params.matchId);
      if (!record) {
        return reply.code(404).send({
          code: "MATCH_RESULT_NOT_FOUND",
          message: `Match result '${request.params.matchId}' was not found`
        });
      }
      return { result: redactMatchRecord(record) };
    }
  );
}
