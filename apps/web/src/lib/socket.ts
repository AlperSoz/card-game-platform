import type {
  AckResult,
  ClientToServerEvents,
  LobbyAddBotPayload,
  LobbyChangePresetPayload,
  LobbyCreatePayload,
  LobbyJoinPayload,
  LobbyKickPayload,
  LobbyRemoveBotPayload,
  LobbySetReadyPayload,
  LobbyStartMatchPayload,
  LobbyUpdateHouseRulesPayload,
  MatchIntentPayload,
  ProtocolError,
  ServerToClientEvents
} from "@talo/protocol";
import { io, type Socket } from "socket.io-client";
import { socketUrl } from "../config/env.js";

export type TaloClientSocket = Socket<
  ServerToClientEvents,
  ClientToServerEvents
>;

export function createSocketClient(token: string): TaloClientSocket {
  const target = socketUrl();
  const options = {
    auth: { token },
    autoConnect: true,
    reconnection: true,
    reconnectionDelay: 750,
    reconnectionDelayMax: 4000
  };

  return target ? io(target, options) : io(options);
}

const ACK_TIMEOUT_MS = 10_000;

function withAckTimeout<T>(
  executor: (resolve: (value: AckResult<T>) => void) => void
): Promise<AckResult<T>> {
  return new Promise((resolve) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      resolve({
        ok: false,
        error: {
          code: "ACK_TIMEOUT",
          message: "Server did not respond in time. Please check your connection."
        }
      });
    }, ACK_TIMEOUT_MS);

    executor((result) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(result);
    });
  });
}

export function emitLobbyCreate(
  socket: TaloClientSocket,
  payload: LobbyCreatePayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:create", payload, done);
    }
  );
}

export function emitLobbyJoin(
  socket: TaloClientSocket,
  payload: LobbyJoinPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:join", payload, done);
    }
  );
}

export function emitLobbyLeave(socket: TaloClientSocket) {
  return withAckTimeout<void>((done) => {
    socket.emit("lobby:leave", done);
  });
}

export function emitLobbySetReady(
  socket: TaloClientSocket,
  payload: LobbySetReadyPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:set_ready", payload, done);
    }
  );
}

export function emitLobbyUpdateHouseRules(
  socket: TaloClientSocket,
  payload: LobbyUpdateHouseRulesPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:update_house_rules", payload, done);
    }
  );
}

export function emitLobbyChangePreset(
  socket: TaloClientSocket,
  payload: LobbyChangePresetPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:change_preset", payload, done);
    }
  );
}

export function emitLobbyKick(
  socket: TaloClientSocket,
  payload: LobbyKickPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:kick", payload, done);
    }
  );
}

export function emitLobbyAddBot(
  socket: TaloClientSocket,
  payload?: LobbyAddBotPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:add_bot", payload ?? {}, done);
    }
  );
}

export function emitLobbyRemoveBot(
  socket: TaloClientSocket,
  payload: LobbyRemoveBotPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:remove_bot", payload, done);
    }
  );
}

export function emitLobbyStartMatch(
  socket: TaloClientSocket,
  payload?: LobbyStartMatchPayload
) {
  return withAckTimeout<{ matchId: string }>((done) => {
    socket.emit("lobby:start_match", payload ?? {}, done);
  });
}

export function emitMatchIntent(
  socket: TaloClientSocket,
  payload: MatchIntentPayload
) {
  return withAckTimeout<{
    events: import("@talo/engine").EngineEvent[];
    matchResult?: import("@talo/engine").MatchResult;
  }>((done) => {
    socket.emit("match:intent", payload, done);
  });
}

export function emitMatchRequestState(socket: TaloClientSocket) {
  return withAckTimeout<{ state: import("@talo/engine").PlayerViewState }>(
    (done) => {
      socket.emit("match:request_state", done);
    }
  );
}

export function extractErrorMessage(
  error: ProtocolError | undefined,
  fallback = "Action failed"
): string {
  return error?.message ?? fallback;
}
