import { MURLAN_PRESET } from "@talo/engine";
import { describe, expect, it } from "vitest";
import {
  ClientGameIntentSchema,
  CreateGuestSessionRequestSchema,
  LobbyCreatePayloadSchema,
  LobbyJoinPayloadSchema,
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
});
