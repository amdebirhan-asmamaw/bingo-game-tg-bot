"use client";

import { useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  subtitle?: ReactNode;
  headerRight?: ReactNode;
  /** Prevent dismissal while an async confirm/submit is running. */
  dismissible?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Mobile-native slide-up bottom sheet (mirrors Flutter `showModalBottomSheet`
 * with drag handle, backdrop dismiss, Escape key support, and safe-area inset).
 */
export function BottomSheet({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  dismissible = true,
  className,
  children,
}: BottomSheetProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, dismissible, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/65 backdrop-blur-[2px] animate-in fade-in-0 duration-150"
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (dismissible) onClose();
      }}
    >
      <div
        className={cn(
          "mx-auto flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border-x border-t border-border bg-card shadow-2xl animate-in slide-in-from-bottom duration-200 pb-safe",
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <span className="h-1 w-10 rounded-full bg-muted-foreground/35" aria-hidden />
        </div>

        {(title || headerRight) && (
          <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 pt-1 pb-2.5">
            <div className="min-w-0">
              {title && <div className="truncate text-sm font-black text-foreground">{title}</div>}
              {subtitle && <div className="truncate text-[11px] text-muted-foreground">{subtitle}</div>}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {headerRight}
              {dismissible && (
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close"
                  className="flex h-7 w-7 items-center justify-center rounded-full border border-border bg-surface-raised text-muted-foreground active:scale-95"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        <div className="overflow-y-auto overscroll-contain px-4 py-3">{children}</div>
      </div>
    </div>
  );
}
