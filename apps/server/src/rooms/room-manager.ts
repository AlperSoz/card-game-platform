import { randomInt, randomUUID } from "node:crypto";
import {
  applyHouseRules,
  applyIntent,
  createMatch,
  filterStateForPlayer,
  type EngineEvent,
  type GameDefinition,
  type HouseRuleValue,
  type MatchResult,
  type MatchState,
  type PlayerIntent,
  type PlayerViewState
} from "@talo/engine";
import type {
  ClientGameIntent,
  LobbyPlayer,
  ProtocolError,
  PublicLobbySummary,
  RoomSnapshot,
  RoomStatus,
  RoomVisibility
} from "@talo/protocol";
import type { PresetService } from "../presets/preset-service.js";
import type { StorageRepository } from "../storage/repository.js";

const INVITE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_CODE_LENGTH = 6;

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
}

export interface RoomManagerOptions {
  disconnectGraceMs: number;
  lobbyDisconnectGraceMs: number;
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
  activeMatchId: string | null;
  matchState: MatchState | null;
  lastMatchResult: MatchResult | null;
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
  private callbacks: RoomManagerCallbacks;

  constructor(
    private readonly presetService: PresetService,
    private readonly storage: StorageRepository,
    private readonly options: RoomManagerOptions
  ) {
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
      if (room.visibility === "public" && room.status === "lobby") {
        const host = room.players.find((p) => p.playerId === room.hostPlayerId);
        lobbies.push({
          roomId: room.roomId,
          name: room.name,
          presetId: room.presetId,
          presetName: room.effectiveDefinition.meta.name,
          visibility: room.visibility,
          status: room.status,
          playerCount: room.players.length,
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
      disconnectTimer: null
    };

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
      activeMatchId: null,
      matchState: null,
      lastMatchResult: null,
      createdAt: new Date().toISOString()
    };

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
    input: { roomId?: string | undefined; inviteCode?: string | undefined }
  ): ManagerResult<{ room: RoomSnapshot }> {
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
      this.callbacks.onRoomUpdated?.(snapshot);
      return { ok: true, room: snapshot };
    }

    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot join a match already in progress");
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
      disconnectTimer: null
    };

    room.players.push(newPlayer);
    this.playerRoomIndex.set(player.playerId, room.roomId);

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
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

    if (room.status === "in_match" && room.activeMatchId) {
      const leavingPlayer = room.players.find((p) => p.playerId === playerId);
      const matchId = room.activeMatchId;
      const recipients = room.players
        .filter((p) => p.playerId !== playerId && p.socketId !== null)
        .map((p) => p.socketId!);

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

      if (room.players.length > 0) {
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      } else {
        this.deleteRoom(room);
      }
      return { ok: true, leftRoomId: roomId };
    }

    this.removePlayerFromRoom(room, playerId);
    if (room.players.length === 0) {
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
      if (!p.isHost) {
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
      if (!p.isHost) {
        p.isReady = false;
      }
    }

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

    const perPlayerStates = this.buildPerPlayerViews(room, created.state);
    this.callbacks.onMatchStarted?.(
      room.roomId,
      matchId,
      perPlayerStates,
      created.events
    );
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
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

    const engineIntent = toEngineIntent(playerId, clientIntent);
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
      this.storage.saveMatchResult(room.roomId, applied.matchResult);
      const finalStates = perPlayerStates;

      room.status = "lobby";
      room.activeMatchId = null;
      room.matchState = null;
      room.lastMatchResult = applied.matchResult;
      for (const p of room.players) {
        p.isReady = false;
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

    return { ok: true, events: applied.events };
  }

  handleSocketDisconnect(playerId: string, socketId: string): void {
    const room = this.getPlayerRoom(playerId);
    if (!room) return;

    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.socketId !== socketId) {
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
  } {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return { roomId: null, room: null, matchState: null };
    }

    const player = room.players.find((p) => p.playerId === playerId);
    if (!player) {
      this.playerRoomIndex.delete(playerId);
      return { roomId: null, room: null, matchState: null };
    }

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
      matchState
    };
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      for (const player of room.players) {
        this.clearPlayerTimer(player);
      }
    }
    this.rooms.clear();
    this.inviteIndex.clear();
    this.playerRoomIndex.clear();
  }

  private onGraceExpired(roomId: string, playerId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.isConnected) return;

    player.disconnectTimer = null;

    if (room.status === "in_match" && room.activeMatchId) {
      const matchId = room.activeMatchId;
      const recipients = room.players
        .filter((p) => p.playerId !== playerId && p.socketId !== null)
        .map((p) => p.socketId!);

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

      if (room.players.length > 0) {
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      } else {
        this.deleteRoom(room);
      }
      return;
    }

    this.removePlayerFromRoom(room, playerId);
    if (room.players.length === 0) {
      this.deleteRoom(room);
    } else {
      this.reindexLobbySeats(room);
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    }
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

  private removePlayerFromRoom(room: InternalRoom, playerId: string): void {
    const idx = room.players.findIndex((p) => p.playerId === playerId);
    if (idx === -1) return;

    const [removed] = room.players.splice(idx, 1);
    if (removed) {
      this.clearPlayerTimer(removed);
    }
    this.playerRoomIndex.delete(playerId);

    if (room.hostPlayerId === playerId && room.players.length > 0) {
      const nextHost = room.players[0]!;
      nextHost.isHost = true;
      room.hostPlayerId = nextHost.playerId;
    }
  }

  private resetRoomToLobbyAfterAbort(room: InternalRoom): void {
    room.status = "lobby";
    room.activeMatchId = null;
    room.matchState = null;
    for (const p of room.players) {
      p.isReady = false;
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
    for (const p of room.players) {
      this.clearPlayerTimer(p);
      this.playerRoomIndex.delete(p.playerId);
    }
    this.inviteIndex.delete(room.inviteCode);
    this.rooms.delete(room.roomId);
  }

  private buildPerPlayerViews(
    room: InternalRoom,
    state: MatchState
  ): PerPlayerViewEntry[] {
    return room.players.map((p) => ({
      playerId: p.playerId,
      socketId: p.socketId,
      state: filterStateForPlayer(state, p.playerId)
    }));
  }

  private toRoomSnapshot(room: InternalRoom): RoomSnapshot {
    const players: LobbyPlayer[] = room.players.map((p) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      seatIndex: p.seatIndex,
      isHost: p.isHost,
      isReady: p.isReady,
      isConnected: p.isConnected,
      disconnectedAt: p.disconnectedAt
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
      minPlayers: room.effectiveDefinition.meta.minPlayers,
      maxPlayers: room.effectiveDefinition.meta.maxPlayers,
      houseRuleDefinitions: room.baseDefinition.houseRules,
      houseRuleOverrides: { ...room.houseRuleOverrides },
      houseRulesApplied: { ...room.houseRulesApplied },
      players,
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
  }
}
