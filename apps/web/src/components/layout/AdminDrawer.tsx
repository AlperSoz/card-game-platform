import type { AdminUserSummary, PresetSummary } from "@talo/protocol";
import {
  RefreshCw,
  Search,
  Shield,
  ShieldOff,
  Sparkles,
  Trash2,
  User,
  Users,
  X
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";
import { useAppStore } from "../../store/useAppStore.js";

type AdminTab = "users" | "presets";
type UserFilter = "all" | "registered" | "guest";

export interface AdminDrawerProps {
  isOpenOverride?: boolean;
  usersOverride?: readonly AdminUserSummary[];
  presetsOverride?: readonly PresetSummary[];
  currentPlayerIdOverride?: string | null;
  onCloseOverride?: () => void;
  onSetRoleOverride?: (playerId: string, role: "user" | "admin") => Promise<boolean> | void;
  onDeleteUserOverride?: (playerId: string, deletePresets: boolean) => Promise<boolean> | void;
  onDeletePresetOverride?: (presetId: string) => Promise<boolean> | void;
}

export function AdminDrawer(props: AdminDrawerProps = {}) {
  const storeIsOpen = useAppStore((s) => s.isAdminDrawerOpen);
  const storeSession = useAppStore((s) => s.session);
  const storeUsers = useAppStore((s) => s.adminUsers);
  const storePresets = useAppStore((s) => s.presets);
  const isLoadingUsers = useAppStore((s) => s.isLoadingAdminUsers);
  const storeClose = useAppStore((s) => s.closeAdminDrawer);
  const refreshAdminUsers = useAppStore((s) => s.refreshAdminUsers);
  const refreshCatalog = useAppStore((s) => s.refreshCatalog);
  const storeSetRole = useAppStore((s) => s.adminSetUserRole);
  const storeDeleteUser = useAppStore((s) => s.adminDeleteUser);
  const storeDeletePreset = useAppStore((s) => s.deleteCustomPreset);

  const isOpen = props.isOpenOverride ?? storeIsOpen;
  const users = props.usersOverride ?? storeUsers;
  const presets = props.presetsOverride ?? storePresets;
  const currentPlayerId =
    props.currentPlayerIdOverride !== undefined
      ? props.currentPlayerIdOverride
      : (storeSession?.playerId ?? null);
  const onClose = props.onCloseOverride ?? storeClose;
  const onSetRole = props.onSetRoleOverride ?? storeSetRole;
  const onDeleteUser = props.onDeleteUserOverride ?? storeDeleteUser;
  const onDeletePreset = props.onDeletePresetOverride ?? storeDeletePreset;

  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [userFilter, setUserFilter] = useState<UserFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(
    null
  );
  const [alsoDeletePresets, setAlsoDeletePresets] = useState(true);
  const [confirmDeletePresetId, setConfirmDeletePresetId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter !== "all" && u.accountKind !== userFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        (u.username?.toLowerCase().includes(q) ?? false) ||
        u.playerId.toLowerCase().includes(q)
      );
    });
  }, [users, userFilter, searchQuery]);

  const customPresets = useMemo(
    () => presets.filter((p) => p.source === "custom"),
    [presets]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-drawer-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
          />

          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 360, damping: 34 }}
            className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/14 text-[var(--accent-primary)]">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <h2
                    id="admin-drawer-title"
                    className="font-['Space_Grotesk'] text-base font-bold text-[var(--text-primary)]"
                  >
                    Admin Console
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Manage accounts, roles, and community custom presets
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {!props.usersOverride && (
                  <button
                    type="button"
                    onClick={() => {
                      void refreshAdminUsers();
                      void refreshCatalog();
                    }}
                    disabled={isLoadingUsers}
                    className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] disabled:opacity-50"
                    aria-label="Refresh admin data"
                    title="Refresh"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${isLoadingUsers ? "animate-spin" : ""}`}
                    />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-[var(--text-muted)] transition hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  aria-label="Close Admin Console"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Tabs */}
            <div
              role="tablist"
              aria-label="Admin sections"
              className="grid grid-cols-2 gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/60 p-2.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "users"}
                onClick={() => setActiveTab("users")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  activeTab === "users"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Users ({users.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "presets"}
                onClick={() => setActiveTab("presets")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  activeTab === "presets"
                    ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                    : "text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Custom Presets ({customPresets.length})</span>
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {activeTab === "users" ? (
                <div className="space-y-4">
                  <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="inline-flex w-fit gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-0.5">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "registered", label: "Registered" },
                          { id: "guest", label: "Guests" }
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setUserFilter(opt.id)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            userFilter === opt.id
                              ? "bg-[var(--accent-primary)] text-[var(--accent-contrast)]"
                              : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div className="relative flex-1 sm:max-w-[200px]">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search users…"
                        aria-label="Search users"
                        className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/60 focus:border-[var(--accent-primary)] focus:outline-none"
                      />
                    </div>
                  </div>

                  {filteredUsers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
                      No users match the current filter.
                    </div>
                  ) : (
                    <ul className="space-y-2.5">
                      {filteredUsers.map((user) => {
                        const isSelf = user.playerId === currentPlayerId;
                        const isConfirming =
                          confirmDeleteUserId === user.playerId;
                        return (
                          <li
                            key={user.playerId}
                            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3.5 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="truncate font-semibold text-[var(--text-primary)]">
                                    {user.displayName}
                                  </span>
                                  {user.username && (
                                    <span className="font-mono text-[11px] text-[var(--accent-primary)]">
                                      @{user.username}
                                    </span>
                                  )}
                                  {user.role === "admin" && (
                                    <span className="inline-flex items-center gap-0.5 rounded-full border border-[var(--accent-primary)]/45 bg-[var(--accent-primary)]/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--accent-primary)]">
                                      <Shield className="h-2.5 w-2.5" />
                                      Admin
                                    </span>
                                  )}
                                  {user.accountKind === "guest" && (
                                    <span className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                                      <User className="h-2.5 w-2.5" />
                                      Guest
                                    </span>
                                  )}
                                  {isSelf && (
                                    <span className="text-[10px] text-[var(--text-muted)]">
                                      (You)
                                    </span>
                                  )}
                                </div>
                                <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                                  {user.matchesPlayed} match
                                  {user.matchesPlayed === 1 ? "" : "es"} ·{" "}
                                  {user.presetCount} preset
                                  {user.presetCount === 1 ? "" : "s"} · Joined{" "}
                                  {new Date(user.createdAt).toLocaleDateString()}
                                </p>
                              </div>

                              {!isSelf && !isConfirming && (
                                <div className="flex items-center gap-1.5">
                                  {user.accountKind === "registered" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void onSetRole(
                                          user.playerId,
                                          user.role === "admin"
                                            ? "user"
                                            : "admin"
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]/50 hover:text-[var(--accent-primary)]"
                                    >
                                      {user.role === "admin" ? (
                                        <>
                                          <ShieldOff className="h-3 w-3" />
                                          <span>Demote</span>
                                        </>
                                      ) : (
                                        <>
                                          <Shield className="h-3 w-3 text-[var(--accent-primary)]" />
                                          <span>Make Admin</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteUserId(user.playerId);
                                      setAlsoDeletePresets(true);
                                    }}
                                    aria-label={`Delete user ${user.username ?? user.displayName}`}
                                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-1.5 text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                            </div>

                            {isConfirming && (
                              <div className="mt-3 space-y-2 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 p-3">
                                <p className="font-semibold text-[var(--status-danger)]">
                                  Delete {user.username ? `@${user.username}` : user.displayName}?
                                </p>
                                <label className="flex items-center gap-2 text-[11px] text-[var(--text-primary)]">
                                  <input
                                    type="checkbox"
                                    checked={alsoDeletePresets}
                                    onChange={(e) =>
                                      setAlsoDeletePresets(e.target.checked)
                                    }
                                    className="h-3.5 w-3.5 accent-[var(--status-danger)]"
                                  />
                                  <span>
                                    Also delete user&apos;s custom presets (
                                    {user.presetCount})
                                  </span>
                                </label>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(null)}
                                    className="rounded-lg px-2.5 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmDeleteUserId(null);
                                      void onDeleteUser(
                                        user.playerId,
                                        alsoDeletePresets
                                      );
                                    }}
                                    className="rounded-lg bg-[var(--status-danger)] px-3 py-1 text-[11px] font-bold text-white"
                                  >
                                    Confirm Delete
                                  </button>
                                </div>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              ) : customPresets.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-xs text-[var(--text-muted)]">
                  No custom presets exist right now.
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {customPresets.map((preset) => {
                    const isConfirming = confirmDeletePresetId === preset.id;
                    return (
                      <li
                        key={preset.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65 p-3.5 text-xs"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-[var(--text-primary)]">
                              {preset.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                              By{" "}
                              <span className="font-medium text-[var(--text-primary)]">
                                {preset.authorDisplayName ?? "Unknown"}
                              </span>
                              {preset.shareCode && (
                                <>
                                  {" "}
                                  · Code:{" "}
                                  <span className="font-mono font-bold text-[var(--accent-primary)]">
                                    {preset.shareCode}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>

                          {!isConfirming && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePresetId(preset.id)}
                              aria-label={`Delete preset ${preset.name}`}
                              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-semibold text-[var(--text-muted)] transition hover:border-[var(--status-danger)]/50 hover:text-[var(--status-danger)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          )}
                        </div>

                        {isConfirming && (
                          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2">
                            <span className="font-semibold text-[var(--status-danger)]">
                              Delete this custom preset?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePresetId(null)}
                                className="rounded-lg px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeletePresetId(null);
                                  void onDeletePreset(preset.id);
                                }}
                                className="rounded-lg bg-[var(--status-danger)] px-2.5 py-1 text-[11px] font-bold text-white"
                              >
                                Confirm
                              </button>
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
