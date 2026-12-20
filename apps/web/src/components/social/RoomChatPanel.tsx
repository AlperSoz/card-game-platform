import type { ChatChannel, ChatMessage } from "@talo/protocol";
import { Lock, MessageSquare, Send } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getTeamMeta } from "../../lib/team-utils.js";

interface RoomChatPanelProps {
  messages: readonly ChatMessage[];
  viewerPlayerId: string | null;
  teamsEnabled?: boolean | undefined;
  viewerTeamId?: string | null | undefined;
  onSend: (text: string, channel?: ChatChannel) => Promise<boolean> | boolean;
  compact?: boolean | undefined;
  placeholder?: string | undefined;
}

function formatChatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function RoomChatPanel({
  messages,
  viewerPlayerId,
  teamsEnabled = false,
  viewerTeamId = null,
  onSend,
  compact = false,
  placeholder = "Say something to the table…"
}: RoomChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [channel, setChannel] = useState<ChatChannel>("all");
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const canUseTeamChannel = teamsEnabled && Boolean(viewerTeamId);
  const activeChannel: ChatChannel = canUseTeamChannel ? channel : "all";
  const viewerTeamMeta = getTeamMeta(viewerTeamId);

  useEffect(() => {
    if (bottomRef.current && typeof bottomRef.current.scrollIntoView === "function") {
      bottomRef.current.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [messages.length]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed || isSending) return;
    setIsSending(true);
    const ok = await onSend(trimmed, activeChannel);
    setIsSending(false);
    if (ok) {
      setDraft("");
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div
        className={`flex-1 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3 ${
          compact ? "max-h-56 min-h-[160px]" : "min-h-[220px]"
        }`}
        aria-live="polite"
        aria-label="Room chat messages"
      >
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 py-6 text-center text-xs text-[var(--text-muted)]">
            <MessageSquare className="h-5 w-5 opacity-50" />
            <span>No messages yet — say hi or drop a quick reaction.</span>
          </div>
        ) : (
          <ul className="space-y-2">
            {messages.map((msg) => {
              const isSelf = msg.senderPlayerId === viewerPlayerId;
              const isTeamMsg = msg.channel === "team";
              const teamMeta = isTeamMsg ? getTeamMeta(msg.teamId) : null;
              return (
                <li
                  key={msg.id}
                  className={`flex flex-col gap-0.5 rounded-lg border px-2.5 py-1.5 text-xs ${
                    isTeamMsg && teamMeta
                      ? teamMeta.chatBgClass
                      : isSelf
                        ? "border-[var(--accent-primary)]/35 bg-[var(--accent-primary)]/10"
                        : "border-[var(--border-subtle)]/80 bg-[var(--bg-surface)]/85"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className={`truncate font-semibold ${
                          isSelf
                            ? "text-[var(--accent-primary)]"
                            : "text-[var(--text-primary)]"
                        }`}
                      >
                        {msg.senderDisplayName}
                      </span>
                      {isTeamMsg && (
                        <span
                          className={`inline-flex shrink-0 items-center gap-0.5 rounded-full border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${
                            teamMeta?.badgeClass ??
                            "border-[var(--accent-primary)]/40 text-[var(--accent-primary)]"
                          }`}
                        >
                          <Lock className="h-2.5 w-2.5" />
                          Team Only
                        </span>
                      )}
                      {msg.isSpectator && (
                        <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Spectator
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-[var(--text-muted)]">
                      {formatChatTime(msg.createdAt)}
                    </span>
                  </div>
                  <p className="break-words leading-relaxed text-[var(--text-primary)]">
                    {msg.text}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <div ref={bottomRef} />
      </div>

      {canUseTeamChannel && (
        <div
          className="mt-2 flex items-center gap-1.5"
          role="group"
          aria-label="Chat channel"
        >
          <button
            type="button"
            aria-pressed={activeChannel === "all"}
            onClick={() => setChannel("all")}
            className={`rounded-lg border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
              activeChannel === "all"
                ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/18 text-[var(--accent-primary)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            All
          </button>
          <button
            type="button"
            aria-pressed={activeChannel === "team"}
            onClick={() => setChannel("team")}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider transition ${
              activeChannel === "team"
                ? viewerTeamMeta?.activeButtonClass ??
                  "border-[var(--accent-primary)] bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            }`}
          >
            <Lock className="h-2.5 w-2.5" />
            <span>Team</span>
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-2 flex items-center gap-2">
        <input
          type="text"
          maxLength={240}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={
            activeChannel === "team"
              ? "Message your team privately…"
              : placeholder
          }
          aria-label="Chat message"
          className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={isSending || draft.trim().length === 0}
          aria-label="Send chat message"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[var(--accent-primary)] px-3.5 py-2 text-xs font-bold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Send className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
      {draft.length >= 180 && (
        <p className="mt-1 text-right font-mono text-[10px] text-[var(--text-muted)]">
          {draft.length}/240
        </p>
      )}
    </div>
  );
}
