import type { PresetRecord } from "@talo/protocol";
import {
  Bot,
  Check,
  Copy,
  Edit3,
  GitFork,
  Layers,
  Link2,
  Play,
  SlidersHorizontal,
  Star,
  ThumbsUp,
  Trash2,
  Trophy,
  Users,
  X
} from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  cardTemplateToPreviewInstance,
  countTotalDeckCards
} from "../../lib/builder-utils.js";
import { buildPresetShareUrl, shareUrlOrCopy } from "../../lib/storage.js";
import { useFocusTrap } from "../../hooks/useFocusTrap.js";
import { PlayingCard } from "../cards/PlayingCard.js";

interface PresetPreviewModalProps {
  preset: PresetRecord | null;
  currentPlayerId?: string | null;
  isAdmin?: boolean;
  isFavorite?: boolean;
  onToggleFavorite?: (presetId: string) => void;
  onToggleLike?: (presetId: string) => void;
  onClose: () => void;
  onHostRoom: (presetId: string) => void;
  onPlaytestWithBots?: (presetId: string) => void;
  onClone: (presetId: string) => void;
  onEdit?: (presetId: string) => void;
  onDelete?: (presetId: string) => void;
  onClickProfile?: (username: string) => void;
  onNotifyCopy?: (label: string, value: string) => void;
}

function sampleRepresentativeCards(
  cards: PresetRecord["definition"]["deck"]["cards"],
  maxCount = 6
) {
  const specials = cards.filter(
    (c) => c.effects.length > 0 || c.tags.includes("joker") || c.tags.includes("wild")
  );
  const regulars = cards.filter((c) => !specials.includes(c));
  const picked: typeof cards = [];
  const usedIds = new Set<string>();

  // Take up to 3 unique special/effect/joker cards first
  for (const s of specials) {
    if (picked.length >= Math.min(3, maxCount)) break;
    if (!usedIds.has(s.id)) {
      picked.push(s);
      usedIds.add(s.id);
    }
  }

  // Spread evenly across remaining base cards (preferring high/ace/low variety)
  const remainingSlots = maxCount - picked.length;
  if (remainingSlots > 0 && regulars.length > 0) {
    const step = Math.max(1, Math.floor(regulars.length / remainingSlots));
    for (let i = 0; i < regulars.length && picked.length < maxCount; i += step) {
      const candidate = regulars[i]!;
      if (!usedIds.has(candidate.id)) {
        picked.push(candidate);
        usedIds.add(candidate.id);
      }
    }
    for (const r of regulars) {
      if (picked.length >= maxCount) break;
      if (!usedIds.has(r.id)) {
        picked.push(r);
        usedIds.add(r.id);
      }
    }
  }

  return picked;
}

function formatPlayModeLabel(mode: PresetRecord["definition"]["playRules"]["mode"]): string {
  switch (mode) {
    case "climb_combo":
      return "Climb & Combo";
    case "match_top":
      return "Match Top";
    case "blackjack_table":
      return "Blackjack Table";
    case "betting_showdown":
      return "Texas Hold'em / Showdown";
  }
}

export function PresetPreviewModal({
  preset,
  currentPlayerId = null,
  isAdmin = false,
  isFavorite = false,
  onToggleFavorite,
  onToggleLike,
  onClose,
  onHostRoom,
  onPlaytestWithBots,
  onClone,
  onEdit,
  onDelete,
  onClickProfile,
  onNotifyCopy
}: PresetPreviewModalProps) {
  const [copiedKind, setCopiedKind] = useState<"code" | "link" | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setConfirmingDelete(false);
  }, [preset?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useFocusTrap(dialogRef, Boolean(preset), onClose);

  if (!preset) return null;

  const { definition } = preset;
  const isOwnedByViewer =
    preset.source === "custom" &&
    preset.authorPlayerId !== null &&
    currentPlayerId !== null &&
    preset.authorPlayerId === currentPlayerId;
  const canEditPreset =
    preset.source === "custom" &&
    (isAdmin || preset.authorPlayerId === null || isOwnedByViewer);
  const totalCards = countTotalDeckCards(definition);
  const sampleCards = sampleRepresentativeCards(definition.deck.cards, 6).map(
    cardTemplateToPreviewInstance
  );

  const handleCopy = async (value: string, kind: "code" | "link") => {
    const outcome =
      kind === "link"
        ? await shareUrlOrCopy(value, `${preset.name} on Talo`, preset.description)
        : await navigator.clipboard
            .writeText(value)
            .then(() => "copied" as const)
            .catch(() => "failed" as const);
    if (outcome !== "failed") {
      setCopiedKind(kind);
      onNotifyCopy?.(
        outcome === "shared"
          ? "Preset link shared"
          : kind === "code"
            ? "Share code copied"
            : "Preset link copied",
        outcome === "shared" ? "Sent via your device share sheet." : value
      );
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedKind(null);
      }, 2000);
    } else {
      onNotifyCopy?.("Copy manually", value);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        ref={dialogRef}
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="preset-preview-title"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${
                  preset.source === "builtin"
                    ? "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                    : "border-[var(--status-success)]/40 bg-[var(--status-success)]/12 text-[var(--status-success)]"
                }`}
              >
                {preset.source === "builtin" ? "Built-in" : "Custom"}
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                v{preset.version}
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--text-primary)]">
                {formatPlayModeLabel(definition.playRules.mode)}
              </span>
              {isOwnedByViewer && (
                <span className="rounded-full border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                  Yours
                </span>
              )}
              {preset.source === "custom" && (
                <>
                  <span className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                    <Play className="h-2.5 w-2.5" />
                    {preset.playCount ?? 0} plays
                  </span>
                  {onToggleLike && (
                    <button
                      type="button"
                      onClick={() => onToggleLike(preset.id)}
                      aria-label={`Upvote ${preset.name}`}
                      aria-pressed={Boolean(preset.likedByMe)}
                      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] transition ${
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
                  )}
                </>
              )}
              {preset.source === "custom" && preset.authorDisplayName && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  By{" "}
                  {preset.authorUsername && onClickProfile ? (
                    <button
                      type="button"
                      onClick={() => onClickProfile(preset.authorUsername!)}
                      className="font-bold text-[var(--text-primary)] transition hover:text-[var(--accent-primary)] hover:underline"
                    >
                      {preset.authorDisplayName}
                    </button>
                  ) : (
                    <strong className="text-[var(--text-primary)]">
                      {preset.authorDisplayName}
                    </strong>
                  )}
                </span>
              )}
            </div>

            <h2
              id="preset-preview-title"
              className="mt-2 font-['Space_Grotesk'] text-xl font-bold text-[var(--text-primary)]"
            >
              {preset.name}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-[var(--text-muted)]">
              {preset.description}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(preset.id)}
                aria-label={
                  isFavorite
                    ? `Unfavorite ${preset.name}`
                    : `Favorite ${preset.name}`
                }
                aria-pressed={isFavorite}
                title={isFavorite ? "Remove from Favorites" : "Add to Favorites"}
                className={`rounded-lg p-1.5 transition hover:bg-[var(--bg-elevated)] ${
                  isFavorite
                    ? "text-[var(--accent-primary)]"
                    : "text-[var(--text-muted)] hover:text-[var(--accent-primary)]"
                }`}
              >
                <Star
                  className={`h-4 w-4 ${isFavorite ? "fill-[var(--accent-primary)]" : ""}`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              aria-label="Close preset preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="space-y-5 overflow-y-auto px-6 py-5">
          {/* Share Banner for Custom Presets */}
          {preset.shareCode && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10 px-4 py-3">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                  Share Code
                </span>
                <p className="font-mono text-base font-bold tracking-widest text-[var(--text-primary)]">
                  {preset.shareCode}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy(preset.shareCode!, "code")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:border-[var(--accent-primary)]"
                >
                  {copiedKind === "code" ? (
                    <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>Copy Code</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void handleCopy(
                      buildPresetShareUrl(preset.shareCode!),
                      "link"
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
                >
                  {copiedKind === "link" ? (
                    <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                  )}
                  <span>Copy Link</span>
                </button>
              </div>
            </div>
          )}

          {/* Key Stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Users className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Players</span>
              </div>
              <p className="mt-1 font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                {preset.minPlayers}–{preset.maxPlayers}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Deck</span>
              </div>
              <p className="mt-1 font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                {totalCards} cards ({definition.deck.decksCount}x)
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Trophy className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Rounds</span>
              </div>
              <p className="mt-1 font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                {definition.roundRules.totalRounds}{" "}
                {definition.roundRules.totalRounds === 1 ? "Round" : "Rounds"}
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Exchange</span>
              </div>
              <p className="mt-1 font-['Space_Grotesk'] text-sm font-bold text-[var(--text-primary)]">
                {definition.roundRules.betweenRoundsExchange.enabled
                  ? "Enabled"
                  : "Off"}
              </p>
            </div>
          </div>

          {/* Sample Deck Cards */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Sample Deck Cards ({definition.deck.cards.length} templates)
            </h3>
            <div className="table-felt-preview mt-2.5 flex flex-wrap gap-2.5 rounded-xl p-3.5">
              {sampleCards.map((card) => (
                <PlayingCard key={card.instanceId} card={card} size="sm" />
              ))}
            </div>
          </div>

          {/* House Rules Summary */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Configurable House Rules ({definition.houseRules.length})
            </h3>
            {definition.houseRules.length === 0 ? (
              <p className="mt-2 text-xs text-[var(--text-muted)]">
                This preset has no lobby-configurable house rules.
              </p>
            ) : (
              <ul className="mt-2 space-y-2">
                {definition.houseRules.map((rule) => (
                  <li
                    key={rule.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {rule.label}
                      </p>
                      <p className="truncate text-[var(--text-muted)]">
                        {rule.description}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--accent-primary)]">
                      {String(rule.defaultValue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-6 py-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onClone(preset.id)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60"
            >
              <GitFork className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              <span>Clone & Edit in Studio</span>
            </button>

            {canEditPreset && onEdit && (
              <button
                type="button"
                onClick={() => onEdit(preset.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/60"
              >
                <Edit3 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                <span>Edit Preset</span>
              </button>
            )}

            {canEditPreset && onDelete && (
              confirmingDelete ? (
                <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/50 bg-[var(--status-danger)]/10 px-2.5 py-1.5">
                  <span className="text-[11px] font-semibold text-[var(--status-danger)]">
                    Delete?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmingDelete(false);
                      onDelete(preset.id);
                    }}
                    className="rounded-lg bg-[var(--status-danger)] px-2.5 py-1 text-[11px] font-semibold text-white transition hover:opacity-90"
                  >
                    Confirm
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)]"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  aria-label={`Delete preset ${preset.name}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3.5 py-2.5 text-xs font-semibold text-[var(--status-danger)] transition hover:bg-[var(--status-danger)]/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onPlaytestWithBots && (
              <button
                type="button"
                onClick={() => onPlaytestWithBots(preset.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-4 py-2.5 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20"
              >
                <Bot className="h-4 w-4" />
                <span>Play vs Bots</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onHostRoom(preset.id)}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Host Room</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
