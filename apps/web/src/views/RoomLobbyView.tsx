import {
  Bot,
  Check,
  Clock,
  Copy,
  Crown,
  DoorOpen,
  Eye,
  Globe,
  Link2,
  Lock,
  MessageSquare,
  Play,
  Plus,
  Trash2,
  Trophy,
  UserPlus,
  UserX,
  WifiOff
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { HouseRuleValue } from "@talo/engine";
import { TURN_TIMER_OPTIONS, type BotDifficulty } from "@talo/protocol";
import { AvatarPortrait } from "../components/avatar/AvatarPortrait.js";
import { preloadLoungeGlbAssets } from "../components/lounge3d/glb-assets.js";
import { HouseRulesPanel } from "../components/lobby/HouseRulesPanel.js";
import { PendingJoinRequestsBanner } from "../components/lobby/PendingJoinRequestsBanner.js";
import { RoomChatPanel } from "../components/social/RoomChatPanel.js";
import { buildInviteShareUrl, shareUrlOrCopy } from "../lib/storage.js";
import { getAllowedTeamIds, getTeamMeta } from "../lib/team-utils.js";
import { useAppStore } from "../store/useAppStore.js";

export function RoomLobbyView() {
  const session = useAppStore((s) => s.session);
  const room = useAppStore((s) => s.room);
  const presets = useAppStore((s) => s.presets);
  const friends = useAppStore((s) => s.friends);
  const chatMessages = useAppStore((s) => s.chatMessages);
  const openPlayerProfile = useAppStore((s) => s.openPlayerProfile);
  const inviteFriendToRoom = useAppStore((s) => s.inviteFriendToRoom);
  const leaveRoom = useAppStore((s) => s.leaveRoom);
  const setReady = useAppStore((s) => s.setReady);
  const takeSeat = useAppStore((s) => s.takeSeat);
  const setTurnTimer = useAppStore((s) => s.setTurnTimer);
  const setTeamsEnabled = useAppStore((s) => s.setTeamsEnabled);
  const assignTeam = useAppStore((s) => s.assignTeam);
  const autoBalanceTeams = useAppStore((s) => s.autoBalanceTeams);
  const sendChatMessage = useAppStore((s) => s.sendChatMessage);
  const setChatOpen = useAppStore((s) => s.setChatOpen);
  const updateHouseRules = useAppStore((s) => s.updateHouseRules);
  const changePreset = useAppStore((s) => s.changePreset);
  const kickPlayer = useAppStore((s) => s.kickPlayer);
  const respondJoinRequest = useAppStore((s) => s.respondJoinRequest);
  const addBot = useAppStore((s) => s.addBot);
  const removeBot = useAppStore((s) => s.removeBot);
  const startMatch = useAppStore((s) => s.startMatch);
  const pushToast = useAppStore((s) => s.pushToast);

  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>("standard");
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setChatOpen(true);
    preloadLoungeGlbAssets();
    return () => setChatOpen(false);
  }, [setChatOpen]);

  useEffect(() => {
    if (room?.roomId) {
      window.scrollTo({ top: 0 });
    }
  }, [room?.roomId]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!room || !session) return null;

  const isHost = room.hostPlayerId === session.playerId;
  const selfPlayer = room.players.find((p) => p.playerId === session.playerId);
  const isSpectator = !selfPlayer;

  const disconnected = room.players.find((p) => !p.isConnected);
  const unready = room.players.find((p) => !p.isHost && !p.isReady);
  const enoughPlayers =
    room.players.length >= room.minPlayers &&
    room.players.length <= room.maxPlayers;

  const allowedTeamIds = getAllowedTeamIds(room.allowedTeamCounts ?? [2]);
  let teamValidationError: string | null = null;
  if (room.teamsEnabled) {
    const teamCounts = new Map<string, number>();
    let missingTeam = false;
    for (const p of room.players) {
      if (!p.teamId) {
        missingTeam = true;
      } else {
        teamCounts.set(p.teamId, (teamCounts.get(p.teamId) ?? 0) + 1);
      }
    }
    const activeCounts = Array.from(teamCounts.values());
    const minPerTeam = room.playersPerTeam?.min ?? 2;
    const maxPerTeam = room.playersPerTeam?.max ?? 3;
    if (missingTeam) {
      teamValidationError = "Assign every player to a team before starting";
    } else if (
      activeCounts.length < 2 ||
      !(room.allowedTeamCounts ?? [2]).includes(activeCounts.length)
    ) {
      teamValidationError = `Need ${(room.allowedTeamCounts ?? [2]).join(" or ")} balanced teams to start`;
    } else if (
      activeCounts.some((c) => c < minPerTeam || c > maxPerTeam)
    ) {
      teamValidationError = `Each team must have ${minPerTeam}–${maxPerTeam} players`;
    } else if (new Set(activeCounts).size > 1) {
      teamValidationError = "Teams must be even before starting — click Auto-Balance";
    }
  }

  const canStartMatch =
    isHost && enoughPlayers && !disconnected && !unready && !teamValidationError;

  let startDisabledReason: string | null = null;
  if (!enoughPlayers) {
    startDisabledReason = `Need ${room.minPlayers}–${room.maxPlayers} players to start (${room.players.length} seated)`;
  } else if (teamValidationError) {
    startDisabledReason = teamValidationError;
  } else if (disconnected) {
    startDisabledReason = `Waiting for ${disconnected.displayName} to reconnect`;
  } else if (unready) {
    startDisabledReason = `Waiting for ${unready.displayName} to ready up`;
  }

  const copyText = async (value: string, type: "code" | "link") => {
    const outcome =
      type === "link"
        ? await shareUrlOrCopy(
            value,
            `Join ${room.name} on Talo`,
            `Come play ${room.presetName} at my table!`
          )
        : await navigator.clipboard
            .writeText(value)
            .then(() => "copied" as const)
            .catch(() => "failed" as const);
    if (outcome !== "failed") {
      setCopiedType(type);
      pushToast({
        tone: "success",
        title:
          outcome === "shared"
            ? "Invite shared"
            : type === "code"
              ? "Invite code copied"
              : "Invite link copied",
        message:
          outcome === "shared"
            ? "Sent via your device share sheet."
            : type === "code"
              ? `Code ${room.inviteCode} copied to clipboard.`
              : "Shareable room link copied to clipboard."
      });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedType(null);
      }, 2000);
    } else {
      pushToast({
        tone: "info",
        title: "Copy manually",
        message: value
      });
    }
  };

  const handleUpdateRule = (ruleId: string, nextValue: HouseRuleValue) => {
    const nextOverrides: Record<string, HouseRuleValue> = {
      ...room.houseRuleOverrides,
      [ruleId]: nextValue
    };
    void updateHouseRules(nextOverrides);
  };

  const emptySeatCount = Math.max(0, room.maxPlayers - room.players.length);
  const roomMemberIds = new Set([
    ...room.players.map((p) => p.playerId),
    ...room.spectators.map((s) => s.playerId)
  ]);
  const invitableFriends =
    session.accountKind === "registered"
      ? friends.filter((f) => f.isOnline && !roomMemberIds.has(f.playerId))
      : [];
  const sessionWinEntries = Object.entries(room.sessionWins ?? {})
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([playerId, count]) => ({
      playerId,
      count,
      name:
        room.players.find((p) => p.playerId === playerId)?.displayName ??
        room.spectators.find((s) => s.playerId === playerId)?.displayName ??
        "Player"
    }));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Room Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
              {room.visibility === "public" ? (
                <>
                  <Globe className="h-3 w-3 text-[var(--accent-primary)]" />
                  Public Room
                </>
              ) : (
                <>
                  <Lock className="h-3 w-3 text-[var(--accent-primary)]" />
                  Private Room
                </>
              )}
            </span>
            <span className="rounded-full border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
              {room.presetName} v{room.presetVersion}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-muted)]">
              <Clock className="h-3 w-3 text-[var(--accent-primary)]" />
              {room.turnTimerSeconds === 0
                ? "Timer Off"
                : `${room.turnTimerSeconds}s Shot-Clock`}
            </span>
          </div>

          <h1 className="mt-2 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            {room.name}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void copyText(room.inviteCode, "code")}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-elevated)] px-3.5 py-2 font-mono text-sm font-bold tracking-widest text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)]"
            title="Copy invite code"
          >
            <span>{room.inviteCode}</span>
            {copiedType === "code" ? (
              <Check className="h-4 w-4 text-[var(--status-success)]" />
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              void copyText(buildInviteShareUrl(room.inviteCode), "link")
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
          >
            {copiedType === "link" ? (
              <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
            ) : (
              <Link2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            )}
            <span>Copy Link</span>
          </button>

          <button
            type="button"
            onClick={() => void leaveRoom()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)]"
          >
            <DoorOpen className="h-3.5 w-3.5" />
            <span>Leave</span>
          </button>
        </div>
      </div>

      {isHost && room.pendingJoinRequests.length > 0 && (
        <div className="mt-4">
          <PendingJoinRequestsBanner
            requests={room.pendingJoinRequests}
            onRespond={(targetId, approve) =>
              void respondJoinRequest(targetId, approve)
            }
          />
        </div>
      )}

      {room.lastMatchResult && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-4 py-2.5 text-xs text-[var(--text-primary)]">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[var(--accent-primary)]" />
            <span>
              Last Match Winner:{" "}
              <strong className="text-[var(--accent-primary)]">
                {room.lastMatchResult.placements[0]?.displayName ?? "Winner"}
              </strong>{" "}
              ({room.lastMatchResult.roundsPlayed} round
              {room.lastMatchResult.roundsPlayed === 1 ? "" : "s"})
            </span>
          </div>
          <span className="text-[var(--text-muted)]">
            Toggle ready for a rematch
          </span>
        </div>
      )}

      {sessionWinEntries.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-primary)]">
            <Trophy className="h-3.5 w-3.5" />
            <span>Tonight's Wins</span>
          </span>
          {sessionWinEntries.map((entry) => (
            <span
              key={entry.playerId}
              className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-medium text-[var(--text-primary)]"
            >
              {entry.name}{" "}
              <span className="font-mono font-bold text-[var(--accent-primary)]">
                ×{entry.count}
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Two-Column Lobby Grid */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        {/* Left: Players & Readiness */}
        <div className="space-y-5 lg:col-span-5">
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3.5">
              <h2 className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
                Seated Players ({room.players.length}/{room.maxPlayers})
              </h2>
              <span className="text-xs text-[var(--text-muted)]">
                Min {room.minPlayers}
              </span>
            </div>

            {room.teamsSupported && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3 py-2">
                <div
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
                  role="group"
                  aria-label="Room team mode"
                >
                  <button
                    type="button"
                    disabled={!isHost}
                    aria-pressed={!room.teamsEnabled}
                    onClick={() => void setTeamsEnabled(false)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      !room.teamsEnabled
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-60"
                    }`}
                  >
                    Free-for-All
                  </button>
                  <button
                    type="button"
                    disabled={!isHost}
                    aria-pressed={room.teamsEnabled}
                    onClick={() => void setTeamsEnabled(true)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                      room.teamsEnabled
                        ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                        : "text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-60"
                    }`}
                  >
                    Teams
                  </button>
                </div>

                {room.teamsEnabled && isHost && (
                  <button
                    type="button"
                    onClick={() => void autoBalanceTeams()}
                    className="rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20"
                  >
                    Auto-Balance
                  </button>
                )}
              </div>
            )}

            <ul className="mt-4 space-y-2.5">
              {[...room.players]
                .sort((a, b) => a.seatIndex - b.seatIndex)
                .map((player) => {
                  const isSelf = player.playerId === session.playerId;
                  const teamMeta = room.teamsEnabled
                    ? getTeamMeta(player.teamId)
                    : null;
                  const canAssignThisPlayer =
                    room.teamsEnabled && (isHost || isSelf);
                  return (
                    <li
                      key={player.playerId}
                      className={`space-y-2 rounded-xl border px-3.5 py-3 ${
                        teamMeta
                          ? `${teamMeta.ringClass} bg-[var(--bg-elevated)]/80`
                          : isSelf
                            ? "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/8"
                            : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`relative h-11 w-10 shrink-0 overflow-hidden rounded-xl border bg-[var(--bg-surface)] ${
                            player.isHost
                              ? "border-[var(--accent-primary)]/60"
                              : "border-[var(--border-subtle)]"
                          }`}
                        >
                          <AvatarPortrait
                            avatar={player.avatar}
                            variant="portrait"
                            className="h-full w-full"
                          />
                          {player.isBot && (
                            <span
                              className="absolute bottom-0 right-0 flex h-4 w-4 items-center justify-center rounded-tl-md bg-[var(--bg-canvas)]/90 text-[var(--accent-primary)]"
                              aria-hidden="true"
                            >
                              <Bot className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!player.isBot && player.username ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void openPlayerProfile(player.username!)
                                }
                                className="truncate text-left text-sm font-semibold text-[var(--text-primary)] transition hover:text-[var(--accent-primary)] hover:underline"
                              >
                                {player.displayName}
                              </button>
                            ) : (
                              <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                {player.displayName}
                              </span>
                            )}
                            {isSelf && (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                (You)
                              </span>
                            )}
                            {teamMeta && (
                              <span
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${teamMeta.badgeClass}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${teamMeta.dotClass}`}
                                />
                                {teamMeta.label}
                              </span>
                            )}
                            {player.isBot && (
                              <span className="rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                                Bot · {player.botDifficulty ?? "standard"}
                              </span>
                            )}
                            {player.isHost && (
                              <Crown
                                className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
                                aria-label="Room host"
                              />
                            )}
                          </div>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            Seat {player.seatIndex + 1}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {!player.isConnected ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-danger)]">
                            <WifiOff className="h-3 w-3" />
                            Offline
                          </span>
                        ) : player.isHost ? (
                          <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                            Host
                          </span>
                        ) : player.isReady ? (
                          <span className="rounded-full border border-[var(--status-success)]/40 bg-[var(--status-success)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--status-success)]">
                            Ready
                          </span>
                        ) : (
                          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-muted)]">
                            Waiting
                          </span>
                        )}

                        {isHost && !isSelf && player.isBot && (
                          <button
                            type="button"
                            onClick={() => void removeBot(player.playerId)}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--status-danger)]/15 hover:text-[var(--status-danger)]"
                            title={`Remove ${player.displayName}`}
                            aria-label={`Remove ${player.displayName}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}

                        {isHost && !isSelf && !player.isBot && (
                          <button
                            type="button"
                            onClick={() => void kickPlayer(player.playerId)}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--status-danger)]/15 hover:text-[var(--status-danger)]"
                            title={`Kick ${player.displayName}`}
                            aria-label={`Kick ${player.displayName}`}
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      </div>

                      {canAssignThisPlayer && (
                        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)]/60 pt-2">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                            Team:
                          </span>
                          {allowedTeamIds.map((tId) => {
                            const meta = getTeamMeta(tId)!;
                            const active = player.teamId === tId;
                            return (
                              <button
                                key={tId}
                                type="button"
                                aria-pressed={active}
                                onClick={() =>
                                  void assignTeam(player.playerId, tId)
                                }
                                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold transition ${
                                  active
                                    ? meta.activeButtonClass
                                    : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                }`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${active ? "bg-current" : meta.dotClass}`}
                                />
                                {meta.shortLabel}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </li>
                  );
                })}

              {Array.from({ length: emptySeatCount }).map((_, idx) => (
                <li
                  key={`empty-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-dashed border-[var(--border-subtle)]/70 px-3.5 py-3 text-xs text-[var(--text-muted)]/60"
                >
                  <span>Open Seat {room.players.length + idx + 1}</span>
                  <span>Invite with {room.inviteCode}</span>
                </li>
              ))}
            </ul>

            {isHost && emptySeatCount > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5">
                <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                  {(["casual", "standard"] as const).map((diff) => (
                    <button
                      key={diff}
                      type="button"
                      onClick={() => setBotDifficulty(diff)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold capitalize transition ${
                        botDifficulty === diff
                          ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {diff}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void addBot(botDifficulty)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <Bot className="h-3.5 w-3.5" />
                  <span>Add Bot</span>
                </button>
              </div>
            )}

            {/* Ready / Start Match / Take Seat Controls */}
            <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
              {isHost ? (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={!canStartMatch}
                    onClick={() => void startMatch()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Start Match</span>
                  </button>
                  {startDisabledReason && (
                    <p className="text-center text-xs text-[var(--text-muted)]">
                      {startDisabledReason}
                    </p>
                  )}
                </div>
              ) : isSpectator ? (
                <button
                  type="button"
                  disabled={emptySeatCount <= 0}
                  onClick={() => void takeSeat()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>
                    {emptySeatCount > 0
                      ? "Take Open Seat"
                      : "Table Full (Spectating)"}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void setReady(!(selfPlayer?.isReady ?? false))}
                  className={`flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition ${
                    selfPlayer?.isReady
                      ? "border border-[var(--status-success)]/50 bg-[var(--status-success)]/15 text-[var(--status-success)] hover:bg-[var(--status-success)]/25"
                      : "bg-[var(--accent-primary)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                  }`}
                >
                  <Check className="h-4 w-4" />
                  <span>
                    {selfPlayer?.isReady ? "Ready (Click to Cancel)" : "Ready Up"}
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Online Friends Quick Invite */}
          {invitableFriends.length > 0 && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                  <UserPlus className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>Invite Friends Online</span>
                </h2>
                <span className="text-[11px] text-[var(--text-muted)]">
                  {invitableFriends.length} online
                </span>
              </div>
              <ul className="mt-3 space-y-2">
                {invitableFriends.slice(0, 6).map((friend) => (
                  <li
                    key={friend.playerId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 px-3 py-2 text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => void openPlayerProfile(friend.username)}
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--status-success)]" />
                      <span className="truncate font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)]">
                        {friend.displayName}
                      </span>
                      <span className="truncate text-[11px] text-[var(--text-muted)]">
                        @{friend.username}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void inviteFriendToRoom(friend.playerId)}
                      className="shrink-0 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
                    >
                      Invite
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Spectators Gallery */}
          {(room.spectators.length > 0 || isSpectator) && (
            <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                  <Eye className="h-4 w-4 text-[var(--accent-primary)]" />
                  <span>Spectators ({room.spectators.length})</span>
                </h2>
                {isSpectator && emptySeatCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void takeSeat()}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-2.5 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/20"
                  >
                    <UserPlus className="h-3 w-3" />
                    <span>Take Seat</span>
                  </button>
                )}
              </div>
              <ul className="mt-3 flex flex-wrap gap-2">
                {room.spectators.map((spec) => (
                  <li
                    key={spec.playerId}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        spec.isConnected
                          ? "bg-[var(--status-success)]"
                          : "bg-[var(--status-danger)]"
                      }`}
                    />
                    <span>{spec.displayName}</span>
                    {spec.playerId === session.playerId && (
                      <span className="text-[10px] text-[var(--text-muted)]">
                        (You)
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Game Preset & Turn Timer */}
          <section className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div>
              <label
                htmlFor="lobby-preset-select"
                className="block font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]"
              >
                Active Game Mode
              </label>
              {isHost ? (
                <select
                  id="lobby-preset-select"
                  value={room.presetId}
                  onChange={(e) => void changePreset(e.target.value)}
                  className="mt-2.5 w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                >
                  {presets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.minPlayers}–{p.maxPlayers} players)
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1.5 text-sm text-[var(--text-muted)]">
                  {room.presetName} ({room.minPlayers}–{room.maxPlayers} players)
                </p>
              )}
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>Turn Timer</span>
                </span>
                {isHost ? (
                  <div
                    className="inline-flex gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5"
                    role="group"
                    aria-label="Lobby turn timer"
                  >
                    {TURN_TIMER_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        aria-pressed={room.turnTimerSeconds === opt}
                        onClick={() => void setTurnTimer(opt)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                          room.turnTimerSeconds === opt
                            ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {opt === 0 ? "Off" : `${opt}s`}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                    {room.turnTimerSeconds === 0
                      ? "Off"
                      : `${room.turnTimerSeconds}s`}
                  </span>
                )}
              </div>
            </div>
          </section>
        </div>

        {/* Right: Dynamic House Rules & Room Chat */}
        <div className="space-y-5 lg:col-span-7">
          <HouseRulesPanel
            definitions={room.houseRuleDefinitions}
            appliedValues={room.houseRulesApplied}
            isHost={isHost}
            onUpdateRule={handleUpdateRule}
          />

          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
            <div className="mb-3 flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-[var(--accent-primary)]" />
              <h2 className="font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                Room Chat
              </h2>
            </div>
            <RoomChatPanel
              messages={chatMessages}
              viewerPlayerId={session.playerId}
              teamsEnabled={room.teamsEnabled && Boolean(selfPlayer?.teamId)}
              viewerTeamId={selfPlayer?.teamId ?? null}
              onSend={sendChatMessage}
              compact
            />
          </section>
        </div>
      </div>
    </main>
  );
}
