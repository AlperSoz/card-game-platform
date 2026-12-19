import { randomInt, randomUUID } from "node:crypto";
import {
  applyHouseRules,
  applyIntent,
  chooseBotIntent,
  createMatch,
  filterStateForPlayer,
  validateIntent,
  type EngineEvent,
  type GameDefinition,
  type HouseRuleValue,
  type MatchResult,
  type MatchState,
  type PlayerIntent,
  type PlayerViewState
} from "@talo/engine";
import type {
  BotDifficulty,
  ChatMessage,
  ClientGameIntent,
  LobbyPlayer,
  ProtocolError,
  PublicLobbySummary,
  QuickReactionId,
  RoomSnapshot,
  RoomStatus,
  RoomVisibility,
  Spectator,
  TableReaction,
  TurnDeadline,
  TurnTimerSeconds
} from "@talo/protocol";
import type { PresetService } from "../presets/preset-service.js";
import type { StorageRepository } from "../storage/repository.js";

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_CODE_LENGTH = 6;
const BOT_NAMES = [
  "Bot Nova",
  "Bot Orion",
  "Bot Atlas",
  "Bot Vega",
  "Bot Echo",
  "Bot Lyra"
] as const;
const MAX_CONSECUTIVE_BOT_ACTIONS = 200;
const MAX_CHAT_HISTORY = 50;
const CHAT_RATE_WINDOW_MS = 5_000;
const CHAT_RATE_MAX_MESSAGES = 5;
const REACTION_COOLDOWN_MS = 1_200;

export interface AuthenticatedPlayer {
  playerId: string;
  displayName: string;
}

export interface PerPlayerViewEntry {
  playerId: string;
  socketId: string | null;
  state: PlayerViewState;
}

export interface RoomManagerCallbacks {
  onRoomUpdated?: (room: RoomSnapshot) => void;
  onPlayerKicked?: (
    roomId: string,
    targetPlayerId: string,
    targetSocketId: string | null,
    reason: string
  ) => void;
  onPlayerDisconnected?: (
    roomId: string,
    playerId: string,
    graceExpiresAt: string
  ) => void;
  onPlayerReconnected?: (roomId: string, playerId: string) => void;
  onMatchStarted?: (
    roomId: string,
    matchId: string,
    perPlayerStates: PerPlayerViewEntry[],
    events: EngineEvent[]
  ) => void;
  onMatchStateUpdated?: (
    roomId: string,
    matchId: string,
    perPlayerStates: PerPlayerViewEntry[],
    events: EngineEvent[]
  ) => void;
  onMatchEnded?: (
    roomId: string,
    matchId: string,
    matchResult: MatchResult,
    perPlayerFinalStates: PerPlayerViewEntry[]
  ) => void;
  onMatchAborted?: (
    roomId: string,
    matchId: string,
    reason: string,
    disconnectedPlayerId: string | null,
    recipientSocketIds: string[]
  ) => void;
  onTurnTimerUpdated?: (
    roomId: string,
    matchId: string,
    deadline: TurnDeadline | null
  ) => void;
  onAfkAutoAction?: (
    roomId: string,
    matchId: string,
    playerId: string,
    displayName: string,
    actionSummary: string
  ) => void;
  onChatMessage?: (roomId: string, message: ChatMessage) => void;
  onTableReaction?: (roomId: string, reaction: TableReaction) => void;
}

export interface RoomManagerOptions {
  disconnectGraceMs: number;
  lobbyDisconnectGraceMs: number;
  botTurnDelayMs?: number | undefined;
  turnTimerScaleMs?: number | undefined;
  onMatchResultSaved?: ((result: MatchResult) => void) | undefined;
  callbacks?: RoomManagerCallbacks;
}

interface InternalPlayer {
  playerId: string;
  displayName: string;
  seatIndex: number;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  disconnectedAt: string | null;
  socketId: string | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  isBot: boolean;
  botDifficulty: BotDifficulty | null;
}

interface InternalSpectator {
  playerId: string;
  displayName: string;
  isConnected: boolean;
  socketId: string | null;
  joinedAt: string;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
}

interface InternalRoom {
  roomId: string;
  inviteCode: string;
  name: string;
  visibility: RoomVisibility;
  status: RoomStatus;
  hostPlayerId: string;
  presetId: string;
  baseDefinition: GameDefinition;
  effectiveDefinition: GameDefinition;
  houseRuleOverrides: Record<string, HouseRuleValue>;
  houseRulesApplied: Record<string, HouseRuleValue>;
  players: InternalPlayer[];
  spectators: InternalSpectator[];
  turnTimerSeconds: TurnTimerSeconds;
  activeTurnDeadline: TurnDeadline | null;
  humanTurnTimer: ReturnType<typeof setTimeout> | null;
  chatMessages: ChatMessage[];
  chatRateTimestamps: Map<string, number[]>;
  reactionRateTimestamps: Map<string, number>;
  activeMatchId: string | null;
  matchState: MatchState | null;
  lastMatchResult: MatchResult | null;
  botTurnTimer: ReturnType<typeof setTimeout> | null;
  consecutiveBotActions: number;
  createdAt: string;
}

export type ManagerResult<T = void> =
  | ([T] extends [void] ? { ok: true } : { ok: true } & T)
  | { ok: false; error: ProtocolError };

function err(code: string, message: string): { ok: false; error: ProtocolError } {
  return { ok: false, error: { code, message } };
}

function generateInviteCode(existingCodes: Set<string>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = "";
    for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
      code += INVITE_CODE_ALPHABET[randomInt(0, INVITE_CODE_ALPHABET.length)]!;
    }
    if (!existingCodes.has(code)) {
      return code;
    }
  }
  return `R${randomUUID().slice(0, 5).toUpperCase()}`;
}

export class RoomManager {
  private readonly rooms = new Map<string, InternalRoom>();
  private readonly inviteIndex = new Map<string, string>();
  private readonly playerRoomIndex = new Map<string, string>();
  private readonly botTurnDelayMs: number;
  private readonly turnTimerScaleMs: number;
  private callbacks: RoomManagerCallbacks;

  constructor(
    private readonly presetService: PresetService,
    private readonly storage: StorageRepository,
    private readonly options: RoomManagerOptions
  ) {
    this.botTurnDelayMs = options.botTurnDelayMs ?? 650;
    this.turnTimerScaleMs = options.turnTimerScaleMs ?? 1000;
    this.callbacks = options.callbacks ?? {};
  }

  setCallbacks(callbacks: RoomManagerCallbacks): void {
    this.callbacks = callbacks;
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getRoomIdForPlayer(playerId: string): string | null {
    return this.playerRoomIndex.get(playerId) ?? null;
  }

  getRoomSnapshot(roomId: string): RoomSnapshot | null {
    const room = this.rooms.get(roomId);
    return room ? this.toRoomSnapshot(room) : null;
  }

  getRoomSnapshotForPlayer(playerId: string): RoomSnapshot | null {
    const roomId = this.playerRoomIndex.get(playerId);
    return roomId ? this.getRoomSnapshot(roomId) : null;
  }

  getPlayerViewState(playerId: string): PlayerViewState | null {
    const roomId = this.playerRoomIndex.get(playerId);
    if (!roomId) return null;
    const room = this.rooms.get(roomId);
    if (!room || !room.matchState) return null;
    return filterStateForPlayer(room.matchState, playerId);
  }

  listPublicLobbies(): PublicLobbySummary[] {
    const lobbies: PublicLobbySummary[] = [];
    for (const room of this.rooms.values()) {
      if (
        room.visibility === "public" &&
        (room.status === "lobby" || room.status === "in_match")
      ) {
        const host = room.players.find((p) => p.playerId === room.hostPlayerId);
        lobbies.push({
          roomId: room.roomId,
          name: room.name,
          presetId: room.presetId,
          presetName: room.effectiveDefinition.meta.name,
          category: room.effectiveDefinition.meta.category ?? "classic",
          visibility: room.visibility,
          status: room.status,
          playerCount: room.players.length,
          spectatorCount: room.spectators.length,
          turnTimerSeconds: room.turnTimerSeconds,
          minPlayers: room.effectiveDefinition.meta.minPlayers,
          maxPlayers: room.effectiveDefinition.meta.maxPlayers,
          hostDisplayName: host?.displayName ?? "Host",
          createdAt: room.createdAt
        });
      }
    }
    lobbies.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return lobbies;
  }

  createRoom(
    player: AuthenticatedPlayer,
    socketId: string,
    input: {
      name: string;
      presetId: string;
      visibility: RoomVisibility;
      houseRuleOverrides?: Record<string, HouseRuleValue> | undefined;
      botCount?: number | undefined;
      botDifficulty?: BotDifficulty | undefined;
      turnTimerSeconds?: TurnTimerSeconds | undefined;
    }
  ): ManagerResult<{ room: RoomSnapshot }> {
    if (this.playerRoomIndex.has(player.playerId)) {
      return err(
        "ALREADY_IN_ROOM",
        "Leave your current room before creating a new one"
      );
    }

    const preset = this.presetService.getPreset(input.presetId);
    if (!preset) {
      return err("PRESET_NOT_FOUND", `Preset '${input.presetId}' was not found`);
    }

    const overrides = { ...(input.houseRuleOverrides ?? {}) };
    let appliedResult: {
      definition: GameDefinition;
      applied: Record<string, HouseRuleValue>;
    };
    try {
      appliedResult = applyHouseRules(preset.definition, overrides);
    } catch (error) {
      return err(
        "INVALID_HOUSE_RULES",
        error instanceof Error ? error.message : "Invalid house rule overrides"
      );
    }

    const roomId = `room_${randomUUID()}`;
    const inviteCode = generateInviteCode(new Set(this.inviteIndex.keys()));
    const hostPlayer: InternalPlayer = {
      playerId: player.playerId,
      displayName: player.displayName,
      seatIndex: 0,
      isHost: true,
      isReady: false,
      isConnected: true,
      disconnectedAt: null,
      socketId,
      disconnectTimer: null,
      isBot: false,
      botDifficulty: null
    };

    const requestedBots = Math.max(0, input.botCount ?? 0);
    const maxBotsAllowed = Math.max(
      0,
      appliedResult.definition.meta.maxPlayers - 1
    );
    const botsToSeat = Math.min(requestedBots, maxBotsAllowed);
    const botDifficulty = input.botDifficulty ?? "standard";
    const resolvedTurnTimer: TurnTimerSeconds =
      input.turnTimerSeconds ??
      (input.visibility === "public" && botsToSeat === 0 ? 30 : 0);

    const room: InternalRoom = {
      roomId,
      inviteCode,
      name: input.name,
      visibility: input.visibility,
      status: "lobby",
      hostPlayerId: player.playerId,
      presetId: preset.id,
      baseDefinition: preset.definition,
      effectiveDefinition: appliedResult.definition,
      houseRuleOverrides: overrides,
      houseRulesApplied: appliedResult.applied,
      players: [hostPlayer],
      spectators: [],
      turnTimerSeconds: resolvedTurnTimer,
      activeTurnDeadline: null,
      humanTurnTimer: null,
      chatMessages: [],
      chatRateTimestamps: new Map(),
      reactionRateTimestamps: new Map(),
      activeMatchId: null,
      matchState: null,
      lastMatchResult: null,
      botTurnTimer: null,
      consecutiveBotActions: 0,
      createdAt: new Date().toISOString()
    };

    for (let i = 0; i < botsToSeat; i++) {
      room.players.push(this.createBotPlayer(room, botDifficulty));
    }
    this.reindexLobbySeats(room);

    this.rooms.set(roomId, room);
    this.inviteIndex.set(inviteCode, roomId);
    this.playerRoomIndex.set(player.playerId, roomId);

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  joinRoom(
    player: AuthenticatedPlayer,
    socketId: string,
    input: {
      roomId?: string | undefined;
      inviteCode?: string | undefined;
      asSpectator?: boolean | undefined;
    }
  ): ManagerResult<{
    room: RoomSnapshot;
    matchState: PlayerViewState | null;
    chatMessages: ChatMessage[];
  }> {
    let targetRoomId: string | undefined;
    if (input.roomId) {
      targetRoomId = input.roomId;
    } else if (input.inviteCode) {
      targetRoomId = this.inviteIndex.get(input.inviteCode.trim().toUpperCase());
    }

    if (!targetRoomId) {
      return err("ROOM_NOT_FOUND", "No room matches that invite code or ID");
    }

    const room = this.rooms.get(targetRoomId);
    if (!room) {
      return err("ROOM_NOT_FOUND", "No room matches that invite code or ID");
    }

    const currentRoomId = this.playerRoomIndex.get(player.playerId);
    if (currentRoomId && currentRoomId !== room.roomId) {
      return err(
        "ALREADY_IN_ROOM",
        "You are already in another room; leave it first"
      );
    }

    const existingPlayer = room.players.find(
      (p) => p.playerId === player.playerId
    );
    if (existingPlayer) {
      this.clearPlayerTimer(existingPlayer);
      existingPlayer.socketId = socketId;
      existingPlayer.isConnected = true;
      existingPlayer.disconnectedAt = null;
      existingPlayer.displayName = player.displayName;
      const snapshot = this.toRoomSnapshot(room);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, player.playerId)
        : null;
      this.callbacks.onRoomUpdated?.(snapshot);
      return {
        ok: true,
        room: snapshot,
        matchState,
        chatMessages: [...room.chatMessages]
      };
    }

    const existingSpectator = room.spectators.find(
      (s) => s.playerId === player.playerId
    );
    if (existingSpectator) {
      this.clearSpectatorTimer(existingSpectator);
      existingSpectator.socketId = socketId;
      existingSpectator.isConnected = true;
      existingSpectator.displayName = player.displayName;
      const snapshot = this.toRoomSnapshot(room);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, player.playerId)
        : null;
      this.callbacks.onRoomUpdated?.(snapshot);
      return {
        ok: true,
        room: snapshot,
        matchState,
        chatMessages: [...room.chatMessages]
      };
    }

    if (input.asSpectator === true || room.status === "in_match") {
      const spectator: InternalSpectator = {
        playerId: player.playerId,
        displayName: player.displayName,
        isConnected: true,
        socketId,
        joinedAt: new Date().toISOString(),
        disconnectTimer: null
      };
      room.spectators.push(spectator);
      this.playerRoomIndex.set(player.playerId, room.roomId);

      const snapshot = this.toRoomSnapshot(room);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, player.playerId)
        : null;
      this.callbacks.onRoomUpdated?.(snapshot);
      return {
        ok: true,
        room: snapshot,
        matchState,
        chatMessages: [...room.chatMessages]
      };
    }

    if (room.players.length >= room.effectiveDefinition.meta.maxPlayers) {
      return err("ROOM_FULL", "This room has reached its player limit");
    }

    const newPlayer: InternalPlayer = {
      playerId: player.playerId,
      displayName: player.displayName,
      seatIndex: room.players.length,
      isHost: false,
      isReady: false,
      isConnected: true,
      disconnectedAt: null,
      socketId,
      disconnectTimer: null,
      isBot: false,
      botDifficulty: null
    };

    room.players.push(newPlayer);
    this.playerRoomIndex.set(player.playerId, room.roomId);

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return {
      ok: true,
      room: snapshot,
      matchState: null,
      chatMessages: [...room.chatMessages]
    };
  }

  takeSeat(playerId: string): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.players.some((p) => p.playerId === playerId)) {
      return err("ALREADY_SEATED", "You are already seated at this table");
    }
    const specIdx = room.spectators.findIndex((s) => s.playerId === playerId);
    if (specIdx === -1) {
      return err("NOT_SPECTATING", "You are not spectating this room");
    }
    if (room.status !== "lobby") {
      return err(
        "MATCH_IN_PROGRESS",
        "Wait for the current match to finish before taking a seat"
      );
    }
    if (room.players.length >= room.effectiveDefinition.meta.maxPlayers) {
      return err("ROOM_FULL", "No open seats available right now");
    }

    const [spec] = room.spectators.splice(specIdx, 1);
    if (!spec) {
      return err("NOT_SPECTATING", "Spectator entry not found");
    }
    this.clearSpectatorTimer(spec);

    room.players.push({
      playerId: spec.playerId,
      displayName: spec.displayName,
      seatIndex: room.players.length,
      isHost: false,
      isReady: false,
      isConnected: spec.isConnected,
      disconnectedAt: null,
      socketId: spec.socketId,
      disconnectTimer: null,
      isBot: false,
      botDifficulty: null
    });
    this.reindexLobbySeats(room);

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  setTurnTimer(
    hostId: string,
    turnTimerSeconds: TurnTimerSeconds
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can change the turn timer");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot change turn timer mid-match");
    }

    room.turnTimerSeconds = turnTimerSeconds;
    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  sendChatMessage(
    playerId: string,
    rawText: string
  ): ManagerResult<{ message: ChatMessage }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    const sender = this.findRoomParticipant(room, playerId);
    if (!sender) {
      return err("NOT_IN_ROOM", "You are not a member of this room");
    }

    const trimmed = rawText.trim();
    if (trimmed.length === 0 || trimmed.length > 240) {
      return err("VALIDATION_ERROR", "Chat message must be 1–240 characters");
    }

    const now = Date.now();
    const recent = (room.chatRateTimestamps.get(playerId) ?? []).filter(
      (ts) => now - ts < CHAT_RATE_WINDOW_MS
    );
    if (recent.length >= CHAT_RATE_MAX_MESSAGES) {
      return err("RATE_LIMITED", "Slow down — too many chat messages sent");
    }
    recent.push(now);
    room.chatRateTimestamps.set(playerId, recent);

    const message: ChatMessage = {
      id: `chat_${randomUUID()}`,
      roomId: room.roomId,
      senderPlayerId: sender.playerId,
      senderDisplayName: sender.displayName,
      isSpectator: sender.isSpectator,
      text: trimmed,
      createdAt: new Date(now).toISOString()
    };

    room.chatMessages.push(message);
    if (room.chatMessages.length > MAX_CHAT_HISTORY) {
      room.chatMessages.splice(0, room.chatMessages.length - MAX_CHAT_HISTORY);
    }

    this.callbacks.onChatMessage?.(room.roomId, message);
    return { ok: true, message };
  }

  sendReaction(
    playerId: string,
    reactionId: QuickReactionId
  ): ManagerResult<{ reaction: TableReaction }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    const sender = this.findRoomParticipant(room, playerId);
    if (!sender) {
      return err("NOT_IN_ROOM", "You are not a member of this room");
    }

    const now = Date.now();
    const lastSentAt = room.reactionRateTimestamps.get(playerId) ?? 0;
    if (now - lastSentAt < REACTION_COOLDOWN_MS) {
      return err("RATE_LIMITED", "Wait a moment before sending another reaction");
    }
    room.reactionRateTimestamps.set(playerId, now);

    const reaction: TableReaction = {
      id: `rx_${randomUUID()}`,
      roomId: room.roomId,
      senderPlayerId: sender.playerId,
      senderDisplayName: sender.displayName,
      isSpectator: sender.isSpectator,
      reactionId,
      createdAt: new Date(now).toISOString()
    };

    this.callbacks.onTableReaction?.(room.roomId, reaction);
    return { ok: true, reaction };
  }

  leaveRoom(playerId: string): ManagerResult<{ leftRoomId: string }> {
    const roomId = this.playerRoomIndex.get(playerId);
    if (!roomId) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    const room = this.rooms.get(roomId);
    if (!room) {
      this.playerRoomIndex.delete(playerId);
      return err("NOT_IN_ROOM", "Room no longer exists");
    }

    // Spectators leaving never abort an active match or transfer host.
    if (this.removeSpectatorFromRoom(room, playerId)) {
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      return { ok: true, leftRoomId: roomId };
    }

    if (room.status === "in_match" && room.activeMatchId) {
      const leavingPlayer = room.players.find((p) => p.playerId === playerId);
      const matchId = room.activeMatchId;
      const recipients = [
        ...room.players
          .filter((p) => p.playerId !== playerId && p.socketId !== null)
          .map((p) => p.socketId!),
        ...room.spectators
          .filter((s) => s.socketId !== null)
          .map((s) => s.socketId!)
      ];

      this.removePlayerFromRoom(room, playerId);
      this.resetRoomToLobbyAfterAbort(room);

      if (recipients.length > 0) {
        this.callbacks.onMatchAborted?.(
          room.roomId,
          matchId,
          `${leavingPlayer?.displayName ?? "A player"} left the match`,
          playerId,
          recipients
        );
      }

      if (room.players.some((p) => !p.isBot)) {
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      } else {
        this.deleteRoom(room);
      }
      return { ok: true, leftRoomId: roomId };
    }

    this.removePlayerFromRoom(room, playerId);
    if (!room.players.some((p) => !p.isBot)) {
      this.deleteRoom(room);
    } else {
      this.reindexLobbySeats(room);
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    }

    return { ok: true, leftRoomId: roomId };
  }

  setReady(
    playerId: string,
    isReady: boolean
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot change ready state mid-match");
    }

    if (room.spectators.some((s) => s.playerId === playerId)) {
      return err("NOT_SEATED_PLAYER", "Take a seat before readying up");
    }

    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) {
      return err("PLAYER_NOT_FOUND", "Player not found in room");
    }

    player.isReady = isReady;
    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  updateHouseRules(
    playerId: string,
    overrides: Record<string, HouseRuleValue>
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== playerId) {
      return err("HOST_ONLY", "Only the room host can update house rules");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot edit house rules mid-match");
    }

    let appliedResult: {
      definition: GameDefinition;
      applied: Record<string, HouseRuleValue>;
    };
    try {
      appliedResult = applyHouseRules(room.baseDefinition, overrides);
    } catch (error) {
      return err(
        "INVALID_HOUSE_RULES",
        error instanceof Error ? error.message : "Invalid house rule overrides"
      );
    }

    room.houseRuleOverrides = { ...overrides };
    room.effectiveDefinition = appliedResult.definition;
    room.houseRulesApplied = appliedResult.applied;

    for (const p of room.players) {
      if (!p.isHost && !p.isBot) {
        p.isReady = false;
      }
    }

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  changePreset(
    playerId: string,
    presetId: string,
    overrides?: Record<string, HouseRuleValue> | undefined
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== playerId) {
      return err("HOST_ONLY", "Only the room host can change the game preset");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot change preset mid-match");
    }

    const preset = this.presetService.getPreset(presetId);
    if (!preset) {
      return err("PRESET_NOT_FOUND", `Preset '${presetId}' was not found`);
    }

    if (room.players.length > preset.definition.meta.maxPlayers) {
      return err(
        "TOO_MANY_PLAYERS",
        `Preset '${preset.name}' allows at most ${preset.definition.meta.maxPlayers} players`
      );
    }

    const nextOverrides = { ...(overrides ?? {}) };
    let appliedResult: {
      definition: GameDefinition;
      applied: Record<string, HouseRuleValue>;
    };
    try {
      appliedResult = applyHouseRules(preset.definition, nextOverrides);
    } catch (error) {
      return err(
        "INVALID_HOUSE_RULES",
        error instanceof Error ? error.message : "Invalid house rule overrides"
      );
    }

    room.presetId = preset.id;
    room.baseDefinition = preset.definition;
    room.effectiveDefinition = appliedResult.definition;
    room.houseRuleOverrides = nextOverrides;
    room.houseRulesApplied = appliedResult.applied;

    for (const p of room.players) {
      if (!p.isHost && !p.isBot) {
        p.isReady = false;
      }
    }

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  addBot(
    hostId: string,
    input: {
      difficulty?: BotDifficulty | undefined;
      name?: string | undefined;
    } = {}
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can add bots");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot add bots mid-match");
    }
    if (room.players.length >= room.effectiveDefinition.meta.maxPlayers) {
      return err("ROOM_FULL", "This room has reached its player limit");
    }

    const botPlayer = this.createBotPlayer(
      room,
      input.difficulty ?? "standard",
      input.name
    );
    room.players.push(botPlayer);
    this.reindexLobbySeats(room);

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  removeBot(
    hostId: string,
    botPlayerId: string
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can remove bots");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot remove bots mid-match");
    }

    const target = room.players.find((p) => p.playerId === botPlayerId);
    if (!target || !target.isBot) {
      return err("BOT_NOT_FOUND", "Bot player not found in this room");
    }

    this.removePlayerFromRoom(room, botPlayerId);
    this.reindexLobbySeats(room);

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  kickPlayer(
    hostId: string,
    targetPlayerId: string
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can kick players");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot kick players mid-match");
    }
    if (hostId === targetPlayerId) {
      return err("CANNOT_KICK_SELF", "Host cannot kick themselves");
    }

    const target = room.players.find((p) => p.playerId === targetPlayerId);
    if (!target) {
      return err("PLAYER_NOT_FOUND", "Target player is not in this room");
    }

    const targetSocketId = target.socketId;
    this.removePlayerFromRoom(room, targetPlayerId);
    this.reindexLobbySeats(room);

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onPlayerKicked?.(
      room.roomId,
      targetPlayerId,
      targetSocketId,
      "Removed by room host"
    );
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  startMatch(
    hostId: string,
    seed?: string | number | undefined
  ): ManagerResult<{ matchId: string }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can start the match");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "A match is already running in this room");
    }

    const minPlayers = room.effectiveDefinition.meta.minPlayers;
    const maxPlayers = room.effectiveDefinition.meta.maxPlayers;
    if (room.players.length < minPlayers || room.players.length > maxPlayers) {
      return err(
        "INVALID_PLAYER_COUNT",
        `Match requires ${minPlayers}-${maxPlayers} players (currently ${room.players.length})`
      );
    }

    const disconnected = room.players.find((p) => !p.isConnected);
    if (disconnected) {
      return err(
        "PLAYERS_DISCONNECTED",
        `Cannot start match while ${disconnected.displayName} is disconnected`
      );
    }

    const unready = room.players.find((p) => !p.isHost && !p.isReady);
    if (unready) {
      return err(
        "PLAYERS_NOT_READY",
        `Player '${unready.displayName}' is not ready`
      );
    }

    let appliedResult: {
      definition: GameDefinition;
      applied: Record<string, HouseRuleValue>;
    };
    try {
      appliedResult = applyHouseRules(
        room.baseDefinition,
        room.houseRuleOverrides
      );
    } catch (error) {
      return err(
        "INVALID_HOUSE_RULES",
        error instanceof Error ? error.message : "Invalid house rule overrides"
      );
    }

    this.reindexLobbySeats(room);
    const matchId = `match_${randomUUID()}`;
    let created: ReturnType<typeof createMatch>;
    try {
      created = createMatch(
        appliedResult.definition,
        room.players.map((p) => ({
          playerId: p.playerId,
          displayName: p.displayName
        })),
        {
          matchId,
          seed: seed ?? randomUUID(),
          houseRulesApplied: appliedResult.applied
        }
      );
    } catch (error) {
      return err(
        "MATCH_START_FAILED",
        error instanceof Error ? error.message : "Failed to initialize match"
      );
    }

    room.effectiveDefinition = appliedResult.definition;
    room.houseRulesApplied = appliedResult.applied;
    room.status = "in_match";
    room.activeMatchId = matchId;
    room.matchState = created.state;
    room.lastMatchResult = null;
    room.consecutiveBotActions = 0;

    const perPlayerStates = this.buildPerPlayerViews(room, created.state);
    this.callbacks.onMatchStarted?.(
      room.roomId,
      matchId,
      perPlayerStates,
      created.events
    );
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    this.scheduleNextBotAction(room);
    this.scheduleHumanTurnTimer(room);
    return { ok: true, matchId };
  }

  submitIntent(
    playerId: string,
    clientIntent: ClientGameIntent
  ): ManagerResult<{ events: EngineEvent[]; matchResult?: MatchResult }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.status !== "in_match" || !room.matchState || !room.activeMatchId) {
      return err("NO_ACTIVE_MATCH", "No match is currently active in this room");
    }
    if (!room.players.some((p) => p.playerId === playerId)) {
      return err("NOT_SEATED_PLAYER", "Spectators cannot submit game actions");
    }

    room.consecutiveBotActions = 0;
    const engineIntent = toEngineIntent(playerId, clientIntent);
    return this.applyMatchIntent(room, engineIntent);
  }

  private applyMatchIntent(
    room: InternalRoom,
    engineIntent: PlayerIntent
  ): ManagerResult<{ events: EngineEvent[]; matchResult?: MatchResult }> {
    if (room.status !== "in_match" || !room.matchState || !room.activeMatchId) {
      return err("NO_ACTIVE_MATCH", "No match is currently active in this room");
    }

    const applied = applyIntent(room.matchState, engineIntent);
    if (!applied.ok) {
      return err(applied.code, applied.message);
    }

    room.matchState = applied.state;
    const matchId = room.activeMatchId;
    const perPlayerStates = this.buildPerPlayerViews(room, applied.state);

    this.callbacks.onMatchStateUpdated?.(
      room.roomId,
      matchId,
      perPlayerStates,
      applied.events
    );

    if (applied.matchResult) {
      this.clearBotTimer(room);
      this.clearHumanTurnTimer(room, true);
      this.storage.saveMatchResult(room.roomId, applied.matchResult);
      this.options.onMatchResultSaved?.(applied.matchResult);
      const finalStates = perPlayerStates;

      room.status = "lobby";
      room.activeMatchId = null;
      room.matchState = null;
      room.lastMatchResult = applied.matchResult;
      for (const p of room.players) {
        p.isReady = p.isBot;
      }

      this.callbacks.onMatchEnded?.(
        room.roomId,
        matchId,
        applied.matchResult,
        finalStates
      );
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));

      return {
        ok: true,
        events: applied.events,
        matchResult: applied.matchResult
      };
    }

    this.scheduleNextBotAction(room);
    const keepSameActor =
      applied.state.phase === "betting" ||
      applied.state.phase === "hand_settlement";
    this.scheduleHumanTurnTimer(room, keepSameActor);
    return { ok: true, events: applied.events };
  }

  handleSocketDisconnect(playerId: string, socketId: string): void {
    const room = this.getPlayerRoom(playerId);
    if (!room) return;

    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) {
      const spectator = room.spectators.find((s) => s.playerId === playerId);
      if (!spectator || spectator.socketId !== socketId) {
        return;
      }
      this.clearSpectatorTimer(spectator);
      spectator.isConnected = false;
      spectator.socketId = null;
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      spectator.disconnectTimer = setTimeout(() => {
        this.onSpectatorGraceExpired(room.roomId, playerId);
      }, this.options.lobbyDisconnectGraceMs);
      return;
    }

    if (player.socketId !== socketId) {
      return;
    }

    this.clearPlayerTimer(player);
    const graceMs =
      room.status === "in_match"
        ? this.options.disconnectGraceMs
        : this.options.lobbyDisconnectGraceMs;

    const nowMs = Date.now();
    player.isConnected = false;
    player.disconnectedAt = new Date(nowMs).toISOString();
    player.socketId = null;

    const graceExpiresAt = new Date(nowMs + graceMs).toISOString();

    this.callbacks.onPlayerDisconnected?.(
      room.roomId,
      playerId,
      graceExpiresAt
    );
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));

    player.disconnectTimer = setTimeout(() => {
      this.onGraceExpired(room.roomId, playerId);
    }, graceMs);
  }

  handleReconnect(
    playerId: string,
    newSocketId: string,
    displayName?: string
  ): {
    roomId: string | null;
    room: RoomSnapshot | null;
    matchState: PlayerViewState | null;
    chatMessages: ChatMessage[];
  } {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return { roomId: null, room: null, matchState: null, chatMessages: [] };
    }

    const player = room.players.find((p) => p.playerId === playerId);
    if (player) {
      this.clearPlayerTimer(player);
      const wasDisconnected = !player.isConnected;
      player.socketId = newSocketId;
      player.isConnected = true;
      player.disconnectedAt = null;
      if (displayName) {
        player.displayName = displayName;
      }

      const snapshot = this.toRoomSnapshot(room);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, playerId)
        : null;

      if (wasDisconnected) {
        this.callbacks.onPlayerReconnected?.(room.roomId, playerId);
      }
      this.callbacks.onRoomUpdated?.(snapshot);

      return {
        roomId: room.roomId,
        room: snapshot,
        matchState,
        chatMessages: [...room.chatMessages]
      };
    }

    const spectator = room.spectators.find((s) => s.playerId === playerId);
    if (spectator) {
      this.clearSpectatorTimer(spectator);
      spectator.socketId = newSocketId;
      spectator.isConnected = true;
      if (displayName) {
        spectator.displayName = displayName;
      }
      const snapshot = this.toRoomSnapshot(room);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, playerId)
        : null;
      this.callbacks.onRoomUpdated?.(snapshot);
      return {
        roomId: room.roomId,
        room: snapshot,
        matchState,
        chatMessages: [...room.chatMessages]
      };
    }

    this.playerRoomIndex.delete(playerId);
    return { roomId: null, room: null, matchState: null, chatMessages: [] };
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearBotTimer(room);
      this.clearHumanTurnTimer(room, false);
      for (const player of room.players) {
        this.clearPlayerTimer(player);
      }
      for (const spectator of room.spectators) {
        this.clearSpectatorTimer(spectator);
      }
    }
    this.rooms.clear();
    this.inviteIndex.clear();
    this.playerRoomIndex.clear();
  }

  private createBotPlayer(
    room: InternalRoom,
    difficulty: BotDifficulty,
    customName?: string
  ): InternalPlayer {
    let displayName = customName?.trim();
    if (!displayName) {
      const taken = new Set(room.players.map((p) => p.displayName));
      displayName =
        BOT_NAMES.find((candidate) => !taken.has(candidate)) ??
        `Bot #${room.players.filter((p) => p.isBot).length + 1}`;
    }

    return {
      playerId: `bot_${randomUUID().slice(0, 8)}`,
      displayName,
      seatIndex: room.players.length,
      isHost: false,
      isReady: true,
      isConnected: true,
      disconnectedAt: null,
      socketId: null,
      disconnectTimer: null,
      isBot: true,
      botDifficulty: difficulty
    };
  }

  private clearBotTimer(room: InternalRoom): void {
    if (room.botTurnTimer !== null) {
      clearTimeout(room.botTurnTimer);
      room.botTurnTimer = null;
    }
  }

  private clearHumanTurnTimer(room: InternalRoom, emitClear: boolean): void {
    const hadDeadline = room.activeTurnDeadline !== null;
    const matchId = room.activeMatchId;
    if (room.humanTurnTimer !== null) {
      clearTimeout(room.humanTurnTimer);
      room.humanTurnTimer = null;
    }
    room.activeTurnDeadline = null;
    if (emitClear && hadDeadline && matchId) {
      this.callbacks.onTurnTimerUpdated?.(room.roomId, matchId, null);
    }
  }

  private findNextHumanActor(room: InternalRoom): InternalPlayer | null {
    const state = room.matchState;
    if (!state || room.status !== "in_match") return null;

    if (state.phase === "betting" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.isEliminated && seat.currentBet === 0) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal && !internal.isBot) return internal;
        }
      }
      return null;
    }

    if (state.phase === "hand_settlement" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.isEliminated && !seat.hasConfirmedNextHand) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal && !internal.isBot) return internal;
        }
      }
      return null;
    }

    if (state.phase === "playing") {
      const active = state.players[state.currentTurnIndex];
      if (!active) return null;
      const internal = room.players.find((p) => p.playerId === active.playerId);
      return internal && !internal.isBot ? internal : null;
    }

    if (state.phase === "card_exchange") {
      for (const ex of state.pendingExchanges) {
        if (ex.step === "low_gives_highest") {
          const low = room.players.find((p) => p.playerId === ex.lowPlayerId);
          if (low && !low.isBot) return low;
        } else if (ex.step === "high_returns_any") {
          const high = room.players.find((p) => p.playerId === ex.highPlayerId);
          if (high && !high.isBot) return high;
        }
      }
    }

    return null;
  }

  private scheduleHumanTurnTimer(
    room: InternalRoom,
    keepIfSamePendingActor = false
  ): void {
    if (
      room.status !== "in_match" ||
      !room.matchState ||
      !room.activeMatchId ||
      room.turnTimerSeconds <= 0
    ) {
      this.clearHumanTurnTimer(room, true);
      return;
    }

    const humanActor = this.findNextHumanActor(room);
    if (!humanActor) {
      this.clearHumanTurnTimer(room, true);
      return;
    }

    if (
      keepIfSamePendingActor &&
      room.humanTurnTimer !== null &&
      room.activeTurnDeadline?.playerId === humanActor.playerId
    ) {
      return;
    }

    this.clearHumanTurnTimer(room, false);

    const matchId = room.activeMatchId;
    const durationSeconds = room.turnTimerSeconds;
    const delayMs = Math.max(10, durationSeconds * this.turnTimerScaleMs);
    const nowMs = Date.now();
    const deadline: TurnDeadline = {
      playerId: humanActor.playerId,
      startedAt: new Date(nowMs).toISOString(),
      expiresAt: new Date(nowMs + delayMs).toISOString(),
      durationSeconds
    };
    room.activeTurnDeadline = deadline;
    this.callbacks.onTurnTimerUpdated?.(room.roomId, matchId, deadline);

    room.humanTurnTimer = setTimeout(() => {
      this.executeAfkAutoAction(room.roomId, matchId, humanActor.playerId);
    }, delayMs);
  }

  private chooseAfkFallbackIntent(
    state: MatchState,
    playerId: string
  ): { intent: PlayerIntent; summary: string } | null {
    const mode = state.definition.playRules.mode;

    if (state.phase === "betting" && state.casino) {
      const seat = state.casino.seats.find((s) => s.playerId === playerId);
      const minBet =
        state.definition.playRules.mode === "blackjack_table"
          ? state.definition.playRules.minBet
          : 1;
      const amount = Math.max(1, Math.min(minBet, seat?.chips ?? minBet));
      const intent: PlayerIntent = { type: "place_bet", playerId, amount };
      if (validateIntent(state, intent).valid) {
        return { intent, summary: `auto-bet ${amount} chips` };
      }
    }

    if (state.phase === "hand_settlement") {
      const intent: PlayerIntent = { type: "next_hand", playerId };
      if (validateIntent(state, intent).valid) {
        return { intent, summary: "auto-continued to next hand" };
      }
    }

    if (state.phase === "card_exchange") {
      const botIntent = chooseBotIntent(state, playerId, {
        difficulty: "casual"
      });
      if (botIntent && validateIntent(state, botIntent).valid) {
        return { intent: botIntent, summary: "auto-exchanged cards" };
      }
    }

    if (state.phase === "playing") {
      if (mode === "betting_showdown") {
        const checkIntent: PlayerIntent = {
          type: "poker_action",
          playerId,
          action: "check"
        };
        if (validateIntent(state, checkIntent).valid) {
          return { intent: checkIntent, summary: "auto-checked" };
        }
        const foldIntent: PlayerIntent = {
          type: "poker_action",
          playerId,
          action: "fold"
        };
        if (validateIntent(state, foldIntent).valid) {
          return { intent: foldIntent, summary: "auto-folded" };
        }
      }

      if (mode === "blackjack_table") {
        const standIntent: PlayerIntent = {
          type: "blackjack_action",
          playerId,
          action: "stand"
        };
        if (validateIntent(state, standIntent).valid) {
          return { intent: standIntent, summary: "auto-stood" };
        }
      }

      const passIntent: PlayerIntent = { type: "pass", playerId };
      if (validateIntent(state, passIntent).valid) {
        return { intent: passIntent, summary: "auto-passed" };
      }

      const botIntent = chooseBotIntent(state, playerId, {
        difficulty: "casual"
      });
      if (botIntent && validateIntent(state, botIntent).valid) {
        const summary =
          botIntent.type === "draw_card"
            ? "auto-drew a card"
            : botIntent.type === "play_cards"
              ? "auto-played cards"
              : "auto-acted";
        return { intent: botIntent, summary };
      }
    }

    const lastResort = chooseBotIntent(state, playerId, {
      difficulty: "casual"
    });
    if (lastResort && validateIntent(state, lastResort).valid) {
      return { intent: lastResort, summary: "auto-acted" };
    }

    return null;
  }

  private executeAfkAutoAction(
    roomId: string,
    expectedMatchId: string,
    playerId: string
  ): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.humanTurnTimer = null;
    room.activeTurnDeadline = null;

    if (
      room.status !== "in_match" ||
      room.activeMatchId !== expectedMatchId ||
      !room.matchState
    ) {
      return;
    }

    const actor = room.players.find((p) => p.playerId === playerId);
    if (!actor || actor.isBot) return;

    const fallback = this.chooseAfkFallbackIntent(room.matchState, playerId);
    if (!fallback) {
      this.callbacks.onTurnTimerUpdated?.(room.roomId, expectedMatchId, null);
      return;
    }

    const result = this.applyMatchIntent(room, fallback.intent);
    if (result.ok) {
      this.callbacks.onAfkAutoAction?.(
        room.roomId,
        expectedMatchId,
        playerId,
        actor.displayName,
        fallback.summary
      );
    } else {
      this.callbacks.onTurnTimerUpdated?.(room.roomId, expectedMatchId, null);
    }
  }

  private findNextBotActor(room: InternalRoom): InternalPlayer | null {
    const state = room.matchState;
    if (!state || room.status !== "in_match") return null;

    if (state.phase === "betting" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.isEliminated && seat.currentBet === 0) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal?.isBot) return internal;
        }
      }
      return null;
    }

    if (state.phase === "hand_settlement" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.isEliminated && !seat.hasConfirmedNextHand) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal?.isBot) return internal;
        }
      }
      return null;
    }

    if (state.phase === "playing") {
      const active = state.players[state.currentTurnIndex];
      if (!active) return null;
      const internal = room.players.find((p) => p.playerId === active.playerId);
      return internal?.isBot ? internal : null;
    }

    if (state.phase === "card_exchange") {
      for (const ex of state.pendingExchanges) {
        if (ex.step === "low_gives_highest") {
          const low = room.players.find((p) => p.playerId === ex.lowPlayerId);
          if (low?.isBot) return low;
        } else if (ex.step === "high_returns_any") {
          const high = room.players.find((p) => p.playerId === ex.highPlayerId);
          if (high?.isBot) return high;
        }
      }
    }

    return null;
  }

  private scheduleNextBotAction(room: InternalRoom): void {
    this.clearBotTimer(room);
    if (room.status !== "in_match" || !room.matchState || !room.activeMatchId) {
      return;
    }

    const botActor = this.findNextBotActor(room);
    if (!botActor) return;

    const matchId = room.activeMatchId;
    const difficulty = botActor.botDifficulty ?? "standard";
    room.botTurnTimer = setTimeout(() => {
      this.executeScheduledBotAction(
        room.roomId,
        matchId,
        botActor.playerId,
        difficulty
      );
    }, this.botTurnDelayMs);
  }

  private executeScheduledBotAction(
    roomId: string,
    expectedMatchId: string,
    botPlayerId: string,
    difficulty: BotDifficulty
  ): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.botTurnTimer = null;

    if (
      room.status !== "in_match" ||
      room.activeMatchId !== expectedMatchId ||
      !room.matchState
    ) {
      return;
    }

    room.consecutiveBotActions += 1;
    if (room.consecutiveBotActions > MAX_CONSECUTIVE_BOT_ACTIONS) {
      this.abortMatchFromBotFailure(
        room,
        expectedMatchId,
        "Match aborted after exceeding automated bot turn limit"
      );
      return;
    }

    const intent = chooseBotIntent(room.matchState, botPlayerId, {
      difficulty
    });
    if (!intent) {
      this.abortMatchFromBotFailure(
        room,
        expectedMatchId,
        "Bot could not find a legal move for the current ruleset"
      );
      return;
    }

    const result = this.applyMatchIntent(room, intent);
    if (!result.ok) {
      this.abortMatchFromBotFailure(
        room,
        expectedMatchId,
        `Bot move failed (${result.error.message})`
      );
    }
  }

  private abortMatchFromBotFailure(
    room: InternalRoom,
    matchId: string,
    reason: string
  ): void {
    const recipients = [
      ...room.players
        .filter((p) => !p.isBot && p.socketId !== null)
        .map((p) => p.socketId!),
      ...room.spectators
        .filter((s) => s.socketId !== null)
        .map((s) => s.socketId!)
    ];
    this.resetRoomToLobbyAfterAbort(room);
    if (recipients.length > 0) {
      this.callbacks.onMatchAborted?.(
        room.roomId,
        matchId,
        reason,
        null,
        recipients
      );
    }
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
  }

  private onSpectatorGraceExpired(roomId: string, playerId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const spec = room.spectators.find((s) => s.playerId === playerId);
    if (!spec || spec.isConnected) return;
    spec.disconnectTimer = null;
    this.removeSpectatorFromRoom(room, playerId);
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
  }

  private onGraceExpired(roomId: string, playerId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.isConnected) return;

    player.disconnectTimer = null;

    if (room.status === "in_match" && room.activeMatchId) {
      const matchId = room.activeMatchId;
      const recipients = [
        ...room.players
          .filter((p) => p.playerId !== playerId && p.socketId !== null)
          .map((p) => p.socketId!),
        ...room.spectators
          .filter((s) => s.socketId !== null)
          .map((s) => s.socketId!)
      ];

      this.removePlayerFromRoom(room, playerId);
      this.resetRoomToLobbyAfterAbort(room);

      if (recipients.length > 0) {
        this.callbacks.onMatchAborted?.(
          room.roomId,
          matchId,
          `${player.displayName} did not reconnect before the grace window expired`,
          playerId,
          recipients
        );
      }

      if (room.players.some((p) => !p.isBot)) {
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      } else {
        this.deleteRoom(room);
      }
      return;
    }

    this.removePlayerFromRoom(room, playerId);
    if (!room.players.some((p) => !p.isBot)) {
      this.deleteRoom(room);
    } else {
      this.reindexLobbySeats(room);
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    }
  }

  private findRoomParticipant(
    room: InternalRoom,
    playerId: string
  ): { playerId: string; displayName: string; isSpectator: boolean } | null {
    const seated = room.players.find((p) => p.playerId === playerId);
    if (seated) {
      return {
        playerId: seated.playerId,
        displayName: seated.displayName,
        isSpectator: false
      };
    }
    const spec = room.spectators.find((s) => s.playerId === playerId);
    if (spec) {
      return {
        playerId: spec.playerId,
        displayName: spec.displayName,
        isSpectator: true
      };
    }
    return null;
  }

  private getPlayerRoom(playerId: string): InternalRoom | null {
    const roomId = this.playerRoomIndex.get(playerId);
    if (!roomId) return null;
    return this.rooms.get(roomId) ?? null;
  }

  private clearPlayerTimer(player: InternalPlayer): void {
    if (player.disconnectTimer !== null) {
      clearTimeout(player.disconnectTimer);
      player.disconnectTimer = null;
    }
  }

  private clearSpectatorTimer(spectator: InternalSpectator): void {
    if (spectator.disconnectTimer !== null) {
      clearTimeout(spectator.disconnectTimer);
      spectator.disconnectTimer = null;
    }
  }

  private removeSpectatorFromRoom(
    room: InternalRoom,
    playerId: string
  ): boolean {
    const idx = room.spectators.findIndex((s) => s.playerId === playerId);
    if (idx === -1) return false;
    const [removed] = room.spectators.splice(idx, 1);
    if (removed) {
      this.clearSpectatorTimer(removed);
    }
    this.playerRoomIndex.delete(playerId);
    return true;
  }

  private removePlayerFromRoom(room: InternalRoom, playerId: string): void {
    const idx = room.players.findIndex((p) => p.playerId === playerId);
    if (idx === -1) return;

    const [removed] = room.players.splice(idx, 1);
    if (removed) {
      this.clearPlayerTimer(removed);
    }
    this.playerRoomIndex.delete(playerId);

    if (room.hostPlayerId === playerId && room.players.length > 0) {
      const nextHost = room.players.find((p) => !p.isBot);
      if (nextHost) {
        nextHost.isHost = true;
        room.hostPlayerId = nextHost.playerId;
      }
    }
  }

  private resetRoomToLobbyAfterAbort(room: InternalRoom): void {
    this.clearBotTimer(room);
    this.clearHumanTurnTimer(room, true);
    room.status = "lobby";
    room.activeMatchId = null;
    room.matchState = null;
    for (const p of room.players) {
      p.isReady = p.isBot;
    }
    this.reindexLobbySeats(room);
  }

  private reindexLobbySeats(room: InternalRoom): void {
    room.players.forEach((p, idx) => {
      p.seatIndex = idx;
      p.isHost = p.playerId === room.hostPlayerId;
    });
  }

  private deleteRoom(room: InternalRoom): void {
    this.clearBotTimer(room);
    this.clearHumanTurnTimer(room, false);
    for (const p of room.players) {
      this.clearPlayerTimer(p);
      this.playerRoomIndex.delete(p.playerId);
    }
    for (const s of room.spectators) {
      this.clearSpectatorTimer(s);
      this.playerRoomIndex.delete(s.playerId);
      if (s.socketId) {
        this.callbacks.onPlayerKicked?.(
          room.roomId,
          s.playerId,
          s.socketId,
          "Room closed because all players left"
        );
      }
    }
    this.inviteIndex.delete(room.inviteCode);
    this.rooms.delete(room.roomId);
  }

  private buildPerPlayerViews(
    room: InternalRoom,
    state: MatchState
  ): PerPlayerViewEntry[] {
    const playerViews: PerPlayerViewEntry[] = room.players
      .filter((p) => !p.isBot)
      .map((p) => ({
        playerId: p.playerId,
        socketId: p.socketId,
        state: filterStateForPlayer(state, p.playerId)
      }));

    const spectatorViews: PerPlayerViewEntry[] = room.spectators
      .filter((s) => s.socketId !== null)
      .map((s) => ({
        playerId: s.playerId,
        socketId: s.socketId,
        state: filterStateForPlayer(state, s.playerId)
      }));

    return [...playerViews, ...spectatorViews];
  }

  private toRoomSnapshot(room: InternalRoom): RoomSnapshot {
    const players: LobbyPlayer[] = room.players.map((p) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      seatIndex: p.seatIndex,
      isHost: p.isHost,
      isReady: p.isReady,
      isConnected: p.isConnected,
      disconnectedAt: p.disconnectedAt,
      isBot: p.isBot,
      botDifficulty: p.botDifficulty
    }));

    const spectators: Spectator[] = room.spectators.map((s) => ({
      playerId: s.playerId,
      displayName: s.displayName,
      isConnected: s.isConnected,
      joinedAt: s.joinedAt
    }));

    return {
      roomId: room.roomId,
      inviteCode: room.inviteCode,
      name: room.name,
      visibility: room.visibility,
      status: room.status,
      hostPlayerId: room.hostPlayerId,
      presetId: room.presetId,
      presetName: room.effectiveDefinition.meta.name,
      presetVersion: room.effectiveDefinition.meta.version,
      category: room.effectiveDefinition.meta.category ?? "classic",
      minPlayers: room.effectiveDefinition.meta.minPlayers,
      maxPlayers: room.effectiveDefinition.meta.maxPlayers,
      houseRuleDefinitions: room.baseDefinition.houseRules,
      houseRuleOverrides: { ...room.houseRuleOverrides },
      houseRulesApplied: { ...room.houseRulesApplied },
      players,
      spectators,
      turnTimerSeconds: room.turnTimerSeconds,
      activeTurnDeadline: room.activeTurnDeadline,
      activeMatchId: room.activeMatchId,
      lastMatchResult: room.lastMatchResult,
      createdAt: room.createdAt
    };
  }
}

function toEngineIntent(
  playerId: string,
  intent: ClientGameIntent
): PlayerIntent {
  switch (intent.type) {
    case "play_cards": {
      const result: Extract<PlayerIntent, { type: "play_cards" }> = {
        type: "play_cards",
        playerId,
        cardIds: intent.cardIds
      };
      if (intent.declaredSuit !== undefined) {
        result.declaredSuit = intent.declaredSuit;
      }
      if (intent.declaredColor !== undefined) {
        result.declaredColor = intent.declaredColor;
      }
      return result;
    }
    case "pass":
      return { type: "pass", playerId };
    case "draw_card":
      return { type: "draw_card", playerId };
    case "exchange_cards":
      return {
        type: "exchange_cards",
        playerId,
        cardIds: intent.cardIds
      };
    case "place_bet":
      return {
        type: "place_bet",
        playerId,
        amount: intent.amount
      };
    case "blackjack_action":
      return {
        type: "blackjack_action",
        playerId,
        action: intent.action
      };
    case "poker_action": {
      const result: Extract<PlayerIntent, { type: "poker_action" }> = {
        type: "poker_action",
        playerId,
        action: intent.action
      };
      if (intent.amount !== undefined) {
        result.amount = intent.amount;
      }
      return result;
    }
    case "next_hand":
      return {
        type: "next_hand",
        playerId
      };
  }
}
