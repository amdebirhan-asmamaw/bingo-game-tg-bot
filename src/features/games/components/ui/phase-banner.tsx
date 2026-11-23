import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TONES = {
  info: "border-purple-500/40 bg-purple-500/10 text-purple-900 dark:text-purple-100",
  warn: "border-amber-500/50 bg-amber-500/15 text-amber-900 dark:text-amber-100",
  danger: "border-rose-500/50 bg-rose-500/10 text-rose-900 dark:text-rose-100",
} as const;

interface PhaseBannerProps {
  tone?: keyof typeof TONES;
  title: string;
  body?: ReactNode;
  icon?: ReactNode;
  pulse?: boolean;
  action?: ReactNode;
}

/** One-line status banner used for every non-interactive game phase. */
export function PhaseBanner({ tone = "info", title, body, icon, pulse = false, action }: PhaseBannerProps) {
  return (
    <div
      role="status"
      className={cn("flex items-center gap-3 rounded-2xl border px-3.5 py-3", TONES[tone], pulse && "animate-pulse")}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-black">{title}</p>
        {body && <p className="text-[11px] opacity-80">{body}</p>}
      </div>
      {action}
    </div>
  );
}
