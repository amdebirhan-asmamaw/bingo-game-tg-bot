import { memo } from "react";
import { cn } from "@/lib/utils";
import { columnColor, letterForBall } from "@/lib/theme/bingo-colors";

const SIZES = {
  sm: { box: "h-9 w-9", letter: "text-[8px]", number: "text-[13px]" },
  md: { box: "h-11 w-11", letter: "text-[9px]", number: "text-base" },
  lg: { box: "h-16 w-16", letter: "text-[11px]", number: "text-2xl" },
} as const;

interface BingoBallProps {
  number: number;
  letter?: string;
  size?: keyof typeof SIZES;
  /** Latest ball: gold halo. */
  highlight?: boolean;
  className?: string;
}

/** A called ball: column-coloured sphere, letter over number (mobile `BingoBallBadge`). */
export const BingoBall = memo(function BingoBall({ number, letter, size = "sm", highlight = false, className }: BingoBallProps) {
  const color = columnColor(letter || number);
  const s = SIZES[size];
  return (
    <div
      className={cn(
        "relative flex shrink-0 flex-col items-center justify-center rounded-full font-black text-white shadow-md",
        s.box,
        highlight && "ring-4 ring-amber-300/80 shadow-amber-400/50",
        className,
      )}
      style={{
        background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.55), ${color} 45%, ${color} 70%, rgba(0,0,0,0.35))`,
      }}
      aria-label={`${letter || letterForBall(number)} ${number}`}
    >
      <span className={cn("leading-none opacity-90", s.letter)}>{letter || letterForBall(number)}</span>
      <span className={cn("leading-none tabular-nums", s.number)}>{number}</span>
    </div>
  );
});
