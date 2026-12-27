import type { PresetSummary } from "@talo/protocol";
import {
  Bot,
  Check,
  Copy,
  Edit3,
  Eye,
  GitFork,
  Link2,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  ThumbsUp,
  Trash2,
  Users
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { shareUrlOrCopy, buildPresetShareUrl } from "../lib/storage.js";
import { useAppStore } from "../store/useAppStore.js";

type SourceFilter = "all" | "builtin" | "custom" | "favorites";
type CommunitySort = "newest" | "popular" | "most_played";

export interface PresetLibraryViewProps {
  presetsOverride?: readonly PresetSummary[];
  currentPlayerIdOverride?: string | null;
  isAdminOverride?: boolean;
  favoritePresetIdsOverride?: readonly string[];
  onToggleFavorite?: (presetId: string) => void;
  onToggleLike?: (presetId: string) => void;
  onCreateScratch?: () => void;
  onImportCode?: (code: string) => void;
  onPreviewPreset?: (idOrCode: string) => void;
  onHostPreset?: (presetId: string) => void;
  onPlaytestPreset?: (presetId: string, presetName: string) => void;
  onClonePreset?: (presetId: string) => void;
  onEditPreset?: (presetId: string) => void;
  onDeletePreset?: (presetId: string) => void;
}

export function PresetLibraryView(props: PresetLibraryViewProps = {}) {
  const storePresets = useAppStore((s) => s.presets);
  const storeSession = useAppStore((s) => s.session);
  const storeProfile = useAppStore((s) => s.profile);
  const storeFavoriteIds = useAppStore((s) => s.favoritePresetIds);
  const storeToggleFavorite = useAppStore((s) => s.toggleFavoritePreset);
  const storeToggleLike = useAppStore((s) => s.togglePresetLike);
  const isLoadingPreset = useAppStore((s) => s.isLoadingPreset);
  const refreshCatalog = useAppStore((s) => s.refreshCatalog);
  const openBuilderCreate = useAppStore((s) => s.openBuilderCreate);
  const openPresetPreview = useAppStore((s) => s.openPresetPreview);
  const openHostModalForPreset = useAppStore((s) => s.openHostModalForPreset);
  const playtestPresetWithBots = useAppStore((s) => s.playtestPresetWithBots);
  const openBuilderClone = useAppStore((s) => s.openBuilderClone);
  const openBuilderEdit = useAppStore((s) => s.openBuilderEdit);
  const deleteCustomPreset = useAppStore((s) => s.deleteCustomPreset);
  const openPlayerProfile = useAppStore((s) => s.openPlayerProfile);
  const pushToast = useAppStore((s) => s.pushToast);

  const presets = props.presetsOverride ?? storePresets;
  const favoritePresetIds = props.favoritePresetIdsOverride ?? storeFavoriteIds;
  const favoriteSet = useMemo(
    () => new Set(favoritePresetIds),
    [favoritePresetIds]
  );
  const onToggleFavorite =
    props.onToggleFavorite ?? ((id: string) => storeToggleFavorite(id));
  const onToggleLike =
    props.onToggleLike ?? ((id: string) => void storeToggleLike(id));
  const currentPlayerId =
    props.currentPlayerIdOverride !== undefined
      ? props.currentPlayerIdOverride
      : (storeSession?.playerId ?? null);
  const isAdmin =
    props.isAdminOverride !== undefined
      ? props.isAdminOverride
      : (storeProfile?.role ?? storeSession?.role) === "admin";
  const onCreateScratch = props.onCreateScratch ?? (() => openBuilderCreate());
  const onImportCode =
    props.onImportCode ?? ((code: string) => void openPresetPreview(code));
  const onPreviewPreset =
    props.onPreviewPreset ?? ((id: string) => void openPresetPreview(id));
  const onHostPreset =
    props.onHostPreset ?? ((id: string) => openHostModalForPreset(id));
  const onPlaytestPreset =
    props.onPlaytestPreset ??
    ((id: string, name: string) =>
      void playtestPresetWithBots(id, { presetName: name }));
  const onClonePreset =
    props.onClonePreset ?? ((id: string) => void openBuilderClone(id));
  const onEditPreset =
    props.onEditPreset ?? ((id: string) => void openBuilderEdit(id));
  const onDeletePreset =
    props.onDeletePreset ?? ((id: string) => void deleteCustomPreset(id));

  const [shareCodeInput, setShareCodeInput] = useState("");
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
  const [sortBy, setSortBy] = useState<CommunitySort>("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!props.presetsOverride) {
      void refreshCatalog();
    }
  }, [props.presetsOverride, refreshCatalog]);

  const filteredPresets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = presets.filter((preset) => {
      if (sourceFilter === "favorites" && !favoriteSet.has(preset.id)) {
        return false;
      }
      if (
        (sourceFilter === "builtin" || sourceFilter === "custom") &&
        preset.source !== sourceFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        preset.name.toLowerCase().includes(q) ||
        preset.description.toLowerCase().includes(q) ||
        preset.id.toLowerCase().includes(q) ||
        (preset.shareCode?.toLowerCase().includes(q) ?? false)
      );
    });
    if (sortBy === "popular") {
      return [...matched].sort(
        (a, b) => (b.likeCount ?? 0) - (a.likeCount ?? 0) || (b.playCount ?? 0) - (a.playCount ?? 0)
      );
    }
    if (sortBy === "most_played") {
      return [...matched].sort(
        (a, b) => (b.playCount ?? 0) - (a.playCount ?? 0) || (b.likeCount ?? 0) - (a.likeCount ?? 0)
      );
    }
    return matched;
  }, [presets, searchQuery, sourceFilter, favoriteSet, sortBy]);

  const builtinCount = presets.filter((p) => p.source === "builtin").length;
  const customCount = presets.filter((p) => p.source === "custom").length;
  const favoritesCount = presets.filter((p) => favoriteSet.has(p.id)).length;

  const handleImportSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = shareCodeInput.trim();
    if (!trimmed) return;
    onImportCode(trimmed);
  };

  const handleCopyShare = async (
    preset: PresetSummary,
    kind: "code" | "link"
  ) => {
    if (!preset.shareCode) return;
    const text =
      kind === "code"
        ? preset.shareCode
        : buildPresetShareUrl(preset.shareCode);
    const outcome =
      kind === "link"
        ? await shareUrlOrCopy(text, `${preset.name} on Talo`, preset.description)
        : await navigator.clipboard
            .writeText(text)
            .then(() => "copied" as const)
            .catch(() => "failed" as const);
    if (outcome !== "failed") {
      setCopiedId(`${preset.id}:${kind}`);
      pushToast({
        tone: "success",
        title:
          outcome === "shared"
            ? "Preset link shared"
            : kind === "code"
              ? "Share code copied"
              : "Share link copied",
        message: outcome === "shared" ? "Sent via your device share sheet." : text
      });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedId(null);
      }, 2000);
    } else {
      pushToast({
        tone: "info",
        title: "Copy manually",
        message: text
      });
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      {/* Header & Share Code Import */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-primary)]/30 bg-[var(--accent-primary)]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
            <Sparkles className="h-3 w-3" />
            <span>Custom Card Game Builder</span>
          </div>
          <h1 className="mt-2 font-['Space_Grotesk'] text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            Game Studio
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Design custom card games declaratively, remix existing presets, or import a shared preset by code.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form onSubmit={handleImportSubmit} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={32}
              value={shareCodeInput}
              onChange={(e) => setShareCodeInput(e.target.value.toUpperCase())}
              placeholder="SHARE CODE"
              aria-label="Import share code"
              className="w-40 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 font-mono text-xs font-semibold uppercase tracking-widest text-[var(--text-primary)] placeholder:font-sans placeholder:tracking-normal placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={shareCodeInput.trim().length === 0 || isLoadingPreset}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)] disabled:opacity-40"
            >
              Import Code
            </button>
          </form>

          <button
            type="button"
            onClick={onCreateScratch}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Create from Scratch</span>
          </button>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="mt-7 flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All Presets (${presets.length})`, star: false },
              { id: "builtin", label: `Built-in (${builtinCount})`, star: false },
              { id: "custom", label: `Custom (${customCount})`, star: false },
              { id: "favorites", label: `Favorites (${favoritesCount})`, star: true }
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSourceFilter(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                sourceFilter === tab.id
                  ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/15 text-[var(--accent-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              {tab.star && (
                <Star
                  className={`h-3.5 w-3.5 ${
                    sourceFilter === tab.id
                      ? "fill-[var(--accent-primary)] text-[var(--accent-primary)]"
                      : ""
                  }`}
                  aria-hidden="true"
                />
              )}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as CommunitySort)}
            aria-label="Sort presets"
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
          >
            <option value="newest">Newest</option>
            <option value="popular">Popular (Likes)</option>
            <option value="most_played">Most Played</option>
          </select>

          <div className="relative flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search presets or codes..."
              aria-label="Search presets"
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-2 pl-9 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Preset Cards */}
      {filteredPresets.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)]/50 p-12 text-center">
          <Sparkles className="mx-auto h-9 w-9 text-[var(--text-muted)]/60" />
          <h2 className="mt-3 font-['Space_Grotesk'] text-lg font-semibold text-[var(--text-primary)]">
            No matching presets found
          </h2>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Create a brand new card game from scratch or clone a built-in ruleset to get started.
          </p>
          <button
            type="button"
            onClick={onCreateScratch}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
          >
            <Plus className="h-4 w-4" />
            <span>Create Custom Game</span>
          </button>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredPresets.map((preset) => {
            const isConfirmingDelete = confirmDeleteId === preset.id;
            const isOwnedByViewer =
              preset.source === "custom" &&
              preset.authorPlayerId !== null &&
              currentPlayerId !== null &&
              preset.authorPlayerId === currentPlayerId;
            const canManagePreset =
              preset.source === "custom" &&
              (isAdmin || preset.authorPlayerId === null || isOwnedByViewer);
            return (
              <article
                key={preset.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 transition hover:border-[var(--accent-primary)]/40"
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                          preset.source === "builtin"
                            ? "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                            : "border-[var(--status-success)]/40 bg-[var(--status-success)]/12 text-[var(--status-success)]"
                        }`}
                      >
                        {preset.source === "builtin" ? "Built-in" : "Custom"}
                      </span>
                      {isOwnedByViewer && (
                        <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                          Yours
                        </span>
                      )}
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">
                        v{preset.version}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(preset.id)}
                        aria-label={
                          favoriteSet.has(preset.id)
                            ? `Unfavorite ${preset.name}`
                            : `Favorite ${preset.name}`
                        }
                        aria-pressed={favoriteSet.has(preset.id)}
                        title={
                          favoriteSet.has(preset.id)
                            ? "Remove from Favorites"
                            : "Add to Favorites"
                        }
                        className={`rounded-md p-1 transition hover:bg-[var(--bg-elevated)] ${
                          favoriteSet.has(preset.id)
                            ? "text-[var(--accent-primary)]"
                            : "text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
                        }`}
                      >
                        <Star
                          className={`h-3.5 w-3.5 ${
                            favoriteSet.has(preset.id)
                              ? "fill-[var(--accent-primary)]"
                              : ""
                          }`}
                        />
                      </button>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {preset.minPlayers}–{preset.maxPlayers}
                      </span>
                      <span className="inline-flex items-center gap-1 whitespace-nowrap">
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        {preset.houseRules.length}{" "}
                        {preset.houseRules.length === 1 ? "rule" : "rules"}
                      </span>
                    </div>
                  </div>

                  <h2 className="mt-3 truncate font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
                    {preset.name}
                  </h2>
                  <p className="mt-1 line-clamp-2 min-h-[2.5rem] text-xs leading-relaxed text-[var(--text-muted)]">
                    {preset.description}
                  </p>
                  {preset.source === "custom" && (
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>
                        {preset.authorDisplayName ? (
                          <>
                            By{" "}
                            {preset.authorUsername ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void openPlayerProfile(preset.authorUsername!)
                                }
                                className="font-semibold text-[var(--text-primary)] transition hover:text-[var(--accent-primary)] hover:underline"
                              >
                                {preset.authorDisplayName}
                              </button>
                            ) : (
                              <span className="font-semibold text-[var(--text-primary)]">
                                {preset.authorDisplayName}
                              </span>
                            )}
                          </>
                        ) : (
                          "Community Preset"
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 font-mono">
                          <Play className="h-2.5 w-2.5" />
                          {preset.playCount ?? 0} plays
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleLike(preset.id)}
                          aria-label={`Upvote ${preset.name}`}
                          aria-pressed={Boolean(preset.likedByMe)}
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono transition ${
                            preset.likedByMe
                              ? "border-[var(--accent-primary)]/60 bg-[var(--accent-primary)]/18 font-bold text-[var(--accent-primary)]"
                              : "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:border-[var(--accent-primary)]/45 hover:text-[var(--text-primary)]"
                          }`}
                        >
                          <ThumbsUp
                            className={`h-3 w-3 ${
                              preset.likedByMe ? "fill-[var(--accent-primary)]" : ""
                            }`}
                          />
                          <span>{preset.likeCount ?? 0}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {preset.shareCode && (
                    <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-3 py-2">
                      <div className="min-w-0">
                        <span className="block text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                          Share Code
                        </span>
                        <span className="font-mono text-xs font-bold tracking-widest text-[var(--accent-primary)]">
                          {preset.shareCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleCopyShare(preset, "code")}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                          aria-label={`Copy share code for ${preset.name}`}
                          title="Copy share code"
                        >
                          {copiedId === `${preset.id}:code` ? (
                            <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyShare(preset, "link")}
                          className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
                          aria-label={`Copy share link for ${preset.name}`}
                          title="Copy ?preset= link"
                        >
                          {copiedId === `${preset.id}:link` ? (
                            <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
                          ) : (
                            <Link2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="mt-5 space-y-2 border-t border-[var(--border-subtle)] pt-4">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onHostPreset(preset.id)}
                      className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Host Room</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onPlaytestPreset(preset.id, preset.name)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-3 py-2 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20"
                      aria-label={`Play vs Bots ${preset.name}`}
                    >
                      <Bot className="h-3.5 w-3.5" />
                      <span>Play vs Bots</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onPreviewPreset(preset.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60"
                      aria-label={`Preview ${preset.name}`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Preview</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onClonePreset(preset.id)}
                      className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60"
                      aria-label={`Clone ${preset.name}`}
                    >
                      <GitFork className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      <span>
                        {preset.source === "custom" && !canManagePreset
                          ? "Clone & Remix"
                          : "Clone"}
                      </span>
                    </button>
                  </div>

                  {canManagePreset && (
                    <div className="flex items-center justify-between gap-2 pt-1">
                      {isConfirmingDelete ? (
                        <div className="flex w-full items-center justify-between gap-2 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-1.5 text-xs">
                          <span className="font-medium text-[var(--status-danger)]">
                            Delete preset?
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded-md px-2 py-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmDeleteId(null);
                                onDeletePreset(preset.id);
                              }}
                              className="rounded-md bg-[var(--status-danger)] px-2.5 py-1 font-semibold text-white"
                            >
                              Confirm
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditPreset(preset.id)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(preset.id)}
                            className="inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 text-xs font-medium text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)]"
                            aria-label={`Delete ${preset.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
