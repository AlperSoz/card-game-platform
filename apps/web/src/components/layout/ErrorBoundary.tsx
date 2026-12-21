import { AlertTriangle, RotateCcw } from "lucide-react";
import { Component, type ErrorInfo, type ReactNode } from "react";
import { BRAND } from "../../config/brand.js";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  override state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Unexpected application error"
    };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[${BRAND.name}] UI ErrorBoundary caught error:`, error, info);
  }

  private handleReload = (): void => {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] px-4 py-10 text-[var(--text-primary)]">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/15 text-[#FCA5A5]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-['Space_Grotesk'] text-lg font-bold text-[var(--text-primary)]">
              Something went wrong
            </h1>
            <p className="mt-1.5 text-sm text-[var(--text-muted)]">
              {this.state.errorMessage ??
                "An unexpected error occurred while rendering this view."}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 text-sm font-semibold text-[var(--accent-contrast)] transition hover:bg-[var(--accent-hover)]"
            >
              <RotateCcw className="h-4 w-4" />
              Reload {BRAND.name}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
