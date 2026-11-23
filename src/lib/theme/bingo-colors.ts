/**
 * The one B-I-N-G-O column palette (Flutter `AppBranding` column colours).
 * Used by called balls, the caller board and the cartela header row so a ball
 * and its column always match.
 */
export const BINGO_LETTERS = ["B", "I", "N", "G", "O"] as const;
export type BingoLetter = (typeof BINGO_LETTERS)[number];

export const BINGO_COLUMN_COLORS: Readonly<Record<BingoLetter, string>> = {
  B: "#2196F3",
  I: "#E53935",
  N: "#43A047",
  G: "#8E24AA",
  O: "#FB8C00",
};

export function letterForBall(n: number): BingoLetter {
  return BINGO_LETTERS[Math.min(4, Math.max(0, Math.floor((n - 1) / 15)))];
}

export function columnColor(letterOrNumber: string | number): string {
  const letter =
    typeof letterOrNumber === "number"
      ? letterForBall(letterOrNumber)
      : (letterOrNumber.toUpperCase() as BingoLetter);
  return BINGO_COLUMN_COLORS[letter] ?? BINGO_COLUMN_COLORS.B;
}
