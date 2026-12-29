import { randomInt, randomUUID } from "node:crypto";
import {
  applyHouseRules,
  applyIntent,
  chooseBotIntent,
  computePokerBuyInBounds,
  createMatch,
  filterStateForPlayer,
  replaceSeatPlayerInMatch,
  validateIntent,
  type EngineEvent,
  type GameDefinition,
  type HouseRuleValue,
  type MatchResult,
  type MatchState,
  type PlayerIntent,
  type PlayerViewState
} from "@talo/engine";
import {
  DEFAULT_AVATAR_CONFIG,
  type AvatarConfig,
  type BotDifficulty,
  ChatChannel,
  ChatMessage,
  ClientGameIntent,
  LobbyJoinAckPayload,
  LobbyPlayer,
  PendingJoinRequest,
  ProtocolError,
  PublicLobbySummary,
  QuickReactionId,
  RoomSnapshot,
  RoomStatus,
  RoomVisibility,
  Spectator,
  TableReaction,
  TeamId,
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

const BOT_AVATAR_PRESETS: Readonly<Record<string, AvatarConfig>> = {
  "Bot Nova": {
    base: "base-noir-fox",
    outfit: "outfit-emerald-jacket",
    hair: "hair-wavy-bob",
    eyewear: "eyewear-gold-rounds",
    jewelry: "jewelry-pearl-studs"
  },
  "Bot Orion": {
    base: "base-noir-hound",
    outfit: "outfit-crimson-tux",
    hair: "hair-swept-quiff",
    eyewear: "eyewear-brass-monocle",
    jewelry: "jewelry-gold-lapel"
  },
  "Bot Atlas": {
    base: "base-noir-panther",
    outfit: "outfit-noir-turtleneck",
    hair: "hair-cropped-fade",
    eyewear: "eyewear-amber-aviators",
    jewelry: "jewelry-signet-chain"
  },
  "Bot Vega": {
    base: "base-cool-porcelain",
    outfit: "outfit-gilded-coat",
    hair: "hair-deco-waves",
    eyewear: "eyewear-masquerade-mask",
    jewelry: "jewelry-deco-brooch"
  },
  "Bot Echo": {
    base: "base-warm-ivory",
    outfit: "outfit-ivory-vest",
    hair: "hair-silver-pompadour",
    eyewear: "eyewear-tortoise-browline",
    jewelry: "jewelry-ruby-cravat"
  },
  "Bot Lyra": {
    base: "base-amber-bronze",
    outfit: "outfit-charcoal-blazer",
    hair: "hair-shoulder-waves",
    eyewear: "eyewear-gold-rounds",
    jewelry: "jewelry-deco-brooch"
  }
};

function getBotAvatar(botName: string): AvatarConfig {
  const preset = BOT_AVATAR_PRESETS[botName];
  if (preset) return { ...preset };
  const presets = Object.values(BOT_AVATAR_PRESETS);
  let hash = 0;
  for (let i = 0; i < botName.length; i++) {
    hash = (hash * 31 + botName.charCodeAt(i)) >>> 0;
  }
  const picked = presets[hash % presets.length] ?? DEFAULT_AVATAR_CONFIG;
  return { ...picked };
}
const MAX_CONSECUTIVE_BOT_ACTIONS = 200;
const MAX_CHAT_HISTORY = 50;
const CHAT_RATE_WINDOW_MS = 5_000;
const CHAT_RATE_MAX_MESSAGES = 5;
const REACTION_COOLDOWN_MS = 1_200;

export interface AuthenticatedPlayer {
  playerId: string;
  displayName: string;
  username?: string | null | undefined;
}

export interface PerPlayerViewEntry {
  playerId: string;
  socketId: string | null;
  state: PlayerViewState;
}

export interface RoomManagerCallbacks {
  onPublicLobbiesChanged?: () => void;
  onRoomUpdated?: (room: RoomSnapshot) => void;
  onPlayerKicked?: (
    roomId: string,
    targetPlayerId: string,
    targetSocketId: string | null,
    reason: string
  ) => void;
  onJoinRequest?: (
    roomId: string,
    hostSocketId: string | null,
    request: PendingJoinRequest
  ) => void;
  onJoinRequestApproved?: (
    roomId: string,
    targetPlayerId: string,
    targetSocketId: string | null,
    room: RoomSnapshot,
    matchState: PlayerViewState | null,
    chatMessages: ChatMessage[]
  ) => void;
  onJoinRequestDenied?: (
    roomId: string,
    roomName: string,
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
  onChatMessage?: (
    roomId: string,
    message: ChatMessage,
    recipientSocketIds?: string[]
  ) => void;
  onTableReaction?: (roomId: string, reaction: TableReaction) => void;
  onSeatBotTakeover?: (
    roomId: string,
    matchId: string,
    playerId: string,
    displayName: string
  ) => void;
  onSeatReclaimed?: (
    roomId: string,
    matchId: string,
    playerId: string,
    displayName: string
  ) => void;
  onSeatSwapped?: (
    roomId: string,
    matchId: string,
    replacedBotName: string,
    newPlayerId: string,
    newDisplayName: string
  ) => void;
}

export interface RoomManagerOptions {
  disconnectGraceMs: number;
  lobbyDisconnectGraceMs: number;
  botTurnDelayMs?: number | undefined;
  turnTimerScaleMs?: number | undefined;
  pokerAutoNextHandMs?: number | undefined;
  pacingScaleMs?: number | undefined;
  allowClientSeed?: boolean | undefined;
  maxRooms?: number | undefined;
  maxSpectatorsPerRoom?: number | undefined;
  onMatchResultSaved?: ((result: MatchResult) => void) | undefined;
  callbacks?: RoomManagerCallbacks;
}

interface InternalPlayer {
  playerId: string;
  displayName: string;
  username: string | null;
  seatIndex: number;
  isHost: boolean;
  isReady: boolean;
  isConnected: boolean;
  disconnectedAt: string | null;
  socketId: string | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  isBot: boolean;
  isBotTakeover: boolean;
  botDifficulty: BotDifficulty | null;
  teamId: TeamId | null;
  avatar: AvatarConfig;
}

interface InternalSpectator {
  playerId: string;
  displayName: string;
  username: string | null;
  isConnected: boolean;
  socketId: string | null;
  joinedAt: string;
  queuedForSeat: boolean;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  avatar: AvatarConfig;
}

interface InternalPendingJoinRequest {
  playerId: string;
  displayName: string;
  username: string | null;
  requestedAt: string;
  asSpectator: boolean;
  socketId: string | null;
}

interface InternalRoom {
  roomId: string;
  inviteCode: string;
  name: string;
  visibility: RoomVisibility;
  requiresApproval: boolean;
  status: RoomStatus;
  hostPlayerId: string;
  presetId: string;
  baseDefinition: GameDefinition;
  effectiveDefinition: GameDefinition;
  teamsEnabled: boolean;
  houseRuleOverrides: Record<string, HouseRuleValue>;
  houseRulesApplied: Record<string, HouseRuleValue>;
  players: InternalPlayer[];
  spectators: InternalSpectator[];
  kickedPlayerIds: Set<string>;
  bannedPlayerIds: Set<string>;
  pendingJoinRequests: Map<string, InternalPendingJoinRequest>;
  turnTimerSeconds: TurnTimerSeconds;
  activeTurnDeadline: TurnDeadline | null;
  humanTurnTimer: ReturnType<typeof setTimeout> | null;
  phaseAutoTimer: ReturnType<typeof setTimeout> | null;
  trickHoldUntilMs: number;
  pokerAutoAdvanceTimer: ReturnType<typeof setTimeout> | null;
  chatMessages: ChatMessage[];
  chatRateTimestamps: Map<string, number[]>;
  reactionRateTimestamps: Map<string, number>;
  activeMatchId: string | null;
  matchState: MatchState | null;
  lastMatchResult: MatchResult | null;
  sessionWins: Map<string, number>;
  rematchReadyPlayerIds: Set<string>;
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
  private readonly pokerAutoNextHandMs: number;
  private readonly pacingScaleMs: number;
  private readonly allowClientSeed: boolean;
  private readonly maxRooms: number;
  private readonly maxSpectatorsPerRoom: number;
  private callbacks: RoomManagerCallbacks;

  constructor(
    private readonly presetService: PresetService,
    private readonly storage: StorageRepository,
    private readonly options: RoomManagerOptions
  ) {
    this.botTurnDelayMs = options.botTurnDelayMs ?? 1350;
    this.turnTimerScaleMs = options.turnTimerScaleMs ?? 1000;
    this.pokerAutoNextHandMs = options.pokerAutoNextHandMs ?? 3200;
    this.pacingScaleMs =
      options.pacingScaleMs ?? (this.botTurnDelayMs < 100 ? 0 : 1000);
    this.allowClientSeed = options.allowClientSeed ?? false;
    this.maxRooms = options.maxRooms ?? 500;
    this.maxSpectatorsPerRoom = options.maxSpectatorsPerRoom ?? 30;
    this.callbacks = options.callbacks ?? {};
  }

  getActiveHumanPlayerCount(): number {
    let count = 0;
    for (const room of this.rooms.values()) {
      for (const p of room.players) {
        if (!p.isBot && !p.isBotTakeover && p.isConnected) count += 1;
      }
      for (const s of room.spectators) {
        if (s.isConnected) count += 1;
      }
    }
    return count;
  }

  getRoomInvitePayloadForPlayer(playerId: string): {
    roomId: string;
    roomName: string;
    inviteCode: string;
    presetName: string;
    visibility: RoomVisibility;
    fromDisplayName: string;
    fromUsername: string | null;
  } | null {
    const room = this.getPlayerRoom(playerId);
    if (!room) return null;
    const participant = this.findRoomParticipant(room, playerId);
    if (!participant) return null;
    const seated = room.players.find((p) => p.playerId === playerId);
    const spec = room.spectators.find((s) => s.playerId === playerId);
    return {
      roomId: room.roomId,
      roomName: room.name,
      inviteCode: room.inviteCode,
      presetName: room.effectiveDefinition.meta.name,
      visibility: room.visibility,
      fromDisplayName: participant.displayName,
      fromUsername: seated?.username ?? spec?.username ?? null
    };
  }

  isActiveSocketForPlayer(playerId: string, socketId: string): boolean {
    const room = this.getPlayerRoom(playerId);
    if (!room) return true;
    const player = room.players.find((p) => p.playerId === playerId);
    if (player) {
      return player.socketId === socketId;
    }
    const spec = room.spectators.find((s) => s.playerId === playerId);
    if (spec) {
      return spec.socketId === socketId;
    }
    return true;
  }

  getRoomSnapshotForViewer(
    roomId: string,
    viewerPlayerId: string
  ): RoomSnapshot | null {
    const room = this.rooms.get(roomId);
    return room ? this.toRoomSnapshot(room, viewerPlayerId) : null;
  }

  getSocketIdForPlayer(playerId: string): string | null {
    const room = this.getPlayerRoom(playerId);
    if (!room) return null;
    const player = room.players.find((p) => p.playerId === playerId);
    if (player) return player.socketId;
    const spec = room.spectators.find((s) => s.playerId === playerId);
    return spec?.socketId ?? null;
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
    return roomId ? this.getRoomSnapshotForViewer(roomId, playerId) : null;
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
        const botCount = room.players.filter((p) => p.isBot).length;
        const summaryTags = buildLobbySummaryTags(room);
        lobbies.push({
          roomId: room.roomId,
          name: room.name,
          presetId: room.presetId,
          presetName: room.effectiveDefinition.meta.name,
          category: room.effectiveDefinition.meta.category ?? "classic",
          visibility: room.visibility,
          status: room.status,
          playerCount: room.players.length,
          botCount,
          requiresApproval: room.requiresApproval,
          summaryTags,
          spectatorCount: room.spectators.length,
          turnTimerSeconds: room.turnTimerSeconds,
          teamsEnabled: room.teamsEnabled,
          minPlayers: room.effectiveDefinition.meta.minPlayers,
          maxPlayers: room.effectiveDefinition.meta.maxPlayers,
          hostPlayerId: room.hostPlayerId,
          hostDisplayName: host?.displayName ?? "Host",
          seatedPlayerIds: room.players
            .filter((p) => !p.isBot && !p.isBotTakeover)
            .map((p) => p.playerId),
          createdAt: room.createdAt
        });
      }
    }
    lobbies.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return lobbies;
  }

  getPlayerPublicPresence(playerId: string): {
    isOnline: boolean;
    activeRoomId: string | null;
    activeRoomName: string | null;
    activePresetName: string | null;
  } {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return {
        isOnline: false,
        activeRoomId: null,
        activeRoomName: null,
        activePresetName: null
      };
    }
    const seated = room.players.find((p) => p.playerId === playerId);
    const spectator = room.spectators.find((s) => s.playerId === playerId);
    const isOnline = Boolean(seated?.isConnected || spectator?.isConnected);
    // Only expose room details when public so private invite codes/rooms never leak.
    if (room.visibility === "public") {
      return {
        isOnline,
        activeRoomId: room.roomId,
        activeRoomName: room.name,
        activePresetName: room.effectiveDefinition.meta.name
      };
    }
    return {
      isOnline,
      activeRoomId: null,
      activeRoomName: null,
      activePresetName: null
    };
  }

  createRoom(
    player: AuthenticatedPlayer,
    socketId: string,
    input: {
      name: string;
      presetId: string;
      visibility: RoomVisibility;
      requiresApproval?: boolean | undefined;
      teamsEnabled?: boolean | undefined;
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

    if (this.rooms.size >= this.maxRooms) {
      return err(
        "SERVER_AT_CAPACITY",
        "The server has reached its maximum number of active rooms. Please try again shortly."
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
      username: player.username ?? null,
      seatIndex: 0,
      isHost: true,
      isReady: false,
      isConnected: true,
      disconnectedAt: null,
      socketId,
      disconnectTimer: null,
      isBot: false,
      isBotTakeover: false,
      botDifficulty: null,
      teamId: null,
      avatar: this.resolveHumanAvatar(player.playerId)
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
    const teamsEnabled = Boolean(
      input.teamsEnabled && appliedResult.definition.teamRules.supported
    );

    const room: InternalRoom = {
      roomId,
      inviteCode,
      name: input.name,
      visibility: input.visibility,
      requiresApproval: input.requiresApproval === true,
      status: "lobby",
      hostPlayerId: player.playerId,
      presetId: preset.id,
      baseDefinition: preset.definition,
      effectiveDefinition: appliedResult.definition,
      teamsEnabled,
      houseRuleOverrides: overrides,
      houseRulesApplied: appliedResult.applied,
      players: [hostPlayer],
      spectators: [],
      kickedPlayerIds: new Set(),
      bannedPlayerIds: new Set(),
      pendingJoinRequests: new Map(),
      turnTimerSeconds: resolvedTurnTimer,
      activeTurnDeadline: null,
      humanTurnTimer: null,
      phaseAutoTimer: null,
      trickHoldUntilMs: 0,
      pokerAutoAdvanceTimer: null,
      chatMessages: [],
      chatRateTimestamps: new Map(),
      reactionRateTimestamps: new Map(),
      activeMatchId: null,
      matchState: null,
      lastMatchResult: null,
      sessionWins: new Map(),
      rematchReadyPlayerIds: new Set(),
      botTurnTimer: null,
      consecutiveBotActions: 0,
      createdAt: new Date().toISOString()
    };

    for (let i = 0; i < botsToSeat; i++) {
      room.players.push(this.createBotPlayer(room, botDifficulty));
    }
    if (teamsEnabled) {
      this.autoBalanceRoomTeamsInternal(room);
    }
    this.reindexLobbySeats(room);

    this.rooms.set(roomId, room);
    this.inviteIndex.set(inviteCode, roomId);
    this.playerRoomIndex.set(player.playerId, roomId);

    const snapshot = this.toRoomSnapshot(room, player.playerId);
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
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
  ): ManagerResult<LobbyJoinAckPayload> {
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
      const previousSocketId = existingPlayer.socketId;
      const wasBotTakeover = existingPlayer.isBotTakeover;
      this.clearPlayerTimer(existingPlayer);
      existingPlayer.socketId = socketId;
      existingPlayer.isConnected = true;
      existingPlayer.isBotTakeover = false;
      existingPlayer.disconnectedAt = null;
      existingPlayer.displayName = player.displayName;
      if (player.username !== undefined) {
        existingPlayer.username = player.username ?? null;
      }
      if (previousSocketId && previousSocketId !== socketId) {
        this.callbacks.onPlayerKicked?.(
          room.roomId,
          player.playerId,
          previousSocketId,
          "Session resumed in another tab"
        );
      }
      if (wasBotTakeover && room.status === "in_match" && room.activeMatchId) {
        this.callbacks.onSeatReclaimed?.(
          room.roomId,
          room.activeMatchId,
          player.playerId,
          existingPlayer.displayName
        );
        this.scheduleNextBotAction(room);
        this.scheduleHumanTurnTimer(room);
      }
      const viewerSnapshot = this.toRoomSnapshot(room, player.playerId);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, player.playerId)
        : null;
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      return {
        ok: true,
        room: viewerSnapshot,
        matchState,
        chatMessages: this.filterChatMessagesForPlayer(room, player.playerId)
      };
    }

    const existingSpectator = room.spectators.find(
      (s) => s.playerId === player.playerId
    );
    if (existingSpectator) {
      const previousSocketId = existingSpectator.socketId;
      this.clearSpectatorTimer(existingSpectator);
      existingSpectator.socketId = socketId;
      existingSpectator.isConnected = true;
      existingSpectator.displayName = player.displayName;
      if (player.username !== undefined) {
        existingSpectator.username = player.username ?? null;
      }
      if (previousSocketId && previousSocketId !== socketId) {
        this.callbacks.onPlayerKicked?.(
          room.roomId,
          player.playerId,
          previousSocketId,
          "Session resumed in another tab"
        );
      }
      const viewerSnapshot = this.toRoomSnapshot(room, player.playerId);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, player.playerId)
        : null;
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      return {
        ok: true,
        room: viewerSnapshot,
        matchState,
        chatMessages: this.filterChatMessagesForPlayer(room, player.playerId)
      };
    }

    // Require valid inviteCode when joining a private room as a new member
    if (room.visibility === "private") {
      const providedCode = input.inviteCode?.trim().toUpperCase();
      if (!providedCode || providedCode !== room.inviteCode) {
        return err(
          "INVITE_CODE_REQUIRED",
          "A valid invite code is required to join this private room"
        );
      }
    }

    if (room.bannedPlayerIds.has(player.playerId)) {
      return err(
        "BANNED_FROM_ROOM",
        "You have been blocked from rejoining this room."
      );
    }

    const needsHostApproval =
      room.kickedPlayerIds.has(player.playerId) ||
      (room.requiresApproval &&
        input.asSpectator !== true &&
        player.playerId !== room.hostPlayerId);

    if (needsHostApproval) {
      const requestedAt = new Date().toISOString();
      const pending: InternalPendingJoinRequest = {
        playerId: player.playerId,
        displayName: player.displayName,
        username: player.username ?? null,
        requestedAt,
        asSpectator: input.asSpectator === true,
        socketId
      };
      room.pendingJoinRequests.set(player.playerId, pending);

      const host = room.players.find((p) => p.playerId === room.hostPlayerId);
      const publicRequest: PendingJoinRequest = {
        playerId: pending.playerId,
        displayName: pending.displayName,
        requestedAt: pending.requestedAt,
        asSpectator: pending.asSpectator
      };
      this.callbacks.onJoinRequest?.(
        room.roomId,
        host?.socketId ?? null,
        publicRequest
      );
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      return {
        ok: true,
        pendingApproval: true,
        roomId: room.roomId,
        roomName: room.name
      };
    }

    if (input.asSpectator === true || room.status === "in_match") {
      if (room.spectators.length >= this.maxSpectatorsPerRoom) {
        return err(
          "SPECTATOR_LIMIT_REACHED",
          "This table has reached its maximum number of spectators"
        );
      }
      const spectator: InternalSpectator = {
        playerId: player.playerId,
        displayName: player.displayName,
        username: player.username ?? null,
        isConnected: true,
        socketId,
        joinedAt: new Date().toISOString(),
        queuedForSeat: false,
        disconnectTimer: null,
        avatar: this.resolveHumanAvatar(player.playerId)
      };
      room.spectators.push(spectator);
      this.playerRoomIndex.set(player.playerId, room.roomId);

      const viewerSnapshot = this.toRoomSnapshot(room, player.playerId);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, player.playerId)
        : null;
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      if (room.visibility === "public") {
        this.callbacks.onPublicLobbiesChanged?.();
      }
      return {
        ok: true,
        room: viewerSnapshot,
        matchState,
        chatMessages: this.filterChatMessagesForPlayer(room, player.playerId)
      };
    }

    if (room.players.length >= room.effectiveDefinition.meta.maxPlayers) {
      return err("ROOM_FULL", "This room has reached its player limit");
    }

    const newPlayer: InternalPlayer = {
      playerId: player.playerId,
      displayName: player.displayName,
      username: player.username ?? null,
      seatIndex: room.players.length,
      isHost: false,
      isReady: false,
      isConnected: true,
      disconnectedAt: null,
      socketId,
      disconnectTimer: null,
      isBot: false,
      isBotTakeover: false,
      botDifficulty: null,
      teamId: room.teamsEnabled ? this.pickLeastPopulatedTeam(room) : null,
      avatar: this.resolveHumanAvatar(player.playerId)
    };

    room.players.push(newPlayer);
    this.playerRoomIndex.set(player.playerId, room.roomId);

    const viewerSnapshot = this.toRoomSnapshot(room, player.playerId);
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
    return {
      ok: true,
      room: viewerSnapshot,
      matchState: null,
      chatMessages: this.filterChatMessagesForPlayer(room, player.playerId)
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
      username: spec.username,
      seatIndex: room.players.length,
      isHost: false,
      isReady: false,
      isConnected: spec.isConnected,
      disconnectedAt: null,
      socketId: spec.socketId,
      disconnectTimer: null,
      isBot: false,
      isBotTakeover: false,
      botDifficulty: null,
      teamId: room.teamsEnabled ? this.pickLeastPopulatedTeam(room) : null,
      avatar: { ...spec.avatar }
    });
    this.reindexLobbySeats(room);

    const viewerSnapshot = this.toRoomSnapshot(room, playerId);
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
    return { ok: true, room: viewerSnapshot };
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
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
    return { ok: true, room: snapshot };
  }

  setTeamsEnabled(
    hostId: string,
    enabled: boolean
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can toggle team play");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot change team mode mid-match");
    }
    if (enabled && !room.effectiveDefinition.teamRules.supported) {
      return err(
        "TEAMS_NOT_SUPPORTED",
        `Team play is not supported by '${room.effectiveDefinition.meta.name}'`
      );
    }

    room.teamsEnabled = enabled;
    if (enabled) {
      this.autoBalanceRoomTeamsInternal(room);
    } else {
      for (const p of room.players) {
        p.teamId = null;
      }
    }

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
    return { ok: true, room: snapshot };
  }

  assignTeam(
    requesterId: string,
    targetPlayerId: string,
    teamId: TeamId
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(requesterId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot change teams mid-match");
    }
    if (!room.teamsEnabled) {
      return err("TEAMS_DISABLED", "Enable team play before assigning teams");
    }
    const isHost = room.hostPlayerId === requesterId;
    if (!isHost && requesterId !== targetPlayerId) {
      return err("HOST_ONLY", "Only the host can move other players between teams");
    }
    const allowedTeams = this.getAllowedTeamIdsForRoom(room);
    if (!allowedTeams.includes(teamId)) {
      return err(
        "INVALID_TEAM",
        `Team '${teamId}' is not allowed for this preset`
      );
    }
    const target = room.players.find((p) => p.playerId === targetPlayerId);
    if (!target) {
      return err("PLAYER_NOT_FOUND", "Target player is not seated in this room");
    }
    target.teamId = teamId;

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  autoBalanceTeams(hostId: string): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can auto-balance teams");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot balance teams mid-match");
    }
    if (!room.teamsEnabled) {
      return err("TEAMS_DISABLED", "Enable team play before balancing teams");
    }
    this.autoBalanceRoomTeamsInternal(room);
    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    return { ok: true, room: snapshot };
  }

  sendChatMessage(
    playerId: string,
    rawText: string,
    channel: ChatChannel = "all"
  ): ManagerResult<{ message: ChatMessage }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    const sender = this.findRoomParticipant(room, playerId);
    if (!sender) {
      return err("NOT_IN_ROOM", "You are not a member of this room");
    }

    let resolvedTeamId: TeamId | null = null;
    if (channel === "team") {
      if (sender.isSpectator) {
        return err(
          "NOT_SEATED_PLAYER",
          "Spectators cannot send private team chat messages"
        );
      }
      const seated = room.players.find((p) => p.playerId === playerId);
      const teamId = seated?.teamId ?? null;
      if (!teamId || (!room.teamsEnabled && (room.matchState?.teams?.length ?? 0) < 2)) {
        return err(
          "TEAMS_DISABLED",
          "Team chat is only available when assigned to a team"
        );
      }
      resolvedTeamId = teamId;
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
      channel,
      teamId: resolvedTeamId,
      text: trimmed,
      createdAt: new Date(now).toISOString()
    };

    room.chatMessages.push(message);
    if (room.chatMessages.length > MAX_CHAT_HISTORY) {
      room.chatMessages.splice(0, room.chatMessages.length - MAX_CHAT_HISTORY);
    }

    if (channel === "team" && resolvedTeamId) {
      const recipientSocketIds = room.players
        .filter((p) => p.teamId === resolvedTeamId && p.socketId !== null)
        .map((p) => p.socketId!);
      this.callbacks.onChatMessage?.(room.roomId, message, recipientSocketIds);
    } else {
      this.callbacks.onChatMessage?.(room.roomId, message);
    }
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
      if (room.visibility === "public") {
        this.callbacks.onPublicLobbiesChanged?.();
      }
      return { ok: true, leftRoomId: roomId };
    }

    if (room.status === "in_match" && room.activeMatchId) {
      const leavingPlayer = room.players.find((p) => p.playerId === playerId);
      const otherActiveHumans = room.players.filter(
        (p) =>
          p.playerId !== playerId &&
          !p.isBot &&
          !p.isBotTakeover
      );

      if (leavingPlayer && otherActiveHumans.length > 0) {
        this.clearPlayerTimer(leavingPlayer);
        leavingPlayer.isBotTakeover = true;
        leavingPlayer.isConnected = false;
        leavingPlayer.socketId = null;
        leavingPlayer.disconnectedAt = new Date().toISOString();
        leavingPlayer.botDifficulty = "standard";
        // Explicit leave releases playerRoomIndex so the user can join other rooms immediately;
        // bot finishes their seat and gets cleaned up on match end.
        this.playerRoomIndex.delete(playerId);

        if (room.hostPlayerId === playerId) {
          const nextHost =
            otherActiveHumans.find((p) => p.isConnected) ?? otherActiveHumans[0]!;
          for (const p of room.players) {
            p.isHost = p.playerId === nextHost.playerId;
          }
          room.hostPlayerId = nextHost.playerId;
        }

        this.callbacks.onSeatBotTakeover?.(
          room.roomId,
          room.activeMatchId,
          playerId,
          leavingPlayer.displayName
        );
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
        if (room.visibility === "public") {
          this.callbacks.onPublicLobbiesChanged?.();
        }
        this.scheduleNextBotAction(room);
        this.scheduleHumanTurnTimer(room);
        return { ok: true, leftRoomId: roomId };
      }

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

      if (room.players.some((p) => !p.isBot && !p.isBotTakeover)) {
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
        if (room.visibility === "public") {
          this.callbacks.onPublicLobbiesChanged?.();
        }
      } else {
        this.deleteRoom(room);
      }
      return { ok: true, leftRoomId: roomId };
    }

    this.removePlayerFromRoom(room, playerId);
    if (room.players.some((p) => !p.isBot)) {
      this.reindexLobbySeats(room);
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      if (room.visibility === "public") {
        this.callbacks.onPublicLobbiesChanged?.();
      }
    } else {
      this.deleteRoom(room);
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
    if (!appliedResult.definition.teamRules.supported) {
      room.teamsEnabled = false;
      for (const p of room.players) {
        p.teamId = null;
      }
    } else if (room.teamsEnabled) {
      this.autoBalanceRoomTeamsInternal(room);
    }

    for (const p of room.players) {
      if (!p.isHost && !p.isBot) {
        p.isReady = false;
      }
    }

    const snapshot = this.toRoomSnapshot(room);
    this.callbacks.onRoomUpdated?.(snapshot);
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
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
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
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
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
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
    if (hostId === targetPlayerId) {
      return err("CANNOT_KICK_SELF", "Host cannot kick themselves");
    }

    // Allow host to remove abusive spectators even mid-match
    const targetSpectator = room.spectators.find(
      (s) => s.playerId === targetPlayerId
    );
    if (targetSpectator) {
      const targetSocketId = targetSpectator.socketId;
      room.kickedPlayerIds.add(targetPlayerId);
      this.removeSpectatorFromRoom(room, targetPlayerId);
      const snapshot = this.toRoomSnapshot(room);
      this.callbacks.onPlayerKicked?.(
        room.roomId,
        targetPlayerId,
        targetSocketId,
        "Removed by room host"
      );
      this.callbacks.onRoomUpdated?.(snapshot);
      if (room.visibility === "public") {
        this.callbacks.onPublicLobbiesChanged?.();
      }
      return { ok: true, room: snapshot };
    }

    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot kick seated players mid-match");
    }

    const target = room.players.find((p) => p.playerId === targetPlayerId);
    if (!target) {
      return err("PLAYER_NOT_FOUND", "Target player is not in this room");
    }

    const targetSocketId = target.socketId;
    if (!target.isBot) {
      room.kickedPlayerIds.add(targetPlayerId);
    }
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
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
    return { ok: true, room: snapshot };
  }

  respondToJoinRequest(
    hostId: string,
    targetPlayerId: string,
    approve: boolean
  ): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can manage join requests");
    }

    const pending = room.pendingJoinRequests.get(targetPlayerId);
    if (!pending) {
      return err(
        "JOIN_REQUEST_NOT_FOUND",
        "That rejoin request is no longer pending"
      );
    }

    if (!approve) {
      room.pendingJoinRequests.delete(targetPlayerId);
      room.kickedPlayerIds.delete(targetPlayerId);
      room.bannedPlayerIds.add(targetPlayerId);

      const snapshot = this.toRoomSnapshot(room);
      this.callbacks.onJoinRequestDenied?.(
        room.roomId,
        room.name,
        targetPlayerId,
        pending.socketId,
        "You have been blocked from rejoining this room."
      );
      this.callbacks.onRoomUpdated?.(snapshot);
      return { ok: true, room: snapshot };
    }

    const currentOtherRoom = this.playerRoomIndex.get(targetPlayerId);
    if (currentOtherRoom && currentOtherRoom !== room.roomId) {
      room.pendingJoinRequests.delete(targetPlayerId);
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      return err(
        "PLAYER_IN_OTHER_ROOM",
        "That player is currently in another room"
      );
    }

    room.pendingJoinRequests.delete(targetPlayerId);
    room.kickedPlayerIds.delete(targetPlayerId);

    const joinAsSpectator =
      pending.asSpectator ||
      room.status === "in_match" ||
      room.players.length >= room.effectiveDefinition.meta.maxPlayers;

    const shouldQueueForBotSeat =
      joinAsSpectator &&
      !pending.asSpectator &&
      room.status === "in_match" &&
      room.players.some((p) => p.isBot);

    if (
      !room.players.some((p) => p.playerId === targetPlayerId) &&
      !room.spectators.some((s) => s.playerId === targetPlayerId)
    ) {
      if (joinAsSpectator) {
        room.spectators.push({
          playerId: pending.playerId,
          displayName: pending.displayName,
          username: pending.username,
          isConnected: pending.socketId !== null,
          socketId: pending.socketId,
          joinedAt: new Date().toISOString(),
          queuedForSeat: shouldQueueForBotSeat,
          disconnectTimer: null,
          avatar: this.resolveHumanAvatar(pending.playerId)
        });
      } else {
        room.players.push({
          playerId: pending.playerId,
          displayName: pending.displayName,
          username: pending.username,
          seatIndex: room.players.length,
          isHost: false,
          isReady: false,
          isConnected: pending.socketId !== null,
          disconnectedAt: null,
          socketId: pending.socketId,
          disconnectTimer: null,
          isBot: false,
          isBotTakeover: false,
          botDifficulty: null,
          teamId: room.teamsEnabled ? this.pickLeastPopulatedTeam(room) : null,
          avatar: this.resolveHumanAvatar(pending.playerId)
        });
        this.reindexLobbySeats(room);
      }
      this.playerRoomIndex.set(targetPlayerId, room.roomId);
    }

    const hostSnapshot = this.toRoomSnapshot(room, hostId);
    const targetSnapshot = this.toRoomSnapshot(room, targetPlayerId);
    const matchState = room.matchState
      ? filterStateForPlayer(room.matchState, targetPlayerId)
      : null;

    this.callbacks.onJoinRequestApproved?.(
      room.roomId,
      targetPlayerId,
      pending.socketId,
      targetSnapshot,
      matchState,
      this.filterChatMessagesForPlayer(room, targetPlayerId)
    );
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
    return { ok: true, room: hostSnapshot };
  }

  cancelJoinRequest(playerId: string, roomId: string): ManagerResult {
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: true };
    }
    if (room.pendingJoinRequests.delete(playerId)) {
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    }
    return { ok: true };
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

    let teamAssignments: Record<string, string> | undefined;
    let matchPlayerInputs: Array<{
      playerId: string;
      displayName: string;
      teamId?: string | null;
    }> = room.players.map((p) => ({
      playerId: p.playerId,
      displayName: p.displayName
    }));

    if (room.teamsEnabled) {
      if (!appliedResult.definition.teamRules.supported) {
        return err(
          "TEAMS_NOT_SUPPORTED",
          `Team play is not supported by '${appliedResult.definition.meta.name}'`
        );
      }
      const allowedTeams = this.getAllowedTeamIdsForRoom(room);
      const grouped = new Map<string, InternalPlayer[]>();
      for (const p of room.players) {
        if (!p.teamId || !allowedTeams.includes(p.teamId)) {
          return err(
            "UNBALANCED_TEAMS",
            `Assign '${p.displayName}' to a valid team before starting`
          );
        }
        const bucket = grouped.get(p.teamId) ?? [];
        bucket.push(p);
        grouped.set(p.teamId, bucket);
      }
      const teamOrder = allowedTeams.filter((id) => (grouped.get(id)?.length ?? 0) > 0);
      if (
        teamOrder.length < 2 ||
        !appliedResult.definition.teamRules.allowedTeamCounts.includes(
          teamOrder.length
        )
      ) {
        return err(
          "UNBALANCED_TEAMS",
          `Teams need ${appliedResult.definition.teamRules.allowedTeamCounts.join(" or ")} active teams`
        );
      }
      const expectedSize = grouped.get(teamOrder[0]!)!.length;
      const minPerTeam = appliedResult.definition.teamRules.playersPerTeam.min;
      const maxPerTeam = appliedResult.definition.teamRules.playersPerTeam.max;
      if (expectedSize < minPerTeam || expectedSize > maxPerTeam) {
        return err(
          "UNBALANCED_TEAMS",
          `Each team must have ${minPerTeam}–${maxPerTeam} players (currently ${expectedSize})`
        );
      }
      for (const teamId of teamOrder) {
        const count = grouped.get(teamId)!.length;
        if (count !== expectedSize) {
          return err(
            "UNBALANCED_TEAMS",
            "Teams must have equal player counts before starting"
          );
        }
      }

      teamAssignments = {};
      matchPlayerInputs = [];
      for (let slot = 0; slot < expectedSize; slot++) {
        for (const teamId of teamOrder) {
          const member = grouped.get(teamId)![slot]!;
          teamAssignments[member.playerId] = teamId;
          matchPlayerInputs.push({
            playerId: member.playerId,
            displayName: member.displayName,
            teamId
          });
        }
      }
    }

    const matchId = `match_${randomUUID()}`;
    let created: ReturnType<typeof createMatch>;
    try {
      const createOpts: Parameters<typeof createMatch>[2] = {
        matchId,
        houseRulesApplied: appliedResult.applied,
        ...(teamAssignments ? { teamAssignments } : {})
      };
      if (this.allowClientSeed && seed !== undefined) {
        createOpts.seed = seed;
      }
      created = createMatch(appliedResult.definition, matchPlayerInputs, createOpts);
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
    room.rematchReadyPlayerIds.clear();
    room.consecutiveBotActions = 0;

    try {
      this.storage.incrementPresetPlayCount(room.presetId);
    } catch {
      // Built-in presets have no row in custom_presets; safe to ignore.
    }

    const perPlayerStates = this.buildPerPlayerViews(room, created.state);
    this.callbacks.onMatchStarted?.(
      room.roomId,
      matchId,
      perPlayerStates,
      created.events
    );
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
    this.scheduleNextBotAction(room);
    this.schedulePhaseAutoTimer(room);
    this.scheduleHumanTurnTimer(room);
    return { ok: true, matchId };
  }

  rematch(hostId: string): ManagerResult<{ matchId: string }> {
    const room = this.getPlayerRoom(hostId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.hostPlayerId !== hostId) {
      return err("HOST_ONLY", "Only the room host can start a rematch");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "A match is already active in this room");
    }
    const prevReady = new Map<string, boolean>();
    for (const p of room.players) {
      prevReady.set(p.playerId, p.isReady);
      if (p.isConnected) {
        p.isReady = true;
      }
    }
    const result = this.startMatch(hostId);
    if (!result.ok) {
      for (const p of room.players) {
        const old = prevReady.get(p.playerId);
        if (old !== undefined) {
          p.isReady = old;
        }
      }
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    }
    return result;
  }

  toggleRematchReady(playerId: string): ManagerResult<{ room: RoomSnapshot }> {
    const room = this.getPlayerRoom(playerId);
    if (!room) {
      return err("NOT_IN_ROOM", "You are not currently in a room");
    }
    if (room.status !== "lobby") {
      return err("MATCH_IN_PROGRESS", "Cannot signal rematch ready during a match");
    }
    if (!room.players.some((p) => p.playerId === playerId && !p.isBot)) {
      return err("NOT_SEATED_PLAYER", "Only seated players can mark rematch ready");
    }
    if (room.rematchReadyPlayerIds.has(playerId)) {
      room.rematchReadyPlayerIds.delete(playerId);
    } else {
      room.rematchReadyPlayerIds.add(playerId);
    }
    const viewerSnapshot = this.toRoomSnapshot(room, playerId);
    this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    return { ok: true, room: viewerSnapshot };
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
    if (clientIntent.type === "end_session" && room.hostPlayerId !== playerId) {
      return err("HOST_ONLY", "Only the room host can end the session");
    }

    room.consecutiveBotActions = 0;
    if (room.trickHoldUntilMs > 0) {
      room.trickHoldUntilMs = 0;
    }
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

    const prevPhase = room.matchState.phase;
    const prevCommunityCount =
      room.matchState.casino?.poker?.communityCards.length ?? 0;

    const applied = applyIntent(room.matchState, engineIntent);
    if (!applied.ok) {
      return err(applied.code, applied.message);
    }

    room.matchState = applied.state;
    const matchId = room.activeMatchId;

    // Auto-swap queued approved spectators into bot seats on round/hand boundaries
    if (
      !applied.matchResult &&
      this.shouldSwapQueuedSpectators(prevPhase, applied.state, applied.events)
    ) {
      this.swapQueuedSpectatorsIntoBots(room);
    }

    const perPlayerStates = this.buildPerPlayerViews(room, room.matchState);

    this.callbacks.onMatchStateUpdated?.(
      room.roomId,
      matchId,
      perPlayerStates,
      applied.events
    );

    if (applied.matchResult) {
      this.clearBotTimer(room);
      this.clearPhaseAutoTimer(room);
      this.clearHumanTurnTimer(room, true);
      this.clearPokerAutoAdvanceTimer(room);
      room.trickHoldUntilMs = 0;
      this.storage.saveMatchResult(room.roomId, applied.matchResult);
      this.options.onMatchResultSaved?.(applied.matchResult);
      const finalStates = perPlayerStates;

      // Record Room Session Tally for placement #1 winner(s)
      for (const p of applied.matchResult.placements) {
        if (p.placement === 1) {
          room.sessionWins.set(p.playerId, (room.sessionWins.get(p.playerId) ?? 0) + 1);
        }
      }

      // Clean up disconnected bot-takeover seats now that the match finished
      room.players = room.players.filter((p) => {
        if (p.isBotTakeover && !p.isConnected) {
          this.clearPlayerTimer(p);
          if (this.playerRoomIndex.get(p.playerId) === room.roomId) {
            this.playerRoomIndex.delete(p.playerId);
          }
          return false;
        }
        p.isBotTakeover = false;
        return true;
      });

      // Promote any approved spectators still queued for a seat (e.g. 1-round matches)
      this.promoteQueuedSpectatorsInLobby(room);

      room.status = "lobby";
      room.activeMatchId = null;
      room.matchState = null;
      room.lastMatchResult = applied.matchResult;
      room.rematchReadyPlayerIds.clear();
      for (const p of room.players) {
        p.isReady = p.isBot;
      }
      this.reindexLobbySeats(room);

      this.callbacks.onMatchEnded?.(
        room.roomId,
        matchId,
        applied.matchResult,
        finalStates
      );

      if (room.players.some((p) => !p.isBot)) {
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
        if (room.visibility === "public") {
          this.callbacks.onPublicLobbiesChanged?.();
        }
      } else {
        this.deleteRoom(room);
      }

      return {
        ok: true,
        events: applied.events,
        matchResult: applied.matchResult
      };
    }

    if (
      applied.state.casino?.mode === "betting_showdown" &&
      applied.state.phase === "hand_settlement"
    ) {
      const hasHumanRebuyWindow = applied.state.casino.seats.some((seat) => {
        if (seat.hasCashedOut || seat.chips > 0) return false;
        const internal = room.players.find((p) => p.playerId === seat.playerId);
        if (!internal || internal.isBot) return false;
        return computePokerBuyInBounds(applied.state, seat.playerId).canRebuy;
      });

      if (hasHumanRebuyWindow) {
        this.clearPokerAutoAdvanceTimer(room);
      } else if (prevPhase !== "hand_settlement" && this.pokerAutoNextHandMs > 0) {
        this.clearPokerAutoAdvanceTimer(room);
        const poker = applied.state.casino.poker;
        const newCommunityCount = poker?.communityCards.length ?? 0;
        const isMultiStreetAllInRunout =
          (poker?.allInPlayerIds.length ?? 0) > 0 &&
          newCommunityCount > prevCommunityCount &&
          (newCommunityCount - prevCommunityCount >= 2 ||
            (prevCommunityCount === 0 && newCommunityCount === 5));
        const delayMs = isMultiStreetAllInRunout
          ? Math.round(this.pokerAutoNextHandMs * 1.875)
          : this.pokerAutoNextHandMs;
        const expectedRound = applied.state.roundNumber;
        room.pokerAutoAdvanceTimer = setTimeout(() => {
          this.executePokerAutoAdvance(room.roomId, matchId, expectedRound);
        }, delayMs);
      } else if (prevPhase === "hand_settlement" && !room.pokerAutoAdvanceTimer && this.pokerAutoNextHandMs > 0) {
        // Re-arm auto advance once a busted human finishes rebuying or cashing out
        const expectedRound = applied.state.roundNumber;
        room.pokerAutoAdvanceTimer = setTimeout(() => {
          this.executePokerAutoAdvance(room.roomId, matchId, expectedRound);
        }, this.pokerAutoNextHandMs);
      }
    } else {
      this.clearPokerAutoAdvanceTimer(room);
    }

    if (
      this.pacingScaleMs > 0 &&
      applied.state.phase === "playing" &&
      applied.events.some((ev) => ev.type === "trick_cleared")
    ) {
      room.trickHoldUntilMs = Date.now() + Math.round(1.5 * this.pacingScaleMs);
    } else if (applied.state.phase !== "playing") {
      room.trickHoldUntilMs = 0;
    }

    this.scheduleNextBotAction(room);
    const keepSameActor =
      applied.state.phase === "buy_in" ||
      applied.state.phase === "betting" ||
      applied.state.phase === "hand_settlement" ||
      applied.state.phase === "card_exchange";
    this.schedulePhaseAutoTimer(room);
    this.scheduleHumanTurnTimer(room, keepSameActor);
    return { ok: true, events: applied.events };
  }

  handleSocketDisconnect(playerId: string, socketId: string): void {
    // Clean up any stale pending join requests held by the disconnecting socket.
    for (const candidate of this.rooms.values()) {
      const pending = candidate.pendingJoinRequests.get(playerId);
      if (pending && pending.socketId === socketId) {
        candidate.pendingJoinRequests.delete(playerId);
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(candidate));
      }
    }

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
      const previousSocketId = player.socketId;
      const wasBotTakeover = player.isBotTakeover;
      this.clearPlayerTimer(player);
      const wasDisconnected = !player.isConnected;
      player.socketId = newSocketId;
      player.isConnected = true;
      player.isBotTakeover = false;
      player.disconnectedAt = null;
      if (displayName) {
        player.displayName = displayName;
      }
      if (previousSocketId && previousSocketId !== newSocketId) {
        this.callbacks.onPlayerKicked?.(
          room.roomId,
          playerId,
          previousSocketId,
          "Session resumed in another tab"
        );
      }

      if (wasBotTakeover && room.status === "in_match" && room.activeMatchId) {
        this.callbacks.onSeatReclaimed?.(
          room.roomId,
          room.activeMatchId,
          playerId,
          player.displayName
        );
        this.scheduleNextBotAction(room);
        this.scheduleHumanTurnTimer(room);
      }

      const viewerSnapshot = this.toRoomSnapshot(room, playerId);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, playerId)
        : null;

      if (wasDisconnected) {
        this.callbacks.onPlayerReconnected?.(room.roomId, playerId);
      }
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));

      return {
        roomId: room.roomId,
        room: viewerSnapshot,
        matchState,
        chatMessages: this.filterChatMessagesForPlayer(room, playerId)
      };
    }

    const spectator = room.spectators.find((s) => s.playerId === playerId);
    if (spectator) {
      const previousSocketId = spectator.socketId;
      this.clearSpectatorTimer(spectator);
      spectator.socketId = newSocketId;
      spectator.isConnected = true;
      if (displayName) {
        spectator.displayName = displayName;
      }
      if (previousSocketId && previousSocketId !== newSocketId) {
        this.callbacks.onPlayerKicked?.(
          room.roomId,
          playerId,
          previousSocketId,
          "Session resumed in another tab"
        );
      }
      const viewerSnapshot = this.toRoomSnapshot(room, playerId);
      const matchState = room.matchState
        ? filterStateForPlayer(room.matchState, playerId)
        : null;
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      return {
        roomId: room.roomId,
        room: viewerSnapshot,
        matchState,
        chatMessages: this.filterChatMessagesForPlayer(room, playerId)
      };
    }

    this.playerRoomIndex.delete(playerId);
    return { roomId: null, room: null, matchState: null, chatMessages: [] };
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      this.clearBotTimer(room);
      this.clearPhaseAutoTimer(room);
      this.clearHumanTurnTimer(room, false);
      this.clearPokerAutoAdvanceTimer(room);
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
      username: null,
      seatIndex: room.players.length,
      isHost: false,
      isReady: true,
      isConnected: true,
      disconnectedAt: null,
      socketId: null,
      disconnectTimer: null,
      isBot: true,
      isBotTakeover: false,
      botDifficulty: difficulty,
      teamId: room.teamsEnabled ? this.pickLeastPopulatedTeam(room) : null,
      avatar: getBotAvatar(displayName)
    };
  }

  private resolveHumanAvatar(playerId: string): AvatarConfig {
    const user = this.storage.getUserById(playerId);
    const avatar = user?.equippedCosmetics.avatar;
    if (!avatar) return { ...DEFAULT_AVATAR_CONFIG };
    return { ...avatar };
  }

  updatePlayerAvatar(playerId: string, avatar: AvatarConfig): boolean {
    const room = this.getPlayerRoom(playerId);
    if (!room) return false;
    let changed = false;
    const player = room.players.find((p) => p.playerId === playerId);
    if (player) {
      player.avatar = { ...avatar };
      changed = true;
    }
    const spectator = room.spectators.find((s) => s.playerId === playerId);
    if (spectator) {
      spectator.avatar = { ...avatar };
      changed = true;
    }
    if (changed) {
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
    }
    return changed;
  }

  private clearBotTimer(room: InternalRoom): void {
    if (room.botTurnTimer !== null) {
      clearTimeout(room.botTurnTimer);
      room.botTurnTimer = null;
    }
  }

  private clearPhaseAutoTimer(room: InternalRoom): void {
    if (room.phaseAutoTimer !== null) {
      clearTimeout(room.phaseAutoTimer);
      room.phaseAutoTimer = null;
    }
  }

  private schedulePhaseAutoTimer(room: InternalRoom): void {
    this.clearPhaseAutoTimer(room);
    const state = room.matchState;
    if (
      !state ||
      room.status !== "in_match" ||
      !room.activeMatchId ||
      this.pacingScaleMs <= 0
    ) {
      return;
    }
    const matchId = room.activeMatchId;

    if (state.phase === "deck_cut" && state.deckCut) {
      const cutter = room.players.find(
        (p) => p.playerId === state.deckCut!.cutterPlayerId
      );
      if (!cutter || cutter.isBot || cutter.isBotTakeover) {
        return;
      }
      const durationSeconds = 12;
      const delayMs = Math.max(50, Math.round(durationSeconds * this.pacingScaleMs));
      const nowMs = Date.now();
      const deadline: TurnDeadline = {
        playerId: cutter.playerId,
        startedAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + delayMs).toISOString(),
        durationSeconds
      };
      room.activeTurnDeadline = deadline;
      this.callbacks.onTurnTimerUpdated?.(room.roomId, matchId, deadline);
      const expectedRound = state.roundNumber;
      room.phaseAutoTimer = setTimeout(() => {
        const current = this.rooms.get(room.roomId);
        if (
          !current ||
          current.status !== "in_match" ||
          current.activeMatchId !== matchId ||
          current.matchState?.phase !== "deck_cut" ||
          current.matchState.roundNumber !== expectedRound ||
          !current.matchState.deckCut
        ) {
          return;
        }
        current.phaseAutoTimer = null;
        const midCut = Math.max(
          1,
          Math.floor(current.matchState.deckCut.deckSize / 2)
        );
        this.applyMatchIntent(current, {
          type: "cut_deck",
          playerId: current.matchState.deckCut.cutterPlayerId,
          cutIndex: midCut
        });
      }, delayMs);
      return;
    }

    if (state.phase === "hand_arrange" && state.handArrange) {
      const durationSeconds = state.handArrange.durationSeconds;
      const delayMs = Math.max(50, Math.round(durationSeconds * this.pacingScaleMs));
      const nowMs = Date.now();
      const deadline: TurnDeadline = {
        playerId: "__phase_arrange__",
        startedAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + delayMs).toISOString(),
        durationSeconds
      };
      room.activeTurnDeadline = deadline;
      this.callbacks.onTurnTimerUpdated?.(room.roomId, matchId, deadline);
      const expectedRound = state.roundNumber;
      room.phaseAutoTimer = setTimeout(() => {
        const current = this.rooms.get(room.roomId);
        if (
          !current ||
          current.status !== "in_match" ||
          current.activeMatchId !== matchId ||
          current.matchState?.phase !== "hand_arrange" ||
          current.matchState.roundNumber !== expectedRound
        ) {
          return;
        }
        current.phaseAutoTimer = null;
        const pendingIds = current.matchState.players
          .map((p) => p.playerId)
          .filter(
            (id) => !current.matchState?.handArrange?.readyPlayerIds.includes(id)
          );
        for (const pid of pendingIds) {
          if (current.matchState?.phase !== "hand_arrange") break;
          this.applyMatchIntent(current, { type: "ready_hand", playerId: pid });
        }
      }, delayMs);
      return;
    }

    if (state.phase === "round_summary" && state.roundSummary) {
      // Include ~1.0s last-play breathing beat before the animated tally finishes
      const totalSeconds = state.roundSummary.durationSeconds + 1.0;
      const delayMs = Math.max(50, Math.round(totalSeconds * this.pacingScaleMs));
      const nowMs = Date.now();
      const deadline: TurnDeadline = {
        playerId: "__phase_summary__",
        startedAt: new Date(nowMs).toISOString(),
        expiresAt: new Date(nowMs + delayMs).toISOString(),
        durationSeconds: Math.ceil(totalSeconds)
      };
      room.activeTurnDeadline = deadline;
      this.callbacks.onTurnTimerUpdated?.(room.roomId, matchId, deadline);
      const expectedRound = state.roundNumber;
      room.phaseAutoTimer = setTimeout(() => {
        const current = this.rooms.get(room.roomId);
        if (
          !current ||
          current.status !== "in_match" ||
          current.activeMatchId !== matchId ||
          current.matchState?.phase !== "round_summary" ||
          current.matchState.roundNumber !== expectedRound
        ) {
          return;
        }
        current.phaseAutoTimer = null;
        const pendingIds = current.matchState.players
          .map((p) => p.playerId)
          .filter(
            (id) => !current.matchState?.roundSummary?.readyPlayerIds.includes(id)
          );
        for (const pid of pendingIds) {
          if (current.matchState?.phase !== "round_summary") break;
          this.applyMatchIntent(current, {
            type: "continue_round",
            playerId: pid
          });
        }
      }, delayMs);
    }
  }

  private clearPokerAutoAdvanceTimer(room: InternalRoom): void {
    if (room.pokerAutoAdvanceTimer !== null) {
      clearTimeout(room.pokerAutoAdvanceTimer);
      room.pokerAutoAdvanceTimer = null;
    }
  }

  private executePokerAutoAdvance(
    roomId: string,
    expectedMatchId: string,
    expectedRoundNumber: number
  ): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    room.pokerAutoAdvanceTimer = null;

    if (
      room.status !== "in_match" ||
      room.activeMatchId !== expectedMatchId ||
      !room.matchState ||
      room.matchState.phase !== "hand_settlement" ||
      room.matchState.roundNumber !== expectedRoundNumber ||
      room.matchState.casino?.mode !== "betting_showdown"
    ) {
      return;
    }

    const unconfirmedIds = room.matchState.casino.seats
      .filter((s) => !s.isEliminated && !s.hasConfirmedNextHand)
      .map((s) => s.playerId);

    // Advance all unconfirmed seats cleanly and emit only the final transition
    let lastState = room.matchState;
    const accumulatedEvents: EngineEvent[] = [];
    for (const playerId of unconfirmedIds) {
      const applied = applyIntent(lastState, { type: "next_hand", playerId });
      if (!applied.ok) break;
      lastState = applied.state;
      accumulatedEvents.push(...applied.events);
    }

    if (lastState !== room.matchState) {
      room.matchState = lastState;
      this.swapQueuedSpectatorsIntoBots(room);
      const perPlayerStates = this.buildPerPlayerViews(room, room.matchState);
      this.callbacks.onMatchStateUpdated?.(
        room.roomId,
        expectedMatchId,
        perPlayerStates,
        accumulatedEvents
      );
      this.scheduleNextBotAction(room);
      this.scheduleHumanTurnTimer(room, false);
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

    if (state.phase === "buy_in" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.hasConfirmedBuyIn) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal && !internal.isBot && !internal.isBotTakeover) return internal;
        }
      }
      return null;
    }

    if (state.phase === "betting" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.isEliminated && seat.currentBet === 0) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal && !internal.isBot && !internal.isBotTakeover) return internal;
        }
      }
      return null;
    }

    if (state.phase === "hand_settlement" && state.casino) {
      // During Texas Hold'em auto-advance, ONLY surface a shot-clock for busted humans
      // holding an open rebuy window (fixes cash-game rebuy-window AFK freeze!).
      if (
        state.casino.mode === "betting_showdown" &&
        this.pokerAutoNextHandMs > 0
      ) {
        for (const seat of state.casino.seats) {
          if (seat.hasCashedOut || seat.chips > 0) continue;
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (!internal || internal.isBot || internal.isBotTakeover) continue;
          if (computePokerBuyInBounds(state, seat.playerId).canRebuy) {
            return internal;
          }
        }
        return null;
      }
      for (const seat of state.casino.seats) {
        if (!seat.isEliminated && !seat.hasConfirmedNextHand) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal && !internal.isBot && !internal.isBotTakeover) return internal;
        }
      }
      return null;
    }

    if (state.phase === "playing") {
      const active = state.players[state.currentTurnIndex];
      if (!active) return null;
      const internal = room.players.find((p) => p.playerId === active.playerId);
      return internal && !internal.isBot && !internal.isBotTakeover ? internal : null;
    }

    if (state.phase === "deck_cut" && state.deckCut) {
      const cutter = room.players.find(
        (p) => p.playerId === state.deckCut!.cutterPlayerId
      );
      return cutter && !cutter.isBot && !cutter.isBotTakeover ? cutter : null;
    }

    if (state.phase === "hand_arrange" && state.handArrange) {
      for (const player of state.players) {
        if (state.handArrange.readyPlayerIds.includes(player.playerId)) continue;
        const internal = room.players.find((p) => p.playerId === player.playerId);
        if (internal && !internal.isBot && !internal.isBotTakeover) return internal;
      }
      return null;
    }

    if (state.phase === "round_summary" && state.roundSummary) {
      for (const player of state.players) {
        if (state.roundSummary.readyPlayerIds.includes(player.playerId)) continue;
        const internal = room.players.find((p) => p.playerId === player.playerId);
        if (internal && !internal.isBot && !internal.isBotTakeover) return internal;
      }
      return null;
    }

    if (state.phase === "card_exchange") {
      for (const ex of state.pendingExchanges) {
        if (ex.step === "low_gives_highest") {
          const low = room.players.find((p) => p.playerId === ex.lowPlayerId);
          if (low && !low.isBot && !low.isBotTakeover) return low;
        } else if (ex.step === "high_returns_any") {
          const high = room.players.find((p) => p.playerId === ex.highPlayerId);
          if (high && !high.isBot && !high.isBotTakeover) return high;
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
      if (
        room.matchState?.phase !== "deck_cut" &&
        room.matchState?.phase !== "hand_arrange" &&
        room.matchState?.phase !== "round_summary"
      ) {
        this.clearHumanTurnTimer(room, true);
      }
      return;
    }

    if (
      room.matchState.phase === "deck_cut" ||
      room.matchState.phase === "hand_arrange" ||
      room.matchState.phase === "round_summary"
    ) {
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
    const holdRemainingMs = Math.max(0, room.trickHoldUntilMs - Date.now());
    const delayMs =
      Math.max(10, durationSeconds * this.turnTimerScaleMs) + holdRemainingMs;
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

    if (
      state.phase === "buy_in" &&
      state.casino &&
      state.definition.playRules.mode === "betting_showdown"
    ) {
      const bounds = computePokerBuyInBounds(state, playerId);
      const amount = Math.min(
        bounds.max,
        Math.max(bounds.min, state.definition.playRules.startingChips)
      );
      const intent: PlayerIntent = { type: "buy_in", playerId, amount };
      if (validateIntent(state, intent).valid) {
        return { intent, summary: `auto-bought in for ${amount} chips` };
      }
    }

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
      const seat = state.casino?.seats.find((s) => s.playerId === playerId);
      if (
        seat &&
        state.casino?.mode === "betting_showdown" &&
        seat.chips <= 0 &&
        !seat.hasCashedOut
      ) {
        const cashOutIntent: PlayerIntent = { type: "cash_out", playerId };
        if (validateIntent(state, cashOutIntent).valid) {
          return { intent: cashOutIntent, summary: "auto-left table (busted)" };
        }
      }
      const intent: PlayerIntent = { type: "next_hand", playerId };
      if (validateIntent(state, intent).valid) {
        return { intent, summary: "auto-continued to next hand" };
      }
    }

    if (state.phase === "deck_cut" && state.deckCut) {
      const cutIndex = Math.max(1, Math.floor(state.deckCut.deckSize / 2));
      const intent: PlayerIntent = {
        type: "cut_deck",
        playerId,
        cutIndex
      };
      if (validateIntent(state, intent).valid) {
        return { intent, summary: "auto-cut the deck" };
      }
    }

    if (state.phase === "hand_arrange") {
      const intent: PlayerIntent = { type: "ready_hand", playerId };
      if (validateIntent(state, intent).valid) {
        return { intent, summary: "auto-readied hand" };
      }
    }

    if (state.phase === "round_summary") {
      const intent: PlayerIntent = { type: "continue_round", playerId };
      if (validateIntent(state, intent).valid) {
        return { intent, summary: "auto-continued to next round" };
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
    if (!actor || actor.isBot || actor.isBotTakeover) return;

    // For simultaneous phases (buy_in / betting / hand_settlement), auto-act all pending humans
    // on the same shared deadline instead of stacking sequential N * duration waits.
    if (
      room.matchState.phase === "buy_in" ||
      room.matchState.phase === "betting" ||
      room.matchState.phase === "hand_settlement"
    ) {
      const seats = room.matchState.casino?.seats ?? [];
      const pendingHumans = seats
        .filter((s) => {
          if (room.matchState!.phase === "buy_in") {
            if (s.hasConfirmedBuyIn) return false;
          } else {
            if (s.isEliminated) return false;
            const isPending =
              room.matchState!.phase === "betting"
                ? s.currentBet === 0
                : !s.hasConfirmedNextHand;
            if (!isPending) return false;
          }
          const internal = room.players.find((p) => p.playerId === s.playerId);
          return Boolean(internal && !internal.isBot && !internal.isBotTakeover);
        })
        .map((s) => s.playerId);

      for (const pendingId of pendingHumans) {
        if (
          room.status !== "in_match" ||
          room.activeMatchId !== expectedMatchId ||
          !room.matchState
        ) {
          return;
        }
        const pendingActor = room.players.find((p) => p.playerId === pendingId);
        if (!pendingActor) continue;
        const fb = this.chooseAfkFallbackIntent(room.matchState, pendingId);
        if (!fb) continue;
        const res = this.applyMatchIntent(room, fb.intent);
        if (res.ok) {
          this.callbacks.onAfkAutoAction?.(
            room.roomId,
            expectedMatchId,
            pendingId,
            pendingActor.displayName,
            fb.summary
          );
        }
      }
      return;
    }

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

    if (state.phase === "buy_in" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.hasConfirmedBuyIn) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal && (internal.isBot || internal.isBotTakeover)) return internal;
        }
      }
      return null;
    }

    if (state.phase === "betting" && state.casino) {
      for (const seat of state.casino.seats) {
        if (!seat.isEliminated && seat.currentBet === 0) {
          const internal = room.players.find((p) => p.playerId === seat.playerId);
          if (internal && (internal.isBot || internal.isBotTakeover)) return internal;
        }
      }
      return null;
    }

    if (state.phase === "hand_settlement" && state.casino) {
      for (const seat of state.casino.seats) {
        const internal = room.players.find((p) => p.playerId === seat.playerId);
        if (!internal || (!internal.isBot && !internal.isBotTakeover) || seat.hasCashedOut) continue;

        if (
          state.definition.playRules.mode === "betting_showdown" &&
          seat.chips <= 0 &&
          computePokerBuyInBounds(state, seat.playerId).canRebuy
        ) {
          return internal;
        }
        if (
          state.definition.playRules.mode === "blackjack_table" &&
          seat.chips < state.definition.playRules.minBet &&
          state.definition.playRules.rebuy.enabled &&
          (state.definition.playRules.rebuy.maxRebuys < 0 ||
            seat.rebuysUsed < state.definition.playRules.rebuy.maxRebuys)
        ) {
          return internal;
        }
        if (!seat.isEliminated && !seat.hasConfirmedNextHand) {
          return internal;
        }
      }
      return null;
    }

    if (state.phase === "playing") {
      const active = state.players[state.currentTurnIndex];
      if (!active) return null;
      const internal = room.players.find((p) => p.playerId === active.playerId);
      return internal && (internal.isBot || internal.isBotTakeover) ? internal : null;
    }

    if (state.phase === "deck_cut" && state.deckCut) {
      const cutter = room.players.find(
        (p) => p.playerId === state.deckCut!.cutterPlayerId
      );
      return cutter && (cutter.isBot || cutter.isBotTakeover) ? cutter : null;
    }

    if (state.phase === "hand_arrange" && state.handArrange) {
      for (const player of state.players) {
        if (state.handArrange.readyPlayerIds.includes(player.playerId)) continue;
        const internal = room.players.find((p) => p.playerId === player.playerId);
        if (internal && (internal.isBot || internal.isBotTakeover)) return internal;
      }
      return null;
    }

    if (state.phase === "round_summary" && state.roundSummary) {
      for (const player of state.players) {
        if (state.roundSummary.readyPlayerIds.includes(player.playerId)) continue;
        const internal = room.players.find((p) => p.playerId === player.playerId);
        if (internal && (internal.isBot || internal.isBotTakeover)) return internal;
      }
      return null;
    }

    if (state.phase === "card_exchange") {
      for (const ex of state.pendingExchanges) {
        if (ex.step === "low_gives_highest") {
          const low = room.players.find((p) => p.playerId === ex.lowPlayerId);
          if (low && (low.isBot || low.isBotTakeover)) return low;
        } else if (ex.step === "high_returns_any") {
          const high = room.players.find((p) => p.playerId === ex.highPlayerId);
          if (high && (high.isBot || high.isBotTakeover)) return high;
        }
      }
    }

    return null;
  }

  private computeBotTurnDelayMs(
    room: InternalRoom,
    intent?: PlayerIntent | null
  ): number {
    const base = this.botTurnDelayMs;
    // Preserve fast, jitter-free timing for automated test suites.
    if (base < 100) {
      return base;
    }

    // Keep trivial actions (pass, fold, check, stand, next_hand) crisp & snappy
    // so watching 3 bots pass on a Red Joker never drags.
    if (intent) {
      const isTrivial =
        intent.type === "pass" ||
        intent.type === "next_hand" ||
        (intent.type === "poker_action" &&
          (intent.action === "fold" || intent.action === "check")) ||
        (intent.type === "blackjack_action" && intent.action === "stand");
      if (isTrivial) {
        const min = Math.round(base * 0.34);
        const max = Math.max(min, Math.round(base * 0.48));
        return randomInt(min, max + 1);
      }
    }

    const phase = room.matchState?.phase;
    if (phase === "hand_arrange" || phase === "round_summary") {
      return this.pacingScaleMs <= 0 ? base : 80;
    }
    if (phase === "deck_cut") {
      return this.pacingScaleMs <= 0 ? base : Math.round(0.95 * this.pacingScaleMs);
    }
    const isPrepPhase =
      phase === "buy_in" ||
      phase === "betting" ||
      phase === "hand_settlement" ||
      phase === "card_exchange";

    if (isPrepPhase) {
      const min = Math.round(base * 0.5);
      const max = Math.max(min, Math.round(base * 0.78));
      return randomInt(min, max + 1);
    }

    const min = Math.round(base * 0.88);
    const max = Math.max(min, Math.round(base * 1.38));
    const jittered = randomInt(min, max + 1);
    const breathingRoom = room.consecutiveBotActions === 0 ? 320 : 0;
    return jittered + breathingRoom;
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
    const previewIntent = chooseBotIntent(room.matchState, botActor.playerId, {
      difficulty
    });
    const holdRemainingMs =
      room.matchState.phase === "playing"
        ? Math.max(0, room.trickHoldUntilMs - Date.now())
        : 0;
    const delayMs = this.computeBotTurnDelayMs(room, previewIntent) + holdRemainingMs;
    room.botTurnTimer = setTimeout(() => {
      this.executeScheduledBotAction(
        room.roomId,
        matchId,
        botActor.playerId,
        difficulty
      );
    }, delayMs);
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
    if (room.visibility === "public") {
      this.callbacks.onPublicLobbiesChanged?.();
    }
  }

  private onGraceExpired(roomId: string, playerId: string): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    const player = room.players.find((p) => p.playerId === playerId);
    if (!player || player.isConnected) return;

    player.disconnectTimer = null;

    if (room.status === "in_match" && room.activeMatchId) {
      const otherActiveHumans = room.players.filter(
        (p) => p.playerId !== playerId && !p.isBot && !p.isBotTakeover
      );

      if (otherActiveHumans.length > 0) {
        // Seamless Bot Takeover: keep the match alive and retain playerRoomIndex
        // so the disconnected player can reclaim their seat if they return before match end.
        player.isBotTakeover = true;
        player.botDifficulty = "standard";
        if (room.hostPlayerId === playerId) {
          const nextHost =
            otherActiveHumans.find((p) => p.isConnected) ?? otherActiveHumans[0]!;
          for (const p of room.players) {
            p.isHost = p.playerId === nextHost.playerId;
          }
          room.hostPlayerId = nextHost.playerId;
        }
        this.callbacks.onSeatBotTakeover?.(
          room.roomId,
          room.activeMatchId,
          playerId,
          player.displayName
        );
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
        this.scheduleNextBotAction(room);
        this.scheduleHumanTurnTimer(room);
        return;
      }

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

      if (room.players.some((p) => !p.isBot && !p.isBotTakeover)) {
        this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
        if (room.visibility === "public") {
          this.callbacks.onPublicLobbiesChanged?.();
        }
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
      if (room.visibility === "public") {
        this.callbacks.onPublicLobbiesChanged?.();
      }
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
    this.clearPhaseAutoTimer(room);
    this.clearHumanTurnTimer(room, true);
    this.clearPokerAutoAdvanceTimer(room);
    room.trickHoldUntilMs = 0;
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
    this.clearPhaseAutoTimer(room);
    this.clearHumanTurnTimer(room, false);
    this.clearPokerAutoAdvanceTimer(room);
    room.trickHoldUntilMs = 0;
    for (const pending of room.pendingJoinRequests.values()) {
      this.callbacks.onJoinRequestDenied?.(
        room.roomId,
        room.name,
        pending.playerId,
        pending.socketId,
        "Room closed because all players left"
      );
    }
    room.pendingJoinRequests.clear();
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
    const wasPublic = room.visibility === "public";
    this.inviteIndex.delete(room.inviteCode);
    this.rooms.delete(room.roomId);
    if (wasPublic) {
      this.callbacks.onPublicLobbiesChanged?.();
    }
  }

  private getAllowedTeamIdsForRoom(room: InternalRoom): TeamId[] {
    const allowedCounts = room.effectiveDefinition.teamRules.allowedTeamCounts;
    const maxTeams = allowedCounts.length > 0 ? Math.max(...allowedCounts) : 2;
    const base: TeamId[] = ["team_a", "team_b", "team_c"];
    return base.slice(0, Math.min(base.length, Math.max(2, maxTeams)));
  }

  private pickLeastPopulatedTeam(room: InternalRoom): TeamId {
    const teamIds = this.getAllowedTeamIdsForRoom(room);
    const activeCount =
      room.effectiveDefinition.teamRules.allowedTeamCounts.includes(3) &&
      room.players.length >= 5
        ? 3
        : 2;
    const candidates = teamIds.slice(0, activeCount);
    let bestTeam = candidates[0] ?? "team_a";
    let bestCount = Number.POSITIVE_INFINITY;
    for (const id of candidates) {
      const count = room.players.filter((p) => p.teamId === id).length;
      if (count < bestCount) {
        bestCount = count;
        bestTeam = id;
      }
    }
    return bestTeam;
  }

  private autoBalanceRoomTeamsInternal(room: InternalRoom): void {
    const allowedCounts = room.effectiveDefinition.teamRules.allowedTeamCounts;
    const teamCount =
      allowedCounts.includes(3) && room.players.length === 6 ? 3 : 2;
    const teamIds = this.getAllowedTeamIdsForRoom(room).slice(0, teamCount);
    room.players.forEach((player, idx) => {
      player.teamId = teamIds[idx % teamIds.length] ?? "team_a";
    });
  }

  private filterChatMessagesForPlayer(
    room: InternalRoom,
    playerId: string
  ): ChatMessage[] {
    const seated = room.players.find((p) => p.playerId === playerId);
    const viewerTeamId = seated?.teamId ?? null;
    return room.chatMessages.filter((msg) => {
      if (msg.channel !== "team") return true;
      return Boolean(viewerTeamId && msg.teamId === viewerTeamId);
    });
  }

  private shouldSwapQueuedSpectators(
    prevPhase: MatchState["phase"],
    nextState: MatchState,
    events: readonly EngineEvent[]
  ): boolean {
    if (events.some((ev) => ev.type === "round_started")) return true;
    if (
      prevPhase === "hand_settlement" &&
      (nextState.phase === "betting" || nextState.phase === "buy_in")
    ) {
      return true;
    }
    return false;
  }

  private swapQueuedSpectatorsIntoBots(room: InternalRoom): void {
    if (!room.matchState || !room.activeMatchId) return;
    const queued = room.spectators.filter(
      (s) => s.queuedForSeat && s.isConnected
    );
    if (queued.length === 0) return;

    let swappedAny = false;
    for (const spec of queued) {
      const botIndex = room.players.findIndex((p) => p.isBot);
      if (botIndex === -1) break;
      const bot = room.players[botIndex]!;

      room.matchState = replaceSeatPlayerInMatch(room.matchState, bot.playerId, {
        playerId: spec.playerId,
        displayName: spec.displayName
      });

      const specIdx = room.spectators.findIndex(
        (s) => s.playerId === spec.playerId
      );
      if (specIdx >= 0) {
        room.spectators.splice(specIdx, 1);
      }
      this.clearSpectatorTimer(spec);

      room.players[botIndex] = {
        playerId: spec.playerId,
        displayName: spec.displayName,
        username: spec.username,
        seatIndex: bot.seatIndex,
        isHost: false,
        isReady: true,
        isConnected: spec.isConnected,
        disconnectedAt: null,
        socketId: spec.socketId,
        disconnectTimer: null,
        isBot: false,
        isBotTakeover: false,
        botDifficulty: null,
        teamId: bot.teamId,
        avatar: { ...spec.avatar }
      };

      swappedAny = true;
      this.callbacks.onSeatSwapped?.(
        room.roomId,
        room.activeMatchId,
        bot.displayName,
        spec.playerId,
        spec.displayName
      );
    }

    if (swappedAny) {
      this.reindexLobbySeats(room);
      this.callbacks.onRoomUpdated?.(this.toRoomSnapshot(room));
      if (room.visibility === "public") {
        this.callbacks.onPublicLobbiesChanged?.();
      }
    }
  }

  private promoteQueuedSpectatorsInLobby(room: InternalRoom): void {
    const queued = room.spectators.filter(
      (s) => s.queuedForSeat && s.isConnected
    );
    if (queued.length === 0) return;

    for (const spec of queued) {
      const botIndex = room.players.findIndex((p) => p.isBot);
      const specIdx = room.spectators.findIndex(
        (s) => s.playerId === spec.playerId
      );
      if (botIndex === -1 && room.players.length >= room.effectiveDefinition.meta.maxPlayers) {
        spec.queuedForSeat = false;
        continue;
      }
      if (specIdx >= 0) room.spectators.splice(specIdx, 1);
      this.clearSpectatorTimer(spec);

      const newPlayer: InternalPlayer = {
        playerId: spec.playerId,
        displayName: spec.displayName,
        username: spec.username,
        seatIndex: botIndex >= 0 ? room.players[botIndex]!.seatIndex : room.players.length,
        isHost: false,
        isReady: false,
        isConnected: spec.isConnected,
        disconnectedAt: null,
        socketId: spec.socketId,
        disconnectTimer: null,
        isBot: false,
        isBotTakeover: false,
        botDifficulty: null,
        teamId:
          botIndex >= 0
            ? room.players[botIndex]!.teamId
            : room.teamsEnabled
              ? this.pickLeastPopulatedTeam(room)
              : null,
        avatar: { ...spec.avatar }
      };

      if (botIndex >= 0) {
        room.players[botIndex] = newPlayer;
      } else {
        room.players.push(newPlayer);
      }
    }
  }

  private buildPerPlayerViews(
    room: InternalRoom,
    state: MatchState
  ): PerPlayerViewEntry[] {
    const playerViews: PerPlayerViewEntry[] = room.players
      .filter((p) => !p.isBot && !p.isBotTakeover)
      .map((p) => ({
        playerId: p.playerId,
        socketId: p.socketId,
        state: filterStateForPlayer(state, p.playerId)
      }));

    // Cache ONE shared redacted spectator view per tick instead of cloning/filtering per viewer.
    const connectedSpectators = room.spectators.filter((s) => s.socketId !== null);
    if (connectedSpectators.length === 0) {
      return playerViews;
    }

    const baseSpectatorState = filterStateForPlayer(state, "__spectator__");
    const spectatorViews: PerPlayerViewEntry[] = connectedSpectators.map((s) => ({
      playerId: s.playerId,
      socketId: s.socketId,
      state: {
        ...baseSpectatorState,
        viewerPlayerId: s.playerId
      }
    }));

    return [...playerViews, ...spectatorViews];
  }

  private toRoomSnapshot(
    room: InternalRoom,
    viewerPlayerId?: string
  ): RoomSnapshot {
    const isHostViewer =
      viewerPlayerId === undefined || viewerPlayerId === room.hostPlayerId;
    const players: LobbyPlayer[] = room.players.map((p) => ({
      playerId: p.playerId,
      displayName: p.displayName,
      username: p.username,
      seatIndex: p.seatIndex,
      isHost: p.isHost,
      isReady: p.isReady,
      isConnected: p.isConnected,
      disconnectedAt: p.disconnectedAt,
      isBot: p.isBot,
      isBotTakeover: p.isBotTakeover,
      botDifficulty: p.botDifficulty,
      teamId: p.teamId,
      avatar: { ...p.avatar }
    }));

    const spectators: Spectator[] = room.spectators.map((s) => ({
      playerId: s.playerId,
      displayName: s.displayName,
      username: s.username,
      isConnected: s.isConnected,
      joinedAt: s.joinedAt,
      queuedForSeat: s.queuedForSeat,
      avatar: { ...s.avatar }
    }));

    const pendingJoinRequests: PendingJoinRequest[] = isHostViewer
      ? Array.from(room.pendingJoinRequests.values()).map((req) => ({
          playerId: req.playerId,
          displayName: req.displayName,
          requestedAt: req.requestedAt,
          asSpectator: req.asSpectator
        }))
      : [];

    const exposedInviteCode =
      room.visibility === "private" && !isHostViewer ? "" : room.inviteCode;

    const sessionWins: Record<string, number> = {};
    for (const [k, v] of room.sessionWins.entries()) {
      sessionWins[k] = v;
    }

    return {
      roomId: room.roomId,
      inviteCode: exposedInviteCode,
      name: room.name,
      visibility: room.visibility,
      requiresApproval: room.requiresApproval,
      status: room.status,
      hostPlayerId: room.hostPlayerId,
      presetId: room.presetId,
      presetName: room.effectiveDefinition.meta.name,
      presetVersion: room.effectiveDefinition.meta.version,
      category: room.effectiveDefinition.meta.category ?? "classic",
      minPlayers: room.effectiveDefinition.meta.minPlayers,
      maxPlayers: room.effectiveDefinition.meta.maxPlayers,
      teamsSupported: room.effectiveDefinition.teamRules.supported,
      teamsEnabled: room.teamsEnabled,
      allowedTeamCounts: [...room.effectiveDefinition.teamRules.allowedTeamCounts],
      playersPerTeam: { ...room.effectiveDefinition.teamRules.playersPerTeam },
      houseRuleDefinitions: room.baseDefinition.houseRules,
      houseRuleOverrides: { ...room.houseRuleOverrides },
      houseRulesApplied: { ...room.houseRulesApplied },
      players,
      spectators,
      pendingJoinRequests,
      turnTimerSeconds: room.turnTimerSeconds,
      activeTurnDeadline: room.activeTurnDeadline,
      activeMatchId: room.activeMatchId,
      lastMatchResult: room.lastMatchResult,
      sessionWins,
      rematchReadyPlayerIds: Array.from(room.rematchReadyPlayerIds),
      createdAt: room.createdAt
    };
  }
}

function buildLobbySummaryTags(room: InternalRoom): string[] {
  const tags: string[] = [];
  const def = room.effectiveDefinition;
  const rules = def.playRules;
  if (rules.mode === "betting_showdown") {
    if (rules.format === "tournament") {
      tags.push("Tournament");
    } else {
      tags.push(`Cash ${rules.smallBlind}/${rules.bigBlind}`);
    }
    tags.push(`${rules.startingChips.toLocaleString()} chips`);
  } else if (rules.mode === "blackjack_table") {
    tags.push(`Min ${rules.minBet}`);
    tags.push(`${rules.startingChips.toLocaleString()} chips`);
    if (def.roundRules.sessionEndMode === "unlimited") {
      tags.push("Unlimited");
    }
  } else {
    if (def.roundRules.totalRounds > 1) {
      tags.push(`${def.roundRules.totalRounds} Rounds`);
    }
    if (
      rules.mode === "climb_combo" &&
      rules.combos.some((c) => c.overrideTier > 0)
    ) {
      tags.push("Bombs");
    }
  }
  return tags.slice(0, 3);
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
      if (intent.slamIntensity !== undefined) {
        result.slamIntensity = intent.slamIntensity;
      }
      return result;
    }
    case "cut_deck":
      return {
        type: "cut_deck",
        playerId,
        cutIndex: intent.cutIndex
      };
    case "ready_hand":
      return { type: "ready_hand", playerId };
    case "continue_round":
      return { type: "continue_round", playerId };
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
    case "buy_in":
      return {
        type: "buy_in",
        playerId,
        amount: intent.amount
      };
    case "rebuy": {
      const result: Extract<PlayerIntent, { type: "rebuy" }> = {
        type: "rebuy",
        playerId
      };
      if (intent.amount !== undefined) {
        result.amount = intent.amount;
      }
      return result;
    }
    case "cash_out":
      return {
        type: "cash_out",
        playerId
      };
    case "end_session":
      return {
        type: "end_session",
        playerId
      };
  }
}
