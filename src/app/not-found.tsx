"use client";

import Link from "next/link";
import { Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-slate-950 p-6 text-white">
      <div className="relative z-10 flex max-w-sm flex-col items-center text-center">
        <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-3xl bg-slate-900 border border-slate-800 text-4xl shadow-xl">
          🔍
        </div>
        <h1 className="text-4xl font-black tracking-tight text-white">404</h1>
        <h2 className="mt-2 text-lg font-bold text-slate-300">Page Not Found</h2>
        <p className="mt-2 text-xs text-slate-400">
          The page or game room you requested could not be found.
        </p>

        <div className="mt-6 flex w-full flex-col gap-2">
          <Link
            href="/"
            className="flex items-center justify-center gap-2 rounded-2xl bg-blue-600 py-3 text-xs font-bold text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500 active:scale-95"
          >
            <Home className="h-4 w-4" />
            Back to Friends Bingo
          </Link>
        </div>
      </div>
    </div>
  );
}
