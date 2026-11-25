const PUBLIC_OPTIONAL_AUTH_EXACT_PATHS = new Set([
  "games",
  "games/operations/current",
  "games/time-config",
  "games/display-config",
  "games/support-config",
  "games/registration-cashback-config",
  "games/leaderboard/cartela-wins",
  "cartelas",
]);

const PUBLIC_OPTIONAL_AUTH_PREFIX_REGEXES = [
  /^games\/slots\/[^/]+$/,
  /^games\/sessions\/[^/]+\/(called-numbers|registration-state|winner-results|winner-result|chain-rounds|round-winners)$/,
  /^games\/slots\/[^/]+\/big-game\/round-winners$/,
];

/**
 * Public or OptionalJwtAuthGuard GET endpoints must still work anonymously
 * (without triggering client 401 expiry loops) if an expired session cookie fails refresh.
 */
export function isPublicOptionalAuthGetPath(joinedPath: string): boolean {
  if (PUBLIC_OPTIONAL_AUTH_EXACT_PATHS.has(joinedPath)) return true;
  return PUBLIC_OPTIONAL_AUTH_PREFIX_REGEXES.some((re) => re.test(joinedPath));
}
