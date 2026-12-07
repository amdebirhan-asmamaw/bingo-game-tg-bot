import type { DepositRecord, PaymentProvider } from "../wallet.types";

/**
 * Own deposits the backend can still resume when the same user resubmits the
 * reference (it returns the existing deposit / attempt). APPROVED is not here:
 * it was already credited, and resubmitting only replays that old approval.
 */
const OWN_RESUMABLE_STATUSES: ReadonlySet<string> = new Set(["PENDING", "VERIFYING", "MANUAL_REVIEW"]);

type DepositLike = Pick<DepositRecord, "provider" | "transactionRef" | "status">;

function sameReference(provider: PaymentProvider, canonicalReference: string) {
  const ref = canonicalReference.trim().toUpperCase();
  return (d: { provider: PaymentProvider; transactionRef: string }) =>
    Boolean(ref) && d.provider === provider && d.transactionRef.trim().toUpperCase() === ref;
}

/**
 * `POST /deposits/check-ref` does not tell whose deposit holds a reference. Mobile never
 * pre-blocks: when the same user resubmits their own *unresolved* reference the backend
 * returns that deposit / attempt again. So a duplicate is the user's own, and may be
 * resubmitted, when it matches their saved verification attempt or one of their recent
 * unresolved deposits.
 */
export function isOwnDuplicateDeposit(
  provider: PaymentProvider,
  canonicalReference: string,
  savedAttempt: { provider: PaymentProvider; transactionRef: string } | null | undefined,
  recentDeposits: readonly DepositLike[],
): boolean {
  const matches = sameReference(provider, canonicalReference);
  if (savedAttempt && matches(savedAttempt)) return true;
  return recentDeposits.some((d) => matches(d) && OWN_RESUMABLE_STATUSES.has(String(d.status).toUpperCase()));
}

/** The user already deposited this reference and it was approved (credited). */
export function isOwnCreditedDeposit(
  provider: PaymentProvider,
  canonicalReference: string,
  recentDeposits: readonly DepositLike[],
): boolean {
  const matches = sameReference(provider, canonicalReference);
  return recentDeposits.some((d) => matches(d) && String(d.status).toUpperCase() === "APPROVED");
}

/** A real verification finishes well within this; older approvals are replays. */
export const REPLAY_MIN_AGE_MS = 10 * 60_000;

/**
 * `POST /deposits` returns the user's existing deposit unchanged when they resubmit a
 * reference they already deposited (no new verification, no new credit). An APPROVED
 * answer is therefore only a *new* credit if that deposit did not exist before submit.
 */
export function isReplayedDeposit(
  result: Pick<DepositRecord, "id" | "status" | "createdAt">,
  context: { submittedAtMs: number; knownDepositIds: ReadonlySet<string> },
): boolean {
  if (String(result.status).toUpperCase() !== "APPROVED") return false;
  if (result.id && context.knownDepositIds.has(result.id)) return true;
  const createdAtMs = Date.parse(result.createdAt ?? "");
  return Number.isFinite(createdAtMs) && createdAtMs < context.submittedAtMs - REPLAY_MIN_AGE_MS;
}
