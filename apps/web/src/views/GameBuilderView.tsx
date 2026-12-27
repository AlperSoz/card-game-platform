import type { GameDefinition } from "@talo/engine";
import type { PresetRecord } from "@talo/protocol";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Link2,
  Play,
  Save
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useFocusTrap } from "../hooks/useFocusTrap.js";
import { BasicsTab } from "../components/studio/BasicsTab.js";
import { DeckDesignerTab } from "../components/studio/DeckDesignerTab.js";
import { HouseRulesDesignerTab } from "../components/studio/HouseRulesDesignerTab.js";
import { JsonTab } from "../components/studio/JsonTab.js";
import { PlayRulesTab } from "../components/studio/PlayRulesTab.js";
import { RoundsAndScoringTab } from "../components/studio/RoundsAndScoringTab.js";
import { ZonesAndTurnTab } from "../components/studio/ZonesAndTurnTab.js";
import {
  diagnoseGameDefinition,
  type BuilderTabId
} from "../lib/builder-utils.js";
import { buildPresetShareUrl } from "../lib/storage.js";
import { useAppStore, type BuilderSession } from "../store/useAppStore.js";

const BUILDER_TABS: ReadonlyArray<{ id: BuilderTabId; label: string }> = [
  { id: "basics", label: "Basics" },
  { id: "deck", label: "Deck & Cards" },
  { id: "zones", label: "Zones & Turn" },
  { id: "play", label: "Play Rules" },
  { id: "rounds", label: "Rounds & Scoring" },
  { id: "house_rules", label: "House Rules" },
  { id: "json", label: "JSON" }
];

export interface GameBuilderViewProps {
  sessionOverride?: BuilderSession;
  existingIdsOverride?: ReadonlySet<string>;
  onSaveOverride?: (
    mode: "create" | "edit",
    definition: GameDefinition
  ) => Promise<PresetRecord | null>;
  onCloseOverride?: () => void;
  onHostRoomOverride?: (presetId: string) => void;
  onPlaytestOverride?: (presetId: string, presetName: string) => void;
}

export function GameBuilderView(props: GameBuilderViewProps = {}) {
  const storeSession = useAppStore((s) => s.builderSession);
  const presets = useAppStore((s) => s.presets);
  const storeCloseBuilder = useAppStore((s) => s.closeBuilder);
  const setBuilderDirty = useAppStore((s) => s.setBuilderDirty);
  const storeSaveCustomPreset = useAppStore((s) => s.saveCustomPreset);
  const storeOpenHostModal = useAppStore((s) => s.openHostModalForPreset);
  const storePlaytestWithBots = useAppStore((s) => s.playtestPresetWithBots);
  const pushToast = useAppStore((s) => s.pushToast);

  const session = props.sessionOverride ?? storeSession;
  const onClose = props.onCloseOverride ?? storeCloseBuilder;
  const onSave = props.onSaveOverride ?? storeSaveCustomPreset;
  const onHostRoom = props.onHostRoomOverride ?? storeOpenHostModal;
  const onPlaytest =
    props.onPlaytestOverride ??
    ((presetId: string, presetName: string) =>
      void storePlaytestWithBots(presetId, { presetName }));

  const [draft, setDraft] = useState<GameDefinition>(() =>
    session ? structuredClone(session.initialDefinition) : ({} as GameDefinition)
  );
  const [activeTab, setActiveTab] = useState<BuilderTabId>("basics");
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [customIdTouched, setCustomIdTouched] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPlaytesting, setIsPlaytesting] = useState(false);
  const [savedRecord, setSavedRecord] = useState<PresetRecord | null>(null);
  const [copiedKind, setCopiedKind] = useState<"code" | "link" | null>(null);
  const [confirmDiscardOpen, setConfirmDiscardOpen] = useState(false);
  const discardDialogRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);

  useFocusTrap(discardDialogRef, confirmDiscardOpen, () =>
    setConfirmDiscardOpen(false)
  );

  useEffect(() => {
    setBuilderDirty(isDirty);
    return () => setBuilderDirty(false);
  }, [isDirty, setBuilderDirty]);

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const existingIds = useMemo(() => {
    if (props.existingIdsOverride) return props.existingIdsOverride;
    return new Set(presets.map((p) => p.id));
  }, [props.existingIdsOverride, presets]);

  const mode = session?.mode ?? "create";

  const diagnostics = useMemo(() => {
    if (!session) {
      return {
        isValid: false,
        errors: [],
        warnings: [],
        totalCards: 0
      };
    }
    return diagnoseGameDefinition(draft, { mode, existingIds });
  }, [draft, existingIds, mode, session]);

  if (!session) return null;

  const activeShareCode = savedRecord?.shareCode ?? session.shareCode;

  const updateDraft = (updater: (prev: GameDefinition) => GameDefinition) => {
    setIsDirty(true);
    setDraft(updater);
  };

  const handleSave = async (): Promise<PresetRecord | null> => {
    if (!diagnostics.isValid || isSaving) return null;
    setIsSaving(true);
    const result = await onSave(mode, draft);
    setIsSaving(false);
    if (result) {
      setSavedRecord(result);
      setDraft(structuredClone(result.definition));
      setIsDirty(false);
    }
    return result;
  };

  const handlePlaytest = async () => {
    if (!diagnostics.isValid || isSaving || isPlaytesting) return;
    setIsPlaytesting(true);
    try {
      let targetId = savedRecord?.id ?? draft.meta.id;
      let targetName = savedRecord?.name ?? draft.meta.name;

      if (mode === "create" || isDirty) {
        const saved = await handleSave();
        if (!saved) {
          setIsPlaytesting(false);
          return;
        }
        targetId = saved.id;
        targetName = saved.name;
      }

      onPlaytest(targetId, targetName);
    } finally {
      setIsPlaytesting(false);
    }
  };

  const handleCopy = async (value: string, kind: "code" | "link") => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKind(kind);
      pushToast({
        tone: "success",
        title: kind === "code" ? "Share code copied" : "Preset link copied",
        message: value
      });
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedKind(null);
      }, 2000);
    } catch {
      pushToast({
        tone: "info",
        title: "Copy manually",
        message: value
      });
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      {/* Studio Top Bar */}
      <div className="flex flex-col gap-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => {
              if (isDirty) {
                setConfirmDiscardOpen(true);
                return;
              }
              setBuilderDirty(false);
              onClose();
            }}
            className="mt-0.5 inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Library</span>
          </button>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full border border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                {mode === "create" ? "Creating Custom Game" : "Editing Custom Game"}
              </span>
              <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-muted)]">
                {diagnostics.totalCards} cards
              </span>
            </div>
            <h1 className="mt-1.5 truncate font-['Space_Grotesk'] text-xl font-bold text-[var(--text-primary)]">
              {draft.meta.name || "Untitled Game"}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Live Validation Status Pill */}
          <button
            type="button"
            onClick={() => setShowDiagnostics((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
              diagnostics.errors.length > 0
                ? "border-[var(--status-danger)]/50 bg-[var(--status-danger)]/12 text-[var(--status-danger)]"
                : diagnostics.warnings.length > 0
                  ? "border-[var(--accent-primary)]/50 bg-[var(--accent-primary)]/12 text-[var(--accent-primary)]"
                  : "border-[var(--status-success)]/50 bg-[var(--status-success)]/12 text-[var(--status-success)]"
            }`}
          >
            {diagnostics.errors.length > 0 ? (
              <>
                <AlertCircle className="h-3.5 w-3.5" />
                <span>
                  {diagnostics.errors.length} Error
                  {diagnostics.errors.length === 1 ? "" : "s"}
                </span>
              </>
            ) : diagnostics.warnings.length > 0 ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>
                  Valid · {diagnostics.warnings.length} Warning
                  {diagnostics.warnings.length === 1 ? "" : "s"}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Schema Valid</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!diagnostics.isValid || isSaving || isPlaytesting}
            onClick={() => void handlePlaytest()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/12 px-4 py-2 text-xs font-semibold text-[var(--accent-primary)] transition hover:bg-[var(--accent-primary)]/20 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{isPlaytesting ? "Launching..." : "Playtest vs Bots"}</span>
          </button>

          <button
            type="button"
            disabled={!diagnostics.isValid || isSaving || isPlaytesting}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {isSaving
                ? "Saving..."
                : mode === "create"
                  ? "Save Preset"
                  : "Save Changes"}
            </span>
          </button>
        </div>
      </div>

      {/* Share & Host Banner (when saved or editing existing custom preset) */}
      {activeShareCode && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <span className="block text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-primary)]">
                {savedRecord ? "Saved & Ready to Share" : "Share Code"}
              </span>
              <span className="font-mono text-sm font-bold tracking-widest text-[var(--text-primary)]">
                {activeShareCode}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleCopy(activeShareCode, "code")}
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
                void handleCopy(buildPresetShareUrl(activeShareCode), "link")
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50"
            >
              {copiedKind === "link" ? (
                <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
              ) : (
                <Link2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
              )}
              <span>Copy Share Link</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onHostRoom(savedRecord?.id ?? draft.meta.id)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>Host Room Now</span>
            </button>
          </div>
        </div>
      )}

      {/* Diagnostics Summary Card when valid & clicked */}
      {showDiagnostics &&
        diagnostics.errors.length === 0 &&
        diagnostics.warnings.length === 0 && (
          <div
            aria-label="Validation diagnostics"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--status-success)]/45 bg-[var(--status-success)]/12 px-4 py-3 text-xs text-[var(--status-success)]"
          >
            <div className="inline-flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                All schema, house-rule, and playability checks passed ·{" "}
                {diagnostics.totalCards} cards
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowDiagnostics(false)}
              className="text-xs opacity-80 hover:opacity-100"
            >
              Hide
            </button>
          </div>
        )}

      {/* Diagnostics Drawer (expanded automatically on click or when errors exist if user opens) */}
      {(showDiagnostics || diagnostics.errors.length > 0) &&
        (diagnostics.errors.length > 0 || diagnostics.warnings.length > 0) && (
          <div
            aria-label="Validation diagnostics"
            className="mt-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Live Schema & Playability Diagnostics
              </span>
              {showDiagnostics && (
                <button
                  type="button"
                  onClick={() => setShowDiagnostics(false)}
                  className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Hide
                </button>
              )}
            </div>
            <ul className="mt-2.5 space-y-2">
              {[...diagnostics.errors, ...diagnostics.warnings].map(
                (diag, idx) => (
                  <li
                    key={`${diag.path}-${idx}`}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                      diag.severity === "error"
                        ? "border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 text-[var(--status-danger)]"
                        : "border-[var(--accent-primary)]/40 bg-[var(--accent-primary)]/10 text-[var(--accent-hover)]"
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="mr-2 font-mono text-[11px] font-bold">
                        [{diag.path}]
                      </span>
                      <span>{diag.message}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab(diag.tab)}
                      className="shrink-0 rounded-lg border border-current/30 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/10"
                    >
                      Go to {BUILDER_TABS.find((t) => t.id === diag.tab)?.label}
                    </button>
                  </li>
                )
              )}
            </ul>
          </div>
        )}

      {/* Tab Navigation */}
      <div
        role="tablist"
        aria-label="Game Builder Sections"
        className="mt-5 flex flex-wrap items-center gap-1.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
      >
        {BUILDER_TABS.map((tab) => {
          const active = activeTab === tab.id;
          const tabHasError = diagnostics.errors.some((e) => e.tab === tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                  : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span>{tab.label}</span>
              {tabHasError && (
                <span
                  className={`h-2 w-2 rounded-full ${
                    active ? "bg-[var(--accent-contrast)]" : "bg-[var(--status-danger)]"
                  }`}
                  aria-label="Has errors"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <div className="mt-5">
        {activeTab === "basics" && (
          <BasicsTab
            draft={draft}
            mode={mode}
            existingIds={existingIds}
            customIdTouched={customIdTouched}
            onCustomIdTouched={() => setCustomIdTouched(true)}
            onChange={updateDraft}
          />
        )}

        {activeTab === "deck" && (
          <DeckDesignerTab draft={draft} onChange={updateDraft} />
        )}

        {activeTab === "zones" && (
          <ZonesAndTurnTab draft={draft} onChange={updateDraft} />
        )}

        {activeTab === "play" && (
          <PlayRulesTab draft={draft} onChange={updateDraft} />
        )}

        {activeTab === "rounds" && (
          <RoundsAndScoringTab draft={draft} onChange={updateDraft} />
        )}

        {activeTab === "house_rules" && (
          <HouseRulesDesignerTab draft={draft} onChange={updateDraft} />
        )}

        {activeTab === "json" && (
          <JsonTab
            draft={draft}
            mode={mode}
            onApplyDefinition={(nextDef) => {
              setIsDirty(true);
              setDraft(structuredClone(nextDef));
              pushToast({
                tone: "success",
                title: "JSON applied",
                message: `Loaded '${nextDef.meta.name}' into builder.`
              });
            }}
            onNotifyCopy={(msg) =>
              pushToast({
                tone: "success",
                title: "Copied",
                message: msg
              })
            }
          />
        )}
      </div>

      {confirmDiscardOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfirmDiscardOpen(false);
          }}
        >
          <div
            ref={discardDialogRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="builder-discard-title"
            className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl"
          >
            <h2
              id="builder-discard-title"
              className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]"
            >
              Discard unsaved changes?
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
              You have edits in Game Builder that haven't been saved yet. Leaving now will discard them.
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDiscardOpen(false)}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/50"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDiscardOpen(false);
                  setBuilderDirty(false);
                  onClose();
                }}
                className="rounded-xl bg-[var(--status-danger)] px-3.5 py-2 text-xs font-semibold text-white transition hover:opacity-90"
              >
                Discard & Exit
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
