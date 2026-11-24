"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface BigGamePremiumCardProps extends React.HTMLAttributes<HTMLDivElement> {
  compact?: boolean;
}

/**
 * Mobile-parity themed card container matching Flutter `BigGamePremiumCard`:
 * - Dark mode: Casino Purple Deep (`#2A124D`) to Live Card Dark (`#1E1435`)
 * - Light mode: Lavender (`#F3E8FF`) to Light Gold/Amber (`#FFF9E8`)
 * - Border: AppBranding.gold (`#F5C542` / `border-amber-500/45`)
 * - Glow: Subtle purple shadow
 */
export function BigGamePremiumCard({
  children,
  compact = false,
  className,
  ...props
}: BigGamePremiumCardProps) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-3xl border border-amber-500/45 dark:border-amber-400/50",
        "bg-gradient-to-br from-[#F3E8FF] via-[#FFF9E8] to-[#F3E8FF]",
        "dark:from-[#2A124D] dark:via-[#1F1435] dark:to-[#170E28]",
        "shadow-md shadow-purple-900/10 dark:shadow-purple-950/30",
        compact ? "p-3.5" : "p-4.5 sm:p-5",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
