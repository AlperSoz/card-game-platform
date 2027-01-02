import type { CardInstance } from "@talo/engine";
import { DEFAULT_AVATAR_CONFIG, type CosmeticCatalogItem } from "@talo/protocol";
import { Armchair, Check, LayoutGrid, Lock, Palette, RotateCcw, Sparkles, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { lazy, Suspense, useRef, useState } from "react";
import {
  AVATAR_ITEMS_BY_SLOT,
  AVATAR_SLOT_META,
  type AvatarSlot
} from "../../config/avatars.js";
import {
  CARD_BACKS,
  CARD_FACES,
  DEFAULT_THEME_PREFERENCES,
  TABLE_FELTS,
  type TableFeltTheme
} from "../../config/themes.js";
import type { GraphicsQualityPreference } from "../../config/graphics.js";
import { useEffectiveTableView } from "../../hooks/useEffectiveTableView.js";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { useAppStore } from "../../store/useAppStore.js";
import { AvatarPortrait } from "../avatar/AvatarPortrait.js";
import { CardBack } from "../cards/CardBack.js";
import { PlayingCard } from "../cards/PlayingCard.js";

const LazyAvatar3DPreview = lazy(() => import("../lounge3d/Avatar3DPreview.js"));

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
  const session = useAppStore((s) => s.session);
  const theme = useAppStore((s) => s.theme);
  const avatar = useAppStore((s) => s.avatar);
  const cosmeticCatalog = useAppStore((s) => s.cosmeticCatalog);
  const closeThemeDrawer = useAppStore((s) => s.closeThemeDrawer);
  const setTableFelt = useAppStore((s) => s.setTableFelt);
  const setCardBack = useAppStore((s) => s.setCardBack);
  const setCardFace = useAppStore((s) => s.setCardFace);
  const setAvatarSlot = useAppStore((s) => s.setAvatarSlot);
  const resetAvatarToDefault = useAppStore((s) => s.resetAvatarToDefault);
  const setTableViewPreference = useAppStore((s) => s.setTableViewPreference);
  const graphicsQuality = useAppStore((s) => s.graphicsQuality);
  const setGraphicsQuality = useAppStore((s) => s.setGraphicsQuality);
  const resetThemeToDefault = useAppStore((s) => s.resetThemeToDefault);

  const [activeAvatarSlot, setActiveAvatarSlot] = useState<AvatarSlot>("outfit");
  const { effectiveView, isNarrowMobile } = useEffectiveTableView();
  // Default avatar turntable to lightweight 2D on phones to avoid spinning up a second WebGL context
  const [previewMode, setPreviewMode] = useState<"3d" | "2d">(() =>
    isNarrowMobile ? "2d" : "3d"
  );

  const catalogById = new Map<string, CosmeticCatalogItem>(
    cosmeticCatalog.map((item) => [item.id, item])
  );

  const drawerRef = useRef<HTMLElement>(null);
  useFocusTrap(drawerRef, isOpen, closeThemeDrawer);

  const isDefaultAvatar =
    avatar.base === DEFAULT_AVATAR_CONFIG.base &&
    avatar.outfit === DEFAULT_AVATAR_CONFIG.outfit &&
    avatar.hair === DEFAULT_AVATAR_CONFIG.hair &&
    avatar.eyewear === DEFAULT_AVATAR_CONFIG.eyewear &&
    avatar.jewelry === DEFAULT_AVATAR_CONFIG.jewelry;

  const isDefault =
    theme.feltId === DEFAULT_THEME_PREFERENCES.feltId &&
    theme.cardBackId === DEFAULT_THEME_PREFERENCES.cardBackId &&
    theme.cardFaceId === DEFAULT_THEME_PREFERENCES.cardFaceId &&
    isDefaultAvatar;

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
            ref={drawerRef}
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
                    Customize your avatar, felt, and deck live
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

            {/* Sticky Mini Live Preview Strip: Felt + Cards (2D avatar only when 3D turntable isn't shown!) */}
            <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-5 py-3">
              <div className="table-felt-preview relative flex items-end justify-center gap-3 overflow-hidden rounded-2xl px-3 pt-2 pb-2.5">
                {!(previewMode === "3d" && !isNarrowMobile) && (
                  <div className="relative h-24 w-20 shrink-0 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--bg-canvas)]/45 shadow-lg">
                    <AvatarPortrait
                      avatar={avatar}
                      variant="bust"
                      isActiveTurn
                      label="Your lounge avatar preview"
                      className="h-full w-full"
                    />
                  </div>
                )}
                <div className="flex items-center justify-center gap-1.5 pb-1">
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
                    className="hidden rotate-6 shrink-0 sm:block"
                  />
                </div>
              </div>
            </div>

            {/* Scrollable Options */}
            <div className="flex-1 space-y-6 overflow-y-auto overflow-x-hidden px-5 py-4">
              {/* Table View Switcher */}
              <section aria-labelledby="theme-section-view" className="min-w-0">
                <h3
                  id="theme-section-view"
                  className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                >
                  Table View
                </h3>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={effectiveView === "lounge-3d"}
                    onClick={() => {
                      setTableViewPreference("lounge-3d");
                      if (isNarrowMobile) {
                        const orient = screen.orientation as
                          | (ScreenOrientation & { lock?: (o: string) => Promise<void> })
                          | undefined;
                        orient?.lock?.("landscape")?.catch?.(() => {});
                      }
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      effectiveView === "lounge-3d"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-muted)] hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <Armchair className="h-3.5 w-3.5" />
                    <span>3D Lounge</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={effectiveView === "classic"}
                    onClick={() => setTableViewPreference("classic")}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      effectiveView === "classic"
                        ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40"
                        : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 text-[var(--text-muted)] hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
                    }`}
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                    <span>Classic Top-Down</span>
                  </button>
                </div>
                {isNarrowMobile && (
                  <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                    3D Lounge plays in landscape (horizontal) on phones for full-table framing and crisp cards.
                  </p>
                )}

                {/* 3D Graphics Quality selector */}
                <div className="mt-3">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      3D Graphics Quality
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-1"
                    role="group"
                    aria-label="3D Graphics Quality"
                  >
                    {(
                      [
                        { id: "auto", label: "Auto" },
                        { id: "high", label: "High" },
                        { id: "balanced", label: "Balanced" },
                        { id: "performance", label: "Perf" }
                      ] as const satisfies ReadonlyArray<{
                        id: GraphicsQualityPreference;
                        label: string;
                      }>
                    ).map((opt) => {
                      const active = graphicsQuality === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setGraphicsQuality(opt.id)}
                          className={`rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition ${
                            active
                              ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>

              {/* Avatar & Wardrobe */}
              <section aria-labelledby="theme-section-avatar" className="min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3
                      id="theme-section-avatar"
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>Avatar &amp; Wardrobe</span>
                    </h3>
                    {session?.role === "admin" && (
                      <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/14 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--accent-hover)]">
                        Admin · All Unlocked
                      </span>
                    )}
                  </div>
                  <div className="inline-flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setPreviewMode("3d")}
                      aria-pressed={previewMode === "3d"}
                      className={`rounded px-2 py-0.5 font-semibold transition ${
                        previewMode === "3d"
                          ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      3D
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode("2d")}
                      aria-pressed={previewMode === "2d"}
                      className={`rounded px-2 py-0.5 font-semibold transition ${
                        previewMode === "2d"
                          ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                          : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      2D
                    </button>
                  </div>
                </div>

                {/* Live Interactive 3D Avatar Turntable (or 2D Portrait toggle) */}
                <div className="mt-2.5">
                  {previewMode === "3d" ? (
                    <Suspense
                      fallback={
                        <div className="flex h-[200px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
                          <AvatarPortrait avatar={avatar} variant="bust" className="h-40 w-36" />
                        </div>
                      }
                    >
                      <LazyAvatar3DPreview
                        avatar={avatar}
                        className="h-[210px] w-full"
                      />
                    </Suspense>
                  ) : (
                    <div className="flex h-[160px] items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70">
                      <AvatarPortrait
                        avatar={avatar}
                        variant="bust"
                        isActiveTurn
                        label="Your lounge avatar preview"
                        className="h-36 w-32"
                      />
                    </div>
                  )}
                </div>

                {/* 5 Slot Tabs */}
                <div
                  className="mt-2.5 grid grid-cols-5 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-1"
                  role="tablist"
                  aria-label="Avatar wardrobe slots"
                >
                  {AVATAR_SLOT_META.map((meta) => {
                    const active = activeAvatarSlot === meta.slot;
                    return (
                      <button
                        key={meta.slot}
                        id={`avatar-slot-tab-${meta.slot}`}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-controls={`avatar-slot-panel-${meta.slot}`}
                        onClick={() => setActiveAvatarSlot(meta.slot)}
                        className={`rounded-lg px-1.5 py-1.5 text-[10px] font-semibold transition ${
                          active
                            ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        {meta.shortLabel}
                      </button>
                    );
                  })}
                </div>

                {/* Items for selected slot */}
                <div
                  id={`avatar-slot-panel-${activeAvatarSlot}`}
                  role="tabpanel"
                  aria-labelledby={`avatar-slot-tab-${activeAvatarSlot}`}
                  className="mt-2.5 grid min-w-0 grid-cols-2 gap-2"
                >
                  {AVATAR_ITEMS_BY_SLOT[activeAvatarSlot].map((item) => {
                    const equipped = avatar[activeAvatarSlot] === item.id;
                    const catalogItem = catalogById.get(item.id);
                    const lockLabel = formatLockBadge(catalogItem);
                    const locked = lockLabel !== null;
                    const previewAvatar = {
                      ...avatar,
                      [activeAvatarSlot]: item.id
                    };

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setAvatarSlot(activeAvatarSlot, item.id)}
                        aria-pressed={equipped}
                        data-locked={locked ? "true" : "false"}
                        data-avatar-option={item.id}
                        className={`relative flex min-w-0 items-center gap-2 rounded-xl border p-2 text-left transition ${
                          equipped
                            ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/12 ring-1 ring-[var(--accent-primary)]/40"
                            : locked
                              ? "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/40 opacity-85 hover:border-[var(--accent-primary)]/45"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 hover:border-[var(--accent-primary)]/45"
                        }`}
                      >
                        <div
                          className={`relative h-12 w-11 shrink-0 overflow-hidden rounded-lg border border-[var(--border-subtle)] ${
                            activeAvatarSlot === "jewelry"
                              ? "bg-[radial-gradient(circle_at_50%_40%,#2e3446,#171a24)]"
                              : "bg-[var(--bg-canvas)]/70"
                          }`}
                        >
                          <div
                            className={`h-full w-full ${
                              activeAvatarSlot === "jewelry"
                                ? "scale-[1.75] translate-y-[6%]"
                                : ""
                            }`}
                          >
                            <AvatarPortrait
                              avatar={previewAvatar}
                              variant={activeAvatarSlot === "outfit" || activeAvatarSlot === "jewelry" ? "bust" : "compact"}
                              className="h-full w-full"
                            />
                          </div>
                          {activeAvatarSlot === "jewelry" && (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-md border border-white/15 bg-[#0e1017]/90 shadow-md"
                            >
                              {item.id === "jewelry-gold-lapel" ? (
                                <span className="text-[11px] leading-none text-[#E5B869]">♠</span>
                              ) : item.id === "jewelry-pearl-studs" ? (
                                <span className="flex items-center gap-0.5">
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#FAF6EC] shadow-[0_0_3px_rgba(255,255,255,0.6)]" />
                                  <span className="h-1.5 w-1.5 rounded-full bg-[#FAF6EC] shadow-[0_0_3px_rgba(255,255,255,0.6)]" />
                                </span>
                              ) : item.id === "jewelry-signet-chain" ? (
                                <span className="h-2.5 w-3 rounded-b-full border-b-2 border-l border-r border-[#E5B869]" />
                              ) : item.id === "jewelry-ruby-cravat" ? (
                                <span className="h-2 w-2 rotate-45 rounded-[1px] bg-[#E03A4A] ring-1 ring-[#E5B869]" />
                              ) : item.id === "jewelry-deco-brooch" ? (
                                <span className="text-[10px] leading-none text-[#E6F2FF]">✦</span>
                              ) : (
                                <span className="h-0.5 w-2 rounded-full bg-white/35" />
                              )}
                            </span>
                          )}
                          {locked && (
                            <span className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-[var(--accent-primary)]">
                              <Lock className="h-2.5 w-2.5" />
                            </span>
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <p className="line-clamp-2 text-[11px] font-semibold leading-tight text-[var(--text-primary)]">
                              {item.name}
                            </p>
                            {equipped && !locked && (
                              <span className="mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-primary)] text-[var(--accent-contrast)]">
                                <Check className="h-2.5 w-2.5 stroke-[3]" />
                              </span>
                            )}
                          </div>
                          {lockLabel ? (
                            <p className="mt-0.5 inline-flex items-center gap-0.5 text-[9px] font-semibold leading-tight text-[var(--accent-primary)]">
                              <Lock className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate">{lockLabel}</span>
                            </p>
                          ) : (
                            <p className="line-clamp-1 text-[9px] text-[var(--text-muted)]">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
              {/* Table Felt */}
              <section aria-labelledby="theme-section-felt" className="min-w-0">
                <h3
                  id="theme-section-felt"
                  className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent-primary)]"
                >
                  Table Felt
                </h3>
                <div className="mt-2.5 grid min-w-0 grid-cols-2 gap-2.5">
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
                        className={`group relative flex min-w-0 flex-col gap-2 rounded-xl border p-2 text-left transition ${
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
                onClick={() => {
                  resetThemeToDefault();
                  resetAvatarToDefault();
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-65"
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
