import type {
  EngineEvent,
  GameDefinition,
  HouseRuleValue,
  MatchResult,
  PlayerViewState
} from "@talo/engine";
import {
  DEFAULT_AVATAR_CONFIG,
  type AdminUserSummary,
  type AvatarConfig,
  type BotDifficulty,
  ChatChannel,
  ChatMessage,
  ClientGameIntent,
  CosmeticCatalogItem,
  FriendEntry,
  FriendRequestEntry,
  GuestSession,
  MatchResultRecord,
  PresetRecord,
  PresetSummary,
  ProfileCosmetics,
  PublicLobbySummary,
  PublicPlayerProfileResponse,
  QuickReactionId,
  RoomSnapshot,
  RoomVisibility,
  SocialInviteReceivedEvent,
  TableReaction,
  TeamId,
  TurnDeadline,
  TurnTimerSeconds,
  UserProfile,
  UserRole
} from "@talo/protocol";
import { create } from "zustand";
import {
  acceptFriendRequestApi,
  adminDeleteUserApi,
  adminListUsersApi,
  adminUpdateUserRoleApi,
  ApiClientError,
  changePasswordApi,
  createGuestSessionApi,
  createPresetApi,
  deleteMyAccountApi,
  deletePresetApi,
  fetchFriendsApi,
  fetchPlayerProfileApi,
  getPresetApi,
  getProfileMeApi,
  listLobbiesWithPulseApi,
  listMatchResultsApi,
  listPresetsApi,
  loginAccountApi,
  registerAccountApi,
  removeFriendApi,
  resetPasswordApi,
  rotateRecoveryCodeApi,
  sendFriendRequestApi,
  togglePresetLikeApi,
  updatePresetApi,
  updateProfileMeApi
} from "../lib/api.js";
import {
  cloneGameDefinition,
  createScratchGameDefinition
} from "../lib/builder-utils.js";
import { sortHand, type HandSortMode } from "../lib/hand-utils.js";
import {
  createSocketClient,
  emitLobbyAddBot,
  emitLobbyAssignTeam,
  emitLobbyAutoBalanceTeams,
  emitLobbyCancelJoinRequest,
  emitLobbyChangePreset,
  emitLobbyCreate,
  emitLobbyJoin,
  emitLobbyKick,
  emitLobbyLeave,
  emitLobbyRematch,
  emitLobbyRematchReady,
  emitLobbyRemoveBot,
  emitLobbyRespondJoinRequest,
  emitLobbySetReady,
  emitProfileUpdateAvatar,
  emitLobbySetTeamsEnabled,
  emitLobbySetTurnTimer,
  emitLobbyStartMatch,
  emitLobbyTakeSeat,
  emitLobbyUpdateHouseRules,
  emitMatchIntent,
  emitRoomChatSend,
  emitRoomPeekSend,
  emitRoomReactionSend,
  emitSocialInviteFriend,
  extractErrorMessage,
  type TaloClientSocket
} from "../lib/socket.js";
import {
  clearInviteCodeFromUrl,
  clearPresetCodeFromUrl,
  clearStoredSession,
  loadRememberedDisplayName,
  loadStoredAvatarConfig,
  loadStoredFavoritePresetIds,
  loadStoredGraphicsQuality,
  loadStoredSession,
  loadStoredSoundPreferences,
  loadStoredTableViewPreference,
  loadStoredThemePreferences,
  readInviteCodeFromUrl,
  readPresetCodeFromUrl,
  saveRememberedDisplayName,
  saveStoredAvatarConfig,
  saveStoredFavoritePresetIds,
  saveStoredGraphicsQuality,
  saveStoredSession,
  saveStoredSoundPreferences,
  saveStoredTableViewPreference,
  saveStoredThemePreferences
} from "../lib/storage.js";
import type { GraphicsQualityPreference } from "../config/graphics.js";
import {
  playEventsAudio,
  playSoundEffect,
  type SoundPreferences
} from "../lib/sound.js";
import {
  applyFeltCssVariables,
  DEFAULT_THEME_PREFERENCES,
  isCardBackId,
  isCardFaceId,
  isTableFeltId,
  preloadThemeAssets,
  type CardBackId,
  type CardFaceId,
  type TableFeltId,
  type TableViewMode,
  type TableViewPreference,
  type ThemePreferences
} from "../config/themes.js";
import { normalizeAvatarConfig, type AvatarSlot } from "../config/avatars.js";

export type ConnectionStatus =
  | "disconnected"
  | "connecting"
  | "connected"
  | "reconnecting";

export type ToastTone = "info" | "success" | "warning" | "error";

export interface ToastItem {
  id: string;
  tone: ToastTone;
  title: string;
  message?: string;
  durationMs?: number;
}

export interface PostMatchState {
  matchResult: MatchResult;
  finalState: PlayerViewState;
}

export type MainView = "lobbies" | "casino" | "studio" | "history";
export type LobbyFilterTab =
  | "all"
  | "friends"
  | "builtin"
  | "custom"
  | "favorites";
export type PlaytestOrigin = "builder" | "studio" | "casino" | null;
export type AuthModalMode = "upgrade" | "login" | "register" | "reset" | null;

export interface BuilderSession {
  mode: "create" | "edit";
  initialDefinition: GameDefinition;
  shareCode: string | null;
}

interface AppState {
  session: GuestSession | null;
  rememberedDisplayName: string;
  connectionStatus: ConnectionStatus;
  isBootstrapping: boolean;
  isAuthenticating: boolean;
  pendingInviteCode: string | null;
  pendingPresetCode: string | null;
  activeMainView: MainView;
  playtestOrigin: PlaytestOrigin;

  presets: PresetSummary[];
  presetDefinitions: Record<string, GameDefinition>;
  previewPreset: PresetRecord | null;
  isLoadingPreset: boolean;
  builderSession: BuilderSession | null;
  isBuilderDirty: boolean;
  hostModalPresetId: string | null;

  lobbies: PublicLobbySummary[];
  activeHumanPlayers: number;
  isLoadingLobbies: boolean;
  lobbyFilterTab: LobbyFilterTab;
  lobbySearchQuery: string;
  favoritePresetIds: string[];

  room: RoomSnapshot | null;
  pendingJoinApproval: { roomId: string; roomName: string } | null;
  disconnectedPlayers: Record<string, string>;

  matchState: PlayerViewState | null;
  activeMatchId: string | null;
  recentEvents: EngineEvent[];
  postMatchResult: PostMatchState | null;

  selectedCardIds: string[];
  handSortMode: HandSortMode;
  customCardOrder: string[];
  isSubmittingIntent: boolean;
  toasts: ToastItem[];

  theme: ThemePreferences;
  avatar: AvatarConfig;
  tableViewPreference: TableViewPreference;
  graphicsQuality: GraphicsQualityPreference;
  isThemeDrawerOpen: boolean;
  isMatchFullscreen: boolean;

  profile: UserProfile | null;
  cosmeticCatalog: CosmeticCatalogItem[];
  isLoadingProfile: boolean;
  isProfileDrawerOpen: boolean;
  authModalMode: AuthModalMode;
  authError: string | null;
  pendingRecoveryCode: string | null;

  isAdminDrawerOpen: boolean;
  adminUsers: AdminUserSummary[];
  isLoadingAdminUsers: boolean;

  isFriendsDrawerOpen: boolean;
  friends: FriendEntry[];
  incomingFriendRequests: FriendRequestEntry[];
  outgoingFriendRequests: FriendRequestEntry[];
  isLoadingFriends: boolean;
  viewedProfileUsername: string | null;
  viewedProfile: PublicPlayerProfileResponse | null;
  isLoadingViewedProfile: boolean;

  sound: SoundPreferences;
  matchHistory: MatchResultRecord[];
  isLoadingHistory: boolean;

  chatMessages: ChatMessage[];
  unreadChatCount: number;
  isChatOpen: boolean;
  latestFloatingChat: ChatMessage | null;
  incomingRoomInvite: SocialInviteReceivedEvent | null;
  activeReactions: Record<string, TableReaction>;
  peekingPlayerIds: Record<string, boolean>;
  activeTurnDeadline: TurnDeadline | null;

  setChatOpen: (open: boolean) => void;
  dismissFloatingChat: () => void;
  dismissIncomingRoomInvite: () => void;
  acceptIncomingRoomInvite: () => Promise<boolean>;
  inviteFriendToRoom: (friendPlayerId: string) => Promise<boolean>;
  subscribeLobbyBrowser: () => void;
  unsubscribeLobbyBrowser: () => void;
  toggleRematchReady: () => Promise<void>;
  takeSeat: () => Promise<boolean>;
  setTurnTimer: (seconds: TurnTimerSeconds) => Promise<void>;
  setTeamsEnabled: (enabled: boolean) => Promise<boolean>;
  assignTeam: (targetPlayerId: string, teamId: TeamId) => Promise<boolean>;
  autoBalanceTeams: () => Promise<boolean>;
  rematch: () => Promise<boolean>;
  sendChatMessage: (text: string, channel?: ChatChannel) => Promise<boolean>;
  sendReaction: (reactionId: QuickReactionId) => Promise<boolean>;
  sendPeekState: (isPeeking: boolean, onRateLimited?: () => void) => void;

  setTableFelt: (feltId: TableFeltId) => void;
  setCardBack: (cardBackId: CardBackId) => void;
  setCardFace: (cardFaceId: CardFaceId) => void;
  setAvatarSlot: (slot: AvatarSlot, itemId: string) => void;
  resetAvatarToDefault: () => void;
  setTableViewPreference: (pref: TableViewPreference) => void;
  toggleTableView: (currentEffective: TableViewMode) => void;
  setGraphicsQuality: (pref: GraphicsQualityPreference) => void;
  resetThemeToDefault: () => void;
  openThemeDrawer: () => void;
  closeThemeDrawer: () => void;
  setMatchFullscreen: (value: boolean) => void;

  openProfileDrawer: () => void;
  closeProfileDrawer: () => void;
  openAuthModal: (mode: Exclude<AuthModalMode, null>) => void;
  closeAuthModal: () => void;
  clearAuthError: () => void;
  clearPendingRecoveryCode: () => void;
  reconnect: () => void;
  openAdminDrawer: () => void;
  closeAdminDrawer: () => void;
  refreshAdminUsers: () => Promise<void>;
  adminSetUserRole: (playerId: string, role: UserRole) => Promise<boolean>;
  adminDeleteUser: (playerId: string, deletePresets: boolean) => Promise<boolean>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  resetPassword: (input: {
    username: string;
    recoveryCode: string;
    newPassword: string;
  }) => Promise<boolean>;
  rotateRecoveryCode: () => Promise<string | null>;
  deleteMyAccount: (password?: string) => Promise<boolean>;
  refreshProfile: (options?: {
    notifyNewUnlocks?: boolean;
    syncTheme?: boolean;
  }) => Promise<void>;
  registerAccount: (input: {
    username: string;
    password: string;
    displayName: string;
    upgradeCurrentGuest?: boolean;
  }) => Promise<boolean>;
  loginAccount: (input: {
    username: string;
    password: string;
  }) => Promise<boolean>;
  updateProfileDisplayName: (displayName: string) => Promise<boolean>;
  togglePublicProfile: (enabled: boolean) => Promise<boolean>;
  openFriendsDrawer: () => void;
  closeFriendsDrawer: () => void;
  refreshFriends: () => Promise<void>;
  sendFriendRequest: (username: string) => Promise<boolean>;
  acceptFriendRequest: (requestId: string) => Promise<boolean>;
  removeFriend: (targetId: string) => Promise<boolean>;
  openPlayerProfile: (username: string) => Promise<void>;
  closePlayerProfile: () => void;
  togglePresetLike: (presetId: string) => Promise<boolean>;

  toggleSoundMuted: () => void;
  setSoundVolume: (volume: number) => void;
  refreshMatchHistory: (presetId?: string, scope?: "all" | "mine") => Promise<void>;

  initializeApp: () => Promise<void>;
  enterAsGuest: (displayName: string) => Promise<boolean>;
  signOut: () => void;

  refreshCatalog: () => Promise<void>;
  refreshLobbies: () => Promise<void>;
  ensurePresetDefinition: (presetId: string) => Promise<GameDefinition | null>;
  setLobbyFilterTab: (tab: LobbyFilterTab) => void;
  setLobbySearchQuery: (query: string) => void;
  toggleFavoritePreset: (presetId: string) => void;
  setActiveMainView: (view: MainView) => void;
  openHostModalForPreset: (presetId: string) => void;
  closeHostModal: () => void;
  openPresetPreview: (idOrCode: string) => Promise<PresetRecord | null>;
  closePresetPreview: () => void;
  openBuilderCreate: (template?: GameDefinition) => void;
  openBuilderClone: (idOrCode: string) => Promise<boolean>;
  openBuilderEdit: (id: string) => Promise<boolean>;
  closeBuilder: () => void;
  setBuilderDirty: (dirty: boolean) => void;
  saveCustomPreset: (
    mode: "create" | "edit",
    definition: GameDefinition
  ) => Promise<PresetRecord | null>;
  deleteCustomPreset: (id: string) => Promise<boolean>;

  createRoom: (input: {
    name: string;
    presetId: string;
    visibility: RoomVisibility;
    requiresApproval?: boolean;
    teamsEnabled?: boolean;
    houseRuleOverrides?: Record<string, HouseRuleValue>;
    botCount?: number;
    botDifficulty?: BotDifficulty;
    turnTimerSeconds?: TurnTimerSeconds;
  }) => Promise<boolean>;
  joinRoom: (input: {
    roomId?: string;
    inviteCode?: string;
    asSpectator?: boolean;
  }) => Promise<boolean>;
  leaveRoom: () => Promise<void>;
  leaveRoomAndReturnToBuilder: () => Promise<void>;
  setReady: (isReady: boolean) => Promise<void>;
  updateHouseRules: (overrides: Record<string, HouseRuleValue>) => Promise<void>;
  changePreset: (presetId: string) => Promise<void>;
  kickPlayer: (targetPlayerId: string) => Promise<void>;
  respondJoinRequest: (
    targetPlayerId: string,
    approve: boolean
  ) => Promise<void>;
  cancelPendingJoinRequest: () => Promise<void>;
  addBot: (difficulty?: BotDifficulty) => Promise<void>;
  removeBot: (botPlayerId: string) => Promise<void>;
  startMatch: () => Promise<boolean>;
  playtestPresetWithBots: (
    presetId: string,
    options?: {
      presetName?: string | undefined;
      botCount?: number | undefined;
      difficulty?: BotDifficulty | undefined;
      origin?: PlaytestOrigin | undefined;
    }
  ) => Promise<boolean>;
  quickSeatCasino: (
    presetId: string,
    options?: {
      presetName?: string | undefined;
      botCount?: number | undefined;
      difficulty?: BotDifficulty | undefined;
    }
  ) => Promise<boolean>;

  toggleCardSelection: (cardId: string) => void;
  setSelectedCardIds: (cardIds: string[]) => void;
  clearSelectedCards: () => void;
  setHandSortMode: (mode: HandSortMode) => void;
  setCustomCardOrder: (orderedIds: string[]) => void;
  submitIntent: (intent: ClientGameIntent) => Promise<boolean>;
  dismissPostMatch: () => void;

  pushToast: (toast: Omit<ToastItem, "id">) => void;
  dismissToast: (id: string) => void;
}

let activeSocket: TaloClientSocket | null = null;
let toastCounter = 0;
const reactionTimers = new Map<string, number>();

function clearAllReactionTimers(): void {
  for (const timer of reactionTimers.values()) {
    window.clearTimeout(timer);
  }
  reactionTimers.clear();
}

function nextToastId(): string {
  toastCounter += 1;
  return `toast-${Date.now()}-${toastCounter}`;
}

function disconnectActiveSocket(): void {
  if (activeSocket) {
    activeSocket.io.off("reconnect_attempt");
    activeSocket.removeAllListeners();
    activeSocket.disconnect();
    activeSocket = null;
  }
}

function resolveThemeFromProfile(
  eq: ProfileCosmetics,
  unlockedIds: readonly string[]
): ThemePreferences {
  const unlockedSet = new Set(unlockedIds);
  const synced: ThemePreferences = {
    feltId:
      isTableFeltId(eq.feltId) && unlockedSet.has(eq.feltId)
        ? eq.feltId
        : DEFAULT_THEME_PREFERENCES.feltId,
    cardBackId:
      isCardBackId(eq.cardBackId) && unlockedSet.has(eq.cardBackId)
        ? eq.cardBackId
        : DEFAULT_THEME_PREFERENCES.cardBackId,
    cardFaceId:
      isCardFaceId(eq.cardFaceId) && unlockedSet.has(eq.cardFaceId)
        ? eq.cardFaceId
        : DEFAULT_THEME_PREFERENCES.cardFaceId
  };
  saveStoredThemePreferences(synced);
  applyFeltCssVariables(synced.feltId);
  return synced;
}

function resolveAvatarFromProfile(
  eq: ProfileCosmetics,
  unlockedIds: readonly string[]
): AvatarConfig {
  const unlockedSet = new Set(unlockedIds);
  const raw = normalizeAvatarConfig(eq.avatar);
  const pick = (slot: AvatarSlot): string => {
    const id = raw[slot];
    return unlockedSet.has(id) ? id : DEFAULT_AVATAR_CONFIG[slot];
  };
  const synced: AvatarConfig = {
    base: pick("base"),
    outfit: pick("outfit"),
    hair: pick("hair"),
    eyewear: pick("eyewear"),
    jewelry: pick("jewelry")
  };
  saveStoredAvatarConfig(synced);
  return synced;
}

export const useAppStore = create<AppState>((set, get) => {
  const pushToast = (toast: Omit<ToastItem, "id">) => {
    const id = nextToastId();
    const entry: ToastItem = { ...toast, id };
    set((state) => ({
      toasts: [...state.toasts.slice(-4), entry]
    }));
  };

  let floatingChatTimer: number | null = null;
  const clearFloatingChatTimer = () => {
    if (floatingChatTimer !== null) {
      window.clearTimeout(floatingChatTimer);
      floatingChatTimer = null;
    }
  };

  const connectWithToken = (token: string) => {
    disconnectActiveSocket();
    set({ connectionStatus: "connecting" });

    const socket = createSocketClient(token);
    activeSocket = socket;

    socket.on("connect", () => {
      set({ connectionStatus: "connected" });
    });

    socket.on("disconnect", (reason) => {
      if (reason === "io client disconnect") {
        set({ connectionStatus: "disconnected" });
      } else {
        set({ connectionStatus: "reconnecting" });
      }
    });

    socket.io.on("reconnect_attempt", () => {
      set({ connectionStatus: "reconnecting" });
    });

    socket.on("connect_error", (error) => {
      if (error.message === "INVALID_TOKEN") {
        disconnectActiveSocket();
        clearStoredSession();
        set({
          session: null,
          room: null,
          pendingJoinApproval: null,
          matchState: null,
          activeMatchId: null,
          postMatchResult: null,
          selectedCardIds: [],
          disconnectedPlayers: {},
          peekingPlayerIds: {},
          connectionStatus: "disconnected",
          isBootstrapping: false
        });
        pushToast({
          tone: "warning",
          title: "Session expired",
          message: "Enter your display name to start a fresh table session."
        });
        return;
      }

      set({ connectionStatus: "reconnecting" });
    });

    socket.on("session:ready", (payload) => {
      saveStoredSession(payload.session);
      const nextDisconnected: Record<string, string> = {};
      if (payload.room) {
        for (const p of payload.room.players) {
          if (!p.isConnected && p.disconnectedAt) {
            nextDisconnected[p.playerId] = p.disconnectedAt;
          }
        }
      }

      set({
        session: payload.session,
        room: payload.room,
        matchState: payload.matchState,
        activeMatchId: payload.room?.activeMatchId ?? null,
        activeTurnDeadline: payload.room?.activeTurnDeadline ?? null,
        chatMessages: payload.chatMessages ?? [],
        unreadChatCount: 0,
        disconnectedPlayers: nextDisconnected,
        peekingPlayerIds: {},
        connectionStatus: "connected",
        isBootstrapping: false
      });

      if (payload.room) {
        void get().ensurePresetDefinition(payload.room.presetId);
      }
      void get().refreshProfile({ syncTheme: true });
      if (payload.session.accountKind === "guest" && activeSocket) {
        const localAvatar = get().avatar;
        const isDefaultAvatar =
          localAvatar.base === DEFAULT_AVATAR_CONFIG.base &&
          localAvatar.outfit === DEFAULT_AVATAR_CONFIG.outfit &&
          localAvatar.hair === DEFAULT_AVATAR_CONFIG.hair &&
          localAvatar.eyewear === DEFAULT_AVATAR_CONFIG.eyewear &&
          localAvatar.jewelry === DEFAULT_AVATAR_CONFIG.jewelry;
        if (!isDefaultAvatar) {
          void emitProfileUpdateAvatar(activeSocket, { avatar: localAvatar }).catch(
            () => {}
          );
        }
      }
      if (payload.session.accountKind === "registered") {
        void get().refreshFriends();
      }

      const pendingInvite = get().pendingInviteCode;
      const pendingPreset = get().pendingPresetCode;
      if (pendingInvite && !payload.room) {
        set({ pendingInviteCode: null });
        clearInviteCodeFromUrl();
        void get().joinRoom({ inviteCode: pendingInvite });
      } else if (pendingInvite && payload.room) {
        set({ pendingInviteCode: null });
        clearInviteCodeFromUrl();
      }

      if (pendingPreset && !payload.room && !pendingInvite) {
        set({ pendingPresetCode: null, activeMainView: "studio" });
        clearPresetCodeFromUrl();
        void get().openPresetPreview(pendingPreset);
      } else if (pendingPreset) {
        set({ pendingPresetCode: null });
        clearPresetCodeFromUrl();
      }
    });

    socket.on("lobbies:changed", () => {
      void get().refreshLobbies();
    });

    socket.on("lobby:state", ({ room }) => {
      set((state) => {
        const nextDisconnected = { ...state.disconnectedPlayers };
        const presentIds = new Set(room.players.map((p) => p.playerId));
        for (const player of room.players) {
          if (player.isConnected) {
            delete nextDisconnected[player.playerId];
          }
        }
        for (const existingId of Object.keys(nextDisconnected)) {
          if (!presentIds.has(existingId)) {
            delete nextDisconnected[existingId];
          }
        }
        return {
          room,
          disconnectedPlayers: nextDisconnected
        };
      });
      void get().ensurePresetDefinition(room.presetId);
    });

    socket.on("lobby:player_disconnected", ({ playerId, graceExpiresAt }) => {
      set((state) => ({
        disconnectedPlayers: {
          ...state.disconnectedPlayers,
          [playerId]: graceExpiresAt
        }
      }));
    });

    socket.on("lobby:player_reconnected", ({ playerId }) => {
      set((state) => {
        const next = { ...state.disconnectedPlayers };
        delete next[playerId];
        return { disconnectedPlayers: next };
      });
    });

    socket.on("lobby:kicked", ({ reason }) => {
      clearAllReactionTimers();
      set({
        room: null,
        pendingJoinApproval: null,
        matchState: null,
        activeMatchId: null,
        postMatchResult: null,
        selectedCardIds: [],
        disconnectedPlayers: {},
        chatMessages: [],
        unreadChatCount: 0,
        isChatOpen: false,
        activeReactions: {},
        peekingPlayerIds: {},
        activeTurnDeadline: null
      });
      pushToast({
        tone: "warning",
        title: "Removed from room",
        message: reason
      });
    });

    socket.on("lobby:join_request", ({ request }) => {
      pushToast({
        tone: "info",
        title: "Rejoin request",
        message: `${request.displayName} requested to rejoin this room.`
      });
    });

    socket.on(
      "lobby:join_approved",
      ({ room, matchState, chatMessages }) => {
        clearAllReactionTimers();
        set({
          pendingJoinApproval: null,
          room,
          matchState: matchState ?? null,
          activeMatchId: room.activeMatchId ?? null,
          activeTurnDeadline: room.activeTurnDeadline ?? null,
          chatMessages: chatMessages ?? [],
          unreadChatCount: 0,
          activeReactions: {},
          peekingPlayerIds: {},
          postMatchResult: null,
          disconnectedPlayers: {},
          hostModalPresetId: null,
          previewPreset: null
        });
        void get().ensurePresetDefinition(room.presetId);
        pushToast({
          tone: "success",
          title: "Rejoin approved",
          message: `You are back in ${room.name}.`
        });
      }
    );

    socket.on("lobby:join_denied", ({ roomName, reason }) => {
      playSoundEffect("error", get().sound);
      set({ pendingJoinApproval: null });
      pushToast({
        tone: "error",
        title: `Declined by ${roomName}`,
        message: reason
      });
    });

    socket.on("room:chat_message", ({ message }) => {
      const selfId = get().session?.playerId;
      let shouldFloat = false;
      set((state) => {
        if (state.chatMessages.some((m) => m.id === message.id)) {
          return state;
        }
        const shouldIncrement =
          !state.isChatOpen && message.senderPlayerId !== selfId;
        shouldFloat =
          !state.isChatOpen &&
          message.senderPlayerId !== selfId &&
          state.matchState !== null;
        return {
          chatMessages: [...state.chatMessages.slice(-49), message],
          unreadChatCount: shouldIncrement
            ? state.unreadChatCount + 1
            : state.unreadChatCount,
          latestFloatingChat: shouldFloat ? message : state.latestFloatingChat
        };
      });
      if (shouldFloat) {
        clearFloatingChatTimer();
        floatingChatTimer = window.setTimeout(() => {
          floatingChatTimer = null;
          set((s) =>
            s.latestFloatingChat?.id === message.id
              ? { latestFloatingChat: null }
              : s
          );
        }, 3200);
      }
    });

    socket.on("social:invite_received", (invite) => {
      set({ incomingRoomInvite: invite });
      playSoundEffect("your_turn", get().sound);
    });

    socket.on("match:seat_bot_takeover", ({ displayName }) => {
      pushToast({
        tone: "info",
        title: "Bot stepped in",
        message: `A bot is covering ${displayName}'s seat so the match continues.`
      });
    });

    socket.on("match:seat_reclaimed", ({ displayName }) => {
      pushToast({
        tone: "success",
        title: "Player reconnected",
        message: `${displayName} reclaimed their seat.`
      });
    });

    socket.on("match:seat_swapped", ({ replacedBotName, newDisplayName }) => {
      pushToast({
        tone: "success",
        title: "Player joined table",
        message: `${newDisplayName} took over ${replacedBotName}'s seat for the new hand.`
      });
    });

    socket.on("room:reaction", ({ reaction }) => {
      const senderId = reaction.senderPlayerId;
      const existingTimer = reactionTimers.get(senderId);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
      }
      set((state) => ({
        activeReactions: {
          ...state.activeReactions,
          [senderId]: reaction
        }
      }));
      const timer = window.setTimeout(() => {
        reactionTimers.delete(senderId);
        set((state) => {
          if (state.activeReactions[senderId]?.id !== reaction.id) {
            return state;
          }
          const next = { ...state.activeReactions };
          delete next[senderId];
          return { activeReactions: next };
        });
      }, 2600);
      reactionTimers.set(senderId, timer);
    });

    socket.on("room:peek_state", ({ playerId, isPeeking }) => {
      set((state) => {
        if (Boolean(state.peekingPlayerIds[playerId]) === isPeeking) {
          return state;
        }
        const next = { ...state.peekingPlayerIds };
        if (isPeeking) {
          next[playerId] = true;
        } else {
          delete next[playerId];
        }
        return { peekingPlayerIds: next };
      });
    });

    socket.on("match:turn_timer", ({ deadline }) => {
      set({ activeTurnDeadline: deadline });
    });

    socket.on("match:afk_auto_action", ({ displayName, actionSummary }) => {
      pushToast({
        tone: "warning",
        title: "Turn timer expired",
        message: `${displayName} ${actionSummary}.`
      });
    });

    socket.on("match:started", ({ matchId, state, events }) => {
      set({
        matchState: state,
        activeMatchId: matchId,
        postMatchResult: null,
        selectedCardIds: [],
        customCardOrder: [],
        peekingPlayerIds: {},
        recentEvents: events.slice(-80)
      });
      const didBecomeTurn =
        state.phase === "playing" &&
        state.currentTurnPlayerId === state.viewerPlayerId;
      playEventsAudio(events, state.viewerPlayerId, didBecomeTurn, get().sound);
      void get().ensurePresetDefinition(state.presetId);
    });

    socket.on("match:state", ({ matchId, state, events }) => {
      const prevState = get().matchState;
      const wasViewerTurn =
        prevState?.phase === "playing" &&
        prevState.currentTurnPlayerId === state.viewerPlayerId;
      const isViewerTurnNow =
        state.phase === "playing" &&
        state.currentTurnPlayerId === state.viewerPlayerId;
      const handIdSet = new Set(state.viewerHand.map((c) => c.instanceId));
      set((prev) => {
        const isNewRound =
          prev.matchState !== null &&
          prev.matchState.roundNumber !== state.roundNumber;
        let nextCustomOrder = isNewRound ? [] : prev.customCardOrder;
        if (!isNewRound && nextCustomOrder.length > 0) {
          const kept = nextCustomOrder.filter((id) => handIdSet.has(id));
          const keptSet = new Set(kept);
          const added = state.viewerHand
            .filter((c) => !keptSet.has(c.instanceId))
            .sort((a, b) => a.rankValue - b.rankValue)
            .map((c) => c.instanceId);
          nextCustomOrder = [...kept, ...added];
        }
        return {
          matchState: state,
          activeMatchId: matchId,
          selectedCardIds: prev.selectedCardIds.filter((id) => handIdSet.has(id)),
          customCardOrder: nextCustomOrder,
          peekingPlayerIds: isNewRound ? {} : prev.peekingPlayerIds,
          recentEvents: [...prev.recentEvents, ...events].slice(-80)
        };
      });
      const viewerEntry = state.casino?.settlement?.entries.find(
        (entry) => entry.playerId === state.viewerPlayerId
      );
      playEventsAudio(
        events,
        state.viewerPlayerId,
        !wasViewerTurn && isViewerTurnNow,
        get().sound,
        viewerEntry !== undefined
          ? { viewerSettlementNetDelta: viewerEntry.netDelta }
          : undefined
      );
      void get().ensurePresetDefinition(state.presetId);
    });

    socket.on("match:ended", ({ matchResult, finalState }) => {
      const viewerPlacement = matchResult.placements.find(
        (p) => p.playerId === finalState.viewerPlayerId
      );
      const viewerTeamPlacement = viewerPlacement?.teamId
        ? matchResult.teamPlacements?.find(
            (t) => t.teamId === viewerPlacement.teamId
          )
        : undefined;
      if (viewerTeamPlacement) {
        playSoundEffect(
          viewerTeamPlacement.placement === 1 ? "win" : "loss_fold",
          get().sound
        );
      } else if (viewerPlacement) {
        playSoundEffect(
          viewerPlacement.placement === 1 ? "win" : "loss_fold",
          get().sound
        );
      }
      clearAllReactionTimers();
      set({
        postMatchResult: { matchResult, finalState },
        matchState: null,
        activeMatchId: null,
        activeTurnDeadline: null,
        activeReactions: {},
        peekingPlayerIds: {},
        selectedCardIds: [],
        isSubmittingIntent: false
      });
      void get().refreshMatchHistory();
      void get().refreshProfile({ notifyNewUnlocks: true });
    });

    socket.on("match:aborted", ({ reason }) => {
      clearAllReactionTimers();
      set({
        matchState: null,
        activeMatchId: null,
        activeTurnDeadline: null,
        activeReactions: {},
        peekingPlayerIds: {},
        postMatchResult: null,
        selectedCardIds: [],
        isSubmittingIntent: false
      });
      pushToast({
        tone: "error",
        title: "Match aborted",
        message: reason
      });
    });

    socket.on("server:restarting", ({ message }) => {
      pushToast({
        tone: "warning",
        title: "Server restarting",
        message: message || "Reconnecting automatically in a moment..."
      });
    });

    socket.on("error:protocol", (error) => {
      pushToast({
        tone: "error",
        title: "Server notice",
        message: error.message
      });
    });
  };

  const equipCosmetic = (
    slot: "feltId" | "cardBackId" | "cardFaceId",
    id: string,
    label: string
  ) => {
    const catalog = get().cosmeticCatalog;
    const item = catalog.find((c) => c.id === id);
    if (catalog.length > 0 && item && item.isUnlocked === false) {
      if (item.unlockRule.type === "registered_account") {
        const isGuest = get().session?.accountKind !== "registered";
        pushToast({
          tone: "info",
          title: `${item.name} is free with an account`,
          message: "Create a free account to unlock it permanently."
        });
        set({ authModalMode: isGuest ? "upgrade" : "register" });
      } else if (item.unlockRule.type === "milestone") {
        pushToast({
          tone: "info",
          title: `${item.name} is locked`,
          message: `Unlock requirement: ${item.unlockRule.label}.`
        });
      }
      return;
    }

    const prevTheme = get().theme;
    const next: ThemePreferences = { ...prevTheme, [slot]: id };
    saveStoredThemePreferences(next);
    if (slot === "feltId") {
      applyFeltCssVariables(next.feltId);
    }
    preloadThemeAssets(next);
    set({ theme: next });

    const token = get().session?.token;
    if (token && catalog.length > 0) {
      void updateProfileMeApi({ equippedCosmetics: { [slot]: id } }, token)
        .then((res) => {
          set({
            profile: res.profile,
            cosmeticCatalog: res.catalog ?? get().cosmeticCatalog
          });
        })
        .catch((error) => {
          saveStoredThemePreferences(prevTheme);
          if (slot === "feltId") {
            applyFeltCssVariables(prevTheme.feltId);
          }
          set({ theme: prevTheme });
          pushToast({
            tone: "warning",
            title: `Could not equip ${label}`,
            message:
              error instanceof ApiClientError
                ? error.message
                : "Unable to save appearance."
          });
        });
    }
  };

  return {
    session: null,
    rememberedDisplayName: loadRememberedDisplayName(),
    connectionStatus: "disconnected",
    isBootstrapping: true,
    isAuthenticating: false,
    pendingInviteCode: readInviteCodeFromUrl(),
    pendingPresetCode: readPresetCodeFromUrl(),
    activeMainView: "lobbies",
    playtestOrigin: null,

    presets: [],
    presetDefinitions: {},
    previewPreset: null,
    isLoadingPreset: false,
    builderSession: null,
    isBuilderDirty: false,
    hostModalPresetId: null,
    lobbies: [],
    activeHumanPlayers: 0,
    isLoadingLobbies: false,
    lobbyFilterTab: "all",
    lobbySearchQuery: "",
    favoritePresetIds: loadStoredFavoritePresetIds(),

    room: null,
    pendingJoinApproval: null,
    disconnectedPlayers: {},

    matchState: null,
    activeMatchId: null,
    recentEvents: [],
    postMatchResult: null,

    selectedCardIds: [],
    handSortMode: "rank_asc",
    customCardOrder: [],
    isSubmittingIntent: false,
    toasts: [],

    theme: loadStoredThemePreferences(),
    avatar: loadStoredAvatarConfig(),
    tableViewPreference: loadStoredTableViewPreference(),
    graphicsQuality: loadStoredGraphicsQuality(),
    isThemeDrawerOpen: false,
    isMatchFullscreen: false,

    profile: null,
    cosmeticCatalog: [],
    isLoadingProfile: false,
    isProfileDrawerOpen: false,
    authModalMode: null,
    authError: null,
    pendingRecoveryCode: null,

    isAdminDrawerOpen: false,
    adminUsers: [],
    isLoadingAdminUsers: false,

    isFriendsDrawerOpen: false,
    friends: [],
    incomingFriendRequests: [],
    outgoingFriendRequests: [],
    isLoadingFriends: false,
    viewedProfileUsername: null,
    viewedProfile: null,
    isLoadingViewedProfile: false,

    sound: loadStoredSoundPreferences(),
    matchHistory: [],
    isLoadingHistory: false,

    chatMessages: [],
    unreadChatCount: 0,
    isChatOpen: false,
    latestFloatingChat: null,
    incomingRoomInvite: null,
    activeReactions: {},
    peekingPlayerIds: {},
    activeTurnDeadline: null,

    setChatOpen(open) {
      if (open) {
        clearFloatingChatTimer();
      }
      set((state) => ({
        isChatOpen: open,
        unreadChatCount: open ? 0 : state.unreadChatCount,
        latestFloatingChat: open ? null : state.latestFloatingChat
      }));
    },

    dismissFloatingChat() {
      clearFloatingChatTimer();
      set({ latestFloatingChat: null });
    },

    dismissIncomingRoomInvite() {
      set({ incomingRoomInvite: null });
    },

    async acceptIncomingRoomInvite() {
      const invite = get().incomingRoomInvite;
      if (!invite) return false;
      set({ incomingRoomInvite: null });
      return get().joinRoom(
        invite.inviteCode
          ? { inviteCode: invite.inviteCode }
          : { roomId: invite.roomId }
      );
    },

    async inviteFriendToRoom(friendPlayerId) {
      if (!activeSocket) return false;
      const res = await emitSocialInviteFriend(activeSocket, {
        friendPlayerId
      });
      if (!res.ok) {
        pushToast({
          tone: "warning",
          title: "Could not send invite",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      pushToast({
        tone: "success",
        title: "Invite sent!",
        message: "Your friend received a live invite banner."
      });
      return true;
    },

    subscribeLobbyBrowser() {
      activeSocket?.emit("lobby:subscribe_browser");
    },

    unsubscribeLobbyBrowser() {
      activeSocket?.emit("lobby:unsubscribe_browser");
    },

    async toggleRematchReady() {
      if (!activeSocket) return;
      const res = await emitLobbyRematchReady(activeSocket);
      if (!res.ok) {
        pushToast({
          tone: "error",
          title: "Could not update rematch ready",
          message: extractErrorMessage(res.error)
        });
        return;
      }
      set({ room: res.room });
    },

    async takeSeat() {
      if (!activeSocket) return false;
      const res = await emitLobbyTakeSeat(activeSocket);
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not take seat",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      set({ room: res.room });
      return true;
    },

    async setTurnTimer(seconds) {
      if (!activeSocket) return;
      const res = await emitLobbySetTurnTimer(activeSocket, {
        turnTimerSeconds: seconds
      });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Timer update failed",
          message: extractErrorMessage(res.error)
        });
      }
    },

    async sendChatMessage(text, channel = "all") {
      if (!activeSocket) return false;
      const trimmed = text.trim();
      if (!trimmed) return false;
      const res = await emitRoomChatSend(
        activeSocket,
        channel === "team" ? { text: trimmed, channel: "team" } : { text: trimmed }
      );
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "warning",
          title: "Message not sent",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      return true;
    },

    async setTeamsEnabled(enabled) {
      if (!activeSocket) return false;
      const res = await emitLobbySetTeamsEnabled(activeSocket, { enabled });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not change team mode",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      set({ room: res.room });
      return true;
    },

    async assignTeam(targetPlayerId, teamId) {
      if (!activeSocket) return false;
      const res = await emitLobbyAssignTeam(activeSocket, {
        targetPlayerId,
        teamId
      });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Team assignment failed",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      set({ room: res.room });
      return true;
    },

    async autoBalanceTeams() {
      if (!activeSocket) return false;
      const res = await emitLobbyAutoBalanceTeams(activeSocket);
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not balance teams",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      set({ room: res.room });
      return true;
    },

    async rematch() {
      if (!activeSocket) return false;
      const res = await emitLobbyRematch(activeSocket);
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not start rematch",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      return true;
    },

    sendPeekState(isPeeking, onRateLimited) {
      if (!activeSocket) return;
      emitRoomPeekSend(activeSocket, { isPeeking }, (res) => {
        if (!res.ok && res.error.code === "RATE_LIMITED") {
          onRateLimited?.();
        }
      });
    },

    async sendReaction(reactionId) {
      if (!activeSocket) return false;
      const res = await emitRoomReactionSend(activeSocket, { reactionId });
      if (!res.ok) {
        if (res.error.code !== "RATE_LIMITED") {
          playSoundEffect("error", get().sound);
        }
        pushToast({
          tone: "warning",
          title: "Reaction cooldown",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      return true;
    },

    toggleSoundMuted() {
      const current = get().sound;
      const next: SoundPreferences = { ...current, muted: !current.muted };
      saveStoredSoundPreferences(next);
      set({ sound: next });
      if (!next.muted && next.volume > 0) {
        playSoundEffect("card_select", next);
      }
    },

    setSoundVolume(volume) {
      const clamped = Number.isFinite(volume)
        ? Math.max(0, Math.min(1, volume))
        : 0.7;
      const next: SoundPreferences = {
        muted: clamped <= 0 ? true : false,
        volume: clamped
      };
      saveStoredSoundPreferences(next);
      set({ sound: next });
    },

    async refreshMatchHistory(presetId, scope) {
      set({ isLoadingHistory: true });
      try {
        const token = get().session?.token ?? null;
        const results = await listMatchResultsApi({
          presetId,
          limit: 100,
          scope,
          token
        });
        set({ matchHistory: results, isLoadingHistory: false });
      } catch {
        set({ isLoadingHistory: false });
      }
    },

    setTableFelt(feltId) {
      equipCosmetic("feltId", feltId, "felt");
    },

    setCardBack(cardBackId) {
      equipCosmetic("cardBackId", cardBackId, "card back");
    },

    setCardFace(cardFaceId) {
      equipCosmetic("cardFaceId", cardFaceId, "card face");
    },

    setAvatarSlot(slot, itemId) {
      const catalog = get().cosmeticCatalog;
      const item = catalog.find((c) => c.id === itemId);
      if (catalog.length > 0 && item && item.isUnlocked === false) {
        if (item.unlockRule.type === "registered_account") {
          const isGuest = get().session?.accountKind !== "registered";
          pushToast({
            tone: "info",
            title: `${item.name} is free with an account`,
            message: "Create a free account to unlock it permanently."
          });
          set({ authModalMode: isGuest ? "upgrade" : "register" });
        } else if (item.unlockRule.type === "milestone") {
          pushToast({
            tone: "info",
            title: `${item.name} is locked`,
            message: `Unlock requirement: ${item.unlockRule.label}.`
          });
        }
        return;
      }

      const prevAvatar = get().avatar;
      const next: AvatarConfig = { ...prevAvatar, [slot]: itemId };
      saveStoredAvatarConfig(next);
      set({ avatar: next });

      // Prefer live socket event when connected so tablemates update immediately
      if (activeSocket?.connected) {
        void emitProfileUpdateAvatar(activeSocket, {
          avatar: { [slot]: itemId }
        }).then((ack) => {
          if (!ack.ok) {
            saveStoredAvatarConfig(prevAvatar);
            set({ avatar: prevAvatar });
            pushToast({
              tone: "warning",
              title: "Could not equip avatar item",
              message: extractErrorMessage(ack.error, "Unable to save avatar.")
            });
          } else {
            saveStoredAvatarConfig(ack.avatar);
            set({ avatar: ack.avatar });
          }
        });
        return;
      }

      const token = get().session?.token;
      if (token && catalog.length > 0) {
        void updateProfileMeApi(
          { equippedCosmetics: { avatar: { [slot]: itemId } } },
          token
        )
          .then((res) => {
            set({
              profile: res.profile,
              cosmeticCatalog: res.catalog ?? get().cosmeticCatalog
            });
          })
          .catch((error) => {
            saveStoredAvatarConfig(prevAvatar);
            set({ avatar: prevAvatar });
            pushToast({
              tone: "warning",
              title: "Could not equip avatar item",
              message:
                error instanceof ApiClientError
                  ? error.message
                  : "Unable to save avatar."
            });
          });
      }
    },

    resetAvatarToDefault() {
      const next: AvatarConfig = { ...DEFAULT_AVATAR_CONFIG };
      saveStoredAvatarConfig(next);
      set({ avatar: next });

      if (activeSocket?.connected) {
        void emitProfileUpdateAvatar(activeSocket, { avatar: next }).catch(
          () => {}
        );
        return;
      }

      const token = get().session?.token;
      if (token && get().cosmeticCatalog.length > 0) {
        void updateProfileMeApi(
          { equippedCosmetics: { avatar: next } },
          token
        )
          .then((res) => {
            set({
              profile: res.profile,
              cosmeticCatalog: res.catalog ?? get().cosmeticCatalog
            });
          })
          .catch(() => {});
      }
    },

    setTableViewPreference(pref) {
      saveStoredTableViewPreference(pref);
      set({ tableViewPreference: pref });
    },

    toggleTableView(currentEffective) {
      const next: TableViewMode =
        currentEffective === "lounge-3d" ? "classic" : "lounge-3d";
      saveStoredTableViewPreference(next);
      set({ tableViewPreference: next });
    },

    setGraphicsQuality(pref) {
      saveStoredGraphicsQuality(pref);
      set({ graphicsQuality: pref });
    },

    resetThemeToDefault() {
      const next: ThemePreferences = { ...DEFAULT_THEME_PREFERENCES };
      saveStoredThemePreferences(next);
      applyFeltCssVariables(next.feltId);
      preloadThemeAssets(next);
      set({ theme: next });

      const token = get().session?.token;
      if (token && get().cosmeticCatalog.length > 0) {
        void updateProfileMeApi(
          {
            equippedCosmetics: {
              feltId: next.feltId,
              cardBackId: next.cardBackId,
              cardFaceId: next.cardFaceId
            }
          },
          token
        )
          .then((res) => {
            set({
              profile: res.profile,
              cosmeticCatalog: res.catalog ?? get().cosmeticCatalog
            });
          })
          .catch(() => {
            // Non-fatal fallback to local defaults.
          });
      }
    },

    openThemeDrawer() {
      set({ isThemeDrawerOpen: true });
    },

    closeThemeDrawer() {
      set({ isThemeDrawerOpen: false });
    },

    setMatchFullscreen(value) {
      set({ isMatchFullscreen: value });
    },

    openProfileDrawer() {
      set({ isProfileDrawerOpen: true });
      void get().refreshProfile();
    },

    closeProfileDrawer() {
      set({ isProfileDrawerOpen: false });
    },

    openAuthModal(mode) {
      set({ authModalMode: mode, authError: null });
    },

    closeAuthModal() {
      set({ authModalMode: null, authError: null });
    },

    clearAuthError() {
      set({ authError: null });
    },

    clearPendingRecoveryCode() {
      set({ pendingRecoveryCode: null });
    },

    reconnect() {
      const token = get().session?.token;
      if (!token) return;
      connectWithToken(token);
    },

    openAdminDrawer() {
      set({ isAdminDrawerOpen: true });
      void get().refreshAdminUsers();
      void get().refreshCatalog();
    },

    closeAdminDrawer() {
      set({ isAdminDrawerOpen: false });
    },

    async refreshAdminUsers() {
      const token = get().session?.token;
      if (!token) return;
      set({ isLoadingAdminUsers: true });
      try {
        const users = await adminListUsersApi(token);
        set({ adminUsers: users, isLoadingAdminUsers: false });
      } catch (error) {
        set({ isLoadingAdminUsers: false });
        pushToast({
          tone: "error",
          title: "Could not load users",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Admin access is required."
        });
      }
    },

    async adminSetUserRole(playerId, role) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        const updated = await adminUpdateUserRoleApi(playerId, role, token);
        set((state) => ({
          adminUsers: state.adminUsers.map((u) =>
            u.playerId === playerId ? updated : u
          )
        }));
        pushToast({
          tone: "success",
          title: "Role updated",
          message: `${updated.username ? `@${updated.username}` : updated.displayName} is now ${role}.`
        });
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Role update failed",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Could not update user role."
        });
        return false;
      }
    },

    async adminDeleteUser(playerId, deletePresets) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        await adminDeleteUserApi(playerId, deletePresets, token);
        set((state) => ({
          adminUsers: state.adminUsers.filter((u) => u.playerId !== playerId)
        }));
        if (deletePresets) {
          await get().refreshCatalog();
        }
        pushToast({
          tone: "success",
          title: "Account deleted",
          message: deletePresets
            ? "User and their custom presets were removed."
            : "User removed (custom presets kept)."
        });
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Delete failed",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Could not delete user."
        });
        return false;
      }
    },

    async changePassword(currentPassword, newPassword) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        const res = await changePasswordApi({ currentPassword, newPassword }, token);
        if (res.session) {
          saveStoredSession(res.session);
          set({ session: res.session });
          connectWithToken(res.session.token);
        }
        pushToast({
          tone: "success",
          title: "Password updated",
          message: "Use your new password next time you sign in."
        });
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Password change failed",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Could not change password."
        });
        return false;
      }
    },

    async resetPassword(input) {
      set({ isAuthenticating: true, authError: null });
      try {
        const res = await resetPasswordApi({
          username: input.username.trim(),
          recoveryCode: input.recoveryCode.trim(),
          newPassword: input.newPassword
        });
        saveStoredSession(res.session);
        saveRememberedDisplayName(res.session.displayName);

        const syncedTheme = resolveThemeFromProfile(
          res.profile.equippedCosmetics,
          res.profile.unlockedCosmeticIds
        );
        const syncedAvatar = resolveAvatarFromProfile(
          res.profile.equippedCosmetics,
          res.profile.unlockedCosmeticIds
        );
        const accountFavs = res.profile.favoritePresetIds ?? [];
        saveStoredFavoritePresetIds(accountFavs);

        set({
          session: res.session,
          profile: res.profile,
          cosmeticCatalog: res.catalog ?? get().cosmeticCatalog,
          favoritePresetIds: accountFavs,
          theme: syncedTheme,
          avatar: syncedAvatar,
          rememberedDisplayName: res.session.displayName,
          isAuthenticating: false,
          authModalMode: null,
          authError: null
        });

        await get().refreshCatalog();
        void get().refreshFriends();
        connectWithToken(res.session.token);
        pushToast({
          tone: "success",
          title: "Password reset",
          message: "You are signed in with your new password."
        });
        return true;
      } catch (error) {
        const message =
          error instanceof ApiClientError
            ? error.message
            : "Invalid username or recovery code.";
        set({ isAuthenticating: false, authError: message });
        pushToast({
          tone: "error",
          title: "Password reset failed",
          message
        });
        return false;
      }
    },

    async rotateRecoveryCode() {
      const token = get().session?.token;
      if (!token) return null;
      try {
        const res = await rotateRecoveryCodeApi(token);
        set({ pendingRecoveryCode: res.recoveryCode });
        pushToast({
          tone: "success",
          title: "New recovery code generated",
          message: "Save this code somewhere safe — it will only be shown once."
        });
        return res.recoveryCode;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not rotate recovery code",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Unable to generate a new recovery code."
        });
        return null;
      }
    },

    async deleteMyAccount(password) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        await deleteMyAccountApi(password, token);
        get().signOut();
        pushToast({
          tone: "info",
          title: "Account deleted",
          message: "Your profile has been permanently removed."
        });
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Account deletion failed",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Could not delete account."
        });
        return false;
      }
    },

    async refreshProfile(options) {
      const token = get().session?.token;
      if (!token) return;
      const prevUnlocked = new Set(get().profile?.unlockedCosmeticIds ?? []);
      const hadProfile = get().profile !== null;

      set({ isLoadingProfile: true });
      try {
        const res = await getProfileMeApi(token);
        const unlockedSet = new Set(res.profile.unlockedCosmeticIds);
        const serverFavs = res.profile.favoritePresetIds ?? [];
        const localFavs = get().favoritePresetIds;
        let nextFavs = serverFavs;
        if (serverFavs.length > 0) {
          saveStoredFavoritePresetIds(serverFavs);
        } else if (localFavs.length > 0) {
          nextFavs = localFavs;
          void updateProfileMeApi({ favoritePresetIds: localFavs }, token).catch(
            () => {}
          );
        }
        set({
          profile: res.profile,
          cosmeticCatalog: res.catalog,
          favoritePresetIds: nextFavs,
          isLoadingProfile: false
        });

        if (options?.syncTheme) {
          const synced = resolveThemeFromProfile(
            res.profile.equippedCosmetics,
            res.profile.unlockedCosmeticIds
          );
          const syncedAvatar = resolveAvatarFromProfile(
            res.profile.equippedCosmetics,
            res.profile.unlockedCosmeticIds
          );
          set({ theme: synced, avatar: syncedAvatar });
        }

        if (options?.notifyNewUnlocks) {
          const newlyAdded =
            res.newlyUnlocked.length > 0
              ? res.newlyUnlocked
              : hadProfile
                ? res.catalog.filter(
                    (item) =>
                      item.isUnlocked && !prevUnlocked.has(item.id)
                  )
                : [];
          for (const item of newlyAdded) {
            pushToast({
              tone: "success",
              title: "Cosmetic Unlocked!",
              message: `${item.name} is now available in Table Appearance.`
            });
          }
        }
      } catch {
        set({ isLoadingProfile: false });
      }
    },

    async registerAccount(input) {
      const currentSession = get().session;
      const upgradeToken =
        input.upgradeCurrentGuest && currentSession?.accountKind !== "registered"
          ? currentSession?.token
          : undefined;

      set({ isAuthenticating: true, authError: null });
      try {
        const res = await registerAccountApi(
          {
            username: input.username,
            password: input.password,
            displayName: input.displayName
          },
          upgradeToken
        );
        saveStoredSession(res.session);
        saveRememberedDisplayName(res.session.displayName);

        const nextCatalog = res.catalog ?? get().cosmeticCatalog;
        const syncedTheme = resolveThemeFromProfile(
          res.profile.equippedCosmetics,
          res.profile.unlockedCosmeticIds
        );
        const syncedAvatar = resolveAvatarFromProfile(
          res.profile.equippedCosmetics,
          res.profile.unlockedCosmeticIds
        );

        const nextFavs =
          res.profile.favoritePresetIds.length > 0
            ? res.profile.favoritePresetIds
            : get().favoritePresetIds;
        saveStoredFavoritePresetIds(nextFavs);
        if (
          res.profile.favoritePresetIds.length === 0 &&
          nextFavs.length > 0
        ) {
          void updateProfileMeApi(
            { favoritePresetIds: nextFavs },
            res.session.token
          ).catch(() => {});
        }

        const recoveryCode = res.recoveryCode ?? null;
        set({
          session: res.session,
          profile: res.profile,
          cosmeticCatalog: nextCatalog,
          favoritePresetIds: nextFavs,
          theme: syncedTheme,
          avatar: syncedAvatar,
          rememberedDisplayName: res.session.displayName,
          isAuthenticating: false,
          authModalMode: recoveryCode ? "register" : null,
          authError: null,
          pendingRecoveryCode: recoveryCode
        });

        await get().refreshCatalog();
        void get().refreshFriends();
        if (!get().room) {
          connectWithToken(res.session.token);
        }

        const unlockNames = res.newlyUnlocked.map((i) => i.name).join(", ");
        pushToast({
          tone: "success",
          title: upgradeToken
            ? "Account upgraded!"
            : `Welcome, @${res.session.username ?? res.session.displayName}!`,
          message: unlockNames
            ? `Unlocked: ${unlockNames}.`
            : "Your stats, presets, and themes now persist across devices."
        });
        return true;
      } catch (error) {
        const message =
          error instanceof ApiClientError
            ? error.message
            : "Could not create account.";
        set({ isAuthenticating: false, authError: message });
        pushToast({
          tone: "error",
          title: "Registration failed",
          message
        });
        return false;
      }
    },

    async loginAccount(input) {
      set({ isAuthenticating: true, authError: null });
      try {
        const res = await loginAccountApi(input);
        saveStoredSession(res.session);
        saveRememberedDisplayName(res.session.displayName);

        const syncedTheme = resolveThemeFromProfile(
          res.profile.equippedCosmetics,
          res.profile.unlockedCosmeticIds
        );
        const syncedAvatar = resolveAvatarFromProfile(
          res.profile.equippedCosmetics,
          res.profile.unlockedCosmeticIds
        );

        const accountFavs = res.profile.favoritePresetIds ?? [];
        saveStoredFavoritePresetIds(accountFavs);

        set({
          session: res.session,
          profile: res.profile,
          cosmeticCatalog: res.catalog ?? get().cosmeticCatalog,
          favoritePresetIds: accountFavs,
          theme: syncedTheme,
          avatar: syncedAvatar,
          rememberedDisplayName: res.session.displayName,
          isAuthenticating: false,
          authModalMode: null,
          authError: null
        });

        await get().refreshCatalog();
        void get().refreshFriends();
        connectWithToken(res.session.token);

        pushToast({
          tone: "success",
          title: `Signed in as @${res.session.username ?? res.session.displayName}`,
          message: "Profile, presets, and cosmetics loaded."
        });
        return true;
      } catch (error) {
        const message =
          error instanceof ApiClientError
            ? error.message
            : "Invalid username or password.";
        set({ isAuthenticating: false, authError: message });
        pushToast({
          tone: "error",
          title: "Sign in failed",
          message
        });
        return false;
      }
    },

    async updateProfileDisplayName(displayName) {
      const token = get().session?.token;
      const trimmed = displayName.trim();
      if (!token || !trimmed) return false;

      try {
        const res = await updateProfileMeApi({ displayName: trimmed }, token);
        const nextSession = res.session ?? get().session;
        if (nextSession) {
          saveStoredSession(nextSession);
          saveRememberedDisplayName(nextSession.displayName);
        }
        set({
          profile: res.profile,
          cosmeticCatalog: res.catalog ?? get().cosmeticCatalog,
          session: nextSession,
          rememberedDisplayName: nextSession?.displayName ?? get().rememberedDisplayName
        });
        await get().refreshCatalog();
        pushToast({
          tone: "success",
          title: "Display name updated",
          message: `Now shown as ${res.profile.displayName}.`
        });
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Update failed",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Could not update display name."
        });
        return false;
      }
    },

    pushToast,

    dismissToast(id) {
      set((state) => ({
        toasts: state.toasts.filter((t) => t.id !== id)
      }));
    },

    async initializeApp() {
      const storedSession = loadStoredSession();
      void get().refreshCatalog();

      if (!storedSession) {
        set({ isBootstrapping: false, connectionStatus: "disconnected" });
        return;
      }

      set({ session: storedSession });
      connectWithToken(storedSession.token);
    },

    async enterAsGuest(displayName) {
      const trimmed = displayName.trim();
      if (!trimmed) {
        pushToast({
          tone: "warning",
          title: "Display name required",
          message: "Enter a name between 1 and 24 characters."
        });
        return false;
      }

      set({ isAuthenticating: true, authError: null });
      try {
        const session = await createGuestSessionApi(trimmed);
        saveStoredSession(session);
        saveRememberedDisplayName(session.displayName);
        set({
          session,
          rememberedDisplayName: session.displayName,
          isAuthenticating: false,
          authError: null
        });
        await get().refreshCatalog();
        await get().refreshProfile({ syncTheme: true });
        connectWithToken(session.token);
        return true;
      } catch (error) {
        const message =
          error instanceof ApiClientError
            ? error.message
            : "Could not reach the Talo server.";
        set({ isAuthenticating: false, authError: message });
        pushToast({
          tone: "error",
          title: "Unable to enter",
          message
        });
        return false;
      }
    },

    signOut() {
      disconnectActiveSocket();
      clearStoredSession();
      clearAllReactionTimers();
      set({
        session: null,
        profile: null,
        cosmeticCatalog: [],
        isProfileDrawerOpen: false,
        isAdminDrawerOpen: false,
        adminUsers: [],
        isFriendsDrawerOpen: false,
        friends: [],
        incomingFriendRequests: [],
        outgoingFriendRequests: [],
        viewedProfileUsername: null,
        viewedProfile: null,
        authModalMode: null,
        authError: null,
        pendingRecoveryCode: null,
        isBuilderDirty: false,
        connectionStatus: "disconnected",
        room: null,
        pendingJoinApproval: null,
        disconnectedPlayers: {},
        matchState: null,
        activeMatchId: null,
        recentEvents: [],
        postMatchResult: null,
        selectedCardIds: [],
        chatMessages: [],
        unreadChatCount: 0,
        isChatOpen: false,
        activeReactions: {},
        peekingPlayerIds: {},
        activeTurnDeadline: null
      });
    },

    async togglePublicProfile(enabled) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        const res = await updateProfileMeApi({ isPublicProfile: enabled }, token);
        set({ profile: res.profile });
        pushToast({
          tone: "success",
          title: enabled ? "Profile set to Public" : "Profile set to Friends Only",
          message: enabled
            ? "Anyone can now view your stats, history, and custom games."
            : "Only accepted friends can view your stats, history, and custom games."
        });
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not update privacy",
          message:
            error instanceof ApiClientError ? error.message : "Request failed"
        });
        return false;
      }
    },

    openFriendsDrawer() {
      set({ isFriendsDrawerOpen: true });
      if (get().session?.accountKind === "registered") {
        void get().refreshFriends();
      }
    },

    closeFriendsDrawer() {
      set({ isFriendsDrawerOpen: false });
    },

    async refreshFriends() {
      const session = get().session;
      if (!session || session.accountKind !== "registered") return;
      set({ isLoadingFriends: true });
      try {
        const res = await fetchFriendsApi(session.token);
        set({
          friends: res.friends,
          incomingFriendRequests: res.incomingRequests,
          outgoingFriendRequests: res.outgoingRequests,
          isLoadingFriends: false
        });
      } catch {
        set({ isLoadingFriends: false });
      }
    },

    async sendFriendRequest(username) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        const res = await sendFriendRequestApi(username, token);
        pushToast({
          tone: "success",
          title:
            res.status === "accepted"
              ? "Friend added!"
              : "Friend request sent",
          message:
            res.status === "accepted"
              ? `You and @${username.replace(/^@/, "")} are now friends.`
              : `Waiting for @${username.replace(/^@/, "")} to accept.`
        });
        await get().refreshFriends();
        const viewed = get().viewedProfileUsername;
        if (viewed && viewed.toLowerCase() === username.replace(/^@/, "").toLowerCase()) {
          await get().openPlayerProfile(viewed);
        }
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not add friend",
          message:
            error instanceof ApiClientError ? error.message : "Request failed"
        });
        return false;
      }
    },

    async acceptFriendRequest(requestId) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        await acceptFriendRequestApi(requestId, token);
        pushToast({ tone: "success", title: "Friend request accepted" });
        await get().refreshFriends();
        const viewed = get().viewedProfileUsername;
        if (viewed) {
          await get().openPlayerProfile(viewed);
        }
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not accept request",
          message:
            error instanceof ApiClientError ? error.message : "Request failed"
        });
        return false;
      }
    },

    async removeFriend(targetId) {
      const token = get().session?.token;
      if (!token) return false;
      try {
        await removeFriendApi(targetId, token);
        pushToast({ tone: "info", title: "Updated friends list" });
        await get().refreshFriends();
        const viewed = get().viewedProfileUsername;
        if (viewed) {
          await get().openPlayerProfile(viewed);
        }
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not remove friend",
          message:
            error instanceof ApiClientError ? error.message : "Request failed"
        });
        return false;
      }
    },

    async openPlayerProfile(username) {
      const clean = username.trim().replace(/^@/, "");
      if (!clean) return;
      set({
        viewedProfileUsername: clean,
        isLoadingViewedProfile: true
      });
      try {
        const res = await fetchPlayerProfileApi(
          clean,
          get().session?.token ?? null
        );
        set({ viewedProfile: res, isLoadingViewedProfile: false });
      } catch (error) {
        set({
          viewedProfile: null,
          viewedProfileUsername: null,
          isLoadingViewedProfile: false
        });
        pushToast({
          tone: "error",
          title: "Profile unavailable",
          message:
            error instanceof ApiClientError ? error.message : "Player not found"
        });
      }
    },

    closePlayerProfile() {
      set({ viewedProfileUsername: null, viewedProfile: null });
    },

    async togglePresetLike(presetId) {
      const session = get().session;
      if (!session || session.accountKind !== "registered") {
        pushToast({
          tone: "info",
          title: "Account required to upvote",
          message: "Create a free account to upvote community games."
        });
        set({ authModalMode: "upgrade", authError: null });
        return false;
      }
      try {
        const res = await togglePresetLikeApi(presetId, session.token);
        set((state) => ({
          presets: state.presets.map((p) =>
            p.id === presetId
              ? { ...p, likeCount: res.likeCount, likedByMe: res.liked }
              : p
          ),
          previewPreset:
            state.previewPreset && state.previewPreset.id === presetId
              ? {
                  ...state.previewPreset,
                  likeCount: res.likeCount,
                  likedByMe: res.liked
                }
              : state.previewPreset,
          viewedProfile: state.viewedProfile
            ? {
                ...state.viewedProfile,
                customPresets: state.viewedProfile.customPresets.map((p) =>
                  p.id === presetId
                    ? { ...p, likeCount: res.likeCount, likedByMe: res.liked }
                    : p
                )
              }
            : null
        }));
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not upvote",
          message:
            error instanceof ApiClientError ? error.message : "Request failed"
        });
        return false;
      }
    },

    async refreshCatalog() {
      try {
        const token = get().session?.token ?? null;
        const [presets, lobbiesRes] = await Promise.all([
          listPresetsApi(token),
          listLobbiesWithPulseApi()
        ]);
        set({
          presets,
          lobbies: lobbiesRes.lobbies,
          activeHumanPlayers: lobbiesRes.activeHumanPlayers
        });
      } catch {
        // Non-fatal during initial offline state; individual views handle retries.
      }
    },

    async refreshLobbies() {
      set({ isLoadingLobbies: true });
      try {
        const res = await listLobbiesWithPulseApi();
        set({
          lobbies: res.lobbies,
          activeHumanPlayers: res.activeHumanPlayers,
          isLoadingLobbies: false
        });
      } catch (error) {
        set({ isLoadingLobbies: false });
        pushToast({
          tone: "error",
          title: "Failed to refresh lobbies",
          message:
            error instanceof Error ? error.message : "Server unreachable"
        });
      }
    },

    async ensurePresetDefinition(presetId) {
      const cached = get().presetDefinitions[presetId];
      if (cached) return cached;

      try {
        const record = await getPresetApi(
          presetId,
          get().session?.token ?? null
        );
        set((state) => ({
          presetDefinitions: {
            ...state.presetDefinitions,
            [presetId]: record.definition
          }
        }));
        return record.definition;
      } catch {
        return null;
      }
    },

    setLobbyFilterTab(tab) {
      set({ lobbyFilterTab: tab });
    },

    setLobbySearchQuery(query) {
      set({ lobbySearchQuery: query });
    },

    toggleFavoritePreset(presetId) {
      const current = get().favoritePresetIds;
      const exists = current.includes(presetId);
      const next = exists
        ? current.filter((id) => id !== presetId)
        : [...current, presetId];
      saveStoredFavoritePresetIds(next);
      set({ favoritePresetIds: next });

      const token = get().session?.token;
      if (token) {
        void updateProfileMeApi({ favoritePresetIds: next }, token)
          .then((res) => {
            set({ profile: res.profile });
          })
          .catch(() => {
            // Keep optimistic localStorage favorite on transient network error.
          });
      }
    },

    setActiveMainView(view) {
      if (
        get().builderSession &&
        get().isBuilderDirty &&
        view !== "studio" &&
        typeof window !== "undefined"
      ) {
        const proceed = window.confirm(
          "You have unsaved changes in Game Builder. Discard them?"
        );
        if (!proceed) return;
        set({ isBuilderDirty: false });
      }
      set({ activeMainView: view });
      if (view === "history") {
        void get().refreshMatchHistory();
      }
    },

    openHostModalForPreset(presetId) {
      set({ hostModalPresetId: presetId, previewPreset: null });
    },

    closeHostModal() {
      set({ hostModalPresetId: null });
    },

    async openPresetPreview(idOrCode) {
      const key = idOrCode.trim();
      if (!key) return null;
      set({ isLoadingPreset: true });
      try {
        const record = await getPresetApi(key, get().session?.token ?? null);
        set((state) => ({
          previewPreset: record,
          isLoadingPreset: false,
          presetDefinitions: {
            ...state.presetDefinitions,
            [record.id]: record.definition
          }
        }));
        return record;
      } catch (error) {
        set({ isLoadingPreset: false });
        pushToast({
          tone: "error",
          title: "Preset not found",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Could not load preset by that ID or share code."
        });
        return null;
      }
    },

    closePresetPreview() {
      set({ previewPreset: null });
    },

    openBuilderCreate(template) {
      const existingIds = new Set(get().presets.map((p) => p.id));
      const initialDefinition = template
        ? structuredClone(template)
        : createScratchGameDefinition(existingIds);
      set({
        activeMainView: "studio",
        previewPreset: null,
        isBuilderDirty: false,
        builderSession: {
          mode: "create",
          initialDefinition,
          shareCode: null
        }
      });
    },

    async openBuilderClone(idOrCode) {
      set({ isLoadingPreset: true });
      try {
        const record = await getPresetApi(
          idOrCode,
          get().session?.token ?? null
        );
        const existingIds = new Set(get().presets.map((p) => p.id));
        const cloned = cloneGameDefinition(record.definition, existingIds);
        set((state) => ({
          isLoadingPreset: false,
          previewPreset: null,
          activeMainView: "studio",
          isBuilderDirty: false,
          presetDefinitions: {
            ...state.presetDefinitions,
            [record.id]: record.definition
          },
          builderSession: {
            mode: "create",
            initialDefinition: cloned,
            shareCode: null
          }
        }));
        return true;
      } catch (error) {
        set({ isLoadingPreset: false });
        pushToast({
          tone: "error",
          title: "Could not clone preset",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Failed to load preset definition."
        });
        return false;
      }
    },

    async openBuilderEdit(id) {
      set({ isLoadingPreset: true });
      try {
        const record = await getPresetApi(id, get().session?.token ?? null);
        if (record.source !== "custom") {
          set({ isLoadingPreset: false });
          pushToast({
            tone: "warning",
            title: "Built-in preset is read-only",
            message: "Clone it instead to customize your own version."
          });
          return false;
        }
        set((state) => ({
          isLoadingPreset: false,
          previewPreset: null,
          activeMainView: "studio",
          isBuilderDirty: false,
          presetDefinitions: {
            ...state.presetDefinitions,
            [record.id]: record.definition
          },
          builderSession: {
            mode: "edit",
            initialDefinition: structuredClone(record.definition),
            shareCode: record.shareCode
          }
        }));
        return true;
      } catch (error) {
        set({ isLoadingPreset: false });
        pushToast({
          tone: "error",
          title: "Could not open preset editor",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Failed to load custom preset."
        });
        return false;
      }
    },

    closeBuilder() {
      set({ builderSession: null, isBuilderDirty: false });
    },

    setBuilderDirty(dirty) {
      set({ isBuilderDirty: dirty });
    },

    async saveCustomPreset(mode, definition) {
      try {
        const token = get().session?.token ?? null;
        let saved: PresetRecord;
        let newlyUnlocked: CosmeticCatalogItem[] = [];

        if (mode === "create") {
          const created = await createPresetApi(definition, token);
          saved = created.preset;
          newlyUnlocked = created.newlyUnlocked;
        } else {
          saved = await updatePresetApi(definition.meta.id, definition, token);
        }

        const refreshedPresets = await listPresetsApi(
          get().session?.token ?? null
        ).catch(() => null);
        set((state) => {
          const nextSummary = {
            id: saved.id,
            shareCode: saved.shareCode,
            source: saved.source,
            name: saved.name,
            description: saved.description,
            version: saved.version,
            category: saved.category,
            minPlayers: saved.minPlayers,
            maxPlayers: saved.maxPlayers,
            houseRules: saved.houseRules,
            createdAt: saved.createdAt,
            updatedAt: saved.updatedAt,
            authorPlayerId: saved.authorPlayerId,
            authorDisplayName: saved.authorDisplayName,
            authorUsername: saved.authorUsername,
            likeCount: saved.likeCount ?? 0,
            likedByMe: saved.likedByMe ?? false,
            playCount: saved.playCount ?? 0
          };
          const fallbackPresets = state.presets.some((p) => p.id === saved.id)
            ? state.presets.map((p) => (p.id === saved.id ? nextSummary : p))
            : [...state.presets, nextSummary];

          return {
            presets: refreshedPresets ?? fallbackPresets,
            presetDefinitions: {
              ...state.presetDefinitions,
              [saved.id]: saved.definition
            },
            isBuilderDirty: false,
            builderSession: {
              mode: "edit",
              initialDefinition: structuredClone(saved.definition),
              shareCode: saved.shareCode
            }
          };
        });

        pushToast({
          tone: "success",
          title: mode === "create" ? "Custom game saved" : "Changes saved",
          message: saved.shareCode
            ? `Share code: ${saved.shareCode}`
            : saved.name
        });
        for (const item of newlyUnlocked) {
          pushToast({
            tone: "success",
            title: "Cosmetic Unlocked!",
            message: `${item.name} is now available in Table Appearance.`
          });
        }
        if (token) {
          void get().refreshProfile();
        }
        return saved;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not save preset",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Failed to save custom preset."
        });
        return null;
      }
    },

    async deleteCustomPreset(id) {
      try {
        await deletePresetApi(id, get().session?.token ?? null);
        set((state) => {
          const nextDefinitions = { ...state.presetDefinitions };
          delete nextDefinitions[id];
          return {
            presets: state.presets.filter((p) => p.id !== id),
            presetDefinitions: nextDefinitions,
            previewPreset:
              state.previewPreset?.id === id ? null : state.previewPreset
          };
        });
        pushToast({
          tone: "success",
          title: "Custom preset deleted",
          message: "Removed from your preset library."
        });
        return true;
      } catch (error) {
        pushToast({
          tone: "error",
          title: "Could not delete preset",
          message:
            error instanceof ApiClientError
              ? error.message
              : "Failed to delete custom preset."
        });
        return false;
      }
    },

    async createRoom(input) {
      if (!activeSocket) return false;
      const payload: {
        name: string;
        presetId: string;
        visibility: RoomVisibility;
        requiresApproval?: boolean;
        teamsEnabled?: boolean;
        houseRuleOverrides?: Record<string, HouseRuleValue>;
        botCount?: number;
        botDifficulty?: BotDifficulty;
        turnTimerSeconds?: TurnTimerSeconds;
      } = {
        name: input.name,
        presetId: input.presetId,
        visibility: input.visibility
      };
      if (input.requiresApproval !== undefined) {
        payload.requiresApproval = input.requiresApproval;
      }
      if (input.teamsEnabled !== undefined) {
        payload.teamsEnabled = input.teamsEnabled;
      }
      if (input.houseRuleOverrides !== undefined) {
        payload.houseRuleOverrides = input.houseRuleOverrides;
      }
      if (input.botCount !== undefined) {
        payload.botCount = input.botCount;
      }
      if (input.botDifficulty !== undefined) {
        payload.botDifficulty = input.botDifficulty;
      }
      if (input.turnTimerSeconds !== undefined) {
        payload.turnTimerSeconds = input.turnTimerSeconds;
      }

      const res = await emitLobbyCreate(activeSocket, payload);
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not create room",
          message: extractErrorMessage(res.error)
        });
        return false;
      }

      clearAllReactionTimers();
      set({
        room: res.room,
        pendingJoinApproval: null,
        postMatchResult: null,
        disconnectedPlayers: {},
        hostModalPresetId: null,
        previewPreset: null,
        chatMessages: [],
        unreadChatCount: 0,
        activeReactions: {},
        activeTurnDeadline: res.room.activeTurnDeadline ?? null
      });
      void get().ensurePresetDefinition(res.room.presetId);
      return true;
    },

    async joinRoom(input) {
      if (!activeSocket) return false;
      const payload: {
        roomId?: string;
        inviteCode?: string;
        asSpectator?: boolean;
      } = {};
      if (input.roomId !== undefined) payload.roomId = input.roomId;
      if (input.inviteCode !== undefined) {
        payload.inviteCode = input.inviteCode.trim().toUpperCase();
      }
      if (input.asSpectator !== undefined) {
        payload.asSpectator = input.asSpectator;
      }

      const res = await emitLobbyJoin(activeSocket, payload);
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not join room",
          message: extractErrorMessage(res.error)
        });
        return false;
      }

      if (res.pendingApproval) {
        set({
          pendingJoinApproval: {
            roomId: res.roomId,
            roomName: res.roomName
          }
        });
        pushToast({
          tone: "info",
          title: "Rejoin request sent",
          message: `Waiting for host approval to rejoin ${res.roomName}.`
        });
        return true;
      }

      clearAllReactionTimers();
      set({
        room: res.room,
        pendingJoinApproval: null,
        matchState: res.matchState ?? null,
        activeMatchId: res.room.activeMatchId ?? null,
        activeTurnDeadline: res.room.activeTurnDeadline ?? null,
        chatMessages: res.chatMessages ?? [],
        unreadChatCount: 0,
        activeReactions: {},
        postMatchResult: null,
        disconnectedPlayers: {},
        hostModalPresetId: null,
        previewPreset: null
      });
      void get().ensurePresetDefinition(res.room.presetId);
      return true;
    },

    async leaveRoom() {
      if (!activeSocket) return;
      const res = await emitLobbyLeave(activeSocket);
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not leave room",
          message: extractErrorMessage(res.error)
        });
        return;
      }

      clearAllReactionTimers();
      set({
        room: null,
        disconnectedPlayers: {},
        matchState: null,
        activeMatchId: null,
        recentEvents: [],
        postMatchResult: null,
        selectedCardIds: [],
        playtestOrigin: null,
        chatMessages: [],
        unreadChatCount: 0,
        isChatOpen: false,
        activeReactions: {},
        peekingPlayerIds: {},
        activeTurnDeadline: null
      });
      void get().refreshLobbies();
    },

    async leaveRoomAndReturnToBuilder() {
      if (!activeSocket) return;
      const res = await emitLobbyLeave(activeSocket);
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not leave room",
          message: extractErrorMessage(res.error)
        });
        return;
      }

      clearAllReactionTimers();
      set({
        room: null,
        disconnectedPlayers: {},
        matchState: null,
        activeMatchId: null,
        recentEvents: [],
        postMatchResult: null,
        selectedCardIds: [],
        playtestOrigin: null,
        activeMainView: "studio",
        chatMessages: [],
        unreadChatCount: 0,
        isChatOpen: false,
        activeReactions: {},
        peekingPlayerIds: {},
        activeTurnDeadline: null
      });
      void get().refreshLobbies();
    },

    async setReady(isReady) {
      if (!activeSocket) return;
      const res = await emitLobbySetReady(activeSocket, { isReady });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Ready update failed",
          message: extractErrorMessage(res.error)
        });
      }
    },

    async updateHouseRules(overrides) {
      if (!activeSocket) return;
      const res = await emitLobbyUpdateHouseRules(activeSocket, { overrides });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "House rule update failed",
          message: extractErrorMessage(res.error)
        });
      }
    },

    async changePreset(presetId) {
      if (!activeSocket) return;
      const res = await emitLobbyChangePreset(activeSocket, { presetId });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not switch game",
          message: extractErrorMessage(res.error)
        });
      }
    },

    async kickPlayer(targetPlayerId) {
      if (!activeSocket) return;
      const res = await emitLobbyKick(activeSocket, { targetPlayerId });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Kick failed",
          message: extractErrorMessage(res.error)
        });
      }
    },

    async respondJoinRequest(targetPlayerId, approve) {
      if (!activeSocket) return;
      const res = await emitLobbyRespondJoinRequest(activeSocket, {
        targetPlayerId,
        approve
      });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Action failed",
          message: extractErrorMessage(res.error)
        });
      } else {
        set({ room: res.room });
        pushToast({
          tone: approve ? "success" : "warning",
          title: approve ? "Player approved" : "Player blocked",
          message: approve
            ? "They have been admitted back into the room."
            : "They cannot rejoin this room again."
        });
      }
    },

    async cancelPendingJoinRequest() {
      const pending = get().pendingJoinApproval;
      set({ pendingJoinApproval: null });
      if (!activeSocket || !pending) return;
      await emitLobbyCancelJoinRequest(activeSocket, {
        roomId: pending.roomId
      });
    },

    async addBot(difficulty = "standard") {
      if (!activeSocket) return;
      const res = await emitLobbyAddBot(activeSocket, { difficulty });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not add bot",
          message: extractErrorMessage(res.error)
        });
      }
    },

    async removeBot(botPlayerId) {
      if (!activeSocket) return;
      const res = await emitLobbyRemoveBot(activeSocket, { botPlayerId });
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Could not remove bot",
          message: extractErrorMessage(res.error)
        });
      }
    },

    async startMatch() {
      if (!activeSocket) return false;
      const res = await emitLobbyStartMatch(activeSocket, {});
      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title: "Cannot start match",
          message: extractErrorMessage(res.error)
        });
        return false;
      }
      return true;
    },

    async playtestPresetWithBots(presetId, options) {
      const summary = get().presets.find((p) => p.id === presetId);
      const definition =
        get().presetDefinitions[presetId] ??
        (await get().ensurePresetDefinition(presetId));
      const minPlayers =
        definition?.meta.minPlayers ?? summary?.minPlayers ?? 2;
      const maxPlayers =
        definition?.meta.maxPlayers ?? summary?.maxPlayers ?? 4;
      const isClassicMultiplayer =
        (definition?.meta.category ?? summary?.category ?? "classic") ===
          "classic" && maxPlayers >= 4;
      const defaultBots = isClassicMultiplayer
        ? Math.min(3, maxPlayers - 1)
        : Math.max(minPlayers === 1 ? 0 : 1, minPlayers - 1);
      const botCount = options?.botCount ?? defaultBots;
      const baseName =
        options?.presetName ?? definition?.meta.name ?? summary?.name ?? "Custom";
      const roomName = `${baseName} Playtest`.slice(0, 40);

      const inferredOrigin: PlaytestOrigin =
        options?.origin ?? (get().builderSession ? "builder" : "studio");
      set({ playtestOrigin: inferredOrigin });

      const created = await get().createRoom({
        name: roomName,
        presetId,
        visibility: "private",
        botCount,
        botDifficulty: options?.difficulty ?? "standard"
      });
      if (!created) {
        set({ playtestOrigin: null });
        return false;
      }

      const started = await get().startMatch();
      if (!started) {
        set({ playtestOrigin: null });
      }
      return started;
    },

    async quickSeatCasino(presetId, options) {
      const summary = get().presets.find((p) => p.id === presetId);
      const definition =
        get().presetDefinitions[presetId] ??
        (await get().ensurePresetDefinition(presetId));
      const minPlayers =
        definition?.meta.minPlayers ?? summary?.minPlayers ?? 2;
      const defaultBots = minPlayers === 1 ? 0 : Math.max(1, minPlayers - 1);
      const botCount = options?.botCount ?? defaultBots;
      const baseName =
        options?.presetName ?? definition?.meta.name ?? summary?.name ?? "Casino";
      const roomName = `${baseName} Table`.slice(0, 40);

      set({ playtestOrigin: "casino" });

      const created = await get().createRoom({
        name: roomName,
        presetId,
        visibility: "private",
        botCount,
        botDifficulty: options?.difficulty ?? "standard"
      });
      if (!created) {
        set({ playtestOrigin: null });
        return false;
      }

      const started = await get().startMatch();
      if (!started) {
        set({ playtestOrigin: null });
      }
      return started;
    },

    toggleCardSelection(cardId) {
      set((state) => {
        const exists = state.selectedCardIds.includes(cardId);
        return {
          selectedCardIds: exists
            ? state.selectedCardIds.filter((id) => id !== cardId)
            : [...state.selectedCardIds, cardId]
        };
      });
    },

    setSelectedCardIds(cardIds) {
      set({ selectedCardIds: cardIds });
    },

    clearSelectedCards() {
      set({ selectedCardIds: [] });
    },

    setHandSortMode(mode) {
      set((state) => {
        if (mode === "custom" && state.matchState) {
          const def = state.presetDefinitions[state.matchState.presetId] ?? null;
          const colorOnly =
            def !== null &&
            !def.deck.cards.some((c) => c.suit !== null) &&
            def.deck.cards.some((c) => c.color !== null);
          const snapshot =
            state.handSortMode === "custom" && state.customCardOrder.length > 0
              ? state.customCardOrder
              : sortHand(
                  state.matchState.viewerHand,
                  state.handSortMode,
                  colorOnly,
                  state.customCardOrder
                ).map((c) => c.instanceId);
          return { handSortMode: mode, customCardOrder: snapshot };
        }
        return { handSortMode: mode };
      });
    },

    setCustomCardOrder(orderedIds) {
      set({ customCardOrder: orderedIds });
    },

    async submitIntent(intent) {
      if (!activeSocket || get().isSubmittingIntent) return false;
      set({ isSubmittingIntent: true });
      const res = await emitMatchIntent(activeSocket, { intent });
      set({ isSubmittingIntent: false });

      if (!res.ok) {
        playSoundEffect("error", get().sound);
        pushToast({
          tone: "error",
          title:
            intent.type === "place_bet" ||
            intent.type === "blackjack_action" ||
            intent.type === "poker_action"
              ? "Action rejected"
              : "Move rejected",
          message: extractErrorMessage(res.error)
        });
        return false;
      }

      if (intent.type === "play_cards" || intent.type === "exchange_cards") {
        set({ selectedCardIds: [] });
      }
      return true;
    },

    dismissPostMatch() {
      set({
        postMatchResult: null,
        selectedCardIds: [],
        recentEvents: []
      });
    }
  };
});
