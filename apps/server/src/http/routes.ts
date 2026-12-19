import { randomUUID } from "node:crypto";
import {
  CreateGuestSessionRequestSchema,
  CreatePresetRequestSchema,
  LoginAccountRequestSchema,
  RegisterAccountRequestSchema,
  UpdatePresetRequestSchema,
  UpdateProfileRequestSchema
} from "@talo/protocol";
import type { FastifyInstance } from "fastify";
import { ZodError, z } from "zod";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import {
  createGuestSession,
  createSessionForUser,
  extractBearerToken,
  extractSessionFromRequest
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
import type { StorageRepository } from "../storage/repository.js";

const MatchResultsQuerySchema = z.object({
  presetId: z.string().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional()
});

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

export interface RouteDependencies {
  config: ServerConfig;
  storage: StorageRepository;
  presetService: PresetService;
  cosmeticsService: CosmeticsService;
  roomManager: RoomManager;
}

export function registerHttpRoutes(
  app: FastifyInstance,
  deps: RouteDependencies
): void {
  const { config, storage, presetService, cosmeticsService, roomManager } =
    deps;

  app.get("/health", async () => {
    return {
      status: "ok",
      uptimeSeconds: Math.floor(process.uptime()),
      activeRooms: roomManager.getActiveRoomCount()
    };
  });

  app.post("/api/sessions/guest", async (request, reply) => {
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
  });

  app.post("/api/auth/register", async (request, reply) => {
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

    const passwordHash = hashPassword(parsed.data.password);
    storage.registerUser({
      playerId: targetPlayerId,
      username: parsed.data.username,
      passwordHash,
      displayName: parsed.data.displayName,
      defaultCosmetics: DEFAULT_EQUIPPED_COSMETICS
    });

    const { profile, catalog, newlyUnlocked } =
      cosmeticsService.buildProfileAndCatalog(targetPlayerId);
    const session = createSessionForUser(
      {
        playerId: profile.playerId,
        displayName: profile.displayName,
        accountKind: "registered",
        username: profile.username
      },
      config.tokenSecret
    );

    return reply.code(201).send({
      session,
      profile,
      catalog,
      newlyUnlocked
    });
  });

  app.post("/api/auth/login", async (request, reply) => {
    const parsed = LoginAccountRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(formatZodError(parsed.error));
    }

    const user = storage.getUserByUsername(parsed.data.username);
    if (
      !user ||
      user.accountKind !== "registered" ||
      !user.passwordHash ||
      !verifyPassword(parsed.data.password, user.passwordHash)
    ) {
      return reply.code(401).send({
        code: "INVALID_CREDENTIALS",
        message: "Invalid username or password"
      });
    }

    const { profile, catalog, newlyUnlocked } =
      cosmeticsService.buildProfileAndCatalog(user.playerId);
    const session = createSessionForUser(
      {
        playerId: profile.playerId,
        displayName: profile.displayName,
        accountKind: "registered",
        username: profile.username
      },
      config.tokenSecret
    );

    return reply.code(200).send({
      session,
      profile,
      catalog,
      newlyUnlocked
    });
  });

  app.get("/api/profile/me", async (request, reply) => {
    const callerSession = extractSessionFromRequest(
      request,
      config.tokenSecret
    );
    if (!callerSession) {
      return reply.code(401).send({
        code: "UNAUTHENTICATED",
        message: "Valid Bearer session token required"
      });
    }

    if (!storage.getUserById(callerSession.playerId)) {
      storage.upsertGuestUser({
        playerId: callerSession.playerId,
        displayName: callerSession.displayName,
        defaultCosmetics: DEFAULT_EQUIPPED_COSMETICS
      });
    }

    const { profile, catalog, newlyUnlocked } =
      cosmeticsService.buildProfileAndCatalog(callerSession.playerId);
    return { profile, catalog, newlyUnlocked };
  });

  app.patch("/api/profile/me", async (request, reply) => {
    const callerSession = extractSessionFromRequest(
      request,
      config.tokenSecret
    );
    if (!callerSession) {
      return reply.code(401).send({
        code: "UNAUTHENTICATED",
        message: "Valid Bearer session token required"
      });
    }

    const parsed = UpdateProfileRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(formatZodError(parsed.error));
    }

    let user = storage.getUserById(callerSession.playerId);
    if (!user) {
      user = storage.upsertGuestUser({
        playerId: callerSession.playerId,
        displayName: callerSession.displayName,
        defaultCosmetics: DEFAULT_EQUIPPED_COSMETICS
      });
    }

    try {
      const nextCosmetics = parsed.data.equippedCosmetics
        ? cosmeticsService.validateEquippedCosmetics(
            user.playerId,
            user.equippedCosmetics,
            parsed.data.equippedCosmetics
          )
        : undefined;

      const patch: {
        displayName?: string | undefined;
        equippedCosmetics?: typeof nextCosmetics;
      } = {};
      if (parsed.data.displayName !== undefined) {
        patch.displayName = parsed.data.displayName;
      }
      if (nextCosmetics !== undefined) {
        patch.equippedCosmetics = nextCosmetics;
      }

      const updated = storage.updateUserProfile(user.playerId, patch);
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
            username: profile.username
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

  app.post("/api/presets", async (request, reply) => {
    const parsed = CreatePresetRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send(formatZodError(parsed.error));
    }

    const callerSession = extractSessionFromRequest(
      request,
      config.tokenSecret
    );
    let author: { playerId: string; displayName: string } | undefined;
    if (callerSession) {
      const dbUser = storage.upsertGuestUser({
        playerId: callerSession.playerId,
        displayName: callerSession.displayName,
        defaultCosmetics: DEFAULT_EQUIPPED_COSMETICS
      });
      author = {
        playerId: dbUser.playerId,
        displayName: dbUser.displayName
      };
    }

    try {
      const preset = presetService.createCustomPreset(
        parsed.data.definition,
        author
      );
      const newlyUnlocked = author
        ? cosmeticsService.evaluateAndGrantUnlocks(author.playerId)
        : [];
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
  });

  app.put<{ Params: { id: string } }>(
    "/api/presets/:id",
    async (request, reply) => {
      const parsed = UpdatePresetRequestSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send(formatZodError(parsed.error));
      }

      const callerSession = extractSessionFromRequest(
        request,
        config.tokenSecret
      );

      try {
        const updated = presetService.updateCustomPreset(
          request.params.id,
          parsed.data.definition,
          callerSession?.playerId ?? null
        );
        if (!updated) {
          return reply.code(404).send({
            code: "PRESET_NOT_FOUND",
            message: `Custom preset '${request.params.id}' was not found`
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
    async (request, reply) => {
      const callerSession = extractSessionFromRequest(
        request,
        config.tokenSecret
      );

      try {
        const deleted = presetService.deleteCustomPreset(
          request.params.id,
          callerSession?.playerId ?? null
        );
        if (!deleted) {
          return reply.code(404).send({
            code: "PRESET_NOT_FOUND",
            message: `Custom preset '${request.params.id}' was not found`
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
      results: storage.listMatchResults(queryOptions)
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
      return { result: record };
    }
  );
}
