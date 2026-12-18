import {
  CreateGuestSessionRequestSchema,
  CreatePresetRequestSchema,
  UpdatePresetRequestSchema
} from "@talo/protocol";
import type { FastifyInstance } from "fastify";
import { ZodError, z } from "zod";
import { createGuestSession } from "../auth/tokens.js";
import type { ServerConfig } from "../config.js";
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
  roomManager: RoomManager;
}

export function registerHttpRoutes(
  app: FastifyInstance,
  deps: RouteDependencies
): void {
  const { config, storage, presetService, roomManager } = deps;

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
    return reply.code(201).send(session);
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

    try {
      const preset = presetService.createCustomPreset(parsed.data.definition);
      return reply.code(201).send({ preset });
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

      try {
        const updated = presetService.updateCustomPreset(
          request.params.id,
          parsed.data.definition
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
      try {
        const deleted = presetService.deleteCustomPreset(request.params.id);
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
