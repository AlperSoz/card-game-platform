import { MURLAN_PRESET } from "@talo/engine";
import { describe, expect, it } from "vitest";
import {
  BotDifficultySchema,
  ClientGameIntentSchema,
  CreateGuestSessionRequestSchema,
  LobbyAddBotPayloadSchema,
  LobbyCreatePayloadSchema,
  LobbyJoinPayloadSchema,
  LobbyPlayerSchema,
  LobbyRemoveBotPayloadSchema,
  PresetRecordSchema,
  SessionIdentifyPayloadSchema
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
});
