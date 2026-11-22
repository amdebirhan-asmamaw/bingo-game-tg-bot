/** Per-user wallet persistence (pending deposit attempt, saved CBE payout account). */
import { isPaymentProvider, type PaymentProvider } from "./wallet.types";

function read(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null): void {
  try {
    if (typeof window === "undefined") return;
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // storage unavailable (private mode / blocked) — best effort only
  }
}

export interface StoredPendingAttempt {
  attemptId: string;
  provider: PaymentProvider;
  amount: string;
  transactionRef: string;
}

const pendingAttemptKey = (userId: string) => `pending_deposit_attempt_${userId}`;
const cbeAccountKey = (userId: string) => `cbe_withdraw_account_${userId}`;

export const walletStorage = {
  getPendingAttempt(userId: string): StoredPendingAttempt | null {
    const raw = read(pendingAttemptKey(userId));
    if (!raw) return null;
    const [attemptId, provider, amount, ...refParts] = raw.split("|");
    const transactionRef = refParts.join("|");
    if (!attemptId || !isPaymentProvider(provider) || !transactionRef) return null;
    return { attemptId, provider, amount: amount ?? "", transactionRef };
  },
  setPendingAttempt(userId: string, attempt: StoredPendingAttempt): void {
    write(
      pendingAttemptKey(userId),
      [attempt.attemptId, attempt.provider, attempt.amount, attempt.transactionRef].join("|"),
    );
  },
  clearPendingAttempt(userId: string): void {
    write(pendingAttemptKey(userId), null);
  },
  getCbeAccount(userId: string): string | null {
    return read(cbeAccountKey(userId));
  },
  setCbeAccount(userId: string, account: string): void {
    write(cbeAccountKey(userId), account.trim() || null);
  },
};
