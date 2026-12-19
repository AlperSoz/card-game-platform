import type { GameDefinition } from "@talo/engine";
import { AlertCircle, Check, Copy, FileCode2, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import {
  parseGameDefinitionJson,
  serializeGameDefinition
} from "../../lib/builder-utils.js";

interface JsonTabProps {
  draft: GameDefinition;
  mode: "create" | "edit";
  onApplyDefinition: (definition: GameDefinition) => void;
  onNotifyCopy?: (title: string) => void;
}

export function JsonTab({
  draft,
  mode,
  onApplyDefinition,
  onNotifyCopy
}: JsonTabProps) {
  const [text, setText] = useState(() => serializeGameDefinition(draft));
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setText(serializeGameDefinition(draft));
    setImportErrors([]);
  }, [draft]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      onNotifyCopy?.("Definition JSON copied to clipboard.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotifyCopy?.("Select the JSON text and copy manually.");
    }
  };

  const handleFormat = () => {
    try {
      const parsed = JSON.parse(text) as unknown;
      setText(JSON.stringify(parsed, null, 2));
      setImportErrors([]);
    } catch (error) {
      setImportErrors([
        error instanceof Error ? `Invalid JSON: ${error.message}` : "Invalid JSON"
      ]);
    }
  };

  const handleApply = () => {
    const result = parseGameDefinitionJson(text);
    if (!result.ok) {
      setImportErrors(result.errors);
      return;
    }

    if (mode === "edit" && result.definition.meta.id !== draft.meta.id) {
      setImportErrors([
        `meta.id cannot be changed while editing ('${draft.meta.id}' expected).`
      ]);
      return;
    }

    setImportErrors([]);
    onApplyDefinition(result.definition);
  };

  return (
    <div className="space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
            Declarative GameDefinition JSON
          </h2>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Export, share, or paste raw GameDefinition JSON validated against <code className="text-[var(--accent-primary)]">GameDefinitionSchema</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[var(--status-success)]" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
            )}
            <span>{copied ? "Copied" : "Copy JSON"}</span>
          </button>

          <button
            type="button"
            onClick={handleFormat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)]/60"
          >
            <FileCode2 className="h-3.5 w-3.5" />
            <span>Format</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setText(serializeGameDefinition(draft));
              setImportErrors([]);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={handleApply}
            className="rounded-xl bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
          >
            Apply JSON
          </button>
        </div>
      </div>

      {importErrors.length > 0 && (
        <div
          role="alert"
          className="rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 p-3.5 text-xs text-[var(--status-danger)]"
        >
          <div className="flex items-center gap-2 font-semibold">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>JSON Validation Errors</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 font-mono text-[11px]">
            {importErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      <textarea
        aria-label="GameDefinition JSON editor"
        spellCheck={false}
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={22}
        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 font-mono text-xs leading-relaxed text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
      />
    </div>
  );
}
