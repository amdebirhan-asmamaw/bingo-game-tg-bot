"use client";

import { useEffect, useRef, useState } from "react";
import { Check } from "lucide-react";
import { DABBER_OPTIONS, setSelectedDabber } from "@/lib/theme/dabber-theme";
import { useSelectedDabber } from "@/lib/theme/use-selected-dabber";
import { haptics } from "@/lib/telegram/haptics";
import { cn } from "@/lib/utils";

/**
 * Compact 18px dauber color dot with an inline 5-color popover
 * (mirrors mobile `CartelaMarkColorDropdown` in the right slot of `LiveCartelaCard`).
 */
export function DabberColorPopover() {
  const active = useSelectedDabber();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  return (
    <div ref={rootRef} className="relative flex shrink-0 items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          haptics.selection();
          setOpen((v) => !v);
        }}
        aria-label={`Dabber: ${active.name}`}
        aria-expanded={open}
        className="flex h-5 w-5 items-center justify-center rounded-full border border-border bg-card shadow-xs active:scale-95"
      >
        <span className={cn("h-3 w-3 rounded-full", active.twBg)} />
      </button>

      {open && (
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full z-30 mt-1 flex items-center gap-1.5 rounded-full border border-border bg-popover px-2 py-1 shadow-xl animate-in fade-in-0 zoom-in-95 duration-150"
        >
          {DABBER_OPTIONS.map((opt) => {
            const isSelected = opt.id === active.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  haptics.selection();
                  setSelectedDabber(opt.id);
                  setOpen(false);
                }}
                aria-label={opt.name}
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full text-white transition active:scale-95",
                  opt.twBg,
                  isSelected && "ring-2 ring-[#F5C542]",
                )}
              >
                {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
