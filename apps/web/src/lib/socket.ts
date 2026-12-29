import type {
  AckResult,
  ChatMessage,
  ClientToServerEvents,
  LobbyAddBotPayload,
  LobbyAssignTeamPayload,
  LobbyCancelJoinRequestPayload,
  LobbyChangePresetPayload,
  LobbyCreatePayload,
  LobbyJoinAckPayload,
  LobbyJoinPayload,
  LobbyKickPayload,
  LobbyRemoveBotPayload,
  LobbyRespondJoinRequestPayload,
  LobbySetReadyPayload,
  LobbySetTeamsEnabledPayload,
  LobbySetTurnTimerPayload,
  LobbyStartMatchPayload,
  LobbyUpdateHouseRulesPayload,
  MatchIntentPayload,
  ProfileUpdateAvatarPayload,
  ProtocolError,
  RoomChatSendPayload,
  RoomPeekSendPayload,
  RoomReactionSendPayload,
  ServerToClientEvents,
  SocialInviteFriendPayload,
  TableReaction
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
  return withAckTimeout<LobbyJoinAckPayload>((done) => {
    socket.emit("lobby:join", payload, done);
  });
}

export function emitLobbyRespondJoinRequest(
  socket: TaloClientSocket,
  payload: LobbyRespondJoinRequestPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:respond_join_request", payload, done);
    }
  );
}

export function emitLobbyCancelJoinRequest(
  socket: TaloClientSocket,
  payload: LobbyCancelJoinRequestPayload
) {
  return withAckTimeout<void>((done) => {
    socket.emit("lobby:cancel_join_request", payload, done);
  });
}

export function emitLobbyLeave(socket: TaloClientSocket) {
  return withAckTimeout<void>((done) => {
    socket.emit("lobby:leave", done);
  });
}

export function emitLobbyTakeSeat(socket: TaloClientSocket) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:take_seat", done);
    }
  );
}

export function emitLobbySetTurnTimer(
  socket: TaloClientSocket,
  payload: LobbySetTurnTimerPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:set_turn_timer", payload, done);
    }
  );
}

export function emitRoomChatSend(
  socket: TaloClientSocket,
  payload: RoomChatSendPayload
) {
  return withAckTimeout<{ message: ChatMessage }>((done) => {
    socket.emit("room:chat_send", payload, done);
  });
}

export function emitRoomReactionSend(
  socket: TaloClientSocket,
  payload: RoomReactionSendPayload
) {
  return withAckTimeout<{ reaction: TableReaction }>((done) => {
    socket.emit("room:reaction_send", payload, done);
  });
}

export function emitRoomPeekSend(
  socket: TaloClientSocket,
  payload: RoomPeekSendPayload,
  onResult?: (res: import("@talo/protocol").AckResult) => void
) {
  // Pass silent ack so background peek sync never surfaces disruptive error:protocol toasts
  socket.emit("room:peek_send", payload, (res) => {
    onResult?.(res);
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

export function emitProfileUpdateAvatar(
  socket: TaloClientSocket,
  payload: ProfileUpdateAvatarPayload
) {
  return withAckTimeout<{ avatar: import("@talo/protocol").AvatarConfig }>(
    (done) => {
      socket.emit("profile:update_avatar", payload, done);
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

export function emitLobbyRematch(socket: TaloClientSocket) {
  return withAckTimeout<{ matchId: string }>((done) => {
    socket.emit("lobby:rematch", done);
  });
}

export function emitLobbyRematchReady(socket: TaloClientSocket) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:rematch_ready", done);
    }
  );
}

export function emitSocialInviteFriend(
  socket: TaloClientSocket,
  payload: SocialInviteFriendPayload
) {
  return withAckTimeout<void>((done) => {
    socket.emit("social:invite_friend", payload, done);
  });
}

export function emitLobbySetTeamsEnabled(
  socket: TaloClientSocket,
  payload: LobbySetTeamsEnabledPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:set_teams_enabled", payload, done);
    }
  );
}

export function emitLobbyAssignTeam(
  socket: TaloClientSocket,
  payload: LobbyAssignTeamPayload
) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:assign_team", payload, done);
    }
  );
}

export function emitLobbyAutoBalanceTeams(socket: TaloClientSocket) {
  return withAckTimeout<{ room: import("@talo/protocol").RoomSnapshot }>(
    (done) => {
      socket.emit("lobby:auto_balance_teams", done);
    }
  );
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
