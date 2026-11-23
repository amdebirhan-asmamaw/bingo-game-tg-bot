import type { Options } from "canvas-confetti";

/** Fires confetti, loading canvas-confetti only on first use (keeps it out of route bundles). */
export function fireConfetti(options: Options): void {
  if (typeof window === "undefined") return;
  void import("canvas-confetti")
    .then(({ default: confetti }) => confetti(options))
    .catch(() => {
      // decorative only
    });
}
