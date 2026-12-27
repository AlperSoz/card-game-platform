import { AlertCircle, ArrowRight, ShieldCheck, Sparkles, Ticket, User } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState, type FormEvent } from "react";
import { BRAND } from "../config/brand.js";
import { getPulseApi } from "../lib/api.js";
import { useAppStore } from "../store/useAppStore.js";

const FUN_GUEST_PREFIXES = [
  "Velvet",
  "Gold",
  "Crimson",
  "Royal",
  "Amber",
  "Lucky",
  "Midnight",
  "Wild"
] as const;
const FUN_GUEST_NOUNS = [
  "Ace",
  "Jack",
  "King",
  "Queen",
  "Dealer",
  "Spade",
  "Fox",
  "Joker"
] as const;

function makeFunGuestName(): string {
  const prefix =
    FUN_GUEST_PREFIXES[Math.floor(Math.random() * FUN_GUEST_PREFIXES.length)]!;
  const noun =
    FUN_GUEST_NOUNS[Math.floor(Math.random() * FUN_GUEST_NOUNS.length)]!;
  const num = Math.floor(10 + Math.random() * 89);
  return `${prefix}${noun}${num}`;
}

type EntryTab = "guest" | "login" | "register";

export function GuestEntryView() {
  const rememberedDisplayName = useAppStore((s) => s.rememberedDisplayName);
  const isAuthenticating = useAppStore((s) => s.isAuthenticating);
  const authError = useAppStore((s) => s.authError);
  const clearAuthError = useAppStore((s) => s.clearAuthError);
  const pendingInviteCode = useAppStore((s) => s.pendingInviteCode);
  const pendingPresetCode = useAppStore((s) => s.pendingPresetCode);
  const enterAsGuest = useAppStore((s) => s.enterAsGuest);
  const loginAccount = useAppStore((s) => s.loginAccount);
  const registerAccount = useAppStore((s) => s.registerAccount);
  const resetPassword = useAppStore((s) => s.resetPassword);

  const [tab, setTab] = useState<EntryTab | "reset">("guest");
  const [displayName, setDisplayName] = useState(
    () => rememberedDisplayName.trim() || makeFunGuestName()
  );
  const [livePlayers, setLivePlayers] = useState<number>(0);

  useEffect(() => {
    let active = true;
    void getPulseApi()
      .then((res) => {
        if (active) setLivePlayers(res.activeHumanPlayers);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (tab === "guest") {
      await enterAsGuest(displayName);
      return;
    }
    if (tab === "login") {
      await loginAccount({ username, password });
      return;
    }
    if (tab === "reset") {
      await resetPassword({
        username,
        recoveryCode,
        newPassword: password
      });
      return;
    }
    await registerAccount({
      username,
      password,
      displayName: displayName.trim() || username.trim(),
      upgradeCurrentGuest: false
    });
  };

  return (
    <div className="relative flex min-h-[calc(100dvh-3.5rem)] items-center justify-center overflow-hidden px-4 py-6">
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            "radial-gradient(circle at 50% 25%, rgba(229, 184, 105, 0.12), transparent 58%)"
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35 }}
        className="relative z-10 w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 shadow-2xl sm:p-8"
      >
        {/* Decorative warm-ivory 3-card fan motif */}
        <div
          className="mx-auto mb-6 flex h-24 w-44 items-center justify-center"
          aria-hidden="true"
        >
          <div className="relative h-20 w-36">
            <div className="playing-card-shadow absolute left-2 top-2 flex h-20 w-14 -rotate-12 flex-col justify-between rounded-lg border border-black/10 bg-[var(--card-face)] p-1.5 text-[var(--suit-ink)]">
              <span className="text-xs font-bold leading-none">3♠</span>
              <span className="self-center text-lg leading-none">♠</span>
              <span className="self-end rotate-180 text-xs font-bold leading-none">
                3♠
              </span>
            </div>
            <div className="playing-card-shadow absolute left-11 top-0 flex h-20 w-14 flex-col justify-between rounded-lg border border-black/10 bg-[var(--card-face)] p-1.5 text-[var(--suit-crimson)]">
              <span className="text-xs font-bold leading-none">A♥</span>
              <span className="self-center text-lg leading-none">♥</span>
              <span className="self-end rotate-180 text-xs font-bold leading-none">
                A♥
              </span>
            </div>
            <div className="playing-card-shadow absolute left-20 top-2 flex h-20 w-14 rotate-12 flex-col justify-between rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--card-face)] p-1.5 text-[var(--suit-crimson)]">
              <span className="text-[10px] font-bold leading-none">RJ</span>
              <Sparkles className="h-5 w-5 self-center" />
              <span className="self-end rotate-180 text-[10px] font-bold leading-none">
                RJ
              </span>
            </div>
          </div>
        </div>

        <div className="text-center">
          <h1 className="font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Welcome to {BRAND.name}
          </h1>
          <p className="mt-1.5 text-sm text-[var(--text-muted)]">
            Play instantly as a guest, or sign in to save your stats, presets, and salon themes.
          </p>
          <p className="mt-2 text-[11px] font-medium text-[var(--accent-primary)]/90">
            Murlan · 2v2 Teams · President · Color Rush · Crazy Eights · Blackjack · Texas Hold&apos;em · Studio
          </p>
          {livePlayers > 0 && (
            <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[var(--status-success)]/40 bg-[var(--status-success)]/12 px-3 py-1 text-[11px] font-semibold text-[var(--status-success)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--status-success)]" />
              {livePlayers} player{livePlayers === 1 ? "" : "s"} at tables right now
            </div>
          )}
        </div>

        {/* Mode Tabs */}
        <div
          role="tablist"
          aria-label="Entry method"
          className="mt-5 grid grid-cols-3 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/80 p-1"
        >
          {(
            [
              { id: "guest", label: "Play as Guest", shortLabel: "Guest", icon: User },
              { id: "login", label: "Sign In", shortLabel: "Sign In", icon: ShieldCheck },
              { id: "register", label: "Create Account", shortLabel: "Sign Up", icon: Sparkles }
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id || (tab === "reset" && item.id === "login");
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={item.label}
                onClick={() => {
                  setTab(item.id);
                  if (authError) clearAuthError();
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] font-semibold transition ${
                  active
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow-sm"
                    : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Icon className="hidden h-3 w-3 shrink-0 sm:block" />
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>

        {pendingInviteCode && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-3.5 py-2.5 text-xs text-[var(--accent-hover)]">
            <Ticket className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            <span>
              Invite detected for room{" "}
              <strong className="font-mono tracking-wider">
                {pendingInviteCode}
              </strong>
              . Continue below to join automatically.
            </span>
          </div>
        )}

        {!pendingInviteCode && pendingPresetCode && (
          <div className="mt-4 flex items-center gap-2.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-3.5 py-2.5 text-xs text-[var(--accent-hover)]">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            <span>
              Shared preset{" "}
              <strong className="font-mono tracking-wider">
                {pendingPresetCode}
              </strong>{" "}
              detected. Continue to preview, clone, or host it.
            </span>
          </div>
        )}

        {tab === "register" && (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/8 px-3 py-2 text-[11px] text-[var(--text-primary)]">
            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" />
            <span>
              Free perk: unlocks{" "}
              <strong className="text-[var(--accent-primary)]">Midnight Sapphire</strong> felt &amp;{" "}
              <strong className="text-[var(--accent-primary)]">Noir Slate</strong> deck.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {tab !== "guest" && (
            <div>
              <label
                htmlFor="entry-username"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                Username
              </label>
              <input
                id="entry-username"
                type="text"
                minLength={tab === "login" ? 1 : 3}
                maxLength={20}
                autoComplete="username"
                required
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (authError) clearAuthError();
                }}
                placeholder="e.g. arber_99"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
              />
            </div>
          )}

          {tab !== "login" && tab !== "reset" && (
            <div>
              <label
                htmlFor="guest-display-name"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                Display Name
              </label>
              <input
                id="guest-display-name"
                type="text"
                maxLength={24}
                autoFocus={tab === "guest"}
                required
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (authError) clearAuthError();
                }}
                placeholder="e.g. Arber"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
              />
            </div>
          )}

          {tab === "reset" && (
            <div>
              <label
                htmlFor="entry-recovery-code"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                Recovery Code
              </label>
              <input
                id="entry-recovery-code"
                type="text"
                required
                value={recoveryCode}
                onChange={(e) => {
                  setRecoveryCode(e.target.value.toUpperCase());
                  if (authError) clearAuthError();
                }}
                placeholder="TALO-XXXX-XXXX-XXXX"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 font-mono text-sm uppercase tracking-wider text-[var(--text-primary)] placeholder:font-sans placeholder:tracking-normal placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
              />
            </div>
          )}

          {tab !== "guest" && (
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="entry-password"
                  className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
                >
                  {tab === "reset" ? "New Password" : "Password"}
                </label>
                {tab === "login" && (
                  <button
                    type="button"
                    onClick={() => {
                      setTab("reset");
                      setPassword("");
                      if (authError) clearAuthError();
                    }}
                    className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                id="entry-password"
                type="password"
                minLength={tab === "login" ? 1 : 8}
                maxLength={72}
                autoComplete={
                  tab === "login" ? "current-password" : "new-password"
                }
                required
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (authError) clearAuthError();
                }}
                placeholder={
                  tab === "login"
                    ? "Enter your password"
                    : "At least 8 characters"
                }
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
              />
            </div>
          )}

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/12 px-3.5 py-2.5 text-xs font-medium text-[var(--status-danger)]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={
              isAuthenticating ||
              (tab === "guest" && displayName.trim().length === 0) ||
              (tab === "login" &&
                (username.trim().length === 0 || password.length === 0)) ||
              (tab === "reset" &&
                (username.trim().length === 0 ||
                  recoveryCode.trim().length < 8 ||
                  password.length < 8)) ||
              (tab === "register" &&
                (username.trim().length < 3 ||
                  password.length < 8 ||
                  displayName.trim().length === 0))
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>
              {isAuthenticating
                ? "Connecting..."
                : tab === "guest"
                  ? "Enter Table"
                  : tab === "login"
                    ? "Sign In"
                    : tab === "reset"
                      ? "Reset Password & Sign In"
                      : "Create Account"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>

          {tab === "reset" && (
            <button
              type="button"
              onClick={() => {
                setTab("login");
                if (authError) clearAuthError();
              }}
              className="w-full text-center text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              Back to Sign In
            </button>
          )}
        </form>

        <p className="mt-5 text-center text-[11px] text-[var(--text-muted)]">
          {tab === "guest"
            ? "Guest sessions stay active across refreshes — you can upgrade to a persistent account anytime."
            : "Registered accounts keep match history, Studio ownership, and unlocked themes across reloads."}
        </p>
      </motion.div>
    </div>
  );
}
