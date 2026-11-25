"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getApiErrorCode } from "@/lib/http/api-client";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { haptics } from "@/lib/telegram/haptics";
import {
  isReceiptUrlInput,
  isValidTelebirrReceiptCode,
  normalizeCbeManualReceiptReference,
  normalizeDepositReceiptCode,
} from "../domain/receipt-codes";
import {
  parseCbeSmartDepositInput,
  parseTelebirrSmartDepositInput,
  type SmartDepositParseResult,
} from "../domain/smart-deposit-parsers";
import { validateDepositAmount, type ValidationError } from "../domain/wallet-limits";
import { previewTelebirrReceipt } from "../telebirr-receipt-preview";
import { walletApi } from "../wallet.api";
import {
  getRecentDepositUpdate,
  useCreateDepositMutation,
  useDepositConfigQuery,
  walletKeys,
} from "../wallet.queries";
import { walletStorage } from "../wallet-storage";
import {
  isPendingDepositVerification,
  type CreateDepositDto,
  type DepositProviderConfig,
  type PaymentProvider,
  type PendingDepositVerificationResponse,
} from "../wallet.types";

export type DepositMode = "smart" | "manual";

export interface DepositSummaryMeta {
  provider?: PaymentProvider;
  amount?: string;
  transactionRef?: string;
}

export type DepositCard =
  | { kind: "none" }
  | ({ kind: "verifying" } & DepositSummaryMeta)
  | { kind: "verificationPending"; attempt: PendingDepositVerificationResponse; retryAt: number }
  | ({ kind: "submitted"; depositId: string; transactionRef: string } & DepositSummaryMeta)
  | ({ kind: "approved" } & DepositSummaryMeta)
  | ({ kind: "underReview"; message: string } & DepositSummaryMeta)
  | ({
      kind: "rejected";
      message: string;
      hint?: ValidationError;
      retryLabel: "fix" | "tryAgain" | null;
    } & DepositSummaryMeta);

interface FieldErrors {
  amount?: ValidationError | null;
  reference?: ValidationError | null;
}

interface State {
  provider: PaymentProvider | null;
  mode: DepositMode;
  smartText: string;
  amount: string;
  reference: string;
  errors: FieldErrors;
  card: DepositCard;
  duplicate: { code: "UNDER_REVIEW" | "ALREADY_USED"; message: string } | null;
}

type Action =
  | { type: "selectProvider"; provider: PaymentProvider | null }
  | { type: "setMode"; mode: DepositMode }
  | { type: "setSmartText"; value: string }
  | { type: "setAmount"; value: string }
  | { type: "setReference"; value: string }
  | { type: "setErrors"; errors: FieldErrors }
  | { type: "setCard"; card: DepositCard }
  | { type: "setDuplicate"; duplicate: State["duplicate"] }
  | { type: "resetAfterSuccess" };

const initialState: State = {
  provider: null,
  mode: "manual",
  smartText: "",
  amount: "",
  reference: "",
  errors: {},
  card: { kind: "none" },
  duplicate: null,
};

/** Only Telebirr offers the "SMS full message" tab (matches mobile). */
export const supportsSmartDeposit = (provider: PaymentProvider | null) => provider === "TELEBIRR";

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "selectProvider":
      return {
        ...initialState,
        provider: action.provider,
        mode: supportsSmartDeposit(action.provider) ? "smart" : "manual",
        // keep an in-flight verification visible while switching providers
        card: state.card.kind === "verificationPending" ? state.card : { kind: "none" },
      };
    case "setMode":
      return { ...state, mode: action.mode, errors: {}, duplicate: null };
    case "setSmartText":
      return { ...state, smartText: action.value, errors: {} };
    case "setAmount":
      return { ...state, amount: action.value, errors: { ...state.errors, amount: null } };
    case "setReference":
      return { ...state, reference: action.value, errors: { ...state.errors, reference: null } };
    case "setErrors":
      return { ...state, errors: action.errors };
    case "setCard":
      return { ...state, card: action.card };
    case "setDuplicate":
      return { ...state, duplicate: action.duplicate };
    case "resetAfterSuccess":
      return { ...state, smartText: "", reference: "", amount: "", errors: {}, duplicate: null };
    default:
      return state;
  }
}

const APPROVED_AUTO_DISMISS_MS = 8_000;
const DEFAULT_RETRY_AFTER_SECONDS = 5;

function retryAtFrom(attempt: PendingDepositVerificationResponse): number {
  const seconds =
    Number.isFinite(attempt.retryAfterSeconds) && attempt.retryAfterSeconds > 0
      ? attempt.retryAfterSeconds
      : DEFAULT_RETRY_AFTER_SECONDS;
  return Date.now() + seconds * 1000;
}

interface DepositUpdatedPayload {
  id?: string;
  status?: string;
  transactionRef?: string;
  rejectionReason?: string | null;
}

export function useDepositFlow(userId: string | null) {
  const queryClient = useQueryClient();
  const configQuery = useDepositConfigQuery();
  const createDeposit = useCreateDepositMutation();
  const [state, dispatch] = useReducer(reducer, initialState);
  const submittingRef = useRef(false);
  const cardRef = useRef(state.card);
  useEffect(() => {
    cardRef.current = state.card;
  }, [state.card]);

  const providers = useMemo(
    () => (configQuery.data?.providers ?? []).filter((p) => p.enabled),
    [configQuery.data],
  );
  const providerConfig: DepositProviderConfig | null = useMemo(
    () => providers.find((p) => p.key === state.provider) ?? null,
    [providers, state.provider],
  );
  const telebirrConfig = configQuery.data?.telebirr ?? null;

  const settlementAccounts = useMemo(() => {
    if (!state.provider || !providerConfig) return [];
    if (state.provider === "TELEBIRR" && telebirrConfig?.accounts.length) {
      return telebirrConfig.accounts.map((a) => ({
        account: a.settlementAccount,
        receiverName: a.receiverName,
      }));
    }
    return providerConfig.settlementAccount
      ? [{ account: providerConfig.settlementAccount, receiverName: providerConfig.receiverName }]
      : [];
  }, [state.provider, providerConfig, telebirrConfig]);

  const isCbeManual = state.provider === "CBE" && providerConfig?.approvalMode === "manual";

  const smartResult: SmartDepositParseResult | null = useMemo(() => {
    if (state.mode !== "smart" || !state.smartText.trim()) return null;
    return state.provider === "CBE"
      ? parseCbeSmartDepositInput(state.smartText, providerConfig?.receiptBaseUrl ?? undefined)
      : parseTelebirrSmartDepositInput(state.smartText);
  }, [state.mode, state.smartText, state.provider, providerConfig?.receiptBaseUrl]);

  // Effective values submitted (smart tab may supply both the ref and the amount).
  const effectiveReference =
    state.mode === "smart"
      ? smartResult?.status === "success"
        ? smartResult.transactionRef
        : ""
      : state.reference;
  const smartAmount =
    state.mode === "smart" && smartResult?.status === "success" ? smartResult.amount : null;
  const effectiveAmount = smartAmount ?? state.amount;

  const validateReference = useCallback(
    (value: string): ValidationError | null => {
      const trimmed = value.trim();
      if (!trimmed) return { key: "depositReferenceRequired" };
      if (state.provider === "TELEBIRR") {
        const code = normalizeDepositReceiptCode(trimmed);
        if (code.includes("/")) return { key: "depositReceiptUrlNotAllowed" };
        if (!isValidTelebirrReceiptCode(code)) return { key: "depositReceiptCodeInvalid" };
        return null;
      }
      if (isCbeManual) {
        return normalizeCbeManualReceiptReference(trimmed, providerConfig?.receiptBaseUrl ?? undefined)
          ? null
          : { key: "depositCbeReceiptInvalid" };
      }
      return trimmed.length < 6 ? { key: "depositReferenceInvalid" } : null;
    },
    [state.provider, isCbeManual, providerConfig?.receiptBaseUrl],
  );

  /** Canonical reference used for duplicate checks. */
  const canonicalReference = useMemo(() => {
    const trimmed = effectiveReference.trim();
    if (!trimmed || validateReference(trimmed)) return null;
    if (state.provider === "TELEBIRR") return normalizeDepositReceiptCode(trimmed);
    if (isCbeManual) {
      return normalizeCbeManualReceiptReference(trimmed, providerConfig?.receiptBaseUrl ?? undefined);
    }
    return trimmed.toUpperCase();
  }, [effectiveReference, validateReference, state.provider, isCbeManual, providerConfig?.receiptBaseUrl]);

  // Debounced duplicate-reference check (backend returns OK | UNDER_REVIEW | ALREADY_USED).
  useEffect(() => {
    const provider = state.provider;
    if (!userId || !provider || !canonicalReference) {
      dispatch({ type: "setDuplicate", duplicate: null });
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      walletApi
        .checkDepositRef(provider, canonicalReference)
        .then((res) => {
          if (cancelled) return;
          dispatch({
            type: "setDuplicate",
            duplicate:
              res.code === "UNDER_REVIEW" || res.code === "ALREADY_USED"
                ? { code: res.code, message: res.message }
                : null,
          });
        })
        .catch(() => {
          if (!cancelled) dispatch({ type: "setDuplicate", duplicate: null });
        });
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [userId, state.provider, canonicalReference]);

  const markApproved = useCallback(
    (meta?: DepositSummaryMeta) => {
      if (userId) walletStorage.clearPendingAttempt(userId);
      dispatch({ type: "setCard", card: { kind: "approved", ...meta } });
      dispatch({ type: "resetAfterSuccess" });
      haptics.notification("success");
      void queryClient.invalidateQueries({ queryKey: walletKeys.all });
    },
    [queryClient, userId],
  );

  const showPendingAttempt = useCallback(
    (attempt: PendingDepositVerificationResponse, selectProviderIfEmpty = false) => {
      if (userId) {
        walletStorage.setPendingAttempt(userId, {
          attemptId: attempt.attemptId,
          provider: attempt.provider,
          amount: attempt.amount,
          transactionRef: attempt.transactionRef,
        });
      }
      if (selectProviderIfEmpty) {
        dispatch({ type: "selectProvider", provider: attempt.provider });
      }
      dispatch({
        type: "setCard",
        card: { kind: "verificationPending", attempt, retryAt: retryAtFrom(attempt) },
      });
    },
    [userId],
  );

  /** Restores a saved verification attempt on mount (GET /verification-attempts/active). */
  const restorePendingAttempt = useCallback(async () => {
    if (!userId) return;
    const stored = walletStorage.getPendingAttempt(userId);
    if (!stored) return;

    // If a realtime update arrived while navigated away, apply it immediately.
    const cachedUpdate = getRecentDepositUpdate(stored.transactionRef);
    if (cachedUpdate?.status === "APPROVED") {
      markApproved({
        provider: stored.provider,
        amount: stored.amount,
        transactionRef: stored.transactionRef,
      });
      return;
    }
    if (cachedUpdate?.status === "REJECTED") {
      walletStorage.clearPendingAttempt(userId);
      dispatch({
        type: "setCard",
        card: {
          kind: "rejected",
          message: cachedUpdate.rejectionReason || "",
          retryLabel: "fix",
          provider: stored.provider,
          amount: stored.amount,
          transactionRef: stored.transactionRef,
        },
      });
      return;
    }

    try {
      const active = await walletApi.getActiveVerificationAttempt(
        stored.provider,
        stored.transactionRef,
      );
      if (!active) {
        walletStorage.clearPendingAttempt(userId);
        if (cardRef.current.kind === "verificationPending") {
          dispatch({ type: "setCard", card: { kind: "none" } });
          void queryClient.invalidateQueries({ queryKey: walletKeys.all });
        }
        return;
      }
      showPendingAttempt(active, true);
    } catch {
      // Keep showing the saved attempt; Check Again stays available.
      dispatch({
        type: "setCard",
        card: {
          kind: "verificationPending",
          attempt: {
            verificationStatus: "pending",
            attemptId: stored.attemptId,
            code: "VERIFICATION_PENDING",
            message: "",
            retryAfterSeconds: 0,
            provider: stored.provider,
            amount: stored.amount,
            transactionRef: stored.transactionRef,
          },
          retryAt: Date.now(),
        },
      });
    }
  }, [userId, queryClient, showPendingAttempt, markApproved]);

  const handleSubmitError = useCallback(
    (err: unknown, meta?: DepositSummaryMeta) => {
      haptics.notification("error");
      const code = getApiErrorCode(err);
      const message = err instanceof Error ? err.message : "";
      if (code === "UNDER_REVIEW") {
        dispatch({ type: "setCard", card: { kind: "underReview", message, ...meta } });
        return;
      }
      if (code === "ALREADY_USED") {
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message,
            hint: { key: "depositAlreadyCreditedHint" },
            retryLabel: null,
            ...meta,
          },
        });
        return;
      }
      if (code === "VERIFICATION_UNAVAILABLE") {
        void configQuery.refetch();
        const isTelebirr = (meta?.provider ?? state.provider) === "TELEBIRR";
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: isTelebirr ? "" : message,
            hint: {
              key: isTelebirr ? "depositTelebirrBusy" : "depositVerificationTemporaryUnavailable",
            },
            retryLabel: "tryAgain",
            ...meta,
          },
        });
        return;
      }
      dispatch({
        type: "setCard",
        card: {
          kind: "rejected",
          message,
          hint: message ? undefined : { key: "depositNetworkError" },
          retryLabel: "fix",
          ...meta,
        },
      });
    },
    [configQuery, state.provider],
  );

  /** Actively triggers backend re-verification (POST /deposits/verification-attempts/:id/check). */
  const checkPendingAttempt = useCallback(async () => {
    const card = cardRef.current;
    if (card.kind !== "verificationPending" || submittingRef.current) return;
    const { attempt } = card;
    const meta: DepositSummaryMeta = {
      provider: attempt.provider,
      amount: attempt.amount,
      transactionRef: attempt.transactionRef,
    };
    submittingRef.current = true;
    dispatch({ type: "setCard", card: { kind: "verifying", ...meta } });
    try {
      const result = await walletApi.checkVerificationAttempt(attempt.attemptId);
      if (isPendingDepositVerification(result)) {
        haptics.impact("light");
        showPendingAttempt(result);
        return;
      }
      if (result.status === "APPROVED") {
        markApproved(meta);
        return;
      }
      if (result.status === "REJECTED") {
        if (userId) walletStorage.clearPendingAttempt(userId);
        haptics.notification("error");
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: result.rejectionReason || "",
            retryLabel: "fix",
            ...meta,
          },
        });
        return;
      }
      if (userId) walletStorage.clearPendingAttempt(userId);
      haptics.notification("success");
      dispatch({
        type: "setCard",
        card: {
          kind: "submitted",
          depositId: result.id,
          transactionRef: result.transactionRef,
          provider: attempt.provider,
          amount: attempt.amount,
        },
      });
    } catch (err) {
      const code = getApiErrorCode(err);
      if (code === "NOT_FOUND" || code === "ATTEMPT_EXPIRED" || code === "ATTEMPT_NOT_FOUND") {
        if (userId) walletStorage.clearPendingAttempt(userId);
        dispatch({ type: "setCard", card: { kind: "none" } });
        void queryClient.invalidateQueries({ queryKey: walletKeys.all });
        return;
      }
      handleSubmitError(err, meta);
    } finally {
      submittingRef.current = false;
    }
  }, [userId, queryClient, showPendingAttempt, markApproved, handleSubmitError]);

  const cancelPendingAttempt = useCallback(async () => {
    const card = cardRef.current;
    if (card.kind !== "verificationPending" || submittingRef.current) return;
    submittingRef.current = true;
    try {
      await walletApi.cancelVerificationAttempt(card.attempt.attemptId);
    } catch {
      // Clear local state even if backend attempt already expired/cancelled.
    } finally {
      if (userId) walletStorage.clearPendingAttempt(userId);
      dispatch({ type: "setCard", card: { kind: "none" } });
      haptics.selection();
      submittingRef.current = false;
    }
  }, [userId]);

  useEffect(() => {
    void restorePendingAttempt();
  }, [restorePendingAttempt]);

  // Realtime: resolve the tracked deposit / verification when the backend decides.
  useEffect(() => {
    if (!userId) return;
    const unsubDeposit = socketService.on(SOCKET_EVENTS.DEPOSIT_UPDATED, (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as DepositUpdatedPayload | null;
      if (!payload?.status) return;
      const card = cardRef.current;
      const matches =
        (card.kind === "submitted" &&
          (payload.id === card.depositId || payload.transactionRef === card.transactionRef)) ||
        (card.kind === "verificationPending" &&
          payload.transactionRef === card.attempt.transactionRef);
      if (!matches) return;
      const meta: DepositSummaryMeta =
        card.kind === "verificationPending"
          ? {
              provider: card.attempt.provider,
              amount: card.attempt.amount,
              transactionRef: card.attempt.transactionRef,
            }
          : {
              provider: card.provider,
              amount: card.amount,
              transactionRef: card.transactionRef,
            };
      if (payload.status === "APPROVED") {
        markApproved(meta);
      } else if (payload.status === "REJECTED") {
        walletStorage.clearPendingAttempt(userId);
        haptics.notification("error");
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: payload.rejectionReason || "",
            retryLabel: "fix",
            ...meta,
          },
        });
      }
    });

    // Fallback: if wallet:updated fires while tracking a pending verification, re-check active status.
    const unsubWallet = socketService.on(SOCKET_EVENTS.WALLET_UPDATED, () => {
      if (cardRef.current.kind === "verificationPending") {
        void restorePendingAttempt();
      }
    });

    return () => {
      unsubDeposit();
      unsubWallet();
    };
  }, [userId, markApproved, restorePendingAttempt]);

  // Approved card dismisses itself.
  useEffect(() => {
    if (state.card.kind !== "approved") return;
    const timer = setTimeout(
      () => dispatch({ type: "setCard", card: { kind: "none" } }),
      APPROVED_AUTO_DISMISS_MS,
    );
    return () => clearTimeout(timer);
  }, [state.card.kind]);

  const submit = useCallback(async () => {
    const provider = state.provider;
    if (submittingRef.current || !provider || !providerConfig) return;

    const amountError = validateDepositAmount(effectiveAmount);
    const referenceError = validateReference(effectiveReference);
    if (amountError || referenceError) {
      dispatch({ type: "setErrors", errors: { amount: amountError, reference: referenceError } });
      haptics.notification("warning");
      return;
    }

    const amount = effectiveAmount.trim();
    const trimmedRef = effectiveReference.trim();
    const summaryMeta: DepositSummaryMeta = {
      provider,
      amount,
      transactionRef: trimmedRef,
    };

    submittingRef.current = true;
    dispatch({ type: "setCard", card: { kind: "verifying", ...summaryMeta } });
    haptics.impact("medium");

    try {
      const payload: CreateDepositDto = { provider, amount, transactionRef: trimmedRef };

      if (provider === "TELEBIRR") {
        payload.transactionRef = normalizeDepositReceiptCode(trimmedRef);
        summaryMeta.transactionRef = payload.transactionRef;
        const mode = providerConfig.approvalMode;
        if ((mode === "local" || mode === "local_with_fallback") && telebirrConfig) {
          const preview = await previewTelebirrReceipt(payload.transactionRef, amount, telebirrConfig);
          if (preview.status === "valid" && preview.receipt) {
            payload.receiptParseStatus = "parsed";
            payload.clientReceipt = preview.receipt;
          } else if (preview.status === "previewUnavailable") {
            payload.receiptParseStatus = "unavailable";
          } else {
            const referenceErrorFromPreview: ValidationError =
              preview.status === "amountMismatch"
                ? preview.settledAmount
                  ? {
                      key: "depositAmountMismatchSettled",
                      values: { settledAmount: preview.settledAmount },
                    }
                  : { key: "depositAmountMismatch" }
                : preview.status === "receiverMismatch"
                  ? { key: "depositReceiverMismatch" }
                  : { key: "depositReceiptInvalid" };
            dispatch({ type: "setCard", card: { kind: "none" } });
            dispatch({
              type: "setErrors",
              errors:
                preview.status === "amountMismatch"
                  ? { amount: referenceErrorFromPreview }
                  : { reference: referenceErrorFromPreview },
            });
            haptics.notification("error");
            return;
          }
        }
      } else if (provider === "CBE" && isCbeManual) {
        // Official receipt URLs are sent raw; the backend extracts and verifies the token.
        payload.transactionRef = isReceiptUrlInput(trimmedRef)
          ? trimmedRef
          : (normalizeCbeManualReceiptReference(trimmedRef, providerConfig.receiptBaseUrl ?? undefined) ??
            trimmedRef);
        summaryMeta.transactionRef = payload.transactionRef;
      } else {
        payload.transactionRef = trimmedRef.toUpperCase();
        summaryMeta.transactionRef = payload.transactionRef;
      }

      const result = await createDeposit.mutateAsync(payload);

      if (isPendingDepositVerification(result)) {
        haptics.impact("light");
        showPendingAttempt(result);
        return;
      }
      if (result.status === "APPROVED") {
        markApproved(summaryMeta);
        return;
      }
      if (result.status === "REJECTED") {
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: result.rejectionReason || "",
            retryLabel: "fix",
            ...summaryMeta,
          },
        });
        return;
      }
      haptics.notification("success");
      dispatch({
        type: "setCard",
        card: {
          kind: "submitted",
          depositId: result.id,
          transactionRef: result.transactionRef,
          provider,
          amount,
        },
      });
      dispatch({ type: "resetAfterSuccess" });
    } catch (err) {
      handleSubmitError(err, summaryMeta);
    } finally {
      submittingRef.current = false;
    }
  }, [
    state.provider,
    providerConfig,
    telebirrConfig,
    effectiveAmount,
    effectiveReference,
    validateReference,
    isCbeManual,
    createDeposit,
    showPendingAttempt,
    markApproved,
    handleSubmitError,
  ]);

  // Keep submit enabled whenever a provider is chosen (and not busy/duplicate)
  // so clicking Submit always surfaces inline amount/reference validation errors.
  const canSubmit =
    Boolean(state.provider) &&
    state.card.kind !== "verifying" &&
    state.card.kind !== "underReview" &&
    state.duplicate === null;

  return {
    state,
    providers,
    providerConfig,
    telebirrConfig,
    settlementAccounts,
    smartResult,
    smartAmount,
    isCbeManual,
    canSubmit,
    isSubmitting: state.card.kind === "verifying",
    configQuery,
    selectProvider: (provider: PaymentProvider | null) => dispatch({ type: "selectProvider", provider }),
    setMode: (mode: DepositMode) => dispatch({ type: "setMode", mode }),
    setSmartText: (value: string) => dispatch({ type: "setSmartText", value }),
    setAmount: (value: string) => dispatch({ type: "setAmount", value }),
    setReference: (value: string) => dispatch({ type: "setReference", value }),
    dismissCard: () => dispatch({ type: "setCard", card: { kind: "none" } }),
    checkAgain: checkPendingAttempt,
    cancelAttempt: cancelPendingAttempt,
    submit,
  };
}
