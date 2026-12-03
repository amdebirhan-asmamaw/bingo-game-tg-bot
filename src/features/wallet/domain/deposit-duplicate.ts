import type { DepositRecord, PaymentProvider } from "../wallet.types";

/** Deposit statuses the backend returns idempotently for the same user + provider + reference. */
const OWN_RESUMABLE_STATUSES: ReadonlySet<string> = new Set(["PENDING", "VERIFYING", "MANUAL_REVIEW", "APPROVED"]);

/**
 * `POST /deposits/check-ref` does not tell whose deposit holds a reference. Mobile never
 * pre-blocks: when the same user resubmits their own reference the backend returns that
 * deposit / attempt again. So a duplicate is the user's own when it matches their saved
 * verification attempt or one of their recent unresolved/approved deposits.
 */
export function isOwnDuplicateDeposit(
  provider: PaymentProvider,
  canonicalReference: string,
  savedAttempt: { provider: PaymentProvider; transactionRef: string } | null | undefined,
  recentDeposits: readonly Pick<DepositRecord, "provider" | "transactionRef" | "status">[],
): boolean {
  const ref = canonicalReference.trim().toUpperCase();
  if (!ref) return false;
  const sameRef = (value: string) => value.trim().toUpperCase() === ref;
  if (savedAttempt && savedAttempt.provider === provider && sameRef(savedAttempt.transactionRef)) return true;
  return recentDeposits.some(
    (d) => d.provider === provider && sameRef(d.transactionRef) && OWN_RESUMABLE_STATUSES.has(String(d.status).toUpperCase()),
  );
}
