import { ArrowRight, Sparkles, Ticket } from "lucide-react";
import { motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { BRAND } from "../config/brand.js";
import { useAppStore } from "../store/useAppStore.js";

export function GuestEntryView() {
  const rememberedDisplayName = useAppStore((s) => s.rememberedDisplayName);
  const isAuthenticating = useAppStore((s) => s.isAuthenticating);
  const pendingInviteCode = useAppStore((s) => s.pendingInviteCode);
  const pendingPresetCode = useAppStore((s) => s.pendingPresetCode);
  const enterAsGuest = useAppStore((s) => s.enterAsGuest);

  const [displayName, setDisplayName] = useState(rememberedDisplayName);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    await enterAsGuest(displayName);
  };

  return (
    <div className="relative flex min-h-[calc(100vh-3.5rem)] items-center justify-center overflow-hidden px-4 py-12">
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
          className="mx-auto mb-7 flex h-24 w-44 items-center justify-center"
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
            Pick a display name to join classic tables, hit the Casino floor, or craft custom card games.
          </p>
        </div>

        {pendingInviteCode && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-3.5 py-2.5 text-xs text-[var(--accent-hover)]">
            <Ticket className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            <span>
              Invite detected for room{" "}
              <strong className="font-mono tracking-wider">
                {pendingInviteCode}
              </strong>
              . Enter your name to join automatically.
            </span>
          </div>
        )}

        {!pendingInviteCode && pendingPresetCode && (
          <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-3.5 py-2.5 text-xs text-[var(--accent-hover)]">
            <Sparkles className="h-4 w-4 shrink-0 text-[var(--accent-primary)]" />
            <span>
              Shared preset{" "}
              <strong className="font-mono tracking-wider">
                {pendingPresetCode}
              </strong>{" "}
              detected. Enter your name to preview, clone, or host it.
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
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
              autoFocus
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="e.g. Arber"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/20"
            />
          </div>

          <button
            type="submit"
            disabled={isAuthenticating || displayName.trim().length === 0}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-3 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <span>{isAuthenticating ? "Joining..." : "Enter Table"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        <p className="mt-5 text-center text-[11px] text-[var(--text-muted)]">
          Guest sessions stay active across tab refreshes for seamless reconnects.
        </p>
      </motion.div>
    </div>
  );
}
