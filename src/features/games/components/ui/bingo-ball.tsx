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
  /** Latest / active called ball: metallic gold styling matching mobile `BingoBallBadge`. */
  highlight?: boolean;
  className?: string;
}

/** A called ball: metallic gold for the latest active call, column-coloured sphere for history. */
export const BingoBall = memo(function BingoBall({
  number,
  letter,
  size = "sm",
  highlight = false,
  className,
}: BingoBallProps) {
  const color = columnColor(letter || number);
  const s = SIZES[size];
  return (
    <div
      className={cn(
        "relative flex shrink-0 flex-col items-center justify-center rounded-full font-black shadow-md",
        s.box,
        highlight
          ? "border border-white/85 text-[#2E1065] ring-4 ring-amber-300/80 shadow-amber-400/50"
          : "text-white",
        className,
      )}
      style={{
        background: highlight
          ? "radial-gradient(circle at 32% 28%, #FFF7CC, #F5C542 48%, #C9A227 80%, #8F6B0A)"
          : `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.55), ${color} 45%, ${color} 70%, rgba(0,0,0,0.35))`,
      }}
      aria-label={`${letter || letterForBall(number)} ${number}`}
    >
      <span className={cn("leading-none opacity-90", s.letter)}>{letter || letterForBall(number)}</span>
      <span className={cn("leading-none tabular-nums", s.number)}>{number}</span>
    </div>
  );
});
