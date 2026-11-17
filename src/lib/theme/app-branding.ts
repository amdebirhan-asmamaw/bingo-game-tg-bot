/**
 * Friends Bingo brand palette — casino-inspired, player-first.
 * 1:1 parity with Flutter `app_branding.dart`.
 */
export const AppBranding = {
  brandName: "FRIENDS BINGO-ONLINE",

  // Casino Accent Colors
  gold: "#F5C542",
  goldDark: "#C9A227",
  goldAccent: "#D4A937",
  brandPurple: "#2B0A57",
  casinoPurple: "#4C1D95",
  casinoPurpleDeep: "#2E1065",
  feltGreen: "#0F3D2E",

  // Dark Theme Surfaces
  liveSurfaceDark: "#0D0A14",
  liveCardDark: "#1A1528",
  statPillDark: "#251D3A",
  borderDark: "#2D2545",

  // Warm Casino Light Theme Surfaces
  lightScaffold: "#E8E2D8",
  lightSurface: "#F3EEE6",
  lightSurfaceRaised: "#F7F3EC",
  lightSurfaceMuted: "#DDD6CA",
  lightSurfaceSubtle: "#D4CCC0",
  lightOutline: "#C4B08A",
  lightOnSurface: "#2B0A57",
  lightOnSurfaceMuted: "#4A4560",
  lightOnDisabled: "#8A8398",

  // B-I-N-G-O column palette (board + cartela marks)
  bingoB: "#2196F3",
  bingoI: "#E53935",
  bingoN: "#43A047",
  bingoG: "#8E24AA",
  bingoO: "#FB8C00",
  bingoFreeGreen: "#16A34A",

  // Latest-draw emphasis
  latestCallBorder: "#EF4444",
  latestCallGlow: "#F5C542",

  // One-away-from-win alert
  oneAwayRed: "#E53935",

  getColumnColor: (letter: string): string => {
    switch (letter.trim().toUpperCase()) {
      case "B":
        return "#2196F3";
      case "I":
        return "#E53935";
      case "N":
        return "#43A047";
      case "G":
        return "#8E24AA";
      case "O":
        return "#FB8C00";
      default:
        return "#4A4560";
    }
  },
} as const;
