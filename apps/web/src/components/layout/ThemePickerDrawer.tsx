import type { CardInstance } from "@talo/engine";
import type { CosmeticCatalogItem } from "@talo/protocol";
import { Check, Lock, Palette, RotateCcw, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import {
  CARD_BACKS,
  CARD_FACES,
  DEFAULT_THEME_PREFERENCES,
  TABLE_FELTS,
  type TableFeltTheme
} from "../../config/themes.js";
import { useAppStore } from "../../store/useAppStore.js";
import { CardBack } from "../cards/CardBack.js";
import { PlayingCard } from "../cards/PlayingCard.js";

const PREVIEW_KING_SPADES: CardInstance = {
  instanceId: "theme-preview-ks",
  templateId: "K_spades",
  name: "King of Spades",
  rank: "K",
  rankValue: 13,
  suit: "spades",
  color: "black",
  effects: [],
  tags: ["standard"]
};

const PREVIEW_ACE_DIAMONDS: CardInstance = {
  instanceId: "theme-preview-ad",
  templateId: "A_diamonds",
  name: "Ace of Diamonds",
  rank: "A",
  rankValue: 14,
  suit: "diamonds",
  color: "red",
  effects: [],
  tags: ["standard"]
};

const PREVIEW_GREEN_SEVEN: CardInstance = {
  instanceId: "theme-preview-g7",
  templateId: "green_7",
  name: "Green 7",
  rank: "7",
  rankValue: 7,
  suit: null,
  color: "green",
  effects: [],
  tags: ["number"]
};

const PREVIEW_FACE_CARD: CardInstance = {
  instanceId: "theme-preview-kd",
  templateId: "K_diamonds",
  name: "King of Diamonds",
  rank: "K",
  rankValue: 13,
  suit: "diamonds",
  color: "red",
  effects: [],
  tags: ["standard"]
};

function FeltThumbnail({ felt }: { felt: TableFeltTheme }) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className="relative h-12 w-full overflow-hidden rounded-lg"
      style={{
        backgroundImage: felt.fallbackGradient,
        boxShadow: `inset 0 0 0 1px ${felt.railBorderColor}`
      }}
    >
      {!imgFailed && (
        <img
          src={felt.imageUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      )}
      <div
        className="pointer-events-none absolute inset-1 rounded-[5px] border"
        style={{ borderColor: felt.railBorderColor }}
      />
    </div>
  );
}

function formatLockBadge(item: CosmeticCatalogItem | undefined): string | null {
  if (!item || item.isUnlocked !== false) return null;
  if (item.unlockRule.type === "free") return null;
  if (item.unlockRule.type === "registered_account") {
    return item.unlockRule.label;
  }
  if (item.progress) {
    return `${item.unlockRule.label} (${item.progress.current}/${item.progress.target})`;
  }
  return item.unlockRule.label;
}

export function ThemePickerDrawer() {
  const isOpen = useAppStore((s) => s.isThemeDrawerOpen);
  const theme = useAppStore((s) => s.theme);
  const cosmeticCatalog = useAppStore((s) => s.cosmeticCatalog);
  const closeThemeDrawer = useAppStore((s) => s.closeThemeDrawer);
  const setTableFelt = useAppStore((s) => s.setTableFelt);
  const setCardBack = useAppStore((s) => s.setCardBack);
  const setCardFace = useAppStore((s) => s.setCardFace);
  const resetThemeToDefault = useAppStore((s) => s.resetThemeToDefault);

  const catalogById = new Map<string, CosmeticCatalogItem>(
    cosmeticCatalog.map((item) => [item.id, item])
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeThemeDrawer();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, closeThemeDrawer]);

  const isDefault =
    theme.feltId === DEFAULT_THEME_PREFERENCES.feltId &&
    theme.cardBackId === DEFAULT_THEME_PREFERENCES.cardBackId &&
    theme.cardFaceId === DEFAULT_THEME_PREFERENCES.cardFaceId;

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="theme-drawer-title"
        >
          {/* Light scrim so active table & hand remain clearly visible updating live */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeThemeDrawer}
            className="fixed inset-0 bg-black/45 backdrop-blur-[1px]"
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
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]">
                  <Palette className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="theme-drawer-title"
                    className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]"
                  >
                    Table Appearance
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Mix &amp; match felts, backs, and decks live
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeThemeDrawer}
                className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                aria-label="Close Table Appearance"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Sticky Mini Live Preview Strip */}
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-5 py-3">
              <div className="table-felt-preview flex items-center justify-center gap-2 rounded-2xl px-3 py-3">
                <CardBack size="sm" className="-rotate-6 shrink-0" />
                <PlayingCard
                  card={PREVIEW_KING_SPADES}
                  size="sm"
                  className="-rotate-2 shrink-0"
                />
                <PlayingCard
                  card={PREVIEW_ACE_DIAMONDS}
                  size="sm"
                  className="rotate-2 shrink-0"
                />
                <PlayingCard
                  card={PREVIEW_GREEN_SEVEN}
                  size="sm"
                  className="rotate-6 shrink-0"
                />
              </div>
            </div>

            {/* Scrollable Options */}
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-4">
              {/* Table Felt */}
              <section aria-labelledby="theme-section-felt">
                <h3
                  id="theme-section-felt"
                  className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                >
                  Table Felt
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  {TABLE_FELTS.map((felt) => {
                    const active = theme.feltId === felt.id;
                    const catalogItem = catalogById.get(felt.id);
                    const lockLabel = formatLockBadge(catalogItem);
                    const locked = lockLabel !== null;
                    return (
                      <button
                        key={felt.id}
                        type="button"
                        onClick={() => setTableFelt(felt.id)}
                        aria-pressed={active}
                        data-locked={locked ? "true" : "false"}
                        className={`group relative flex flex-col gap-2 rounded-xl border p-2 text-left transition ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 ring-1 ring-[var(--accent-primary)]/40"
                            : locked
                              ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 opacity-85 hover:border-[var(--accent-primary)]/45"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--accent-primary)]/45"
                        }`}
                      >
                        <div className="relative">
                          <FeltThumbnail felt={felt} />
                          {locked && (
                            <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40">
                              <Lock className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                              {felt.name}
                            </p>
                            {lockLabel ? (
                              <p className="mt-0.5 inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                                <Lock className="h-2.5 w-2.5 shrink-0" />
                                <span>{lockLabel}</span>
                              </p>
                            ) : (
                              <p className="truncate text-[10px] text-[var(--text-muted)]">
                                {felt.subtitle}
                              </p>
                            )}
                          </div>
                          {active && !locked && (
                            <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)]">
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Card Back */}
              <section aria-labelledby="theme-section-back">
                <h3
                  id="theme-section-back"
                  className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                >
                  Card Back
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {CARD_BACKS.map((back) => {
                    const active = theme.cardBackId === back.id;
                    const catalogItem = catalogById.get(back.id);
                    const lockLabel = formatLockBadge(catalogItem);
                    const locked = lockLabel !== null;
                    return (
                      <button
                        key={back.id}
                        type="button"
                        onClick={() => setCardBack(back.id)}
                        aria-pressed={active}
                        data-locked={locked ? "true" : "false"}
                        className={`relative flex flex-col items-center gap-2 rounded-xl border p-2 text-center transition ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 ring-1 ring-[var(--accent-primary)]/40"
                            : locked
                              ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 opacity-85 hover:border-[var(--accent-primary)]/45"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--accent-primary)]/45"
                        }`}
                      >
                        {active && !locked && (
                          <span className="absolute right-1.5 top-1.5 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                        {locked && (
                          <span className="absolute right-1.5 top-1.5 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40">
                            <Lock className="h-2.5 w-2.5" />
                          </span>
                        )}
                        <CardBack size="sm" cardBackIdOverride={back.id} />
                        <span className="line-clamp-2 text-[10px] font-semibold leading-tight text-[var(--text-primary)]">
                          {back.name}
                        </span>
                        {lockLabel && (
                          <span className="rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-1.5 py-0.5 text-[9px] font-semibold leading-tight text-[var(--accent-primary)]">
                            {lockLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Card Face Style */}
              <section aria-labelledby="theme-section-face">
                <h3
                  id="theme-section-face"
                  className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                >
                  Card Face Style
                </h3>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  {CARD_FACES.map((face) => {
                    const active = theme.cardFaceId === face.id;
                    const catalogItem = catalogById.get(face.id);
                    const lockLabel = formatLockBadge(catalogItem);
                    const locked = lockLabel !== null;
                    return (
                      <button
                        key={face.id}
                        type="button"
                        onClick={() => setCardFace(face.id)}
                        aria-pressed={active}
                        data-locked={locked ? "true" : "false"}
                        className={`relative flex flex-col items-center gap-2 rounded-xl border p-2.5 text-center transition ${
                          active
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/10 ring-1 ring-[var(--accent-primary)]/40"
                            : locked
                              ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 opacity-85 hover:border-[var(--accent-primary)]/45"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--accent-primary)]/45"
                        }`}
                      >
                        {active && !locked && (
                          <span className="absolute right-2 top-2 z-10 flex h-4 w-4 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)] shadow">
                            <Check className="h-2.5 w-2.5 stroke-[3]" />
                          </span>
                        )}
                        {locked && (
                          <span className="absolute right-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-black/75 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40">
                            <Lock className="h-3 w-3" />
                          </span>
                        )}
                        <PlayingCard
                          card={PREVIEW_FACE_CARD}
                          size="sm"
                          cardFaceIdOverride={face.id}
                        />
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {face.name}
                          </p>
                          {lockLabel ? (
                            <p className="mt-1 inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                              <Lock className="h-2.5 w-2.5 shrink-0" />
                              <span>{lockLabel}</span>
                            </p>
                          ) : (
                            <p className="mt-0.5 text-[10px] leading-snug text-[var(--text-muted)]">
                              {face.description}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-5 py-3.5">
              <button
                type="button"
                disabled={isDefault}
                onClick={resetThemeToDefault}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset to Talo Default</span>
              </button>
              <button
                type="button"
                onClick={closeThemeDrawer}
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
