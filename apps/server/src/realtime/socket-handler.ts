import {
  LobbyAddBotPayloadSchema,
  LobbyAssignTeamPayloadSchema,
  LobbyCancelJoinRequestPayloadSchema,
  LobbyChangePresetPayloadSchema,
  LobbyCreatePayloadSchema,
  LobbyJoinPayloadSchema,
  LobbyKickPayloadSchema,
  LobbyRemoveBotPayloadSchema,
  LobbyRespondJoinRequestPayloadSchema,
  LobbySetReadyPayloadSchema,
  LobbySetTeamsEnabledPayloadSchema,
  LobbySetTurnTimerPayloadSchema,
  LobbyStartMatchPayloadSchema,
  LobbyUpdateHouseRulesPayloadSchema,
  MatchIntentPayloadSchema,
  RoomChatSendPayloadSchema,
  RoomReactionSendPayloadSchema,
  SessionIdentifyPayloadSchema,
  SocialInviteFriendPayloadSchema,
  SocketAuthHandshakeSchema,
  type AckResult,
  type BotDifficulty,
  type ChatChannel,
  type ClientToServerEvents,
  type GuestSession,
  type ProtocolError,
  type QuickReactionId,
  type ServerToClientEvents,
  type SessionReadyEvent,
  type TeamId,
  type TurnTimerSeconds
} from "@talo/protocol";
import type { DefaultEventsMap, Server, Socket } from "socket.io";
import { ZodError, type ZodTypeAny } from "zod";
import { createGuestSession, verifySessionToken } from "../auth/tokens.js";
import type { ServerConfig } from "../config.js";
import type { RoomManager } from "../rooms/room-manager.js";
import type { StorageRepository } from "../storage/repository.js";

export interface SocketData {
  session?: GuestSession;
}

type TaloServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

type TaloSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;

function roomChannel(roomId: string): string {
  return `room:${roomId}`;
}

function respondError<T>(
  socket: TaloSocket,
  ack: ((res: AckResult<T>) => void) | undefined,
  error: ProtocolError
): void {
  if (typeof ack === "function") {
    ack({ ok: false, error });
  } else {
    socket.emit("error:protocol", error);
  }
}

function parsePayload<T>(
  schema: ZodTypeAny,
  raw: unknown,
  socket: TaloSocket,
  ack?: ((res: { ok: false; error: ProtocolError }) => void) | undefined
): T | null {
  const result = schema.safeParse(raw);
  if (result.success) {
    return result.data as T;
  }

  const zodErr: ZodError = result.error;
  respondError(socket, ack, {
    code: "VALIDATION_ERROR",
    message: zodErr.issues
      .map((i) => `${i.path.join(".") || "payload"}: ${i.message}`)
      .join("; ")
  });
  return null;
}

function requireSession(
  socket: TaloSocket,
  ack?: ((res: { ok: false; error: ProtocolError }) => void) | undefined
): GuestSession | null {
  const session = socket.data.session;
  if (!session) {
    respondError(socket, ack, {
      code: "UNAUTHENTICATED",
      message: "Identify your guest session before performing this action"
    });
    return null;
  }
  return session;
}

const LOBBY_BROWSER_CHANNEL = "lobby-browser";

export function registerSocketHandlers(
  io: TaloServer,
  roomManager: RoomManager,
  config: ServerConfig,
  storage?: StorageRepository
): void {
  const lobbyDebounceMs = config.nodeEnv === "test" ? 0 : 1000;
  let lobbiesChangedTimer: ReturnType<typeof setTimeout> | null = null;
  const emitLobbiesChanged = () => {
    io.to(LOBBY_BROWSER_CHANNEL).emit("lobbies:changed");
  };

  roomManager.setCallbacks({
    onPublicLobbiesChanged() {
      if (lobbyDebounceMs <= 0) {
        emitLobbiesChanged();
        return;
      }
      if (lobbiesChangedTimer !== null) return;
      lobbiesChangedTimer = setTimeout(() => {
        lobbiesChangedTimer = null;
        emitLobbiesChanged();
      }, lobbyDebounceMs);
      lobbiesChangedTimer.unref?.();
    },
    onRoomUpdated(room) {
      const channelSockets = io.sockets.adapter.rooms.get(roomChannel(room.roomId));
      if (!channelSockets) return;
      for (const sockId of channelSockets) {
        const sock = io.sockets.sockets.get(sockId);
        if (!sock) continue;
        const isHost = sock.data.session?.playerId === room.hostPlayerId;
        const safeRoom = isHost
          ? room
          : {
              ...room,
              pendingJoinRequests: [],
              inviteCode: room.visibility === "private" ? "" : room.inviteCode
            };
        sock.emit("lobby:state", { room: safeRoom });
      }
    },
    onPlayerKicked(roomId, _targetPlayerId, targetSocketId, reason) {
      if (targetSocketId) {
        const targetSocket = io.sockets.sockets.get(targetSocketId);
        if (targetSocket) {
          targetSocket.emit("lobby:kicked", { roomId, reason });
          void targetSocket.leave(roomChannel(roomId));
        }
      }
    },
    onJoinRequest(roomId, hostSocketId, request) {
      if (hostSocketId) {
        const hostSocket = io.sockets.sockets.get(hostSocketId);
        if (hostSocket) {
          hostSocket.emit("lobby:join_request", { roomId, request });
        }
      }
    },
    onJoinRequestApproved(
      roomId,
      _targetPlayerId,
      targetSocketId,
      room,
      matchState,
      chatMessages
    ) {
      if (!targetSocketId) return;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (!targetSocket) return;
      void targetSocket.join(roomChannel(roomId));
      targetSocket.emit("lobby:join_approved", {
        room,
        matchState,
        chatMessages
      });
      if (matchState && room.activeMatchId) {
        targetSocket.emit("match:state", {
          roomId,
          matchId: room.activeMatchId,
          state: matchState,
          events: []
        });
        if (room.activeTurnDeadline) {
          targetSocket.emit("match:turn_timer", {
            roomId,
            matchId: room.activeMatchId,
            deadline: room.activeTurnDeadline
          });
        }
      }
    },
    onJoinRequestDenied(roomId, roomName, _targetPlayerId, targetSocketId, reason) {
      if (!targetSocketId) return;
      const targetSocket = io.sockets.sockets.get(targetSocketId);
      if (targetSocket) {
        targetSocket.emit("lobby:join_denied", { roomId, roomName, reason });
      }
    },
    onPlayerDisconnected(roomId, playerId, graceExpiresAt) {
      io.to(roomChannel(roomId)).emit("lobby:player_disconnected", {
        roomId,
        playerId,
        graceExpiresAt
      });
    },
    onPlayerReconnected(roomId, playerId) {
      io.to(roomChannel(roomId)).emit("lobby:player_reconnected", {
        roomId,
        playerId
      });
    },
    onMatchStarted(roomId, matchId, perPlayerStates, events) {
      // Never broadcast raw MatchState: send filtered state individually per player socket.
      for (const entry of perPlayerStates) {
        if (entry.socketId) {
          io.to(entry.socketId).emit("match:started", {
            roomId,
            matchId,
            state: entry.state,
            events
          });
        }
      }
    },
    onMatchStateUpdated(roomId, matchId, perPlayerStates, events) {
      // Never broadcast raw MatchState: send filtered state individually per player socket.
      for (const entry of perPlayerStates) {
        if (entry.socketId) {
          io.to(entry.socketId).emit("match:state", {
            roomId,
            matchId,
            state: entry.state,
            events
          });
        }
      }
    },
    onMatchEnded(roomId, matchId, matchResult, perPlayerFinalStates) {
      // Never broadcast raw MatchState: send filtered final state individually per player socket.
      for (const entry of perPlayerFinalStates) {
        if (entry.socketId) {
          io.to(entry.socketId).emit("match:ended", {
            roomId,
            matchId,
            matchResult,
            finalState: entry.state
          });
        }
      }
    },
    onMatchAborted(
      roomId,
      matchId,
      reason,
      disconnectedPlayerId,
      recipientSocketIds
    ) {
      for (const socketId of recipientSocketIds) {
        io.to(socketId).emit("match:aborted", {
          roomId,
          matchId,
          reason,
          disconnectedPlayerId
        });
      }
    },
    onTurnTimerUpdated(roomId, matchId, deadline) {
      io.to(roomChannel(roomId)).emit("match:turn_timer", {
        roomId,
        matchId,
        deadline
      });
    },
    onAfkAutoAction(roomId, matchId, playerId, displayName, actionSummary) {
      io.to(roomChannel(roomId)).emit("match:afk_auto_action", {
        roomId,
        matchId,
        playerId,
        displayName,
        actionSummary
      });
    },
    onChatMessage(roomId, message, recipientSocketIds) {
      if (recipientSocketIds) {
        for (const socketId of recipientSocketIds) {
          io.to(socketId).emit("room:chat_message", { message });
        }
        return;
      }
      io.to(roomChannel(roomId)).emit("room:chat_message", { message });
    },
    onTableReaction(roomId, reaction) {
      io.to(roomChannel(roomId)).emit("room:reaction", { reaction });
    },
    onSeatBotTakeover(roomId, matchId, playerId, displayName) {
      io.to(roomChannel(roomId)).emit("match:seat_bot_takeover", {
        roomId,
        matchId,
        playerId,
        displayName
      });
    },
    onSeatReclaimed(roomId, matchId, playerId, displayName) {
      io.to(roomChannel(roomId)).emit("match:seat_reclaimed", {
        roomId,
        matchId,
        playerId,
        displayName
      });
    },
    onSeatSwapped(roomId, matchId, replacedBotName, newPlayerId, newDisplayName) {
      io.to(roomChannel(roomId)).emit("match:seat_swapped", {
        roomId,
        matchId,
        replacedBotName,
        newPlayerId,
        newDisplayName
      });
    }
  });

  const isTokenValidInStorage = (
    payload: ReturnType<typeof verifySessionToken>
  ): boolean => {
    if (!payload) return false;
    if (!storage) return true;
    const dbUser = storage.getUserById(payload.playerId);
    if (!dbUser) {
      // Allow freshly signed guest tokens only if they haven't been deleted;
      // registered tokens MUST exist in SQLite and match tokenVersion.
      return (payload.accountKind ?? "guest") === "guest";
    }
    return (payload.tokenVersion ?? 1) === dbUser.tokenVersion;
  };

  const requireActiveSocketSession = (
    socket: TaloSocket,
    ack?: ((res: { ok: false; error: ProtocolError }) => void) | undefined
  ): GuestSession | null => {
    const session = requireSession(socket, ack);
    if (!session) return null;
    if (!roomManager.isActiveSocketForPlayer(session.playerId, socket.id)) {
      respondError(socket, ack, {
        code: "SESSION_SUPERSEDED",
        message: "This session is active in another tab or window"
      });
      return null;
    }
    return session;
  };

  io.use((socket, next) => {
    const parsedAuth = SocketAuthHandshakeSchema.safeParse(
      socket.handshake.auth ?? {}
    );
    if (!parsedAuth.success) {
      next(new Error("INVALID_AUTH_HANDSHAKE"));
      return;
    }

    const { token, displayName } = parsedAuth.data;
    if (token !== undefined) {
      const payload = verifySessionToken(token, config.tokenSecret);
      if (!payload || !isTokenValidInStorage(payload)) {
        next(new Error("INVALID_TOKEN"));
        return;
      }
      socket.data.session = {
        playerId: payload.playerId,
        displayName: payload.displayName,
        token,
        accountKind: payload.accountKind ?? "guest",
        username: payload.username ?? null,
        role: payload.role ?? "user"
      };
    } else if (displayName !== undefined) {
      const guest = createGuestSession(displayName, config.tokenSecret);
      storage?.upsertGuestUser({
        playerId: guest.playerId,
        displayName: guest.displayName
      });
      socket.data.session = guest;
    }

    next();
  });

  const bindSessionAndSync = (
    socket: TaloSocket,
    session: GuestSession
  ): SessionReadyEvent => {
    // Cleanly detach any prior session/room binding on the same socket.
    const previousSession = socket.data.session;
    if (previousSession && previousSession.playerId !== session.playerId) {
      const priorRoomId = roomManager.getRoomIdForPlayer(previousSession.playerId);
      if (priorRoomId) {
        void socket.leave(roomChannel(priorRoomId));
      }
      roomManager.handleSocketDisconnect(previousSession.playerId, socket.id);
    }

    socket.data.session = session;
    const restored = roomManager.handleReconnect(
      session.playerId,
      socket.id,
      session.displayName
    );
    if (restored.roomId) {
      void socket.join(roomChannel(restored.roomId));
    }

    const readyPayload: SessionReadyEvent = {
      session,
      activeRoomId: restored.roomId,
      room: restored.room,
      matchState: restored.matchState,
      chatMessages: restored.chatMessages
    };

    socket.emit("session:ready", readyPayload);

    if (
      restored.roomId &&
      restored.room?.activeMatchId &&
      restored.matchState
    ) {
      socket.emit("match:state", {
        roomId: restored.roomId,
        matchId: restored.room.activeMatchId,
        state: restored.matchState,
        events: []
      });
      if (restored.room.activeTurnDeadline) {
        socket.emit("match:turn_timer", {
          roomId: restored.roomId,
          matchId: restored.room.activeMatchId,
          deadline: restored.room.activeTurnDeadline
        });
      }
    }

    return readyPayload;
  };

  io.on("connection", (socket) => {
    // Disconnect idle unauthenticated sockets after 15 seconds.
    const authIdleTimer = setTimeout(() => {
      if (!socket.data.session) {
        socket.disconnect(true);
      }
    }, 15_000);
    authIdleTimer.unref?.();

    if (socket.data.session) {
      clearTimeout(authIdleTimer);
      bindSessionAndSync(socket, socket.data.session);
    }

    socket.on("session:identify", (rawPayload, ack) => {
      const payload = parsePayload<{
        token?: string | undefined;
        displayName?: string | undefined;
      }>(SessionIdentifyPayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      let session: GuestSession;
      if (payload.token !== undefined) {
        const verified = verifySessionToken(payload.token, config.tokenSecret);
        if (!verified || !isTokenValidInStorage(verified)) {
          respondError(socket, ack, {
            code: "INVALID_TOKEN",
            message: "Reconnect token is invalid, expired, or revoked"
          });
          return;
        }
        session = {
          playerId: verified.playerId,
          displayName: verified.displayName,
          token: payload.token,
          accountKind: verified.accountKind ?? "guest",
          username: verified.username ?? null,
          role: verified.role ?? "user"
        };
      } else {
        session = createGuestSession(payload.displayName!, config.tokenSecret);
        storage?.upsertGuestUser({
          playerId: session.playerId,
          displayName: session.displayName
        });
      }

      clearTimeout(authIdleTimer);
      const readyPayload = bindSessionAndSync(socket, session);
      if (typeof ack === "function") {
        ack({ ok: true, ...readyPayload });
      }
    });

    socket.on("lobby:create", (rawPayload, ack) => {
      const session = requireSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        name: string;
        presetId: string;
        visibility: "public" | "private";
        requiresApproval?: boolean | undefined;
        teamsEnabled?: boolean | undefined;
        houseRuleOverrides?: Record<string, boolean | number | string> | undefined;
        botCount?: number | undefined;
        botDifficulty?: BotDifficulty | undefined;
        turnTimerSeconds?: TurnTimerSeconds | undefined;
      }>(LobbyCreatePayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      const res = roomManager.createRoom(session, socket.id, payload);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      void socket.join(roomChannel(res.room.roomId));
      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:join", (rawPayload, ack) => {
      const session = requireSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        roomId?: string | undefined;
        inviteCode?: string | undefined;
        asSpectator?: boolean | undefined;
      }>(LobbyJoinPayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      const res = roomManager.joinRoom(session, socket.id, payload);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (res.pendingApproval) {
        if (typeof ack === "function") {
          ack({
            ok: true,
            pendingApproval: true,
            roomId: res.roomId,
            roomName: res.roomName
          });
        }
        return;
      }

      void socket.join(roomChannel(res.room.roomId));
      if (res.matchState && res.room.activeMatchId) {
        socket.emit("match:state", {
          roomId: res.room.roomId,
          matchId: res.room.activeMatchId,
          state: res.matchState,
          events: []
        });
        if (res.room.activeTurnDeadline) {
          socket.emit("match:turn_timer", {
            roomId: res.room.roomId,
            matchId: res.room.activeMatchId,
            deadline: res.room.activeTurnDeadline
          });
        }
      }
      if (typeof ack === "function") {
        ack({
          ok: true,
          room: res.room,
          matchState: res.matchState ?? null,
          chatMessages: res.chatMessages ?? []
        });
      }
    });

    socket.on("lobby:respond_join_request", (rawPayload, ack) => {
      const session = requireSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ targetPlayerId: string; approve: boolean }>(
        LobbyRespondJoinRequestPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.respondToJoinRequest(
        session.playerId,
        payload.targetPlayerId,
        payload.approve
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:cancel_join_request", (rawPayload, ack) => {
      const session = requireSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ roomId: string }>(
        LobbyCancelJoinRequestPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.cancelJoinRequest(
        session.playerId,
        payload.roomId
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true });
      }
    });

    socket.on("lobby:leave", (ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const res = roomManager.leaveRoom(session.playerId);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      void socket.leave(roomChannel(res.leftRoomId));
      if (typeof ack === "function") {
        ack({ ok: true });
      }
    });

    socket.on("lobby:take_seat", (ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const res = roomManager.takeSeat(session.playerId);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:set_turn_timer", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ turnTimerSeconds: TurnTimerSeconds }>(
        LobbySetTurnTimerPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.setTurnTimer(
        session.playerId,
        payload.turnTimerSeconds
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("room:chat_send", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        text: string;
        channel?: ChatChannel | undefined;
      }>(RoomChatSendPayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      const res = roomManager.sendChatMessage(
        session.playerId,
        payload.text,
        payload.channel ?? "all"
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, message: res.message });
      }
    });

    socket.on("room:reaction_send", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ reactionId: QuickReactionId }>(
        RoomReactionSendPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.sendReaction(
        session.playerId,
        payload.reactionId
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, reaction: res.reaction });
      }
    });

    socket.on("lobby:set_ready", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ isReady: boolean }>(
        LobbySetReadyPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.setReady(session.playerId, payload.isReady);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:update_house_rules", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        overrides: Record<string, boolean | number | string>;
      }>(LobbyUpdateHouseRulesPayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      const res = roomManager.updateHouseRules(
        session.playerId,
        payload.overrides
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:change_preset", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        presetId: string;
        houseRuleOverrides?: Record<string, boolean | number | string> | undefined;
      }>(LobbyChangePresetPayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      const res = roomManager.changePreset(
        session.playerId,
        payload.presetId,
        payload.houseRuleOverrides
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:kick", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ targetPlayerId: string }>(
        LobbyKickPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.kickPlayer(
        session.playerId,
        payload.targetPlayerId
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:add_bot", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        difficulty?: BotDifficulty | undefined;
        name?: string | undefined;
      }>(LobbyAddBotPayloadSchema, rawPayload ?? {}, socket, ack);
      if (!payload) return;

      const res = roomManager.addBot(session.playerId, payload);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:remove_bot", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ botPlayerId: string }>(
        LobbyRemoveBotPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.removeBot(session.playerId, payload.botPlayerId);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:start_match", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ seed?: string | number | undefined }>(
        LobbyStartMatchPayloadSchema,
        rawPayload ?? {},
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.startMatch(session.playerId, payload.seed);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, matchId: res.matchId });
      }
    });

    socket.on("lobby:rematch", (ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const res = roomManager.rematch(session.playerId);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, matchId: res.matchId });
      }
    });

    socket.on("lobby:rematch_ready", (ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const res = roomManager.toggleRematchReady(session.playerId);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:subscribe_browser", () => {
      void socket.join(LOBBY_BROWSER_CHANNEL);
    });

    socket.on("lobby:unsubscribe_browser", () => {
      void socket.leave(LOBBY_BROWSER_CHANNEL);
    });

    socket.on("social:invite_friend", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      if ((session.accountKind ?? "guest") !== "registered") {
        respondError(socket, ack, {
          code: "REGISTERED_ACCOUNT_REQUIRED",
          message: "Create an account to invite friends directly"
        });
        return;
      }

      const payload = parsePayload<{ friendPlayerId: string }>(
        SocialInviteFriendPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      if (storage) {
        const fs = storage.getFriendshipBetween(
          session.playerId,
          payload.friendPlayerId
        );
        if (!fs || fs.status !== "accepted") {
          respondError(socket, ack, {
            code: "NOT_FRIENDS",
            message: "You can only directly invite accepted friends"
          });
          return;
        }
      }

      const invite = roomManager.getRoomInvitePayloadForPlayer(session.playerId);
      if (!invite) {
        respondError(socket, ack, {
          code: "NOT_IN_ROOM",
          message: "Join or create a table before inviting friends"
        });
        return;
      }

      let delivered = 0;
      for (const targetSocket of io.sockets.sockets.values()) {
        if (targetSocket.data.session?.playerId === payload.friendPlayerId) {
          targetSocket.emit("social:invite_received", {
            roomId: invite.roomId,
            roomName: invite.roomName,
            inviteCode: invite.inviteCode,
            presetName: invite.presetName,
            fromPlayerId: session.playerId,
            fromDisplayName: invite.fromDisplayName,
            fromUsername: invite.fromUsername ?? session.username ?? null,
            visibility: invite.visibility
          });
          delivered += 1;
        }
      }

      if (delivered === 0) {
        respondError(socket, ack, {
          code: "FRIEND_OFFLINE",
          message: "Your friend is not currently connected"
        });
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true });
      }
    });

    socket.on("lobby:set_teams_enabled", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{ enabled: boolean }>(
        LobbySetTeamsEnabledPayloadSchema,
        rawPayload,
        socket,
        ack
      );
      if (!payload) return;

      const res = roomManager.setTeamsEnabled(
        session.playerId,
        payload.enabled
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:assign_team", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        targetPlayerId: string;
        teamId: TeamId;
      }>(LobbyAssignTeamPayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      const res = roomManager.assignTeam(
        session.playerId,
        payload.targetPlayerId,
        payload.teamId
      );
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("lobby:auto_balance_teams", (ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const res = roomManager.autoBalanceTeams(session.playerId);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, room: res.room });
      }
    });

    socket.on("match:intent", (rawPayload, ack) => {
      const session = requireActiveSocketSession(socket, ack);
      if (!session) return;

      const payload = parsePayload<{
        intent: Parameters<RoomManager["submitIntent"]>[1];
      }>(MatchIntentPayloadSchema, rawPayload, socket, ack);
      if (!payload) return;

      const res = roomManager.submitIntent(session.playerId, payload.intent);
      if (!res.ok) {
        respondError(socket, ack, res.error);
        return;
      }

      if (typeof ack === "function") {
        if (res.matchResult) {
          ack({
            ok: true,
            events: res.events,
            matchResult: res.matchResult
          });
        } else {
          ack({ ok: true, events: res.events });
        }
      }
    });

    socket.on("match:request_state", (ack) => {
      const session = requireSession(socket, ack);
      if (!session) return;

      const viewState = roomManager.getPlayerViewState(session.playerId);
      if (!viewState) {
        respondError(socket, ack, {
          code: "NO_ACTIVE_MATCH",
          message: "No active match state found for player"
        });
        return;
      }

      if (typeof ack === "function") {
        ack({ ok: true, state: viewState });
      }
    });

    socket.on("disconnect", () => {
      clearTimeout(authIdleTimer);
      const session = socket.data.session;
      if (session) {
        roomManager.handleSocketDisconnect(session.playerId, socket.id);
      }
    });
  });
}
