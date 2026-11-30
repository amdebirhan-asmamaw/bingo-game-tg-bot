"use client";

import type { CartelaPatternOverlay } from "../cartela-pattern-overlay";
import { isPatternOverlayEmpty } from "../cartela-pattern-overlay";

function cellCenter(cellIndex: number): { x: number; y: number } {
  const row = Math.floor(cellIndex / 5);
  const col = cellIndex % 5;
  return { x: col * 20 + 10, y: row * 20 + 10 };
}

/**
 * Red `#E53935` vector overlay drawn over a 5×5 cartela grid to show completed
 * lines, blocks, shapes, and corner highlights (matching mobile `CartelaPatternProgressPainter`).
 */
export function CartelaPatternOverlaySvg({ overlay }: { overlay: CartelaPatternOverlay }) {
  if (isPatternOverlayEmpty(overlay)) return null;

  const polylines = [...overlay.lines, ...overlay.shapePolylines].filter((line) => line.length >= 2);

  return (
    <svg
      viewBox="0 0 100 100"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-10 h-full w-full overflow-visible"
    >
      {overlay.squares.map((sq, idx) => {
        const inset = 1.6;
        const x = sq.minCol * 20 + inset;
        const y = sq.minRow * 20 + inset;
        const w = (sq.maxCol - sq.minCol + 1) * 20 - inset * 2;
        const h = (sq.maxRow - sq.minRow + 1) * 20 - inset * 2;
        return (
          <rect
            key={`sq-${idx}`}
            x={x}
            y={y}
            width={w}
            height={h}
            rx={3}
            fill="none"
            stroke="#E53935"
            strokeOpacity={0.9}
            strokeWidth={1.5}
          />
        );
      })}

      {overlay.cornerHighlightCells.map((cellIdx) => {
        const { x, y } = cellCenter(cellIdx);
        return (
          <circle
            key={`corner-${cellIdx}`}
            cx={x}
            cy={y}
            r={7.8}
            fill="none"
            stroke="#E53935"
            strokeOpacity={0.9}
            strokeWidth={1.5}
          />
        );
      })}

      {polylines.map((line, idx) => {
        const points = line
          .map((cellIdx) => {
            const { x, y } = cellCenter(cellIdx);
            return `${x},${y}`;
          })
          .join(" ");
        return (
          <g key={`line-${idx}`}>
            <polyline
              points={points}
              fill="none"
              stroke="rgba(0,0,0,0.16)"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polyline
              points={points}
              fill="none"
              stroke="#E53935"
              strokeOpacity={0.86}
              strokeWidth={1.4}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        );
      })}
    </svg>
  );
}
