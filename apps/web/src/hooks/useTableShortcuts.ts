import { useEffect } from "react";

export interface TableShortcutHandlers {
  disabled?: boolean | undefined;
  onToggleMute?: (() => void) | undefined;
  onToggleChat?: (() => void) | undefined;
  onToggleLog?: (() => void) | undefined;
  onToggleShortcuts?: (() => void) | undefined;
  onEscape?: (() => void) | undefined;
  onConfirm?: (() => void) | undefined;
  onKey?: ((lowerKey: string, event: KeyboardEvent) => boolean) | undefined;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") {
    return true;
  }
  return target.isContentEditable;
}

export function useTableShortcuts(handlers: TableShortcutHandlers): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;

      const lower = event.key.toLowerCase();

      if (event.key === "Escape" && handlers.onEscape) {
        handlers.onEscape();
        return;
      }

      if (handlers.disabled) return;

      if (lower === "m" && handlers.onToggleMute) {
        event.preventDefault();
        handlers.onToggleMute();
        return;
      }
      if (lower === "t" && handlers.onToggleChat) {
        event.preventDefault();
        handlers.onToggleChat();
        return;
      }
      if (lower === "l" && handlers.onToggleLog) {
        event.preventDefault();
        handlers.onToggleLog();
        return;
      }
      if (event.key === "?" && handlers.onToggleShortcuts) {
        event.preventDefault();
        handlers.onToggleShortcuts();
        return;
      }

      if (
        (event.key === "Enter" || event.key === " ") &&
        handlers.onConfirm
      ) {
        // Avoid double-triggering focused native buttons
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        handlers.onConfirm();
        return;
      }

      if (handlers.onKey && handlers.onKey(lower, event)) {
        event.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handlers]);
}
