import { Link, type ErrorComponentProps } from "@tanstack/react-router";
import { TriangleAlert } from "lucide-react";

const FALLBACK_MESSAGE = "An unexpected error occurred. Try reloading the page.";

function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return FALLBACK_MESSAGE;
}

export function AppErrorComponent({ error }: ErrorComponentProps) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center text-ink">
      <span className="text-clay" aria-hidden="true">
        <TriangleAlert className="size-10" strokeWidth={2} />
      </span>
      <h1 className="font-display text-3xl">Something went wrong</h1>
      <p className="max-w-md text-sm break-words text-muted">{errorMessage(error)}</p>
      <button
        type="button"
        className="min-h-11 rounded-md border border-ink bg-ink px-4 text-paper"
        onClick={() => window.location.reload()}
      >
        Reload this page
      </button>
    </main>
  );
}

export function NotFoundComponent() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-paper px-6 text-center text-ink">
      <h1 className="font-display text-3xl">This page is not in the desk</h1>
      <p className="max-w-md text-sm text-muted">The dry-run replay is on the home page. Nothing was sent.</p>
      <Link
        to="/"
        className="min-h-11 rounded-md border border-ink bg-ink px-4 py-3 text-paper"
      >
        Back to the desk
      </Link>
    </main>
  );
}

export function PendingComponent() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-paper px-6 text-center text-ink">
      <h1 className="font-display text-3xl">Loading the dry-run</h1>
      <p className="max-w-md text-sm text-muted">The saved drills are loading. Nothing is sent to a model.</p>
    </main>
  );
}
