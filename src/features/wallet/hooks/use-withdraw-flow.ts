"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/http/api-client";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { haptics } from "@/lib/telegram/haptics";
import {
  isOtherTelebirrNumber,
  toLocalEthiopianPhone,
  validateCbeReceiver,
  validatePassword,
  validateTelebirrReceiver,
  validateWithdrawAmount,
  type ValidationError,
} from "../domain/wallet-limits";
import { createIdempotencyKey } from "../wallet.api";
import { useCreateWithdrawalMutation, useWalletQuery, walletKeys } from "../wallet.queries";
import { walletStorage } from "../wallet-storage";
import type { WithdrawalProvider, WithdrawalRecord } from "../wallet.types";

export type WithdrawCard =
  | { kind: "none" }
  | { kind: "pending"; withdrawalId: string }
  | { kind: "approved" }
  | { kind: "rejected"; adminNote: string | null };

const APPROVED_AUTO_DISMISS_MS = 8_000;
const CBE_ACCOUNT_SAVE_DEBOUNCE_MS = 400;
const CBE_ACCOUNT_PREFIX = "1000";

const TERMINAL_APPROVED_STATUSES = new Set(["APPROVED", "PAID", "COMPLETED"]);
const TERMINAL_REJECTED_STATUSES = new Set(["REJECTED", "FAILED", "REFUNDED"]);

interface WithdrawalUpdatedPayload {
  id?: string;
  status?: string;
  adminNote?: string | null;
}

function isTimeoutOrNetworkError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 408 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  return err instanceof Error && (err.name === "AbortError" || err.name === "TypeError");
}

export function useWithdrawFlow(
  user: { id: string; phoneNumber?: string | null } | null,
  recentWithdrawals?: readonly WithdrawalRecord[],
) {
  const userId = user?.id ?? null;
  const ownPhone = toLocalEthiopianPhone(user?.phoneNumber);
  const queryClient = useQueryClient();
  const walletQuery = useWalletQuery();
  const createWithdrawal = useCreateWithdrawalMutation();

  const [provider, setProviderState] = useState<WithdrawalProvider | null>(null);
  const [amount, setAmountState] = useState("");
  const [receiver, setReceiverState] = useState("");
  const [touched, setTouched] = useState({ amount: false, receiver: false });
  const [errors, setErrors] = useState<{ amount?: ValidationError | null; receiver?: ValidationError | null }>({});
  const [card, setCard] = useState<WithdrawCard>({ kind: "none" });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<ValidationError | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const submittingRef = useRef(false);
  const confirmIdempotencyKeyRef = useRef<string | null>(null);
  const cardRef = useRef(card);

  const availableBalance = walletQuery.data?.balance ?? 0;

  const effectiveCard = useMemo<WithdrawCard>(() => {
    if (card.kind !== "pending" || !recentWithdrawals?.length) return card;
    const match = recentWithdrawals.find((w) => w.id === card.withdrawalId);
    if (!match) return card;
    const status = String(match.status).toUpperCase();
    if (TERMINAL_APPROVED_STATUSES.has(status)) return { kind: "approved" };
    if (TERMINAL_REJECTED_STATUSES.has(status)) {
      return { kind: "rejected", adminNote: match.adminNote ?? null };
    }
    return card;
  }, [card, recentWithdrawals]);

  useEffect(() => {
    cardRef.current = effectiveCard;
  }, [effectiveCard]);

  /** Editing the form clears any non-pending result card (matches mobile). */
  const clearFinalCard = useCallback(() => {
    if (cardRef.current.kind === "approved" || cardRef.current.kind === "rejected") {
      setCard({ kind: "none" });
    }
  }, []);

  const selectProvider = useCallback(
    (next: WithdrawalProvider | null) => {
      setProviderState(next);
      setAmountState("");
      setTouched({ amount: false, receiver: false });
      setErrors({});
      confirmIdempotencyKeyRef.current = null;
      clearFinalCard();
      if (next === "TELEBIRR") setReceiverState(ownPhone);
      else if (next === "CBE") {
        setReceiverState((userId && walletStorage.getCbeAccount(userId)) || CBE_ACCOUNT_PREFIX);
      } else setReceiverState("");
    },
    [ownPhone, userId, clearFinalCard],
  );

  const setAmount = useCallback(
    (value: string) => {
      setAmountState(value);
      setTouched((prev) => ({ ...prev, amount: true }));
      setErrors((prev) => ({ ...prev, amount: null }));
      confirmIdempotencyKeyRef.current = null;
      clearFinalCard();
    },
    [clearFinalCard],
  );

  const setReceiver = useCallback(
    (value: string) => {
      setReceiverState(value);
      setTouched((prev) => ({ ...prev, receiver: true }));
      setErrors((prev) => ({ ...prev, receiver: null }));
      confirmIdempotencyKeyRef.current = null;
      clearFinalCard();
    },
    [clearFinalCard],
  );

  // Persist the CBE payout account per user (debounced) so it is prefilled next time.
  useEffect(() => {
    if (provider !== "CBE" || !userId) return;
    const value = receiver.trim();
    if (!value || value === CBE_ACCOUNT_PREFIX) return;
    const timer = setTimeout(() => walletStorage.setCbeAccount(userId, value), CBE_ACCOUNT_SAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [provider, receiver, userId]);

  const applyTerminalStatus = useCallback((status: string, adminNote: string | null) => {
    const normalized = status.toUpperCase();
    if (TERMINAL_APPROVED_STATUSES.has(normalized)) {
      haptics.notification("success");
      setCard({ kind: "approved" });
    } else if (TERMINAL_REJECTED_STATUSES.has(normalized)) {
      haptics.notification("error");
      setCard({ kind: "rejected", adminNote });
    }
  }, []);

  // Realtime: final status for the tracked withdrawal.
  useEffect(() => {
    if (!userId) return;
    return socketService.on(SOCKET_EVENTS.WITHDRAWAL_UPDATED, (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as WithdrawalUpdatedPayload | null;
      const current = cardRef.current;
      if (current.kind !== "pending" || !payload?.id || payload.id !== current.withdrawalId) return;
      if (!payload.status) return;
      applyTerminalStatus(payload.status, payload.adminNote ?? null);
    });
  }, [userId, applyTerminalStatus]);

  useEffect(() => {
    if (effectiveCard.kind !== "approved") return;
    const timer = setTimeout(() => setCard({ kind: "none" }), APPROVED_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [effectiveCard.kind]);

  const amountError = validateWithdrawAmount(amount, availableBalance);
  const receiverError =
    provider === "TELEBIRR"
      ? validateTelebirrReceiver(receiver)
      : provider === "CBE"
        ? validateCbeReceiver(receiver)
        : null;

  /** Live inline validation errors shown once fields are touched or after review attempt. */
  const visibleErrors = useMemo(
    () => ({
      amount: errors.amount ?? (touched.amount ? amountError : null),
      receiver: errors.receiver ?? (touched.receiver ? receiverError : null),
    }),
    [errors.amount, errors.receiver, touched.amount, touched.receiver, amountError, receiverError],
  );

  const canReview = Boolean(provider) && !amountError && !receiverError && !createWithdrawal.isPending;
  const isOtherNumber = provider === "TELEBIRR" && isOtherTelebirrNumber(ownPhone, receiver);

  /** Validates the form; returns true when the password dialog may open. */
  const review = useCallback((): boolean => {
    if (!provider) return false;
    if (amountError || receiverError) {
      setTouched({ amount: true, receiver: true });
      setErrors({ amount: amountError, receiver: receiverError });
      haptics.notification("warning");
      return false;
    }
    confirmIdempotencyKeyRef.current = createIdempotencyKey("wd");
    setPassword("");
    setPasswordError(null);
    setSubmitError(null);
    setConfirmOpen(true);
    return true;
  }, [provider, amountError, receiverError]);

  const confirm = useCallback(async () => {
    if (submittingRef.current || !provider) return;
    const pwError = validatePassword(password);
    if (pwError) {
      setPasswordError(pwError);
      return;
    }
    submittingRef.current = true;
    setSubmitError(null);
    const idempotencyKey = confirmIdempotencyKeyRef.current || createIdempotencyKey("wd");
    confirmIdempotencyKeyRef.current = idempotencyKey;

    try {
      const target = receiver.trim();
      const result = await createWithdrawal.mutateAsync({
        payload: {
          provider,
          amount: amount.trim(),
          password,
          ...(provider === "TELEBIRR" ? { receiverPhone: target } : { receiverAccount: target }),
        },
        idempotencyKey,
      });
      if (provider === "CBE" && userId) walletStorage.setCbeAccount(userId, target);
      confirmIdempotencyKeyRef.current = null;
      haptics.notification("success");
      setConfirmOpen(false);
      setPassword("");
      setAmountState("");
      setTouched((prev) => ({ ...prev, amount: false }));
      setCard({ kind: "pending", withdrawalId: result.id });
    } catch (err) {
      haptics.notification("error");
      if (isTimeoutOrNetworkError(err)) {
        // Refresh balance & history in case the withdrawal committed before the timeout.
        void queryClient.invalidateQueries({ queryKey: walletKeys.all });
      }
      setSubmitError(err instanceof Error && err.message ? err.message : null);
    } finally {
      submittingRef.current = false;
    }
  }, [provider, password, receiver, amount, createWithdrawal, userId, queryClient]);

  return {
    wallet: walletQuery.data ?? null,
    isWalletLoading: walletQuery.isLoading,
    availableBalance,
    provider,
    amount,
    receiver,
    ownPhone,
    isOtherNumber,
    errors: visibleErrors,
    card: effectiveCard,
    canReview,
    isSubmitting: createWithdrawal.isPending,
    confirmOpen,
    password,
    passwordError,
    submitError,
    selectProvider,
    setAmount,
    setReceiver,
    useOwnPhone: () => setReceiver(ownPhone),
    setPassword: (value: string) => {
      setPassword(value);
      setPasswordError(null);
      setSubmitError(null);
    },
    closeConfirm: () => {
      confirmIdempotencyKeyRef.current = null;
      setConfirmOpen(false);
      setPassword("");
      setPasswordError(null);
      setSubmitError(null);
    },
    dismissCard: () => setCard({ kind: "none" }),
    review,
    confirm,
  };
}
