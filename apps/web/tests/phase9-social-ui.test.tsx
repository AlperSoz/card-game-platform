import {
  BLACKJACK_PRESET,
  createMatch,
  filterStateForPlayer,
  MURLAN_PRESET,
  TEXAS_HOLDEM_PRESET
} from "@talo/engine";
import {
  DEFAULT_AVATAR_CONFIG,
  type ChatMessage,
  type GuestSession,
  type PublicLobbySummary,
  type RoomSnapshot,
  type TableReaction,
  type TurnDeadline
} from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BlackjackTable } from "../src/components/casino/BlackjackTable.js";
import { PokerTable } from "../src/components/casino/PokerTable.js";
import { CreateRoomModal } from "../src/components/lobby/CreateRoomModal.js";
import { QuickReactionsBar } from "../src/components/social/QuickReactionsBar.js";
import { SeatReactionBubble } from "../src/components/social/SeatReactionBubble.js";
import {
  getTimerTone,
  TurnTimerBadge
} from "../src/components/social/TurnTimerBadge.js";
import { TableInfoDrawer } from "../src/components/table/TableInfoDrawer.js";
import { useAppStore } from "../src/store/useAppStore.js";
import { LobbyBrowserView } from "../src/views/LobbyBrowserView.js";
import { RoomLobbyView } from "../src/views/RoomLobbyView.js";

const HOST_SESSION: GuestSession = {
  playerId: "p1",
  displayName: "HostAlper",
  token: "tok-1",
  accountKind: "guest",
  username: null,
  role: "user"
};

const SPEC_SESSION: GuestSession = {
  playerId: "spec_1",
  displayName: "WatcherBesa",
  token: "tok-spec",
  accountKind: "guest",
  username: null,
  role: "user"
};

const BASE_ROOM: RoomSnapshot = {
  roomId: "room_1",
  inviteCode: "ABC123",
  name: "Social Table",
  visibility: "public",
  requiresApproval: false,
  status: "lobby",
  hostPlayerId: "p1",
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
      playerId: "p1",
      displayName: "HostAlper",
      username: null,
      seatIndex: 0,
      teamId: null,
      isHost: true,
      isReady: true,
      isConnected: true,
      disconnectedAt: null,
      isBot: false,
      isBotTakeover: false,
      botDifficulty: null,
      avatar: { ...DEFAULT_AVATAR_CONFIG }
    }
  ],
  spectators: [
    {
      playerId: "spec_1",
      displayName: "WatcherBesa",
      username: null,
      isConnected: true,
      queuedForSeat: false,
      joinedAt: "2026-12-19T12:00:00.000Z",
      avatar: { ...DEFAULT_AVATAR_CONFIG }
    }
  ],
  pendingJoinRequests: [],
  turnTimerSeconds: 30,
  activeTurnDeadline: null,
  teamsSupported: true,
  teamsEnabled: false,
  allowedTeamCounts: [2, 3],
  playersPerTeam: { min: 2, max: 3 },
  activeMatchId: null,
  lastMatchResult: null,
  sessionWins: {},
  rematchReadyPlayerIds: [],
  createdAt: "2026-12-19T12:00:00.000Z"
};

const SAMPLE_CHAT: ChatMessage[] = [
  {
    id: "m1",
    roomId: "room_1",
    senderPlayerId: "spec_1",
    senderDisplayName: "WatcherBesa",
    isSpectator: true,
    channel: "all",
    teamId: null,
    text: "Great lead!",
    createdAt: "2026-12-19T12:01:00.000Z"
  }
];

describe("Phase 9 — Social Multiplayer UI", () => {
  beforeEach(() => {
    useAppStore.setState({
      session: HOST_SESSION,
      presets: [
        {
          id: "murlan",
          shareCode: null,
          source: "builtin",
          name: "Murlan",
          description: "Classic climbing card game",
          version: "1.0.0",
          category: "classic",
          minPlayers: 2,
          maxPlayers: 6,
          houseRules: MURLAN_PRESET.houseRules,
          createdAt: null,
          updatedAt: null,
          authorPlayerId: null,
          authorDisplayName: null,
          authorUsername: null,
          likeCount: 0,
          likedByMe: false,
          playCount: 0
        }
      ],
      lobbies: [],
      room: null,
      chatMessages: [],
      unreadChatCount: 0,
      isChatOpen: false,
      activeReactions: {},
      activeTurnDeadline: null,
      refreshLobbies: vi.fn().mockResolvedValue(undefined),
      createRoom: vi.fn().mockResolvedValue(true),
      joinRoom: vi.fn().mockResolvedValue(true),
      takeSeat: vi.fn().mockResolvedValue(true),
      setTurnTimer: vi.fn().mockResolvedValue(undefined),
      sendChatMessage: vi.fn().mockResolvedValue(true),
      sendReaction: vi.fn().mockResolvedValue(true)
    });
  });

  it("CreateRoomModal auto-defaults Turn Timer (30s Public -> Off Private) and keeps manual choice", () => {
    const createRoom = vi.fn().mockResolvedValue(true);
    useAppStore.setState({ createRoom });

    render(<CreateRoomModal isOpen onClose={vi.fn()} />);

    const btnOff = screen.getByRole("button", { name: "Off" });
    const btn30 = screen.getByRole("button", { name: "30s" });
    const btn45 = screen.getByRole("button", { name: "45s" });
    expect(btn30).toHaveAttribute("aria-pressed", "true");

    // Switching to Private flips auto-default to Off
    fireEvent.click(screen.getByRole("button", { name: /Private/i }));
    expect(btnOff).toHaveAttribute("aria-pressed", "true");

    // Switching back to Public restores 30s
    fireEvent.click(screen.getByRole("button", { name: /Public/i }));
    expect(btn30).toHaveAttribute("aria-pressed", "true");

    // Manual selection sticks even when visibility changes
    fireEvent.click(btn45);
    expect(btn45).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: /Private/i }));
    expect(btn45).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(screen.getByRole("button", { name: "Create Room" }));
    expect(createRoom).toHaveBeenCalledWith(
      expect.objectContaining({
        visibility: "private",
        turnTimerSeconds: 45
      })
    );
  });

  it("LobbyBrowserView displays Live badge, spectator count, and Watch button for in-match rooms", () => {
    const joinRoom = vi.fn().mockResolvedValue(true);
    const liveLobby: PublicLobbySummary = {
      roomId: "room_live",
      name: "Friday Finals",
      presetId: "murlan",
      presetName: "Murlan",
      category: "classic",
      visibility: "public",
      status: "in_match",
      playerCount: 3,
      botCount: 0,
      spectatorCount: 2,
      turnTimerSeconds: 20,
      requiresApproval: false,
      teamsEnabled: false,
      summaryTags: [],
      minPlayers: 2,
      maxPlayers: 6,
      hostDisplayName: "Alper",
      seatedPlayerIds: [],
      createdAt: "2026-12-19T12:00:00.000Z"
    };
    useAppStore.setState({ lobbies: [liveLobby], joinRoom });

    render(<LobbyBrowserView />);

    expect(screen.getByText("Live")).toBeInTheDocument();
    expect(screen.getByText("20s")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Watch/i }));
    expect(joinRoom).toHaveBeenCalledWith({
      roomId: "room_live",
      asSpectator: true
    });
  });

  it("RoomLobbyView renders Spectators gallery, Take Seat button for spectators, host Turn Timer, and inline Room Chat", () => {
    const takeSeat = vi.fn().mockResolvedValue(true);
    const setTurnTimer = vi.fn().mockResolvedValue(undefined);
    const sendChatMessage = vi.fn().mockResolvedValue(true);

    useAppStore.setState({
      session: SPEC_SESSION,
      room: BASE_ROOM,
      chatMessages: SAMPLE_CHAT,
      takeSeat,
      setTurnTimer,
      sendChatMessage
    });

    const { rerender } = render(<RoomLobbyView />);

    expect(screen.getByText("Spectators (1)")).toBeInTheDocument();
    expect(screen.getByText("Great lead!")).toBeInTheDocument();
    expect(screen.getByText("Spectator")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Take Seat" }));
    expect(takeSeat).toHaveBeenCalledTimes(1);

    // Send chat message inline
    const chatInput = screen.getByLabelText("Chat message");
    fireEvent.change(chatInput, { target: { value: "Good luck all!" } });
    fireEvent.click(screen.getByRole("button", { name: "Send chat message" }));
    expect(sendChatMessage).toHaveBeenCalledWith("Good luck all!", "all");

    // Re-render as host to verify Turn Timer control
    useAppStore.setState({ session: HOST_SESSION });
    rerender(<RoomLobbyView />);
    fireEvent.click(screen.getByRole("button", { name: "20s" }));
    expect(setTurnTimer).toHaveBeenCalledWith(20);
  });

  it("TableInfoDrawer supports 4 tabs including Chat with unread badge and sending messages", () => {
    const match = createMatch(
      MURLAN_PRESET,
      [
        { playerId: "p1", displayName: "HostAlper" },
        { playerId: "p2", displayName: "Bot Nova" }
      ],
      { matchId: "m-chat", seed: 7 }
    );
    const view = filterStateForPlayer(match.state, "p1");
    const onSendChat = vi.fn().mockResolvedValue(true);

    const { rerender } = render(
      <TableInfoDrawer
        activeTab="log"
        onChangeTab={vi.fn()}
        onClose={vi.fn()}
        state={view}
        definition={MURLAN_PRESET}
        room={BASE_ROOM}
        recentEvents={[]}
        chatMessages={SAMPLE_CHAT}
        unreadChatCount={3}
        viewerPlayerId="p1"
        onSendChat={onSendChat}
      />
    );

    expect(screen.getByText("3")).toBeInTheDocument();

    rerender(
      <TableInfoDrawer
        activeTab="chat"
        onChangeTab={vi.fn()}
        onClose={vi.fn()}
        state={view}
        definition={MURLAN_PRESET}
        room={BASE_ROOM}
        recentEvents={[]}
        chatMessages={SAMPLE_CHAT}
        unreadChatCount={0}
        viewerPlayerId="p1"
        onSendChat={onSendChat}
      />
    );

    expect(screen.getByText("Great lead!")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Chat message"), {
      target: { value: "Nice watch!" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Send chat message" }));
    expect(onSendChat).toHaveBeenCalledWith("Nice watch!", "all");
  });

  it("QuickReactionsBar, SeatReactionBubble, and TurnTimerBadge render correctly", () => {
    const onSend = vi.fn().mockResolvedValue(true);
    render(<QuickReactionsBar onSend={onSend} compact />);
    fireEvent.click(screen.getByRole("button", { name: /Fire/i }));
    expect(onSend).toHaveBeenCalledWith("fire");

    const reaction: TableReaction = {
      id: "rx1",
      roomId: "room_1",
      senderPlayerId: "p1",
      senderDisplayName: "HostAlper",
      isSpectator: false,
      reactionId: "bomb",
      createdAt: "2026-12-19T12:00:00.000Z"
    };
    render(<SeatReactionBubble reaction={reaction} />);
    expect(screen.getAllByText("💣").length).toBeGreaterThanOrEqual(2);

    expect(getTimerTone(15)).toBe("gold");
    expect(getTimerTone(8)).toBe("amber");
    expect(getTimerTone(3)).toBe("crimson");

    const now = Date.now();
    const deadline: TurnDeadline = {
      playerId: "p1",
      startedAt: new Date(now - 1000).toISOString(),
      expiresAt: new Date(now + 4000).toISOString(),
      durationSeconds: 20
    };
    const { container } = render(
      <TurnTimerBadge deadline={deadline} variant="bar" />
    );
    expect(container.querySelector("[data-timer-tone='crimson']")).not.toBeNull();
  });

  it("renders read-only Spectator mode in PokerTable and BlackjackTable without action controls", () => {
    const pkMatch = createMatch(
      TEXAS_HOLDEM_PRESET,
      [
        { playerId: "p1", displayName: "Alice" },
        { playerId: "p2", displayName: "Bob" }
      ],
      { matchId: "pk-spec", seed: 11 }
    );
    const pkSpecView = filterStateForPlayer(pkMatch.state, "spec_1");

    render(
      <PokerTable
        state={pkSpecView}
        room={null}
        isSubmitting={false}
        isSpectator
        onSubmitIntent={vi.fn().mockResolvedValue(true)}
      />
    );
    expect(screen.getByText("Spectating Live")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Fold/i })).toBeNull();
    expect(screen.getAllByText("Alice").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("Bob").length).toBeGreaterThanOrEqual(1);

    const bjMatch = createMatch(
      BLACKJACK_PRESET,
      [{ playerId: "p1", displayName: "Alice" }],
      { matchId: "bj-spec", seed: 5 }
    );
    const bjSpecView = filterStateForPlayer(bjMatch.state, "spec_1");

    render(
      <BlackjackTable
        state={bjSpecView}
        room={null}
        definition={BLACKJACK_PRESET}
        isSubmitting={false}
        isSpectator
        onSubmitIntent={vi.fn().mockResolvedValue(true)}
      />
    );
    expect(screen.getAllByText("Spectating Live")).toHaveLength(2);
    expect(screen.queryByRole("button", { name: /Deal/i })).toBeNull();
  });
});
