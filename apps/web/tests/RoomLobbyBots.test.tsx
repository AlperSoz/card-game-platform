import { MURLAN_PRESET } from "@talo/engine";
import { DEFAULT_AVATAR_CONFIG, type GuestSession, type RoomSnapshot } from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAppStore } from "../src/store/useAppStore.js";
import { RoomLobbyView } from "../src/views/RoomLobbyView.js";

const HOST_SESSION: GuestSession = {
  playerId: "p_host",
  displayName: "Alper",
  token: "token_host",
  accountKind: "guest",
  username: null,
  role: "user"
};

const BASE_ROOM: RoomSnapshot = {
  roomId: "room_1",
  inviteCode: "BOT123",
  name: "Bot Arena",
  visibility: "private",
  requiresApproval: false,
  status: "lobby",
  hostPlayerId: "p_host",
  presetId: "murlan",
  presetName: "Murlan",
  presetVersion: "1.0.0",
  category: "classic",
  minPlayers: 2,
  maxPlayers: 4,
  houseRuleDefinitions: MURLAN_PRESET.houseRules,
  houseRuleOverrides: {},
  houseRulesApplied: { rounds: 3 },
  players: [
    {
      playerId: "p_host",
      displayName: "Alper",
      username: null,
      seatIndex: 0,
      teamId: null,
      isHost: true,
      isReady: false,
      isConnected: true,
      disconnectedAt: null,
      isBot: false,
      isBotTakeover: false,
      botDifficulty: null,
      avatar: { ...DEFAULT_AVATAR_CONFIG }
    },
    {
      playerId: "bot_1",
      displayName: "Bot Nova",
      username: null,
      seatIndex: 1,
      teamId: null,
      isHost: false,
      isReady: true,
      isConnected: true,
      disconnectedAt: null,
      isBot: true,
      isBotTakeover: false,
      botDifficulty: "standard",
      avatar: { ...DEFAULT_AVATAR_CONFIG }
    }
  ],
  activeMatchId: null,
  spectators: [],
  pendingJoinRequests: [],
  turnTimerSeconds: 0,
  activeTurnDeadline: null,
  teamsSupported: true,
  teamsEnabled: false,
  allowedTeamCounts: [2, 3],
  playersPerTeam: { min: 2, max: 3 },
  lastMatchResult: null,
  sessionWins: {},
  rematchReadyPlayerIds: [],
  createdAt: "2026-12-18T00:00:00.000Z"
};

describe("RoomLobbyView AI Bot Controls", () => {
  const originalAddBot = useAppStore.getState().addBot;
  const originalRemoveBot = useAppStore.getState().removeBot;

  afterEach(() => {
    useAppStore.setState({
      session: null,
      room: null,
      addBot: originalAddBot,
      removeBot: originalRemoveBot
    });
  });

  it("renders bot seats and allows the host to add and remove AI bots", () => {
    const addBotSpy = vi.fn(async () => {});
    const removeBotSpy = vi.fn(async () => {});

    useAppStore.setState({
      session: HOST_SESSION,
      room: BASE_ROOM,
      presets: [],
      addBot: addBotSpy,
      removeBot: removeBotSpy
    });

    render(<RoomLobbyView />);

    expect(screen.getByText("Bot Nova")).toBeInTheDocument();
    expect(screen.getByText("Bot · standard")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "casual" }));
    fireEvent.click(screen.getByRole("button", { name: "Add Bot" }));
    expect(addBotSpy).toHaveBeenCalledWith("casual");

    fireEvent.click(screen.getByRole("button", { name: "Remove Bot Nova" }));
    expect(removeBotSpy).toHaveBeenCalledWith("bot_1");
  });

  it("hides Add/Remove Bot controls when viewer is not host", () => {
    useAppStore.setState({
      session: {
        playerId: "p_guest",
        displayName: "Guest",
        token: "token_guest",
        accountKind: "guest",
        username: null,
        role: "user"
      },
      room: {
        ...BASE_ROOM,
        players: [
          ...BASE_ROOM.players,
          {
            playerId: "p_guest",
            displayName: "Guest",
            username: null,
            seatIndex: 2,
            teamId: null,
            isHost: false,
            isReady: false,
            isConnected: true,
            disconnectedAt: null,
            isBot: false,
            isBotTakeover: false,
            botDifficulty: null,
            avatar: { ...DEFAULT_AVATAR_CONFIG }
          }
        ]
      }
    });

    render(<RoomLobbyView />);
    expect(screen.queryByRole("button", { name: "Add Bot" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Remove Bot Nova" })
    ).not.toBeInTheDocument();
  });
});
