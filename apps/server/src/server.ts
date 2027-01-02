import { randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import compress from "@fastify/compress";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import fastifyStatic from "@fastify/static";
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
    allowClientSeed: config.allowClientSeed,
    maxRooms: config.maxRooms,
    maxSpectatorsPerRoom: config.maxSpectatorsPerRoom,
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
    logger:
      config.logLevel === "silent"
        ? false
        : {
            level: config.logLevel,
            redact: ["req.headers.authorization", "req.headers.cookie"]
          },
    trustProxy: config.trustProxy,
    bodyLimit: 262_144,
    requestTimeout: 15_000
  });

  app.setErrorHandler((error, request, reply) => {
    const err = error as { statusCode?: number; code?: string; message?: string };
    const statusCode =
      typeof err.statusCode === "number" && err.statusCode >= 400 && err.statusCode < 600
        ? err.statusCode
        : 500;
    if (statusCode >= 500) {
      request.log.error({ err: error }, "Unhandled server error");
      return reply.code(500).send({
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred"
      });
    }
    return reply.code(statusCode).send({
      code: err.code ?? "REQUEST_ERROR",
      message: err.message ?? "Request failed"
    });
  });

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'", "ws:", "wss:", "http:", "https:"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null
      }
    },
    crossOriginEmbedderPolicy: false
  });

  await app.register(compress, {
    global: true
  });

  if (config.corsOrigin !== false) {
    await app.register(cors, {
      origin: config.corsOrigin,
      methods: ["GET", "HEAD", "PUT", "PATCH", "POST", "DELETE", "OPTIONS"]
    });
  }

  if (config.enableRateLimit) {
    await app.register(rateLimit, {
      global: true,
      max: 180,
      timeWindow: "1 minute"
    });
  }

  let ioRef: TaloServerInstance["io"] | null = null;
  const disconnectUserSockets = (playerId: string, reason: string) => {
    if (!ioRef) return;
    for (const sock of ioRef.sockets.sockets.values()) {
      if (sock.data.session?.playerId === playerId) {
        sock.emit("error:protocol", { code: "SESSION_REVOKED", message: reason });
        sock.disconnect(true);
      }
    }
  };

  registerHttpRoutes(app, {
    config,
    storage,
    presetService,
    cosmeticsService,
    roomManager,
    onUserRevoked: disconnectUserSockets
  });

  const staticRoot = path.resolve(config.staticWebDir);
  const indexHtmlPath = path.join(staticRoot, "index.html");
  if (config.serveStaticWeb && existsSync(indexHtmlPath)) {
    const baseIndexHtml = readFileSync(indexHtmlPath, "utf8");
    const escapeHtml = (input: string) =>
      input
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const renderDynamicIndexHtml = (rawUrl: string): string => {
      try {
        const parsed = new URL(rawUrl, "http://talo.local");
        const inviteCode = parsed.searchParams.get("invite")?.trim().toUpperCase();
        const presetCode = parsed.searchParams.get("preset")?.trim().toUpperCase();

        let title = "Talo — Play Classic & Custom Card Games Online";
        let description =
          "Server-authoritative multiplayer card games: Murlan, 2v2 Teams, President, Color Rush, Crazy Eights, Blackjack, Texas Hold'em & Custom Game Studio.";

        if (inviteCode) {
          const publicLobby = roomManager
            .listPublicLobbies()
            .find((l) => {
              const snap = roomManager.getRoomSnapshot(l.roomId);
              return snap?.inviteCode.toUpperCase() === inviteCode;
            });
          if (publicLobby) {
            title = `Join ${publicLobby.name} (${publicLobby.presetName}) — Talo`;
            description = `${publicLobby.hostDisplayName} invited you to play ${publicLobby.presetName} on Talo (${publicLobby.playerCount}/${publicLobby.maxPlayers} seated).`;
          } else {
            title = `You're invited to table ${inviteCode} — Talo`;
            description = `Jump straight into room ${inviteCode} to play live multiplayer cards on Talo.`;
          }
        } else if (presetCode) {
          const preset = presetService.getPreset(presetCode);
          if (preset) {
            title = `${preset.name} — Custom Card Game on Talo`;
            description = `${preset.description}${preset.authorDisplayName ? ` Created by ${preset.authorDisplayName}.` : ""}`;
          }
        }

        const safeTitle = escapeHtml(title);
        const safeDesc = escapeHtml(description);
        let html = baseIndexHtml;
        html = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
        html = html.replace(
          /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:title" content="${safeTitle}" />`
        );
        html = html.replace(
          /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta property="og:description" content="${safeDesc}" />`
        );
        if (!/property="og:image"/i.test(html)) {
          html = html.replace(
            "</head>",
            `  <meta property="og:image" content="/og-banner.svg" />\n    <meta name="twitter:image" content="/og-banner.svg" />\n  </head>`
          );
        }
        html = html.replace(
          /<meta\s+name="twitter:card"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="twitter:card" content="summary_large_image" />`
        );
        html = html.replace(
          /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="twitter:title" content="${safeTitle}" />`
        );
        html = html.replace(
          /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
          `<meta name="twitter:description" content="${safeDesc}" />`
        );
        return html;
      } catch {
        return baseIndexHtml;
      }
    };

    app.get("/", async (request, reply) => {
      if (request.url.includes("invite=") || request.url.includes("preset=")) {
        return reply
          .type("text/html; charset=utf-8")
          .send(renderDynamicIndexHtml(request.url));
      }
      return reply.type("text/html; charset=utf-8").send(baseIndexHtml);
    });

    await app.register(fastifyStatic, {
      root: staticRoot,
      prefix: "/",
      wildcard: false,
      index: false,
      setHeaders(res, filePath) {
        if (
          filePath.includes(`${path.sep}assets${path.sep}`) ||
          filePath.includes(`${path.sep}themes${path.sep}`)
        ) {
          res.header(
            "Cache-Control",
            "public, max-age=31536000, immutable"
          );
        }
      }
    });

    app.setNotFoundHandler((request, reply) => {
      const urlPath = request.url.split("?")[0] ?? "/";
      if (
        request.method === "GET" &&
        !urlPath.startsWith("/api/") &&
        !urlPath.startsWith("/socket.io") &&
        urlPath !== "/health"
      ) {
        return reply
          .type("text/html; charset=utf-8")
          .send(renderDynamicIndexHtml(request.url));
      }
      return reply.code(404).send({
        code: "NOT_FOUND",
        message: "Route not found"
      });
    });
  }

  const io = new SocketIOServer<
    ClientToServerEvents,
    ServerToClientEvents,
    DefaultEventsMap,
    SocketData
  >(app.server, {
    ...(config.corsOrigin !== false ? { cors: { origin: config.corsOrigin } } : {}),
    maxHttpBufferSize: 65_536
  });
  ioRef = io;

  registerSocketHandlers(io, roomManager, config, storage, cosmeticsService);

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
      io.emit("server:restarting", {
        message: "Server is restarting — reconnecting shortly...",
        reconnectAfterMs: 3000
      });
      roomManager.dispose();
      await io.close();
      await app.close();
      storage.close();
    }
  };
}
