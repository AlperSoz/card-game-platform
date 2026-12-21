import { AlertCircle, ArrowRight, Check, Copy, KeyRound, ShieldCheck, Sparkles, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useAppStore } from "../../store/useAppStore.js";

export function AccountAuthModal() {
  const mode = useAppStore((s) => s.authModalMode);
  const session = useAppStore((s) => s.session);
  const isAuthenticating = useAppStore((s) => s.isAuthenticating);
  const authError = useAppStore((s) => s.authError);
  const pendingRecoveryCode = useAppStore((s) => s.pendingRecoveryCode);
  const clearAuthError = useAppStore((s) => s.clearAuthError);
  const clearPendingRecoveryCode = useAppStore((s) => s.clearPendingRecoveryCode);
  const closeAuthModal = useAppStore((s) => s.closeAuthModal);
  const openAuthModal = useAppStore((s) => s.openAuthModal);
  const registerAccount = useAppStore((s) => s.registerAccount);
  const loginAccount = useAppStore((s) => s.loginAccount);
  const resetPassword = useAppStore((s) => s.resetPassword);

  const dialogRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    if (!mode) return;
    if (mode === "upgrade" || mode === "register") {
      setDisplayName(session?.displayName ?? "");
    }
    setPassword("");
    setRecoveryCode("");
  }, [mode, session?.displayName]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleClose = () => {
    if (pendingRecoveryCode) {
      clearPendingRecoveryCode();
    }
    closeAuthModal();
  };

  useFocusTrap(dialogRef, Boolean(mode), handleClose);

  if (!mode) return null;

  const isUpgrade = mode === "upgrade";
  const isLogin = mode === "login";
  const isReset = mode === "reset";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isLogin) {
      await loginAccount({ username, password });
      return;
    }
    if (isReset) {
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
      upgradeCurrentGuest: isUpgrade
    });
  };

  const handleCopyRecovery = async () => {
    if (!pendingRecoveryCode) return;
    try {
      await navigator.clipboard.writeText(pendingRecoveryCode);
      setCopiedCode(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts.
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-auth-modal-title"
      >
        {pendingRecoveryCode ? (
          <div className="space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
              <KeyRound className="h-3.5 w-3.5" />
              <span>Save Your Recovery Code</span>
            </div>
            <h2
              id="account-auth-modal-title"
              className="font-['Space_Grotesk'] text-xl font-bold text-[var(--text-primary)]"
            >
              One-Time Account Recovery Code
            </h2>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              If you ever forget your password, use this code to reset it. For your security, this code is shown <strong className="text-[var(--text-primary)]">only once</strong>.
            </p>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--bg-elevated)] px-4 py-3">
              <code className="select-all font-mono text-sm font-bold tracking-wider text-[var(--accent-primary)]">
                {pendingRecoveryCode}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyRecovery()}
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
            >
              <span>I&apos;ve saved it — Continue</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>
                {isUpgrade
                  ? "Upgrade Guest Session"
                  : isLogin
                    ? "Registered Account"
                    : isReset
                      ? "Password Recovery"
                      : "Create Free Account"}
              </span>
            </div>
            <h2
              id="account-auth-modal-title"
              className="mt-2 font-['Space_Grotesk'] text-xl font-bold text-[var(--text-primary)]"
            >
              {isUpgrade
                ? "Save your progress"
                : isLogin
                  ? "Sign in to Talo"
                  : isReset
                    ? "Reset your password"
                    : "Create your Talo account"}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
              {isUpgrade
                ? "Keep your match history, custom Studio presets, and unlocked themes while unlocking free account cosmetics."
                : isLogin
                  ? "Sign in to restore your saved themes, career stats, and custom game ownership."
                  : isReset
                    ? "Enter your username, saved recovery code, and a new password."
                    : "Persistent profiles are 100% free and unlock exclusive salon themes right away."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
            aria-label="Close account modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!isLogin && !isReset && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/8 px-3.5 py-2.5 text-xs text-[var(--text-primary)]">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            <span>
              Unlocks <strong className="text-[var(--accent-primary)]">Midnight Sapphire</strong> felt &amp;{" "}
              <strong className="text-[var(--accent-primary)]">Noir Slate</strong> deck immediately.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label
              htmlFor="auth-modal-username"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
            >
              Username
            </label>
            <input
              id="auth-modal-username"
              type="text"
              required
              minLength={isLogin || isReset ? 1 : 3}
              maxLength={20}
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (authError) clearAuthError();
              }}
              placeholder="e.g. alper_p10"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
            />
            {!isLogin && !isReset && (
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                3–20 characters: letters, numbers, underscores, or hyphens.
              </p>
            )}
          </div>

          {!isLogin && !isReset && (
            <div>
              <label
                htmlFor="auth-modal-display-name"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                Display Name
              </label>
              <input
                id="auth-modal-display-name"
                type="text"
                required
                maxLength={24}
                value={displayName}
                onChange={(e) => {
                  setDisplayName(e.target.value);
                  if (authError) clearAuthError();
                }}
                placeholder="Shown at the table"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
              />
            </div>
          )}

          {isReset && (
            <div>
              <label
                htmlFor="auth-modal-recovery-code"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                Recovery Code
              </label>
              <input
                id="auth-modal-recovery-code"
                type="text"
                required
                value={recoveryCode}
                onChange={(e) => {
                  setRecoveryCode(e.target.value.toUpperCase());
                  if (authError) clearAuthError();
                }}
                placeholder="TALO-XXXX-XXXX-XXXX"
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 font-mono text-sm uppercase tracking-wider text-[var(--text-primary)] placeholder:font-sans placeholder:tracking-normal placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
              />
            </div>
          )}

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="auth-modal-password"
                className="block text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]"
              >
                {isReset ? "New Password" : "Password"}
              </label>
              {isLogin && (
                <button
                  type="button"
                  onClick={() => openAuthModal("reset")}
                  className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <input
              id="auth-modal-password"
              type="password"
              required
              minLength={isLogin ? 1 : 8}
              maxLength={72}
              autoComplete={isLogin ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (authError) clearAuthError();
              }}
              placeholder={isLogin ? "Enter your password" : "At least 8 characters"}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
            />
          </div>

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
            disabled={isAuthenticating}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>
              {isAuthenticating
                ? "Please wait..."
                : isUpgrade
                  ? "Upgrade & Unlock Cosmetics"
                  : isLogin
                    ? "Sign In"
                    : isReset
                      ? "Reset Password & Sign In"
                      : "Create Account"}
            </span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <div className="mt-4 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          {isLogin ? (
            <>
              <span>Need an account?</span>
              <button
                type="button"
                onClick={() =>
                  openAuthModal(
                    session && session.accountKind !== "registered"
                      ? "upgrade"
                      : "register"
                  )
                }
                className="font-semibold text-[var(--accent-primary)] hover:underline"
              >
                {session && session.accountKind !== "registered"
                  ? "Upgrade guest session"
                  : "Create one"}
              </button>
            </>
          ) : (
            <>
              <span>Already have an account?</span>
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="font-semibold text-[var(--accent-primary)] hover:underline"
              >
                Sign in
              </button>
            </>
          )}
        </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
