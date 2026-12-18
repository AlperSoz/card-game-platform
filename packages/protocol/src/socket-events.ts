import type {
  EngineEvent,
  MatchResult,
  PlayerViewState
} from "@talo/engine";
import { HouseRuleValueSchema } from "@talo/engine";
import { z } from "zod";
import { DisplayNameSchema, type GuestSession } from "./auth.js";
import { ClientGameIntentSchema } from "./intents.js";
import {
  BotDifficultySchema,
  RoomVisibilitySchema,
  type RoomSnapshot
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
    token: z.string().min(1).optional(),
    displayName: DisplayNameSchema.optional()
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

export const LobbyCreatePayloadSchema = z.object({
  name: z.string().trim().min(1).max(40),
  presetId: z.string().min(1),
  visibility: RoomVisibilitySchema.default("public"),
  houseRuleOverrides: z.record(HouseRuleValueSchema).optional(),
  botCount: z.number().int().min(0).max(5).optional(),
  botDifficulty: BotDifficultySchema.optional()
});
export type LobbyCreatePayload = z.infer<typeof LobbyCreatePayloadSchema>;

export const LobbyJoinPayloadSchema = z
  .object({
    roomId: z.string().min(1).optional(),
    inviteCode: z.string().trim().min(1).optional()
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

export const LobbyAddBotPayloadSchema = z.object({
  difficulty: BotDifficultySchema.optional(),
  name: DisplayNameSchema.optional()
});
export type LobbyAddBotPayload = z.infer<typeof LobbyAddBotPayloadSchema>;

export const LobbyRemoveBotPayloadSchema = z.object({
  botPlayerId: z.string().min(1)
});
export type LobbyRemoveBotPayload = z.infer<typeof LobbyRemoveBotPayloadSchema>;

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
}

export interface LobbyStateEvent {
  room: RoomSnapshot;
}

export interface LobbyKickedEvent {
  roomId: string;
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
    ack?: (res: AckResult<{ room: RoomSnapshot }>) => void
  ) => void;
  "lobby:leave": (ack?: (res: AckResult) => void) => void;
  "lobby:set_ready": (
    payload: LobbySetReadyPayload,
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
  "lobby:state": (payload: LobbyStateEvent) => void;
  "lobby:kicked": (payload: LobbyKickedEvent) => void;
  "lobby:player_disconnected": (payload: LobbyPlayerDisconnectedEvent) => void;
  "lobby:player_reconnected": (payload: LobbyPlayerReconnectedEvent) => void;
  "match:started": (payload: MatchStartedEvent) => void;
  "match:state": (payload: MatchStateEvent) => void;
  "match:ended": (payload: MatchEndedEvent) => void;
  "match:aborted": (payload: MatchAbortedEvent) => void;
  "error:protocol": (payload: ProtocolError) => void;
}
