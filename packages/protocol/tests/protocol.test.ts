import { MURLAN_PRESET } from "@talo/engine";
import { describe, expect, it } from "vitest";
import {
  AccountKindSchema,
  BotDifficultySchema,
  ChatMessageSchema,
  ClientGameIntentSchema,
  CosmeticCatalogItemSchema,
  CreateGuestSessionRequestSchema,
  GuestSessionSchema,
  LobbyAddBotPayloadSchema,
  LobbyCreatePayloadSchema,
  LobbyJoinPayloadSchema,
  LobbyPlayerSchema,
  LobbyRemoveBotPayloadSchema,
  LobbySetTurnTimerPayloadSchema,
  LoginAccountRequestSchema,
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
  TURN_TIMER_OPTIONS,
  TurnDeadlineSchema,
  TurnTimerSecondsSchema,
  UpdateProfileRequestSchema,
  UserProfileSchema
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
});
