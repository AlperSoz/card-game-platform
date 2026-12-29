import { MURLAN_PRESET } from "@talo/engine";
import { describe, expect, it } from "vitest";
import {
  AccountKindSchema,
  AdminListUsersResponseSchema,
  AdminUpdateUserRoleRequestSchema,
  AvatarConfigSchema,
  BotDifficultySchema,
  ChangePasswordRequestSchema,
  DEFAULT_AVATAR_CONFIG,
  ProfileCosmeticsPatchSchema,
  ProfileUpdateAvatarPayloadSchema,
  ResetPasswordRequestSchema,
  RotateRecoveryCodeResponseSchema,
  ChatChannelSchema,
  ChatMessageSchema,
  ClientGameIntentSchema,
  CosmeticCatalogItemSchema,
  CreateGuestSessionRequestSchema,
  GuestSessionSchema,
  LobbyAddBotPayloadSchema,
  LobbyAssignTeamPayloadSchema,
  LobbyCancelJoinRequestPayloadSchema,
  LobbyCreatePayloadSchema,
  LobbyJoinPayloadSchema,
  LobbyPlayerSchema,
  LobbyRemoveBotPayloadSchema,
  LobbyRespondJoinRequestPayloadSchema,
  LobbySetTeamsEnabledPayloadSchema,
  LobbySetTurnTimerPayloadSchema,
  LoginAccountRequestSchema,
  PendingJoinRequestSchema,
  PresetRecordSchema,
  PresetSummarySchema,
  ProfileCosmeticsSchema,
  PublicLobbySummarySchema,
  QuickReactionIdSchema,
  RegisterAccountRequestSchema,
  RoomChatSendPayloadSchema,
  RoomReactionSendPayloadSchema,
  RoomSnapshotSchema,
  SessionIdentifyPayloadSchema,
  SpectatorSchema,
  TableReactionSchema,
  TeamIdSchema,
  TURN_TIMER_OPTIONS,
  TurnDeadlineSchema,
  TurnTimerSecondsSchema,
  UpdateProfileRequestSchema,
  UserProfileSchema,
  UserRoleSchema
} from "../src/index.js";

describe("@talo/protocol schemas", () => {
  it("trims and validates guest display names", () => {
    const parsed = CreateGuestSessionRequestSchema.parse({
      displayName: "  Alper  "
    });
    expect(parsed.displayName).toBe("Alper");

    expect(
      CreateGuestSessionRequestSchema.safeParse({ displayName: "   " }).success
    ).toBe(false);
    expect(
      CreateGuestSessionRequestSchema.safeParse({
        displayName: "A".repeat(25)
      }).success
    ).toBe(false);
  });

  it("validates ClientGameIntent variants without playerId", () => {
    const play = ClientGameIntentSchema.parse({
      type: "play_cards",
      cardIds: ["3_spades#1-1"],
      declaredColor: "red"
    });
    expect(play.type).toBe("play_cards");
    expect("playerId" in play).toBe(false);

    expect(ClientGameIntentSchema.safeParse({ type: "pass" }).success).toBe(
      true
    );
    expect(
      ClientGameIntentSchema.safeParse({ type: "draw_card" }).success
    ).toBe(true);
    expect(
      ClientGameIntentSchema.safeParse({
        type: "exchange_cards",
        cardIds: ["2_spades#1-1"]
      }).success
    ).toBe(true);
    expect(
      ClientGameIntentSchema.safeParse({
        type: "play_cards",
        cardIds: []
      }).success
    ).toBe(false);
  });

  it("requires either roomId or inviteCode when joining a lobby", () => {
    expect(LobbyJoinPayloadSchema.safeParse({}).success).toBe(false);
    expect(
      LobbyJoinPayloadSchema.safeParse({ roomId: "room_123" }).success
    ).toBe(true);
    expect(
      LobbyJoinPayloadSchema.safeParse({ inviteCode: "ABC234" }).success
    ).toBe(true);
  });

  it("requires either token or displayName on session:identify", () => {
    expect(SessionIdentifyPayloadSchema.safeParse({}).success).toBe(false);
    expect(
      SessionIdentifyPayloadSchema.safeParse({ displayName: "Player1" }).success
    ).toBe(true);
    expect(
      SessionIdentifyPayloadSchema.safeParse({ token: "signed.token" }).success
    ).toBe(true);
  });

  it("validates LobbyCreatePayload defaults and PresetRecordSchema", () => {
    const lobbyCreate = LobbyCreatePayloadSchema.parse({
      name: "Friday Murlan",
      presetId: "murlan"
    });
    expect(lobbyCreate.visibility).toBe("public");

    const record = PresetRecordSchema.parse({
      id: MURLAN_PRESET.meta.id,
      shareCode: null,
      source: "builtin",
      name: MURLAN_PRESET.meta.name,
      description: MURLAN_PRESET.meta.description,
      version: MURLAN_PRESET.meta.version,
      minPlayers: MURLAN_PRESET.meta.minPlayers,
      maxPlayers: MURLAN_PRESET.meta.maxPlayers,
      houseRules: MURLAN_PRESET.houseRules,
      createdAt: null,
      updatedAt: null,
      definition: MURLAN_PRESET
    });
    expect(record.id).toBe("murlan");
  });

  it("validates bot seat fields and lobby:add_bot / lobby:remove_bot payloads", () => {
    expect(BotDifficultySchema.parse("casual")).toBe("casual");
    expect(BotDifficultySchema.parse("standard")).toBe("standard");

    const human = LobbyPlayerSchema.parse({
      playerId: "p1",
      displayName: "Alper",
      seatIndex: 0,
      isHost: true,
      isReady: false,
      isConnected: true,
      disconnectedAt: null
    });
    expect(human.isBot).toBe(false);
    expect(human.botDifficulty).toBeNull();

    const bot = LobbyPlayerSchema.parse({
      playerId: "bot_1",
      displayName: "Bot Nova",
      seatIndex: 1,
      isHost: false,
      isReady: true,
      isConnected: true,
      disconnectedAt: null,
      isBot: true,
      botDifficulty: "standard"
    });
    expect(bot.isBot).toBe(true);
    expect(bot.botDifficulty).toBe("standard");

    const createWithBots = LobbyCreatePayloadSchema.parse({
      name: "Solo Playtest",
      presetId: "murlan",
      visibility: "private",
      botCount: 2,
      botDifficulty: "casual"
    });
    expect(createWithBots.botCount).toBe(2);
    expect(createWithBots.botDifficulty).toBe("casual");

    expect(LobbyAddBotPayloadSchema.safeParse({ difficulty: "casual" }).success).toBe(
      true
    );
    expect(LobbyRemoveBotPayloadSchema.safeParse({ botPlayerId: "bot_1" }).success).toBe(
      true
    );
    expect(LobbyRemoveBotPayloadSchema.safeParse({ botPlayerId: "" }).success).toBe(
      false
    );
  });

  it("validates Phase 9 turn timers, spectators, chat, reactions, and backwards-compatible defaults", () => {
    expect(TURN_TIMER_OPTIONS).toEqual([0, 20, 30, 45]);
    expect(TurnTimerSecondsSchema.parse(0)).toBe(0);
    expect(TurnTimerSecondsSchema.parse(20)).toBe(20);
    expect(TurnTimerSecondsSchema.parse(30)).toBe(30);
    expect(TurnTimerSecondsSchema.parse(45)).toBe(45);
    expect(TurnTimerSecondsSchema.safeParse(15).success).toBe(false);

    const spectator = SpectatorSchema.parse({
      playerId: "spec_1",
      displayName: "  Watcher  ",
      isConnected: true,
      joinedAt: "2026-12-19T12:00:00.000Z"
    });
    expect(spectator.displayName).toBe("Watcher");

    const deadline = TurnDeadlineSchema.parse({
      playerId: "p1",
      startedAt: "2026-12-19T12:00:00.000Z",
      expiresAt: "2026-12-19T12:00:30.000Z",
      durationSeconds: 30
    });
    expect(deadline.durationSeconds).toBe(30);

    expect(QuickReactionIdSchema.parse("bomb")).toBe("bomb");
    expect(QuickReactionIdSchema.safeParse("angry").success).toBe(false);

    const chatMsg = ChatMessageSchema.parse({
      id: "msg_1",
      roomId: "room_1",
      senderPlayerId: "p1",
      senderDisplayName: "Alper",
      isSpectator: false,
      text: "  Good game!  ",
      createdAt: "2026-12-19T12:00:00.000Z"
    });
    expect(chatMsg.text).toBe("Good game!");
    expect(
      ChatMessageSchema.safeParse({
        ...chatMsg,
        text: "   "
      }).success
    ).toBe(false);
    expect(
      ChatMessageSchema.safeParse({
        ...chatMsg,
        text: "x".repeat(241)
      }).success
    ).toBe(false);

    const reaction = TableReactionSchema.parse({
      id: "rx_1",
      roomId: "room_1",
      senderPlayerId: "spec_1",
      senderDisplayName: "Watcher",
      isSpectator: true,
      reactionId: "fire",
      createdAt: "2026-12-19T12:00:00.000Z"
    });
    expect(reaction.isSpectator).toBe(true);

    expect(
      LobbySetTurnTimerPayloadSchema.safeParse({ turnTimerSeconds: 20 }).success
    ).toBe(true);
    expect(
      LobbySetTurnTimerPayloadSchema.safeParse({ turnTimerSeconds: 99 }).success
    ).toBe(false);
    expect(
      RoomChatSendPayloadSchema.parse({ text: "  Nice bomb! " }).text
    ).toBe("Nice bomb!");
    expect(
      RoomReactionSendPayloadSchema.safeParse({ reactionId: "gg" }).success
    ).toBe(true);
    expect(
      RoomReactionSendPayloadSchema.safeParse({ reactionId: "nope" }).success
    ).toBe(false);

    const legacySummary = PublicLobbySummarySchema.parse({
      roomId: "room_1",
      name: "Classic Table",
      presetId: "murlan",
      presetName: "Murlan",
      visibility: "public",
      status: "in_match",
      playerCount: 2,
      minPlayers: 2,
      maxPlayers: 6,
      hostDisplayName: "Alper",
      createdAt: "2026-12-19T12:00:00.000Z"
    });
    expect(legacySummary.spectatorCount).toBe(0);
    expect(legacySummary.turnTimerSeconds).toBe(0);

    const legacySnapshot = RoomSnapshotSchema.parse({
      roomId: "room_1",
      inviteCode: "ABC234",
      name: "Classic Table",
      visibility: "public",
      status: "lobby",
      hostPlayerId: "p1",
      presetId: "murlan",
      presetName: "Murlan",
      presetVersion: "1.0.0",
      minPlayers: 2,
      maxPlayers: 6,
      houseRuleDefinitions: MURLAN_PRESET.houseRules,
      houseRuleOverrides: {},
      houseRulesApplied: {},
      players: [],
      activeMatchId: null,
      lastMatchResult: null,
      createdAt: "2026-12-19T12:00:00.000Z"
    });
    expect(legacySnapshot.spectators).toEqual([]);
    expect(legacySnapshot.turnTimerSeconds).toBe(0);
    expect(legacySnapshot.activeTurnDeadline).toBeNull();
  });

  it("validates Phase 10 account, profile, cosmetic catalog, and preset ownership schemas with defaults", () => {
    expect(AccountKindSchema.parse("guest")).toBe("guest");
    expect(AccountKindSchema.parse("registered")).toBe("registered");

    // Legacy GuestSession without accountKind/username still parses cleanly
    const legacySession = GuestSessionSchema.parse({
      playerId: "usr_1",
      displayName: "Alper",
      token: "signed.tok"
    });
    expect(legacySession.accountKind).toBe("guest");
    expect(legacySession.username).toBeNull();

    // Register & login validation
    const reg = RegisterAccountRequestSchema.parse({
      username: "  alper_p10  ",
      password: "securePassword123",
      displayName: "Alper"
    });
    expect(reg.username).toBe("alper_p10");
    expect(
      RegisterAccountRequestSchema.safeParse({
        username: "a",
        password: "securePassword123",
        displayName: "Alper"
      }).success
    ).toBe(false);
    expect(
      RegisterAccountRequestSchema.safeParse({
        username: "bad user!",
        password: "securePassword123",
        displayName: "Alper"
      }).success
    ).toBe(false);
    expect(
      RegisterAccountRequestSchema.safeParse({
        username: "valid_user",
        password: "short",
        displayName: "Alper"
      }).success
    ).toBe(false);

    expect(
      LoginAccountRequestSchema.safeParse({
        username: "alper_p10",
        password: "pw"
      }).success
    ).toBe(true);

    const cosmetics = ProfileCosmeticsSchema.parse({
      feltId: "midnight-sapphire",
      cardBackId: "talo-gold-filigree",
      cardFaceId: "noir-slate"
    });
    expect(cosmetics.feltId).toBe("midnight-sapphire");

    expect(
      UpdateProfileRequestSchema.safeParse({
        equippedCosmetics: { feltId: "obsidian-gold" }
      }).success
    ).toBe(true);

    const profile = UserProfileSchema.parse({
      playerId: "usr_1",
      displayName: "Alper",
      username: "alper_p10",
      accountKind: "registered",
      createdAt: "2026-12-19T12:00:00.000Z",
      updatedAt: "2026-12-19T12:00:00.000Z",
      equippedCosmetics: cosmetics,
      unlockedCosmeticIds: ["obsidian-gold", "midnight-sapphire"],
      virtualBankroll: 1000,
      stats: {
        matchesPlayed: 3,
        wins: 2,
        winRate: 67,
        favoritePresetName: "Murlan"
      }
    });
    expect(profile.stats.winRate).toBe(67);

    const item = CosmeticCatalogItemSchema.parse({
      id: "royal-gilded",
      category: "card_face",
      name: "Royal Gilded",
      subtitle: "Illustrated Courts",
      unlockRule: {
        type: "milestone",
        metric: "wins",
        threshold: 3,
        label: "Win 3 matches"
      },
      isUnlocked: false,
      progress: { current: 2, target: 3 }
    });
    expect(item.unlockRule.type).toBe("milestone");

    const legacyPreset = PresetSummarySchema.parse({
      id: "legacy_custom",
      shareCode: "ZZZZ1111",
      source: "custom",
      name: "Legacy",
      description: "Old preset",
      version: "1.0.0",
      minPlayers: 2,
      maxPlayers: 4,
      houseRules: [],
      createdAt: "2026-12-18T00:00:00.000Z",
      updatedAt: "2026-12-18T00:00:00.000Z"
    });
    expect(legacyPreset.authorPlayerId).toBeNull();
    expect(legacyPreset.authorDisplayName).toBeNull();
  });

  it("validates Phase 11 join request moderation schemas and favoritePresetIds defaults", () => {
    const req = PendingJoinRequestSchema.parse({
      playerId: "usr_kicked",
      displayName: "  RetryGuest  ",
      requestedAt: "2026-12-19T14:00:00.000Z"
    });
    expect(req.displayName).toBe("RetryGuest");
    expect(req.asSpectator).toBe(false);

    expect(
      LobbyRespondJoinRequestPayloadSchema.safeParse({
        targetPlayerId: "usr_kicked",
        approve: true
      }).success
    ).toBe(true);
    expect(
      LobbyRespondJoinRequestPayloadSchema.safeParse({
        targetPlayerId: "",
        approve: false
      }).success
    ).toBe(false);
    expect(
      LobbyCancelJoinRequestPayloadSchema.safeParse({ roomId: "room_1" }).success
    ).toBe(true);
    expect(
      LobbyCancelJoinRequestPayloadSchema.safeParse({ roomId: "" }).success
    ).toBe(false);

    const legacySnapshot = RoomSnapshotSchema.parse({
      roomId: "room_p11",
      inviteCode: "XYZ789",
      name: "Moderation Table",
      visibility: "private",
      status: "lobby",
      hostPlayerId: "p1",
      presetId: "murlan",
      presetName: "Murlan",
      presetVersion: "1.0.0",
      minPlayers: 2,
      maxPlayers: 6,
      houseRuleDefinitions: MURLAN_PRESET.houseRules,
      houseRuleOverrides: {},
      houseRulesApplied: {},
      players: [],
      activeMatchId: null,
      lastMatchResult: null,
      createdAt: "2026-12-19T14:00:00.000Z"
    });
    expect(legacySnapshot.pendingJoinRequests).toEqual([]);

    const profileWithoutFavorites = UserProfileSchema.parse({
      playerId: "usr_1",
      displayName: "Alper",
      username: "alper_p11",
      accountKind: "registered",
      createdAt: "2026-12-19T14:00:00.000Z",
      updatedAt: "2026-12-19T14:00:00.000Z",
      equippedCosmetics: {
        feltId: "obsidian-gold",
        cardBackId: "talo-gold-filigree",
        cardFaceId: "classic-ivory"
      },
      unlockedCosmeticIds: ["obsidian-gold"],
      virtualBankroll: 1000,
      stats: {
        matchesPlayed: 0,
        wins: 0,
        winRate: 0,
        favoritePresetName: null
      }
    });
    expect(profileWithoutFavorites.favoritePresetIds).toEqual([]);

    const patchFavs = UpdateProfileRequestSchema.parse({
      favoritePresetIds: ["murlan", "texas_holdem"]
    });
    expect(patchFavs.favoritePresetIds).toEqual(["murlan", "texas_holdem"]);
  });

  it("validates Phase 12 admin role, password change, team, and team chat schemas with defaults", () => {
    expect(UserRoleSchema.parse("admin")).toBe("admin");
    expect(UserRoleSchema.safeParse("superadmin").success).toBe(false);

    // Backwards-compatible role default
    const legacyGuest = GuestSessionSchema.parse({
      playerId: "u1",
      displayName: "Guest",
      token: "tok"
    });
    expect(legacyGuest.role).toBe("user");

    expect(
      AdminUpdateUserRoleRequestSchema.parse({ role: "admin" }).role
    ).toBe("admin");
    expect(
      AdminListUsersResponseSchema.parse({ users: [] }).users
    ).toEqual([]);
    expect(
      ChangePasswordRequestSchema.safeParse({
        currentPassword: "old",
        newPassword: "short"
      }).success
    ).toBe(false);
    expect(
      ChangePasswordRequestSchema.safeParse({
        currentPassword: "oldpassword",
        newPassword: "newpassword123"
      }).success
    ).toBe(true);

    expect(TeamIdSchema.parse("team_a")).toBe("team_a");
    expect(TeamIdSchema.safeParse("team_z").success).toBe(false);
    expect(ChatChannelSchema.parse("team")).toBe("team");
    expect(
      LobbySetTeamsEnabledPayloadSchema.parse({ enabled: true }).enabled
    ).toBe(true);
    expect(
      LobbyAssignTeamPayloadSchema.parse({
        targetPlayerId: "p1",
        teamId: "team_b"
      }).teamId
    ).toBe("team_b");

    const chat = ChatMessageSchema.parse({
      id: "m1",
      roomId: "r1",
      senderPlayerId: "p1",
      senderDisplayName: "Alper",
      isSpectator: false,
      text: "Hold the 2s",
      createdAt: "2026-12-20T00:00:00.000Z"
    });
    expect(chat.channel).toBe("all");
    expect(chat.teamId).toBeNull();

    const lobbyPlayer = LobbyPlayerSchema.parse({
      playerId: "p1",
      displayName: "Alper",
      seatIndex: 0,
      isHost: true,
      isReady: true,
      isConnected: true,
      disconnectedAt: null
    });
    expect(lobbyPlayer.teamId).toBeNull();
  });

  it("validates Phase 13 recovery code schemas and input upper bounds", () => {
    expect(
      ResetPasswordRequestSchema.safeParse({
        username: "alper",
        recoveryCode: "TALO-ABCD-EFGH-2345",
        newPassword: "newstrongpassword"
      }).success
    ).toBe(true);
    expect(
      ResetPasswordRequestSchema.safeParse({
        username: "alper",
        recoveryCode: "short",
        newPassword: "newstrongpassword"
      }).success
    ).toBe(false);
    expect(
      RotateRecoveryCodeResponseSchema.parse({
        recoveryCode: "TALO-ABCD-EFGH-2345"
      }).recoveryCode
    ).toBe("TALO-ABCD-EFGH-2345");
    expect(
      ClientGameIntentSchema.safeParse({
        type: "play_cards",
        cardIds: Array.from({ length: 31 }, (_, i) => `c${i}`)
      }).success
    ).toBe(false);
    expect(
      ProfileCosmeticsSchema.safeParse({
        feltId: "obsidian-gold",
        cardBackId: "talo-gold-filigree",
        cardFaceId: "classic-ivory",
        avatarBadge: "x".repeat(40)
      }).success
    ).toBe(false);
  });

  it("validates avatar cosmetics defaults and backwards-compatible legacy payloads", () => {
    const defaultAvatar = AvatarConfigSchema.parse({});
    expect(defaultAvatar).toEqual(DEFAULT_AVATAR_CONFIG);

    const legacyCosmetics = ProfileCosmeticsSchema.parse({
      feltId: "obsidian-gold",
      cardBackId: "talo-gold-filigree",
      cardFaceId: "classic-ivory"
    });
    expect(legacyCosmetics.avatar).toEqual(DEFAULT_AVATAR_CONFIG);

    const legacyPlayer = LobbyPlayerSchema.parse({
      playerId: "p_legacy",
      displayName: "Legacy",
      seatIndex: 0,
      isHost: true,
      isReady: true,
      isConnected: true,
      disconnectedAt: null
    });
    expect(legacyPlayer.avatar).toEqual(DEFAULT_AVATAR_CONFIG);

    const legacySpectator = SpectatorSchema.parse({
      playerId: "s_legacy",
      displayName: "Watcher",
      isConnected: true,
      joinedAt: "2026-12-27T00:00:00.000Z"
    });
    expect(legacySpectator.avatar).toEqual(DEFAULT_AVATAR_CONFIG);

    const patch = ProfileCosmeticsPatchSchema.parse({
      avatar: { outfit: "outfit-ivory-vest", eyewear: "eyewear-gold-rounds" }
    });
    expect(patch.avatar?.outfit).toBe("outfit-ivory-vest");

    expect(
      ProfileUpdateAvatarPayloadSchema.safeParse({
        avatar: { hair: "hair-wavy-bob" }
      }).success
    ).toBe(true);

    expect(
      SessionIdentifyPayloadSchema.safeParse({
        displayName: "Guest",
        avatar: { ...DEFAULT_AVATAR_CONFIG, outfit: "outfit-noir-turtleneck" }
      }).success
    ).toBe(true);
  });

  it("validates Murlan deck_cut, ready_hand, continue_round, and slamIntensity intents", () => {
    const slamPlay = ClientGameIntentSchema.parse({
      type: "play_cards",
      cardIds: ["3_spades#1-1"],
      slamIntensity: 0.85
    });
    expect(slamPlay.type).toBe("play_cards");
    if (slamPlay.type === "play_cards") {
      expect(slamPlay.slamIntensity).toBe(0.85);
    }
    expect(
      ClientGameIntentSchema.safeParse({
        type: "play_cards",
        cardIds: ["3_spades#1-1"],
        slamIntensity: 1.5
      }).success
    ).toBe(false);
    expect(
      ClientGameIntentSchema.safeParse({
        type: "cut_deck",
        cutIndex: 24
      }).success
    ).toBe(true);
    expect(
      ClientGameIntentSchema.safeParse({
        type: "cut_deck",
        cutIndex: 0
      }).success
    ).toBe(false);
    expect(
      ClientGameIntentSchema.safeParse({ type: "ready_hand" }).success
    ).toBe(true);
    expect(
      ClientGameIntentSchema.safeParse({ type: "continue_round" }).success
    ).toBe(true);
  });
});
