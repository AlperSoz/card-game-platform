import cors from "@fastify/cors";
import type { ClientToServerEvents, ServerToClientEvents } from "@talo/protocol";
import Fastify, { type FastifyInstance } from "fastify";
import { Server as SocketIOServer, type DefaultEventsMap } from "socket.io";
import { resolveServerConfig, type ServerConfig } from "./config.js";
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
  roomManager: RoomManager;
  listen(): Promise<{ url: string; port: number }>;
  close(): Promise<void>;
}

export async function createServer(
  overrides: Partial<ServerConfig> = {}
): Promise<TaloServerInstance> {
  const config = resolveServerConfig(overrides);
  const storage = new SqliteStorageRepository(config.dbPath);
  const presetService = new PresetService(storage);
  const roomManager = new RoomManager(presetService, storage, {
    disconnectGraceMs: config.disconnectGraceMs,
    lobbyDisconnectGraceMs: config.lobbyDisconnectGraceMs,
    botTurnDelayMs: config.botTurnDelayMs,
    turnTimerScaleMs: config.turnTimerScaleMs
  });

  const app = Fastify({
    logger: false
  });

  await app.register(cors, {
    origin: config.corsOrigin
  });

  registerHttpRoutes(app, {
    config,
    storage,
    presetService,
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

  registerSocketHandlers(io, roomManager, config);

  let closed = false;

  return {
    config,
    app,
    io,
    storage,
    presetService,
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
      roomManager.dispose();
      await io.close();
      await app.close();
      storage.close();
    }
  };
}
