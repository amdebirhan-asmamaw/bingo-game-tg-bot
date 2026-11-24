"use client";

import { Link } from "@/i18n/navigation";
import { Home } from "lucide-react";

export default function LocaleNotFound() {
  return (
    <div className="relative flex min-h-[70vh] w-full flex-col items-center justify-center p-6 text-foreground transition-colors">
      <div className="relative z-10 flex max-w-sm flex-col items-center text-center">
        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-card border border-border text-4xl shadow-md">
          🔍
        </div>
        <h1 className="text-4xl font-black tracking-tight text-foreground">404</h1>
        <h2 className="mt-2 text-lg font-bold text-foreground">Page Not Found</h2>
        <p className="mt-2 text-xs text-muted-foreground">
          The page or game room you requested could not be found.
        </p>

        <div className="mt-6 flex w-full flex-col gap-2">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-xs font-bold text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95"
          >
            <Home className="h-4 w-4" />
            Back to Friends Bingo
          </Link>
        </div>
      </div>
    </div>
  );
}
