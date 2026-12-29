import type {
  EngineEvent,
  MatchResult,
  PlayerViewState
} from "@talo/engine";
import { HouseRuleValueSchema } from "@talo/engine";
import { z } from "zod";
import { DisplayNameSchema, type GuestSession } from "./auth.js";
import {
  AvatarConfigPatchSchema,
  AvatarConfigSchema,
  type AvatarConfig
} from "./cosmetics.js";
import { ClientGameIntentSchema } from "./intents.js";
import {
  BotDifficultySchema,
  ChatChannelSchema,
  QuickReactionIdSchema,
  RoomVisibilitySchema,
  TeamIdSchema,
  TurnTimerSecondsSchema,
  type ChatMessage,
  type PendingJoinRequest,
  type RoomSnapshot,
  type TableReaction,
  type TurnDeadline
} from "./lobby.js";

export const ProtocolErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1)
});
export type ProtocolError = z.infer<typeof ProtocolErrorSchema>;

export type AckResult<T = void> =
  | ([T] extends [void] ? { ok: true } : { ok: true } & T)
  | { ok: false; error: ProtocolError };

export const SessionIdentifyPayloadSchema = z
  .object({
    token: z.string().min(1).max(2048).optional(),
    displayName: DisplayNameSchema.optional(),
    avatar: AvatarConfigSchema.optional()
  })
  .refine(
    (data) => data.token !== undefined || data.displayName !== undefined,
    {
      message: "Either 'token' or 'displayName' must be provided"
    }
  );
export type SessionIdentifyPayload = z.infer<
  typeof SessionIdentifyPayloadSchema
>;

export const ProfileUpdateAvatarPayloadSchema = z.object({
  avatar: AvatarConfigPatchSchema
});
export type ProfileUpdateAvatarPayload = z.infer<
  typeof ProfileUpdateAvatarPayloadSchema
>;

export const LobbyCreatePayloadSchema = z.object({
  name: z.string().trim().min(1).max(40),
  presetId: z.string().min(1),
  visibility: RoomVisibilitySchema.default("public"),
  requiresApproval: z.boolean().optional(),
  teamsEnabled: z.boolean().optional(),
  houseRuleOverrides: z.record(HouseRuleValueSchema).optional(),
  botCount: z.number().int().min(0).max(5).optional(),
  botDifficulty: BotDifficultySchema.optional(),
  turnTimerSeconds: TurnTimerSecondsSchema.optional()
});
export type LobbyCreatePayload = z.infer<typeof LobbyCreatePayloadSchema>;

export const LobbyJoinPayloadSchema = z
  .object({
    roomId: z.string().min(1).optional(),
    inviteCode: z.string().trim().min(1).optional(),
    asSpectator: z.boolean().optional()
  })
  .refine(
    (data) => data.roomId !== undefined || data.inviteCode !== undefined,
    {
      message: "Either 'roomId' or 'inviteCode' must be provided"
    }
  );
export type LobbyJoinPayload = z.infer<typeof LobbyJoinPayloadSchema>;

export const LobbySetReadyPayloadSchema = z.object({
  isReady: z.boolean()
});
export type LobbySetReadyPayload = z.infer<typeof LobbySetReadyPayloadSchema>;

export const LobbyUpdateHouseRulesPayloadSchema = z.object({
  overrides: z.record(HouseRuleValueSchema)
});
export type LobbyUpdateHouseRulesPayload = z.infer<
  typeof LobbyUpdateHouseRulesPayloadSchema
>;

export const LobbyChangePresetPayloadSchema = z.object({
  presetId: z.string().min(1),
  houseRuleOverrides: z.record(HouseRuleValueSchema).optional()
});
export type LobbyChangePresetPayload = z.infer<
  typeof LobbyChangePresetPayloadSchema
>;

export const LobbyKickPayloadSchema = z.object({
  targetPlayerId: z.string().min(1)
});
export type LobbyKickPayload = z.infer<typeof LobbyKickPayloadSchema>;

export const LobbyRespondJoinRequestPayloadSchema = z.object({
  targetPlayerId: z.string().min(1),
  approve: z.boolean()
});
export type LobbyRespondJoinRequestPayload = z.infer<
  typeof LobbyRespondJoinRequestPayloadSchema
>;

export const LobbyCancelJoinRequestPayloadSchema = z.object({
  roomId: z.string().min(1)
});
export type LobbyCancelJoinRequestPayload = z.infer<
  typeof LobbyCancelJoinRequestPayloadSchema
>;

export type LobbyJoinAckPayload =
  | {
      pendingApproval?: false;
      room: RoomSnapshot;
      matchState?: PlayerViewState | null;
      chatMessages?: ChatMessage[];
    }
  | {
      pendingApproval: true;
      roomId: string;
      roomName: string;
    };

export const LobbyAddBotPayloadSchema = z.object({
  difficulty: BotDifficultySchema.optional(),
  name: DisplayNameSchema.optional()
});
export type LobbyAddBotPayload = z.infer<typeof LobbyAddBotPayloadSchema>;

export const LobbyRemoveBotPayloadSchema = z.object({
  botPlayerId: z.string().min(1)
});
export type LobbyRemoveBotPayload = z.infer<typeof LobbyRemoveBotPayloadSchema>;

export const LobbySetTurnTimerPayloadSchema = z.object({
  turnTimerSeconds: TurnTimerSecondsSchema
});
export type LobbySetTurnTimerPayload = z.infer<
  typeof LobbySetTurnTimerPayloadSchema
>;

export const RoomChatSendPayloadSchema = z.object({
  text: z.string().trim().min(1).max(240),
  channel: ChatChannelSchema.optional()
});
export type RoomChatSendPayload = z.infer<typeof RoomChatSendPayloadSchema>;

export const LobbySetTeamsEnabledPayloadSchema = z.object({
  enabled: z.boolean()
});
export type LobbySetTeamsEnabledPayload = z.infer<
  typeof LobbySetTeamsEnabledPayloadSchema
>;

export const LobbyAssignTeamPayloadSchema = z.object({
  targetPlayerId: z.string().min(1),
  teamId: TeamIdSchema
});
export type LobbyAssignTeamPayload = z.infer<
  typeof LobbyAssignTeamPayloadSchema
>;

export const RoomReactionSendPayloadSchema = z.object({
  reactionId: QuickReactionIdSchema
});
export type RoomReactionSendPayload = z.infer<
  typeof RoomReactionSendPayloadSchema
>;

export const RoomPeekSendPayloadSchema = z.object({
  isPeeking: z.boolean()
});
export type RoomPeekSendPayload = z.infer<typeof RoomPeekSendPayloadSchema>;

export const LobbyStartMatchPayloadSchema = z.object({
  seed: z.union([z.string().min(1), z.number().int()]).optional()
});
export type LobbyStartMatchPayload = z.infer<
  typeof LobbyStartMatchPayloadSchema
>;

export const MatchIntentPayloadSchema = z.object({
  intent: ClientGameIntentSchema
});
export type MatchIntentPayload = z.infer<typeof MatchIntentPayloadSchema>;

export interface SessionReadyEvent {
  session: GuestSession;
  activeRoomId: string | null;
  room: RoomSnapshot | null;
  matchState: PlayerViewState | null;
  chatMessages?: ChatMessage[];
}

export interface LobbyStateEvent {
  room: RoomSnapshot;
}

export interface LobbyKickedEvent {
  roomId: string;
  reason: string;
}

export interface LobbyJoinRequestEvent {
  roomId: string;
  request: PendingJoinRequest;
}

export interface LobbyJoinApprovedEvent {
  room: RoomSnapshot;
  matchState?: PlayerViewState | null;
  chatMessages?: ChatMessage[];
}

export interface LobbyJoinDeniedEvent {
  roomId: string;
  roomName: string;
  reason: string;
}

export interface LobbyPlayerDisconnectedEvent {
  roomId: string;
  playerId: string;
  graceExpiresAt: string;
}

export interface LobbyPlayerReconnectedEvent {
  roomId: string;
  playerId: string;
}

export interface MatchStartedEvent {
  roomId: string;
  matchId: string;
  state: PlayerViewState;
  events: EngineEvent[];
}

export interface MatchStateEvent {
  roomId: string;
  matchId: string;
  state: PlayerViewState;
  events: EngineEvent[];
}

export interface MatchEndedEvent {
  roomId: string;
  matchId: string;
  matchResult: MatchResult;
  finalState: PlayerViewState;
}

export interface MatchAbortedEvent {
  roomId: string;
  matchId: string;
  reason: string;
  disconnectedPlayerId: string | null;
}

export interface RoomChatMessageEvent {
  message: ChatMessage;
}

export interface RoomReactionEvent {
  reaction: TableReaction;
}

export interface RoomPeekStateEvent {
  roomId: string;
  playerId: string;
  isPeeking: boolean;
}

export interface MatchTurnTimerEvent {
  roomId: string;
  matchId: string;
  deadline: TurnDeadline | null;
}

export interface MatchAfkAutoActionEvent {
  roomId: string;
  matchId: string;
  playerId: string;
  displayName: string;
  actionSummary: string;
}

export const SocialInviteFriendPayloadSchema = z.object({
  friendPlayerId: z.string().min(1)
});
export type SocialInviteFriendPayload = z.infer<
  typeof SocialInviteFriendPayloadSchema
>;

export interface SocialInviteReceivedEvent {
  roomId: string;
  roomName: string;
  inviteCode: string;
  presetName: string;
  fromPlayerId: string;
  fromDisplayName: string;
  fromUsername: string | null;
  visibility: "public" | "private";
}

export interface MatchSeatBotTakeoverEvent {
  roomId: string;
  matchId: string;
  playerId: string;
  displayName: string;
}

export interface MatchSeatReclaimedEvent {
  roomId: string;
  matchId: string;
  playerId: string;
  displayName: string;
}

export interface MatchSeatSwappedEvent {
  roomId: string;
  matchId: string;
  replacedBotName: string;
  newPlayerId: string;
  newDisplayName: string;
}

export interface ServerRestartingEvent {
  message: string;
  reconnectAfterMs: number;
}

export interface ClientToServerEvents {
  "session:identify": (
    payload: SessionIdentifyPayload,
    ack?: (res: AckResult<SessionReadyEvent>) => void
  ) => void;
  "lobby:create": (
    payload: LobbyCreatePayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:join": (
    payload: LobbyJoinPayload,
    ack?: (res: AckResult<LobbyJoinAckPayload>) => void
  ) => void;
  "lobby:respond_join_request": (
    payload: LobbyRespondJoinRequestPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:cancel_join_request": (
    payload: LobbyCancelJoinRequestPayload,
    ack?: (res: AckResult) => void
  ) => void;
  "lobby:leave": (ack?: (res: AckResult) => void) => void;
  "lobby:take_seat": (
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:set_ready": (
    payload: LobbySetReadyPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "profile:update_avatar": (
    payload: ProfileUpdateAvatarPayload,
    ack?: (res: AckResult<{ avatar: AvatarConfig }>) => void
  ) => void;
  "lobby:set_turn_timer": (
    payload: LobbySetTurnTimerPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:update_house_rules": (
    payload: LobbyUpdateHouseRulesPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:change_preset": (
    payload: LobbyChangePresetPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:kick": (
    payload: LobbyKickPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:add_bot": (
    payload?: LobbyAddBotPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:remove_bot": (
    payload: LobbyRemoveBotPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:start_match": (
    payload?: LobbyStartMatchPayload,
    ack?: (res: AckResult<{ matchId: string }>) => void
  ) => void;
  "lobby:rematch": (
    ack?: (res: AckResult<{ matchId: string }>) => void
  ) => void;
  "lobby:rematch_ready": (
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:subscribe_browser": () => void;
  "lobby:unsubscribe_browser": () => void;
  "social:invite_friend": (
    payload: SocialInviteFriendPayload,
    ack?: (res: AckResult) => void
  ) => void;
  "lobby:set_teams_enabled": (
    payload: LobbySetTeamsEnabledPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:assign_team": (
    payload: LobbyAssignTeamPayload,
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:auto_balance_teams": (
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "room:chat_send": (
    payload: RoomChatSendPayload,
    ack?: (res: AckResult<{ message: ChatMessage }>) => void
  ) => void;
  "room:reaction_send": (
    payload: RoomReactionSendPayload,
    ack?: (res: AckResult<{ reaction: TableReaction }>) => void
  ) => void;
  "room:peek_send": (
    payload: RoomPeekSendPayload,
    ack?: (res: AckResult) => void
  ) => void;
  "match:intent": (
    payload: MatchIntentPayload,
    ack?: (
      res: AckResult<{ events: EngineEvent[]; matchResult?: MatchResult }>
    ) => void
  ) => void;
  "match:request_state": (
    ack?: (res: AckResult<{ state: PlayerViewState }>) => void
  ) => void;
}

export interface ServerToClientEvents {
  "session:ready": (payload: SessionReadyEvent) => void;
  "lobbies:changed": () => void;
  "lobby:state": (payload: LobbyStateEvent) => void;
  "lobby:kicked": (payload: LobbyKickedEvent) => void;
  "lobby:join_request": (payload: LobbyJoinRequestEvent) => void;
  "lobby:join_approved": (payload: LobbyJoinApprovedEvent) => void;
  "lobby:join_denied": (payload: LobbyJoinDeniedEvent) => void;
  "lobby:player_disconnected": (payload: LobbyPlayerDisconnectedEvent) => void;
  "lobby:player_reconnected": (payload: LobbyPlayerReconnectedEvent) => void;
  "room:chat_message": (payload: RoomChatMessageEvent) => void;
  "room:reaction": (payload: RoomReactionEvent) => void;
  "room:peek_state": (payload: RoomPeekStateEvent) => void;
  "match:started": (payload: MatchStartedEvent) => void;
  "match:state": (payload: MatchStateEvent) => void;
  "match:ended": (payload: MatchEndedEvent) => void;
  "match:aborted": (payload: MatchAbortedEvent) => void;
  "match:turn_timer": (payload: MatchTurnTimerEvent) => void;
  "match:afk_auto_action": (payload: MatchAfkAutoActionEvent) => void;
  "match:seat_bot_takeover": (payload: MatchSeatBotTakeoverEvent) => void;
  "match:seat_reclaimed": (payload: MatchSeatReclaimedEvent) => void;
  "match:seat_swapped": (payload: MatchSeatSwappedEvent) => void;
  "social:invite_received": (payload: SocialInviteReceivedEvent) => void;
  "server:restarting": (payload: ServerRestartingEvent) => void;
  "error:protocol": (payload: ProtocolError) => void;
}
