import {
  Check,
  Coins,
  Copy,
  Crown,
  KeyRound,
  Lock,
  LogOut,
  Palette,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  User,
  X
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useAppStore } from "../../store/useAppStore.js";

export function ProfileDrawer() {
  const isOpen = useAppStore((s) => s.isProfileDrawerOpen);
  const session = useAppStore((s) => s.session);
  const profile = useAppStore((s) => s.profile);
  const cosmeticCatalog = useAppStore((s) => s.cosmeticCatalog);
  const closeProfileDrawer = useAppStore((s) => s.closeProfileDrawer);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const openAdminDrawer = useAppStore((s) => s.openAdminDrawer);
  const openThemeDrawer = useAppStore((s) => s.openThemeDrawer);
  const updateProfileDisplayName = useAppStore(
    (s) => s.updateProfileDisplayName
  );
  const togglePublicProfile = useAppStore((s) => s.togglePublicProfile);
  const changePassword = useAppStore((s) => s.changePassword);
  const rotateRecoveryCode = useAppStore((s) => s.rotateRecoveryCode);
  const pendingRecoveryCode = useAppStore((s) => s.pendingRecoveryCode);
  const clearPendingRecoveryCode = useAppStore((s) => s.clearPendingRecoveryCode);
  const deleteMyAccount = useAppStore((s) => s.deleteMyAccount);
  const signOut = useAppStore((s) => s.signOut);

  const drawerRef = useRef<HTMLElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);
  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [isChangingPw, setIsChangingPw] = useState(false);
  const [isRotatingCode, setIsRotatingCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDisplayNameDraft(profile?.displayName ?? session?.displayName ?? "");
    }
  }, [isOpen, profile?.displayName, session?.displayName]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useFocusTrap(drawerRef, isOpen, closeProfileDrawer);

  const isRegistered =
    (profile?.accountKind ?? session?.accountKind) === "registered";
  const isAdmin = (profile?.role ?? session?.role) === "admin";
  const username = profile?.username ?? session?.username ?? null;
  const activeDisplayName = profile?.displayName ?? session?.displayName ?? "Player";
  const unlockedCount = cosmeticCatalog.filter((c) => c.isUnlocked).length;
  const totalCosmetics = cosmeticCatalog.length;

  const handleSaveName = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = displayNameDraft.trim();
    if (!trimmed || trimmed === activeDisplayName) return;
    setIsSavingName(true);
    await updateProfileDisplayName(trimmed);
    setIsSavingName(false);
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeProfileDrawer}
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
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 font-['Space_Grotesk'] text-sm font-bold text-[var(--accent-primary)]">
                  {activeDisplayName.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="profile-drawer-title"
                      className="truncate font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]"
                    >
                      {activeDisplayName}
                    </h2>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                        isRegistered
                          ? "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                          : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]"
                      }`}
                    >
                      {isRegistered ? (
                        <>
                          <ShieldCheck className="h-3 w-3" />
                          <span>@{username}</span>
                        </>
                      ) : (
                        <>
                          <User className="h-3 w-3" />
                          <span>Guest</span>
                        </>
                      )}
                    </span>
                  </div>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                    <Coins className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                    <span>
                      {(profile?.virtualBankroll ?? 1000).toLocaleString()} virtual chips
                    </span>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeProfileDrawer}
                className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                aria-label="Close Profile"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
              {/* Guest Upgrade CTA */}
              {!isRegistered && (
                <div className="rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 p-4">
                  <div className="flex items-start gap-2.5">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">
                        Save your progress &amp; unlock free themes
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                        Upgrade your guest session to keep match history, Studio ownership, and unlock{" "}
                        <strong className="text-[var(--text-primary)]">Midnight Sapphire</strong> &amp;{" "}
                        <strong className="text-[var(--text-primary)]">Noir Slate</strong>.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openAuthModal("upgrade")}
                          className="rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
                        >
                          Upgrade Guest Account
                        </button>
                        <button
                          type="button"
                          onClick={() => openAuthModal("login")}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/45"
                        >
                          Sign In
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Display Name Editor */}
              <form onSubmit={handleSaveName} className="space-y-2">
                <label
                  htmlFor="profile-display-name"
                  className="block text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                >
                  Table Display Name
                </label>
                <div className="flex gap-2">
                  <input
                    id="profile-display-name"
                    type="text"
                    maxLength={24}
                    value={displayNameDraft}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={
                      isSavingName ||
                      displayNameDraft.trim().length === 0 ||
                      displayNameDraft.trim() === activeDisplayName
                    }
                    className="rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/15 px-3.5 py-2 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/25 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {isSavingName ? "Saving..." : "Save"}
                  </button>
                </div>
              </form>

              {/* Profile Privacy (Registered Accounts) */}
              {isRegistered && (
                <section className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3.5">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--text-primary)]">
                      Public Profile
                    </p>
                    <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                      {profile?.isPublicProfile
                        ? "Anyone can view your stats, history, and custom games."
                        : "Friends only — hidden from other players."}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(profile?.isPublicProfile)}
                    aria-label="Public Profile"
                    onClick={() =>
                      void togglePublicProfile(!profile?.isPublicProfile)
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ${
                      profile?.isPublicProfile
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]"
                        : "border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full transition ${
                        profile?.isPublicProfile
                          ? "translate-x-6 bg-[var(--accent-contrast)]"
                          : "translate-x-1 bg-[var(--text-muted)]"
                      }`}
                    />
                  </button>
                </section>
              )}

              {/* Career Stats */}
              <section aria-labelledby="profile-stats-heading">
                <h3
                  id="profile-stats-heading"
                  className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                >
                  Career Stats
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Matches
                    </span>
                    <p className="mt-0.5 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
                      {profile?.stats.matchesPlayed ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Trophy className="h-3 w-3 text-[var(--accent-primary)]" />
                      Wins
                    </span>
                    <p className="mt-0.5 font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
                      {profile?.stats.wins ?? 0}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Win Rate
                    </span>
                    <p className="mt-0.5 font-['Space_Grotesk'] text-lg font-bold text-[var(--status-success)]">
                      {profile?.stats.winRate ?? 0}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                      <Crown className="h-3 w-3 text-[var(--accent-primary)]" />
                      Favorite Game
                    </span>
                    <p className="mt-0.5 truncate font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                      {profile?.stats.favoritePresetName ?? "—"}
                    </p>
                  </div>
                </div>
              </section>

              {/* Cosmetics Unlock Progress */}
              <section aria-labelledby="profile-unlocks-heading">
                <div className="flex items-center justify-between gap-2">
                  <h3
                    id="profile-unlocks-heading"
                    className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                  >
                    Cosmetics Unlock Progress
                  </h3>
                  {totalCosmetics > 0 && (
                    <span className="text-[11px] font-semibold text-[var(--text-muted)]">
                      {unlockedCount} / {totalCosmetics} unlocked
                    </span>
                  )}
                </div>

                <ul className="mt-2.5 space-y-2">
                  {cosmeticCatalog
                    .filter((item) => item.unlockRule.type !== "free")
                    .map((item) => {
                      const unlocked = Boolean(item.isUnlocked);
                      const ruleLabel =
                        item.unlockRule.type === "free"
                          ? "Free"
                          : item.unlockRule.label;
                      const progressPct =
                        item.progress && item.progress.target > 0
                          ? Math.min(
                              100,
                              Math.round(
                                (item.progress.current / item.progress.target) *
                                  100
                              )
                            )
                          : unlocked
                            ? 100
                            : 0;
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {item.name}
                              </p>
                              <p className="text-[10px] text-[var(--text-muted)]">
                                {ruleLabel}
                                {item.progress
                                  ? ` (${item.progress.current}/${item.progress.target})`
                                  : ""}
                              </p>
                            </div>
                            <span
                              className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                                unlocked
                                  ? "border-[var(--status-success)]/40 bg-[var(--status-success)]/12 text-[var(--status-success)]"
                                  : "border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]"
                              }`}
                            >
                              {unlocked ? (
                                <>
                                  <Check className="h-3 w-3" />
                                  Unlocked
                                </>
                              ) : (
                                <>
                                  <Lock className="h-3 w-3" />
                                  Locked
                                </>
                              )}
                            </span>
                          </div>
                          {item.progress && (
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-canvas)]">
                              <div
                                className="h-full rounded-full bg-[var(--accent-primary)] transition-all"
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          )}
                        </li>
                      );
                    })}
                </ul>

                <button
                  type="button"
                  onClick={() => {
                    closeProfileDrawer();
                    openThemeDrawer();
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/45"
                >
                  <Palette className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  <span>Open Table Appearance</span>
                </button>
              </section>

              {/* Admin Console Launcher */}
              {isAdmin && (
                <section className="rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="h-4 w-4 text-[var(--accent-primary)]" />
                      <div>
                        <p className="text-xs font-bold text-[var(--text-primary)]">
                          Administrator Access
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Manage users, roles, and custom presets
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        closeProfileDrawer();
                        openAdminDrawer();
                      }}
                      className="rounded-xl bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
                    >
                      Open Admin
                    </button>
                  </div>
                </section>
              )}

              {/* Account Security & Self-Service */}
              {isRegistered && (
                <section className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
                  <h3 className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                    <KeyRound className="h-3.5 w-3.5" />
                    <span>Security</span>
                  </h3>

                  {/* One-time Recovery Code Banner / Rotation */}
                  <div className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          Account Recovery Code
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Used to reset your password if you forget it.
                        </p>
                      </div>
                    </div>

                    {pendingRecoveryCode ? (
                      <div className="space-y-2 rounded-lg border border-[var(--accent-primary)]/45 bg-[var(--bg-canvas)] p-2.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                          Save this code now — shown only once
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <code className="select-all font-mono text-xs font-bold tracking-wider text-[var(--text-primary)]">
                            {pendingRecoveryCode}
                          </code>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(pendingRecoveryCode);
                                setCopiedCode(true);
                                if (copyTimerRef.current !== null) {
                                  window.clearTimeout(copyTimerRef.current);
                                }
                                copyTimerRef.current = window.setTimeout(
                                  () => setCopiedCode(false),
                                  1800
                                );
                              } catch {
                                // Ignore clipboard errors.
                              }
                            }}
                            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-semibold text-[var(--text-primary)]"
                          >
                            {copiedCode ? (
                              <>
                                <Check className="h-3 w-3 text-[var(--status-success)]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={clearPendingRecoveryCode}
                          className="w-full rounded-md bg-[var(--accent-primary)]/15 py-1 text-[11px] font-semibold text-[var(--accent-primary)] hover:bg-[var(--accent-primary)]/25"
                        >
                          I&apos;ve saved it
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isRotatingCode}
                        onClick={async () => {
                          setIsRotatingCode(true);
                          await rotateRecoveryCode();
                          setIsRotatingCode(false);
                        }}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50 disabled:opacity-45"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${isRotatingCode ? "animate-spin" : ""}`}
                        />
                        <span>
                          {isRotatingCode
                            ? "Generating..."
                            : "Generate New Recovery Code"}
                        </span>
                      </button>
                    )}
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!currentPw || newPw.length < 8) return;
                      setIsChangingPw(true);
                      const ok = await changePassword(currentPw, newPw);
                      setIsChangingPw(false);
                      if (ok) {
                        setCurrentPw("");
                        setNewPw("");
                      }
                    }}
                    className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-3"
                  >
                    <input
                      type="password"
                      value={currentPw}
                      onChange={(e) => setCurrentPw(e.target.value)}
                      placeholder="Current password"
                      aria-label="Current password"
                      autoComplete="current-password"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <input
                      type="password"
                      value={newPw}
                      onChange={(e) => setNewPw(e.target.value)}
                      placeholder="New password (min 8 characters)"
                      aria-label="New password"
                      minLength={8}
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={isChangingPw || !currentPw || newPw.length < 8}
                      className="w-full rounded-lg border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14 px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/22 disabled:opacity-45"
                    >
                      {isChangingPw ? "Updating..." : "Change Password"}
                    </button>
                  </form>

                  {!showDeleteAccount ? (
                    <button
                      type="button"
                      onClick={() => setShowDeleteAccount(true)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--status-danger)]/35 bg-[var(--status-danger)]/8 px-3 py-2 text-xs font-semibold text-[var(--status-danger)] transition hover:bg-[var(--status-danger)]/15"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete My Account</span>
                    </button>
                  ) : (
                    <div className="space-y-2 rounded-xl border border-[var(--status-danger)]/45 bg-[var(--status-danger)]/10 p-3">
                      <p className="text-xs font-semibold text-[var(--status-danger)]">
                        Confirm your password to permanently delete your account.
                      </p>
                      <input
                        type="password"
                        value={deletePassword}
                        onChange={(e) => setDeletePassword(e.target.value)}
                        placeholder="Enter password to confirm"
                        aria-label="Confirm password for account deletion"
                        className="w-full rounded-lg border border-[var(--status-danger)]/40 bg-[var(--bg-canvas)] px-3 py-1.5 text-xs text-[var(--text-primary)] focus:outline-none"
                      />
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowDeleteAccount(false);
                            setDeletePassword("");
                          }}
                          className="rounded-lg px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!deletePassword || isDeletingAccount}
                          onClick={async () => {
                            setIsDeletingAccount(true);
                            await deleteMyAccount(deletePassword);
                            setIsDeletingAccount(false);
                          }}
                          className="rounded-lg bg-[var(--status-danger)] px-3 py-1 text-xs font-bold text-white disabled:opacity-45"
                        >
                          {isDeletingAccount ? "Deleting..." : "Delete Account"}
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-5 py-3.5">
              <button
                type="button"
                onClick={signOut}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)]"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{isRegistered ? "Sign Out" : "Switch Name"}</span>
              </button>
              <button
                type="button"
                onClick={closeProfileDrawer}
                className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
              >
                Done
              </button>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
