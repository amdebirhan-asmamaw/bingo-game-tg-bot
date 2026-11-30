"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Shared overlay behavior: locks page scroll while open and closes on Escape
 * (when dismissible). Used by `Modal` and `BottomSheet`.
 */
export function useOverlayBehavior(open: boolean, onClose: (() => void) | undefined, dismissible: boolean): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) onCloseRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, dismissible]);
}

interface ModalProps {
  open?: boolean;
  /** Backdrop tap / Escape. Omit (or `dismissible={false}`) for blocking overlays. */
  onClose?: () => void;
  dismissible?: boolean;
  /** `center`: always centered. `sheetOnMobile`: bottom sheet on phones, centered from `sm`. */
  placement?: "center" | "sheetOnMobile";
  /** Stacking: blocking system overlays (forced broadcast) sit above everything. */
  layer?: "modal" | "system";
  /** Panel classes (size, padding, colors). */
  className?: string;
  /** Backdrop extra classes (e.g. padding). */
  backdropClassName?: string;
  labelledBy?: string;
  children: ReactNode;
}

/**
 * Centered modal / blocking overlay: the single primitive behind the auth modal,
 * history detail, profile/security dialogs and system overlays (ban, forced broadcast).
 * For slide-up content use `BottomSheet`.
 */
export function Modal({
  open = true,
  onClose,
  dismissible = Boolean(onClose),
  placement = "center",
  layer = "modal",
  className,
  backdropClassName,
  labelledBy,
  children,
}: ModalProps) {
  useOverlayBehavior(open, onClose, dismissible);
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledBy}
      className={cn(
        "fixed inset-0 flex justify-center bg-black/75 backdrop-blur-sm animate-in fade-in-0 duration-150",
        layer === "system" ? "z-[100]" : "z-50",
        placement === "center" ? "items-center p-4" : "items-end p-0 sm:items-center sm:p-4",
        backdropClassName,
      )}
      onClick={() => {
        if (dismissible) onClose?.();
      }}
    >
      <div
        className={cn(
          "relative w-full border border-border bg-card text-foreground shadow-2xl",
          placement === "center"
            ? "rounded-3xl"
            : "rounded-t-3xl animate-in slide-in-from-bottom duration-200 sm:rounded-3xl pb-safe sm:pb-0",
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
