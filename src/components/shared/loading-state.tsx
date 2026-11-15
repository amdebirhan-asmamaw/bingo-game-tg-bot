import type { ReactNode } from "react";

import { AppIcon } from "@/config/app-icon";
import { cn } from "@/lib/utils";

type LoadingStateProps = {
  label?: ReactNode;
  description?: ReactNode;
  fullPage?: boolean;
  className?: string;
};

export function LoadingState({
  label = "Loading...",
  description,
  fullPage = false,
  className,
}: LoadingStateProps) {
  const content = (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-col items-center justify-center p-8 text-center animate-in fade-in-50 duration-700",
        fullPage ? "w-full max-w-sm" : "min-h-[280px] w-full",
        className,
      )}
    >
      <div className="relative flex flex-col items-center gap-8">
        {/* Engaging Logo Animation */}
        <div className="relative flex items-center justify-center">
          {/* Ambient outer glow that pulses */}
          <div className="absolute inset-0 rounded-full bg-primary/20 blur-2xl animate-[pulse_3s_ease-in-out_infinite]" />

          {/* Spinning rings for a technical/loading feel */}
          <div className="absolute -inset-6 rounded-full border-[1.5px] border-primary/20 border-t-primary/60 animate-[spin_2s_linear_infinite]" />
          <div className="absolute -inset-4 rounded-full border-[1px] border-primary/10 border-b-primary/40 animate-[spin_3s_linear_infinite_reverse]" />

          {/* The Logo Container */}
          <div className="relative z-10 flex size-16 rounded-full items-center justify-center border border-border/40 bg-background/80">
            <AppIcon className="size-full opacity-90 animate-[pulse_2s_ease-in-out_infinite]" />
          </div>
        </div>

        {/* Status Typography */}
        <div className="space-y-2 animate-in slide-in-from-bottom-4 duration-700 fade-in-0 fill-mode-both">
          <p className="text-base font-semibold tracking-tight text-foreground">
            {label}
          </p>
          {description && (
            <p className="text-sm text-muted-foreground max-w-[280px] leading-relaxed mx-auto">
              {description}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  if (fullPage) {
    return (
      <div className="flex min-h-[100dvh] w-full items-center justify-center bg-background/80 backdrop-blur-sm fixed inset-0 z-50">
        {content}
      </div>
    );
  }

  return content;
}
