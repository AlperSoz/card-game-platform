import {
  Check,
  Eye,
  ShieldCheck,
  UserMinus,
  UserPlus,
  Users,
  X
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useAppStore } from "../../store/useAppStore.js";

export function FriendsDrawer() {
  const isOpen = useAppStore((s) => s.isFriendsDrawerOpen);
  const session = useAppStore((s) => s.session);
  const friends = useAppStore((s) => s.friends);
  const incomingRequests = useAppStore((s) => s.incomingFriendRequests);
  const outgoingRequests = useAppStore((s) => s.outgoingFriendRequests);
  const isLoadingFriends = useAppStore((s) => s.isLoadingFriends);

  const closeFriendsDrawer = useAppStore((s) => s.closeFriendsDrawer);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const sendFriendRequest = useAppStore((s) => s.sendFriendRequest);
  const acceptFriendRequest = useAppStore((s) => s.acceptFriendRequest);
  const removeFriend = useAppStore((s) => s.removeFriend);
  const openPlayerProfile = useAppStore((s) => s.openPlayerProfile);
  const joinRoom = useAppStore((s) => s.joinRoom);
  const currentRoom = useAppStore((s) => s.room);
  const inviteFriendToRoom = useAppStore((s) => s.inviteFriendToRoom);

  const drawerRef = useRef<HTMLElement>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [isSending, setIsSending] = useState(false);

  useFocusTrap(drawerRef, isOpen, closeFriendsDrawer);

  const isRegistered = session?.accountKind === "registered";

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = usernameInput.trim().replace(/^@/, "");
    if (!trimmed) return;
    setIsSending(true);
    const ok = await sendFriendRequest(trimmed);
    setIsSending(false);
    if (ok) setUsernameInput("");
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="friends-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeFriendsDrawer}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
          />

          <motion.aside
            ref={drawerRef}
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <Users className="h-5 w-5 text-[var(--accent-primary)]" />
                <h2
                  id="friends-drawer-title"
                  className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]"
                >
                  Friends
                </h2>
                {isRegistered && incomingRequests.length > 0 && (
                  <span className="rounded-full bg-[var(--accent-primary)] px-2 py-0.5 font-mono text-[10px] font-bold text-[var(--accent-contrast)]">
                    {incomingRequests.length}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={closeFriendsDrawer}
                className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                aria-label="Close Friends"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {!isRegistered ? (
                <div className="rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 p-5 text-center">
                  <ShieldCheck className="mx-auto h-8 w-8 text-[var(--accent-primary)]" />
                  <h3 className="mt-2 font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]">
                    Add Friends with a Free Account
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                    Save your profile to add friends by username, pin their tables to the top of Lobbies, view match histories, and upvote Studio games.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      closeFriendsDrawer();
                      openAuthModal("upgrade");
                    }}
                    className="mt-4 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
                  >
                    Upgrade Guest Account
                  </button>
                </div>
              ) : (
                <>
                  {/* Add Friend by Username */}
                  <form onSubmit={handleAdd} className="space-y-2">
                    <label
                      htmlFor="friend-username-input"
                      className="block text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                    >
                      Find Player by Username
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="friend-username-input"
                        type="text"
                        maxLength={32}
                        value={usernameInput}
                        onChange={(e) => setUsernameInput(e.target.value)}
                        placeholder="@username"
                        className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={isSending || usernameInput.trim().length === 0}
                        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-xs font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-45"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        <span>Add</span>
                      </button>
                      <button
                        type="button"
                        disabled={usernameInput.trim().length === 0}
                        onClick={() => void openPlayerProfile(usernameInput)}
                        className="inline-flex shrink-0 items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-muted)] hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)] disabled:opacity-40"
                        title="View profile"
                        aria-label="View profile"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </form>

                  {/* Incoming Requests */}
                  {incomingRequests.length > 0 && (
                    <section>
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                        Incoming Requests ({incomingRequests.length})
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {incomingRequests.map((req) => (
                          <li
                            key={req.requestId}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--bg-elevated)]/80 p-3"
                          >
                            <button
                              type="button"
                              onClick={() => void openPlayerProfile(req.username)}
                              className="min-w-0 text-left"
                            >
                              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {req.displayName}
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-muted)]">
                                @{req.username}
                              </p>
                            </button>
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  void acceptFriendRequest(req.requestId)
                                }
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                              >
                                <Check className="h-3 w-3" />
                                <span>Accept</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => void removeFriend(req.requestId)}
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 text-[11px] text-[var(--text-muted)] hover:text-[#FCA5A5]"
                                aria-label={`Decline ${req.username}`}
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  {/* Friends List */}
                  <section>
                    <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                      Friends ({friends.length})
                    </h3>
                    {isLoadingFriends && friends.length === 0 ? (
                      <p className="mt-2 text-xs text-[var(--text-muted)]">
                        Loading friends…
                      </p>
                    ) : friends.length === 0 ? (
                      <p className="mt-2 rounded-xl border border-dashed border-[var(--border-subtle)] p-4 text-center text-xs text-[var(--text-muted)]">
                        No friends yet — enter a username above to send a request.
                      </p>
                    ) : (
                      <ul className="mt-2 space-y-2">
                        {friends.map((friend) => (
                          <li
                            key={friend.playerId}
                            className="flex flex-col gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() =>
                                  void openPlayerProfile(friend.username)
                                }
                                className="flex min-w-0 items-center gap-2.5 text-left"
                              >
                                <div className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-['Space_Grotesk'] text-[11px] font-bold text-[var(--accent-primary)]">
                                  {friend.displayName.slice(0, 2).toUpperCase()}
                                  <span
                                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[var(--bg-surface)] ${
                                      friend.isOnline
                                        ? "bg-[var(--status-success)]"
                                        : "bg-[var(--text-muted)]/50"
                                    }`}
                                    aria-hidden="true"
                                  />
                                </div>
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                    {friend.displayName}
                                  </p>
                                  <p className="truncate text-[11px] text-[var(--text-muted)]">
                                    @{friend.username}
                                  </p>
                                </div>
                              </button>

                              <div className="flex shrink-0 items-center gap-1">
                                {currentRoom && friend.isOnline && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void inviteFriendToRoom(friend.playerId)
                                    }
                                    className="rounded-lg bg-[var(--accent-primary)] px-2.5 py-1 text-[11px] font-bold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
                                  >
                                    Invite
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    void openPlayerProfile(friend.username)
                                  }
                                  className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
                                >
                                  Profile
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void removeFriend(friend.playerId)}
                                  aria-label={`Remove ${friend.displayName}`}
                                  title="Remove friend"
                                  className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-canvas)] hover:text-[#FCA5A5]"
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>

                            {friend.activeRoomId && (
                              <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--status-success)]/30 bg-[var(--status-success)]/10 px-2.5 py-1.5 text-[11px]">
                                <span className="truncate text-[var(--status-success)]">
                                  In public table:{" "}
                                  <strong>
                                    {friend.activePresetName ?? friend.activeRoomName}
                                  </strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    closeFriendsDrawer();
                                    void joinRoom({ roomId: friend.activeRoomId! });
                                  }}
                                  className="shrink-0 rounded-md bg-[var(--status-success)] px-2 py-0.5 text-[10px] font-bold text-[#0E0F12]"
                                >
                                  Join
                                </button>
                              </div>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>

                  {/* Outgoing Requests */}
                  {outgoingRequests.length > 0 && (
                    <section>
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
                        Sent Requests ({outgoingRequests.length})
                      </h3>
                      <ul className="mt-2 space-y-2">
                        {outgoingRequests.map((req) => (
                          <li
                            key={req.requestId}
                            className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/45 p-2.5"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                                {req.displayName}
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-muted)]">
                                @{req.username} · Pending
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => void removeFriend(req.requestId)}
                              className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] text-[var(--text-muted)] hover:text-[#FCA5A5]"
                            >
                              Cancel
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
