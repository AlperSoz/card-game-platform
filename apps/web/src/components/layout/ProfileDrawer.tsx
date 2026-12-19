import {
  Check,
  Coins,
  Crown,
  Lock,
  LogOut,
  Palette,
  ShieldCheck,
  Sparkles,
  Trophy,
  User,
  X
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { useAppStore } from "../../store/useAppStore.js";

export function ProfileDrawer() {
  const isOpen = useAppStore((s) => s.isProfileDrawerOpen);
  const session = useAppStore((s) => s.session);
  const profile = useAppStore((s) => s.profile);
  const cosmeticCatalog = useAppStore((s) => s.cosmeticCatalog);
  const closeProfileDrawer = useAppStore((s) => s.closeProfileDrawer);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const openThemeDrawer = useAppStore((s) => s.openThemeDrawer);
  const updateProfileDisplayName = useAppStore(
    (s) => s.updateProfileDisplayName
  );
  const signOut = useAppStore((s) => s.signOut);

  const [displayNameDraft, setDisplayNameDraft] = useState("");
  const [isSavingName, setIsSavingName] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDisplayNameDraft(profile?.displayName ?? session?.displayName ?? "");
    }
  }, [isOpen, profile?.displayName, session?.displayName]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeProfileDrawer();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeProfileDrawer]);

  const isRegistered =
    (profile?.accountKind ?? session?.accountKind) === "registered";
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
