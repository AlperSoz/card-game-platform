import type { MatchResult } from "@talo/engine";
import {
  DEFAULT_AVATAR_CONFIG,
  type AdminUserSummary,
  type MatchResultRecord,
  type PresetSummary
} from "@talo/protocol";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AccountAuthModal } from "../src/components/layout/AccountAuthModal.js";
import { AdminDrawer } from "../src/components/layout/AdminDrawer.js";
import { ToastStack } from "../src/components/layout/ToastStack.js";
import { RoomChatPanel } from "../src/components/social/RoomChatPanel.js";
import { MatchResultsOverlay } from "../src/components/table/MatchResultsOverlay.js";
import { OpponentSeat } from "../src/components/table/OpponentSeat.js";
import {
  computeCareerStats,
  findPlayerPlacement
} from "../src/lib/history-utils.js";
import { useAppStore } from "../src/store/useAppStore.js";
import { GuestEntryView } from "../src/views/GuestEntryView.js";
import { PresetLibraryView } from "../src/views/PresetLibraryView.js";
import { RoomLobbyView } from "../src/views/RoomLobbyView.js";

describe("Phase 12 — Privacy, Auth Errors, Admin Console & Team Play UI (@talo/web)", () => {
  beforeEach(() => {
    useAppStore.setState({
      session: {
        playerId: "guest_1",
        displayName: "Alper",
        token: "tok",
        accountKind: "guest",
        username: null,
        role: "user"
      },
      profile: null,
      authModalMode: null,
      authError: null,
      toasts: []
    });
  });

  it("isolates match history strictly by playerId even when displayName matches", () => {
    const record: MatchResultRecord = {
      matchId: "m-owner",
      roomId: "r-1",
      recordedAt: "2026-12-20T00:00:00.000Z",
      matchResult: {
        matchId: "m-owner",
        presetId: "murlan",
        presetName: "Murlan",
        presetVersion: "1.0.0",
        houseRulesApplied: {},
        startedAt: "2026-12-20T00:00:00.000Z",
        finishedAt: "2026-12-20T00:03:00.000Z",
        roundsPlayed: 3,
        placements: [
          {
            playerId: "real_alper_id",
            displayName: "Alper",
            placement: 1,
            score: 9,
            roundPlacements: [1, 1, 1]
          }
        ]
      }
    };

    const impersonator = { playerId: "guest_impersonator", displayName: "Alper" };
    expect(findPlayerPlacement(record, impersonator)).toBeNull();
    expect(computeCareerStats([record], impersonator)).toEqual({
      matchesPlayed: 0,
      wins: 0,
      winRatePct: 0,
      podiums: 0,
      favoritePresetName: null
    });
  });

  it("renders inline role=alert error banners in AccountAuthModal & GuestEntryView and ToastStack at z-[80]", () => {
    useAppStore.setState({
      authModalMode: "upgrade",
      authError: "Username '@Alper' is already taken"
    });
    render(
      <>
        <ToastStack />
        <AccountAuthModal />
      </>
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Username '@Alper' is already taken"
    );
    const liveContainer = document.querySelector('[aria-live="polite"]');
    expect(liveContainer?.className).toContain("z-[80]");

    // Inline error also renders in GuestEntryView
    useAppStore.setState({
      session: null,
      authModalMode: null,
      authError: "Invalid username or password"
    });
    render(<GuestEntryView />);
    expect(screen.getAllByRole("alert").some((el) => el.textContent?.includes("Invalid username or password"))).toBe(true);
  });

  it("shows AdminDrawer users/presets controls and lets admins manage non-owned custom presets", () => {
    const users: AdminUserSummary[] = [
      {
        playerId: "admin_1",
        username: "Alper",
        displayName: "Alper",
        accountKind: "registered",
        role: "admin",
        presetCount: 0,
        matchesPlayed: 4,
        virtualBankroll: 1000,
        createdAt: "2026-12-19T13:22:33.104Z",
        updatedAt: "2026-12-19T13:22:33.104Z"
      },
      {
        playerId: "user_2",
        username: "mira",
        displayName: "Mira",
        accountKind: "registered",
        role: "user",
        presetCount: 1,
        matchesPlayed: 2,
        virtualBankroll: 1000,
        createdAt: "2026-12-20T01:00:00.000Z",
        updatedAt: "2026-12-20T01:00:00.000Z"
      }
    ];
    const presets: PresetSummary[] = [
      {
        id: "mira_custom",
        shareCode: "ABCD1234",
        source: "custom",
        name: "Mira Remix",
        description: "Custom rules",
        version: "1.0.0",
        category: "classic",
        minPlayers: 2,
        maxPlayers: 6,
        houseRules: [],
        createdAt: "2026-12-20T01:00:00.000Z",
        updatedAt: "2026-12-20T01:00:00.000Z",
        authorPlayerId: "user_2",
        authorDisplayName: "Mira",
        authorUsername: "mira",
        likeCount: 0,
        likedByMe: false,
        playCount: 0
      }
    ];
    const onDeletePreset = vi.fn();

    render(
      <AdminDrawer
        isOpenOverride
        usersOverride={users}
        presetsOverride={presets}
        currentPlayerIdOverride="admin_1"
        onCloseOverride={() => {}}
        onDeletePresetOverride={onDeletePreset}
      />
    );
    expect(screen.getByText("@Alper")).toBeInTheDocument();
    expect(screen.getByText("Make Admin")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Custom Presets/i }));
    fireEvent.click(screen.getByRole("button", { name: /Delete preset Mira Remix/i }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(onDeletePreset).toHaveBeenCalledWith("mira_custom");

    render(
      <PresetLibraryView
        presetsOverride={presets}
        currentPlayerIdOverride="admin_1"
        isAdminOverride
      />
    );
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Delete Mira Remix/i })).toBeInTheDocument();
  });

  it("renders team seat badge, Team Only chat channel toggle, and team MatchResultsOverlay with Play Again", () => {
    const onSend = vi.fn(() => true);
    render(
      <OpponentSeat
        player={{
          playerId: "p2",
          displayName: "Partner Bot",
          seatIndex: 2,
          teamId: "team_a",
          handCount: 5,
          hasPassed: true,
          finishedPlacement: null,
          score: 3,
          roundPlacements: []
        }}
        isCurrentTurn={false}
        isConnected
        isBot
        isPartner
      />
    );
    expect(screen.getByText("Partner")).toBeInTheDocument();
    expect(screen.getByText("Partner passed")).toBeInTheDocument();

    render(
      <RoomChatPanel
        messages={[
          {
            id: "c1",
            roomId: "r1",
            senderPlayerId: "p2",
            senderDisplayName: "Partner Bot",
            isSpectator: false,
            channel: "team",
            teamId: "team_a",
            text: "Play low",
            createdAt: "2026-12-20T00:00:00.000Z"
          }
        ]}
        viewerPlayerId="p1"
        teamsEnabled
        viewerTeamId="team_a"
        onSend={onSend}
      />
    );
    expect(screen.getByText("Team Only")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Team" }));
    fireEvent.change(screen.getByLabelText("Chat message"), {
      target: { value: "Saving my bomb" }
    });
    fireEvent.click(screen.getByLabelText("Send chat message"));
    expect(onSend).toHaveBeenCalledWith("Saving my bomb", "team");

    const onPlayAgain = vi.fn();
    const result: MatchResult = {
      matchId: "m-team",
      presetId: "murlan",
      presetName: "Murlan",
      presetVersion: "1.0.0",
      houseRulesApplied: {},
      startedAt: "2026-12-20T00:00:00.000Z",
      finishedAt: "2026-12-20T00:04:00.000Z",
      roundsPlayed: 3,
      placements: [
        { playerId: "p1", displayName: "Alper", teamId: "team_a", placement: 1, score: 6, roundPlacements: [1, 1, 2] },
        { playerId: "p2", displayName: "Partner", teamId: "team_a", placement: 2, score: 5, roundPlacements: [2, 2, 1] }
      ],
      teamPlacements: [
        { teamId: "team_a", name: "Team Gold", placement: 1, score: 15, playerIds: ["p1", "p2"], roundPlacements: [1, 1, 1] },
        { teamId: "team_b", name: "Team Sapphire", placement: 2, score: 3, playerIds: ["p3", "p4"], roundPlacements: [2, 2, 2] }
      ]
    };
    render(
      <MatchResultsOverlay
        matchResult={result}
        viewerPlayerId="p1"
        onPlayAgain={onPlayAgain}
        onReturnToLobby={() => {}}
      />
    );
    expect(screen.getByText("Team Gold Wins!")).toBeInTheDocument();
    expect(screen.getByText("Team Standings")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Play Again" }));
    expect(onPlayAgain).toHaveBeenCalledTimes(1);
  });

  it("renders RoomLobbyView team mode toggle, Auto-Balance, quick team pills, and uneven-team validation", () => {
    useAppStore.setState({
      session: {
        playerId: "p1",
        displayName: "Host",
        token: "tok",
        accountKind: "guest",
        username: null,
        role: "user"
      },
      presets: [
        {
          id: "murlan",
          shareCode: null,
          source: "builtin",
          name: "Murlan",
          description: "Climbing card game",
          version: "1.0.0",
          category: "classic",
          minPlayers: 2,
          maxPlayers: 6,
          houseRules: [],
          createdAt: "2026-12-20T00:00:00.000Z",
          updatedAt: "2026-12-20T00:00:00.000Z",
          authorPlayerId: null,
          authorDisplayName: null,
          authorUsername: null,
          likeCount: 0,
          likedByMe: false,
          playCount: 0
        }
      ],
      room: {
        roomId: "r-team",
        inviteCode: "TEAM22",
        name: "Team Lobby",
        presetId: "murlan",
        presetName: "Murlan",
        presetVersion: "1.0.0",
        category: "classic",
        visibility: "private",
        requiresApproval: false,
        hostPlayerId: "p1",
        status: "lobby",
        minPlayers: 2,
        maxPlayers: 6,
        houseRuleDefinitions: [],
        houseRuleOverrides: {},
        houseRulesApplied: {},
        turnTimerSeconds: 0,
        activeTurnDeadline: null,
        teamsSupported: true,
        teamsEnabled: true,
        allowedTeamCounts: [2, 3],
        playersPerTeam: { min: 2, max: 3 },
        activeMatchId: null,
        spectators: [],
        pendingJoinRequests: [],
        lastMatchResult: null,
        sessionWins: {},
        rematchReadyPlayerIds: [],
        createdAt: "2026-12-20T00:00:00.000Z",
        players: [
          {
            playerId: "p1",
            displayName: "Host",
            username: null,
            seatIndex: 0,
            teamId: "team_a",
            isHost: true,
            isReady: true,
            isConnected: true,
            disconnectedAt: null,
            isBot: false,
            isBotTakeover: false,
            botDifficulty: null,
            avatar: { ...DEFAULT_AVATAR_CONFIG }
          },
          {
            playerId: "p2",
            displayName: "Bot 1",
            username: null,
            seatIndex: 1,
            teamId: "team_a",
            isHost: false,
            isReady: true,
            isConnected: true,
            disconnectedAt: null,
            isBot: true,
            isBotTakeover: false,
            botDifficulty: "standard",
            avatar: { ...DEFAULT_AVATAR_CONFIG }
          },
          {
            playerId: "p3",
            displayName: "Bot 2",
            username: null,
            seatIndex: 2,
            teamId: "team_a",
            isHost: false,
            isReady: true,
            isConnected: true,
            disconnectedAt: null,
            isBot: true,
            isBotTakeover: false,
            botDifficulty: "standard",
            avatar: { ...DEFAULT_AVATAR_CONFIG }
          },
          {
            playerId: "p4",
            displayName: "Bot 3",
            username: null,
            seatIndex: 3,
            teamId: "team_b",
            isHost: false,
            isReady: true,
            isConnected: true,
            disconnectedAt: null,
            isBot: true,
            isBotTakeover: false,
            botDifficulty: "standard",
            avatar: { ...DEFAULT_AVATAR_CONFIG }
          }
        ]
      }
    });

    render(<RoomLobbyView />);
    expect(screen.getByRole("button", { name: "Free-for-All" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Teams" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Auto-Balance/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Sapphire" }).length).toBeGreaterThanOrEqual(4);
    expect(
      screen.getByText(/Each team must have 2–3 players/i)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Start Match/i })).toBeDisabled();
  });
});
