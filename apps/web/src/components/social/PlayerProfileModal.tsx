import {
  Bot,
  Eye,
  Lock,
  Play,
  Sparkles,
  ThumbsUp,
  Trophy,
  UserMinus,
  UserPlus,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { useRef } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useAppStore } from "../../store/useAppStore.js";

export function PlayerProfileModal() {
  const viewedUsername = useAppStore((s) => s.viewedProfileUsername);
  const profile = useAppStore((s) => s.viewedProfile);
  const isLoading = useAppStore((s) => s.isLoadingViewedProfile);
  const incomingRequests = useAppStore((s) => s.incomingFriendRequests);
  const session = useAppStore((s) => s.session);

  const closePlayerProfile = useAppStore((s) => s.closePlayerProfile);
  const sendFriendRequest = useAppStore((s) => s.sendFriendRequest);
  const acceptFriendRequest = useAppStore((s) => s.acceptFriendRequest);
  const removeFriend = useAppStore((s) => s.removeFriend);
  const openPresetPreview = useAppStore((s) => s.openPresetPreview);
  const playtestPresetWithBots = useAppStore((s) => s.playtestPresetWithBots);
  const togglePresetLike = useAppStore((s) => s.togglePresetLike);

  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, viewedUsername !== null, closePlayerProfile);

  if (viewedUsername === null) return null;

  const matchingIncoming = profile
    ? incomingRequests.find((r) => r.playerId === profile.playerId)
    : undefined;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePlayerProfile();
      }}
    >
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="player-profile-title"
        className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-6 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)]">
              {(profile?.displayName ?? viewedUsername).slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <h2
                id="player-profile-title"
                className="truncate font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]"
              >
                {profile?.displayName ?? `@${viewedUsername}`}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                @{profile?.username ?? viewedUsername}
                {profile
                  ? ` · Joined ${new Date(profile.createdAt).toLocaleDateString()}`
                  : ""}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {profile &&
              session?.accountKind === "registered" &&
              profile.relationship === "none" && (
                <button
                  type="button"
                  onClick={() => void sendFriendRequest(profile.username)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Add Friend</span>
                </button>
              )}
            {profile &&
              profile.relationship === "incoming_request" &&
              matchingIncoming && (
                <button
                  type="button"
                  onClick={() =>
                    void acceptFriendRequest(matchingIncoming.requestId)
                  }
                  className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-[var(--accent-contrast)]"
                >
                  Accept
                </button>
              )}
            {profile && profile.relationship === "outgoing_request" && (
              <span className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] text-[var(--text-muted)]">
                Request Sent
              </span>
            )}
            {profile && profile.relationship === "friend" && (
              <button
                type="button"
                onClick={() => void removeFriend(profile.playerId)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs text-[var(--text-muted)] hover:text-[#FCA5A5]"
              >
                <UserMinus className="h-3.5 w-3.5" />
                <span>Remove</span>
              </button>
            )}
            <button
              type="button"
              onClick={closePlayerProfile}
              aria-label="Close player profile"
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {isLoading || !profile ? (
            <p className="py-8 text-center text-xs text-[var(--text-muted)]">
              Loading profile…
            </p>
          ) : !profile.canViewDetails ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 p-8 text-center">
              <Lock className="mx-auto h-8 w-8 text-[var(--text-muted)]" />
              <h3 className="mt-2.5 font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
                Private Profile
              </h3>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Match history and custom games are visible to friends only.
              </p>
            </div>
          ) : (
            <>
              {/* Stats */}
              {profile.stats && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 text-center">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Matches
                    </span>
                    <p className="mt-0.5 font-['Space_Grotesk'] text-xl font-bold text-[var(--text-primary)]">
                      {profile.stats.matchesPlayed}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 text-center">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Trophy className="h-3 w-3 text-[var(--accent-primary)]" />
                      Wins
                    </span>
                    <p className="mt-0.5 font-['Space_Grotesk'] text-xl font-bold text-[var(--text-primary)]">
                      {profile.stats.wins}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3 text-center">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Win Rate
                    </span>
                    <p className="mt-0.5 font-['Space_Grotesk'] text-xl font-bold text-[var(--status-success)]">
                      {profile.stats.winRate}%
                    </p>
                  </div>
                </div>
              )}

              {/* Custom Games */}
              <section>
                <h3 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Custom Games ({profile.customPresets.length})</span>
                </h3>
                {profile.customPresets.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    No custom Studio games published yet.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-2">
                    {profile.customPresets.map((preset) => (
                      <li
                        key={preset.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                            {preset.name}
                          </p>
                          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                            <span className="inline-flex items-center gap-1">
                              <Play className="h-2.5 w-2.5" />
                              {preset.playCount} plays
                            </span>
                            <button
                              type="button"
                              onClick={() => void togglePresetLike(preset.id)}
                              className={`inline-flex items-center gap-1 transition ${
                                preset.likedByMe
                                  ? "font-semibold text-[var(--accent-primary)]"
                                  : "hover:text-[var(--text-primary)]"
                              }`}
                            >
                              <ThumbsUp
                                className={`h-3 w-3 ${
                                  preset.likedByMe ? "fill-[var(--accent-primary)]" : ""
                                }`}
                              />
                              {preset.likeCount}
                            </button>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              closePlayerProfile();
                              void openPresetPreview(preset.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Inspect</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              closePlayerProfile();
                              void playtestPresetWithBots(preset.id, {
                                presetName: preset.name
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                          >
                            <Bot className="h-3 w-3" />
                            <span>Play</span>
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Recent Matches */}
              <section>
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                  Recent Matches ({profile.recentMatches.length})
                </h3>
                {profile.recentMatches.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    No recorded matches yet.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {profile.recentMatches.map((rec) => {
                      const entry = rec.matchResult.placements.find(
                        (p) => p.playerId === profile.playerId
                      );
                      return (
                        <li
                          key={rec.matchId}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                                entry?.placement === 1
                                  ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                                  : "bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                              }`}
                            >
                              #{entry?.placement ?? "—"}
                            </span>
                            <span className="truncate font-semibold text-[var(--text-primary)]">
                              {rec.matchResult.presetName}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">
                            {new Date(rec.recordedAt).toLocaleDateString()}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
