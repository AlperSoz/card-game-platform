import { randomBytes } from "node:crypto";
import cors from "@fastify/cors";
import type { ClientToServerEvents, ServerToClientEvents } from "@talo/protocol";
import Fastify, { type FastifyInstance } from "fastify";
import { Server as SocketIOServer, type DefaultEventsMap } from "socket.io";
import { resolveServerConfig, type ServerConfig } from "./config.js";
import { CosmeticsService } from "./cosmetics/cosmetics-service.js";
import { registerHttpRoutes } from "./http/routes.js";
import { PresetService } from "./presets/preset-service.js";
import {
  registerSocketHandlers,
  type SocketData
} from "./realtime/socket-handler.js";
import { RoomManager } from "./rooms/room-manager.js";
import type { StorageRepository } from "./storage/repository.js";
import { SqliteStorageRepository } from "./storage/sqlite-repository.js";

export interface TaloServerInstance {
  config: ServerConfig;
  app: FastifyInstance;
  io: SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    DefaultEventsMap,
    SocketData
  >;
  storage: StorageRepository;
  presetService: PresetService;
  cosmeticsService: CosmeticsService;
  roomManager: RoomManager;
  listen(): Promise<{ url: string; port: number }>;
  close(): Promise<void>;
}

export async function createServer(
  overrides: Partial<ServerConfig> = {}
): Promise<TaloServerInstance> {
  const config = resolveServerConfig(overrides);
  const storage = new SqliteStorageRepository(config.dbPath);
  if (!config.hasExplicitTokenSecret && config.dbPath !== ":memory:") {
    config.tokenSecret = storage.getOrCreateMeta("token_secret", () =>
      randomBytes(32).toString("hex")
    );
  }
  storage.pruneStaleGuests(14);
  const pruneTimer = setInterval(() => {
    try {
      storage.pruneStaleGuests(14);
    } catch {
      // Ignore periodic cleanup errors.
    }
  }, 24 * 60 * 60 * 1000);
  pruneTimer.unref?.();

  const presetService = new PresetService(storage);
  const cosmeticsService = new CosmeticsService(storage);
  const roomManager = new RoomManager(presetService, storage, {
    disconnectGraceMs: config.disconnectGraceMs,
    lobbyDisconnectGraceMs: config.lobbyDisconnectGraceMs,
    botTurnDelayMs: config.botTurnDelayMs,
    turnTimerScaleMs: config.turnTimerScaleMs,
    pokerAutoNextHandMs: config.pokerAutoNextHandMs,
    onMatchResultSaved(result) {
      for (const placement of result.placements) {
        if (placement.playerId.startsWith("bot_")) continue;
        if (storage.getUserById(placement.playerId)) {
          cosmeticsService.evaluateAndGrantUnlocks(placement.playerId);
        }
      }
    }
  });

  const app = Fastify({
    logger: false
  });

  await app.register(cors, {
    origin: config.corsOrigin,
    methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"]
  });

  registerHttpRoutes(app, {
    config,
    storage,
    presetService,
    cosmeticsService,
    roomManager
  });

  const io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    DefaultEventsMap,
    SocketData
  >(app.server, {
    cors: {
      origin: config.corsOrigin
    }
  });

  registerSocketHandlers(io, roomManager, config, storage);

  let closed = false;

  return {
    config,
    app,
    io,
    storage,
    presetService,
    cosmeticsService,
    roomManager,
    async listen() {
      const address = await app.listen({
        host: config.host,
        port: config.port
      });
      const addrInfo = app.server.address();
      const port =
        typeof addrInfo === "object" && addrInfo !== null
          ? addrInfo.port
          : config.port;
      return { url: address, port };
    },
    async close() {
      if (closed) return;
      closed = true;
      clearInterval(pruneTimer);
      roomManager.dispose();
      await io.close();
      await app.close();
      storage.close();
    }
  };
}
