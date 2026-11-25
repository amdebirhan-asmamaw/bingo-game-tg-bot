"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import {
  getRecentWithdrawalUpdate,
  useCreateWithdrawalMutation,
  useWalletQuery,
} from "../wallet.queries";
import { walletStorage } from "../wallet-storage";
import type { WithdrawalProvider } from "../wallet.types";

export interface WithdrawSummaryMeta {
  provider?: WithdrawalProvider;
  amount?: string;
}

export type WithdrawCard =
  | { kind: "none" }
  | ({ kind: "pending"; withdrawalId: string } & WithdrawSummaryMeta)
  | ({ kind: "approved" } & WithdrawSummaryMeta)
  | ({ kind: "rejected"; adminNote: string | null; status?: string } & WithdrawSummaryMeta);

const APPROVED_AUTO_DISMISS_MS = 8_000;
const CBE_ACCOUNT_SAVE_DEBOUNCE_MS = 400;
const CBE_ACCOUNT_PREFIX = "1000";

interface WithdrawalUpdatedPayload {
  id?: string;
  status?: string;
  adminNote?: string | null;
}

export function useWithdrawFlow(user: { id: string; phoneNumber?: string | null } | null) {
  const userId = user?.id ?? null;
  const ownPhone = toLocalEthiopianPhone(user?.phoneNumber);
  const walletQuery = useWalletQuery();
  const createWithdrawal = useCreateWithdrawalMutation();

  const [provider, setProviderState] = useState<WithdrawalProvider | null>(null);
  const [amount, setAmountState] = useState("");
  const [receiver, setReceiverState] = useState("");
  const [errors, setErrors] = useState<{ amount?: ValidationError | null; receiver?: ValidationError | null }>({});
  const [card, setCard] = useState<WithdrawCard>({ kind: "none" });
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState<ValidationError | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const cardRef = useRef(card);
  useEffect(() => {
    cardRef.current = card;
  }, [card]);

  const availableBalance = walletQuery.data?.balance ?? 0;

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
      setErrors({});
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
      setErrors((prev) => ({ ...prev, amount: null }));
      clearFinalCard();
    },
    [clearFinalCard],
  );

  const setReceiver = useCallback(
    (value: string) => {
      setReceiverState(value);
      setErrors((prev) => ({ ...prev, receiver: null }));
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

  // Realtime: final status for the tracked withdrawal (handles APPROVED/PAID/REJECTED/FAILED/REFUNDED).
  useEffect(() => {
    if (!userId) return;
    const applyUpdate = (payload: WithdrawalUpdatedPayload | null) => {
      const current = cardRef.current;
      if (current.kind !== "pending" || !payload?.id || payload.id !== current.withdrawalId) return;
      const meta: WithdrawSummaryMeta = {
        provider: current.provider,
        amount: current.amount,
      };
      if (payload.status === "APPROVED" || payload.status === "PAID") {
        haptics.notification("success");
        setCard({ kind: "approved", ...meta });
      } else if (
        payload.status === "REJECTED" ||
        payload.status === "FAILED" ||
        payload.status === "REFUNDED"
      ) {
        haptics.notification("error");
        setCard({
          kind: "rejected",
          adminNote: payload.adminNote ?? null,
          status: payload.status,
          ...meta,
        });
      }
    };

    if (cardRef.current.kind === "pending") {
      const cached = getRecentWithdrawalUpdate(cardRef.current.withdrawalId);
      if (cached) applyUpdate(cached);
    }

    return socketService.on(SOCKET_EVENTS.WITHDRAWAL_UPDATED, (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as WithdrawalUpdatedPayload | null;
      applyUpdate(payload);
    });
  }, [userId]);

  useEffect(() => {
    if (card.kind !== "approved") return;
    const timer = setTimeout(() => setCard({ kind: "none" }), APPROVED_AUTO_DISMISS_MS);
    return () => clearTimeout(timer);
  }, [card.kind]);

  const receiverError =
    provider === "TELEBIRR"
      ? validateTelebirrReceiver(receiver)
      : provider === "CBE"
        ? validateCbeReceiver(receiver)
        : null;
  // Keep Review clickable when provider is selected so inline validation errors always render.
  const canReview = Boolean(provider) && !walletQuery.isLoading && !createWithdrawal.isPending;
  const isOtherNumber = provider === "TELEBIRR" && isOtherTelebirrNumber(ownPhone, receiver);

  /** Validates the form; returns true when the password dialog may open. */
  const review = useCallback((): boolean => {
    if (!provider || walletQuery.isLoading) return false;
    const currentAmountError = validateWithdrawAmount(amount, availableBalance);
    if (currentAmountError || receiverError) {
      setErrors({ amount: currentAmountError, receiver: receiverError });
      haptics.notification("warning");
      return false;
    }
    setPassword("");
    setPasswordError(null);
    setSubmitError(null);
    setConfirmOpen(true);
    return true;
  }, [provider, walletQuery.isLoading, amount, availableBalance, receiverError]);

  const confirm = useCallback(async () => {
    if (submittingRef.current || !provider) return;
    const pwError = validatePassword(password);
    if (pwError) {
      setPasswordError(pwError);
      return;
    }
    submittingRef.current = true;
    setSubmitError(null);
    try {
      const target = receiver.trim();
      const submittedAmount = amount.trim();
      const result = await createWithdrawal.mutateAsync({
        provider,
        amount: submittedAmount,
        password,
        ...(provider === "TELEBIRR" ? { receiverPhone: target } : { receiverAccount: target }),
      });
      if (provider === "CBE" && userId) walletStorage.setCbeAccount(userId, target);
      haptics.notification("success");
      setConfirmOpen(false);
      setPassword("");
      setAmountState("");
      setCard({
        kind: "pending",
        withdrawalId: result.id,
        provider,
        amount: submittedAmount,
      });
    } catch (err) {
      haptics.notification("error");
      setSubmitError(err instanceof Error && err.message ? err.message : null);
    } finally {
      submittingRef.current = false;
    }
  }, [provider, password, receiver, amount, createWithdrawal, userId]);

  return {
    wallet: walletQuery.data ?? null,
    isWalletLoading: walletQuery.isLoading,
    availableBalance,
    provider,
    amount,
    receiver,
    ownPhone,
    isOtherNumber,
    errors,
    card,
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
    },
    closeConfirm: () => setConfirmOpen(false),
    dismissCard: () => setCard({ kind: "none" }),
    review,
    confirm,
  };
}
