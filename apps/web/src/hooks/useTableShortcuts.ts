import { useEffect, useRef } from "react";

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
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const h = handlersRef.current;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (isEditableTarget(event.target)) return;

      const lower = event.key.toLowerCase();

      if (event.key === "Escape" && h.onEscape) {
        h.onEscape();
        return;
      }

      if (h.disabled) return;

      if (lower === "m" && h.onToggleMute) {
        event.preventDefault();
        h.onToggleMute();
        return;
      }
      if (lower === "t" && h.onToggleChat) {
        event.preventDefault();
        h.onToggleChat();
        return;
      }
      if (lower === "l" && h.onToggleLog) {
        event.preventDefault();
        h.onToggleLog();
        return;
      }
      if (event.key === "?" && h.onToggleShortcuts) {
        event.preventDefault();
        h.onToggleShortcuts();
        return;
      }

      if ((event.key === "Enter" || event.key === " ") && h.onConfirm) {
        if (event.target instanceof HTMLButtonElement) return;
        event.preventDefault();
        h.onConfirm();
        return;
      }

      if (h.onKey && h.onKey(lower, event)) {
        event.preventDefault();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
