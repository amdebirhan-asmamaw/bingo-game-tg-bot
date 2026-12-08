"use client";

import { useCallback, useEffect, useMemo, useReducer, useRef } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError, getApiErrorCode } from "@/lib/http/api-client";
import { socketService } from "@/lib/socket/socket-service";
import { SOCKET_EVENTS } from "@/lib/socket/socket-events";
import { haptics } from "@/lib/telegram/haptics";
import {
  isReceiptUrlInput,
  isValidGenericReceiptReference,
  isValidTelebirrReceiptCode,
  normalizeCbeAutoReceiptReference,
  normalizeCbeManualReceiptReference,
  normalizeDepositReceiptCode,
} from "../domain/receipt-codes";
import {
  parseCbeSmartDepositInput,
  parseTelebirrSmartDepositInput,
  type SmartDepositParseResult,
} from "../domain/smart-deposit-parsers";
import { isOwnCreditedDeposit, isOwnDuplicateDeposit, isReplayedDeposit } from "../domain/deposit-duplicate";
import { validateDepositAmount, type ValidationError } from "../domain/wallet-limits";
import { previewTelebirrReceipt } from "../telebirr-receipt-preview";
import { createIdempotencyKey, walletApi } from "../wallet.api";
import { useCreateDepositMutation, useDepositConfigQuery, walletKeys } from "../wallet.queries";
import { walletStorage } from "../wallet-storage";
import {
  isPaymentProvider,
  isPendingDepositVerification,
  type CreateDepositDto,
  type DepositProviderConfig,
  type DepositRecord,
  type PaymentProvider,
  type PendingDepositVerificationResponse,
} from "../wallet.types";

export type DepositMode = "smart" | "manual";

export interface DepositSummaryMeta {
  provider?: PaymentProvider | null;
  amount?: string;
  transactionRef?: string;
}

export type DepositCard =
  | { kind: "none" }
  | { kind: "verifying" }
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

interface TouchedFields {
  amount: boolean;
  reference: boolean;
}

interface State {
  provider: PaymentProvider | null;
  mode: DepositMode;
  smartText: string;
  amount: string;
  reference: string;
  touched: TouchedFields;
  errors: FieldErrors;
  card: DepositCard;
  isChecking: boolean;
  isCancelling: boolean;
  /** `own`: the reference is this user's own deposit/attempt — informational, never blocks. */
  /**
   * `own`: the user's own unresolved deposit (resubmitting resumes it).
   * `credited`: the user's own deposit that was already approved and credited.
   */
  duplicate: {
    code: "UNDER_REVIEW" | "ALREADY_USED";
    message: string;
    own: boolean;
    credited?: boolean;
  } | null;
}

type Action =
  | { type: "selectProvider"; provider: PaymentProvider | null }
  | { type: "setMode"; mode: DepositMode; prefillAmount?: string; prefillReference?: string }
  | { type: "setSmartText"; value: string }
  | { type: "setAmount"; value: string }
  | { type: "setReference"; value: string }
  | { type: "setErrors"; errors: FieldErrors; touchAll?: boolean }
  | { type: "setCard"; card: DepositCard }
  | { type: "setChecking"; value: boolean }
  | { type: "setCancelling"; value: boolean }
  | { type: "setDuplicate"; duplicate: State["duplicate"] }
  | { type: "prefillFromCancelled"; provider: PaymentProvider; amount: string; reference: string }
  | { type: "prefillFromRejected"; provider: PaymentProvider; amount: string; reference: string }
  | { type: "resetAfterSuccess" };

const initialState: State = {
  provider: null,
  mode: "manual",
  smartText: "",
  amount: "",
  reference: "",
  touched: { amount: false, reference: false },
  errors: {},
  card: { kind: "none" },
  isChecking: false,
  isCancelling: false,
  duplicate: null,
};

/** Only Telebirr offers the "SMS full message" tab (matches mobile). */
export const supportsSmartDeposit = (provider: PaymentProvider | null) => provider === "TELEBIRR";

function clearTransientCardOnEdit(card: DepositCard): DepositCard {
  if (card.kind === "underReview" || card.kind === "rejected") {
    return { kind: "none" };
  }
  return card;
}

function prefillManualRetryState(
  state: State,
  action: { provider: PaymentProvider; amount: string; reference: string },
): State {
  return {
    ...state,
    provider: action.provider,
    mode: "manual",
    smartText: "",
    amount: action.amount,
    reference: action.reference,
    touched: { amount: false, reference: false },
    errors: {},
    duplicate: null,
    card: { kind: "none" },
  };
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case "selectProvider":
      return {
        ...initialState,
        provider: action.provider,
        mode: supportsSmartDeposit(action.provider) ? "smart" : "manual",
        // Keep an in-flight verification visible while switching providers.
        card: state.card.kind === "verificationPending" ? state.card : { kind: "none" },
        isChecking: state.card.kind === "verificationPending" ? state.isChecking : false,
        isCancelling: state.card.kind === "verificationPending" ? state.isCancelling : false,
      };
    case "setMode":
      return {
        ...state,
        mode: action.mode === "smart" && !supportsSmartDeposit(state.provider) ? "manual" : action.mode,
        ...(action.prefillAmount !== undefined ? { amount: action.prefillAmount } : {}),
        ...(action.prefillReference !== undefined ? { reference: action.prefillReference } : {}),
        touched: { amount: false, reference: false },
        errors: {},
        duplicate: null,
        card: clearTransientCardOnEdit(state.card),
      };
    case "setSmartText":
      return {
        ...state,
        smartText: action.value,
        touched: { ...state.touched, reference: action.value.trim().length > 0 },
        errors: {},
        card: clearTransientCardOnEdit(state.card),
      };
    case "setAmount":
      return {
        ...state,
        amount: action.value,
        touched: { ...state.touched, amount: true },
        errors: { ...state.errors, amount: null },
        card: clearTransientCardOnEdit(state.card),
      };
    case "setReference":
      return {
        ...state,
        reference: action.value,
        touched: { ...state.touched, reference: true },
        errors: { ...state.errors, reference: null },
        card: clearTransientCardOnEdit(state.card),
      };
    case "setErrors":
      return {
        ...state,
        errors: action.errors,
        ...(action.touchAll ? { touched: { amount: true, reference: true } } : {}),
      };
    case "setCard":
      return { ...state, card: action.card };
    case "setChecking":
      return { ...state, isChecking: action.value };
    case "setCancelling":
      return { ...state, isCancelling: action.value };
    case "setDuplicate":
      return { ...state, duplicate: action.duplicate };
    case "prefillFromCancelled":
    case "prefillFromRejected":
      return prefillManualRetryState(state, action);
    case "resetAfterSuccess":
      return {
        ...state,
        smartText: "",
        reference: "",
        amount: "",
        touched: { amount: false, reference: false },
        errors: {},
        duplicate: null,
      };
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

function isTimeoutOrTransientError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.status === 408 || err.status === 502 || err.status === 503 || err.status === 504;
  }
  return err instanceof Error && (err.name === "AbortError" || err.name === "TypeError");
}

function matchDepositRecord(
  deposits: DepositRecord[],
  criteria: { depositId?: string; provider?: PaymentProvider | null; transactionRef?: string },
): DepositRecord | undefined {
  const normalizedTargetRef = criteria.transactionRef?.trim().toUpperCase();
  return deposits.find((item) => {
    if (criteria.depositId && item.id === criteria.depositId) return true;
    if (!normalizedTargetRef) return false;
    const sameRef = item.transactionRef.trim().toUpperCase() === normalizedTargetRef;
    const sameProvider = !criteria.provider || item.provider === criteria.provider;
    return sameRef && sameProvider;
  });
}

interface DepositUpdatedPayload {
  id?: string;
  provider?: string;
  amount?: string;
  status?: string;
  transactionRef?: string;
  rejectionReason?: string | null;
}

/** Ids of deposits already known before a submit: the duplicate check's list plus cached history pages. */
function collectKnownDepositIds(queryClient: QueryClient, seen: ReadonlySet<string>): Set<string> {
  const ids = new Set(seen);
  for (const [, data] of queryClient.getQueriesData<{ items?: DepositRecord[] }>({
    queryKey: walletKeys.depositsAll(),
  })) {
    data?.items?.forEach((d) => d.id && ids.add(d.id));
  }
  return ids;
}

export function useDepositFlow(userId: string | null) {
  const queryClient = useQueryClient();
  const configQuery = useDepositConfigQuery();
  const createDeposit = useCreateDepositMutation();
  const [state, dispatch] = useReducer(reducer, initialState);

  const submittingRef = useRef(false);
  /** Deposit ids the user already had: an APPROVED answer for one of these is a replay. */
  const knownDepositIdsRef = useRef<Set<string>>(new Set());
  const checkingRef = useRef(false);
  const cancellingRef = useRef(false);
  const idempotencyKeyRef = useRef<string | null>(null);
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

  // If admin disables the currently selected provider while open, return cleanly to provider picker.
  useEffect(() => {
    if (
      state.provider &&
      configQuery.data &&
      !providers.some((p) => p.key === state.provider)
    ) {
      dispatch({ type: "selectProvider", provider: null });
    }
  }, [state.provider, configQuery.data, providers]);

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
      if (state.provider === "CBE") {
        return normalizeCbeAutoReceiptReference(trimmed, providerConfig?.receiptBaseUrl ?? undefined)
          ? null
          : { key: "depositCbeReceiptInvalid" };
      }
      return isValidGenericReceiptReference(trimmed) ? null : { key: "depositReferenceInvalid" };
    },
    [state.provider, isCbeManual, providerConfig?.receiptBaseUrl],
  );

  /** Live inline validation errors (shown once a field is touched or after submit attempt). */
  const visibleErrors: FieldErrors = useMemo(() => {
    const liveAmountError =
      state.touched.amount || Boolean(smartAmount) ? validateDepositAmount(effectiveAmount) : null;
    const liveRefError =
      state.mode === "manual" && state.touched.reference
        ? validateReference(effectiveReference)
        : null;
    return {
      amount: state.errors.amount ?? liveAmountError,
      reference: state.errors.reference ?? liveRefError,
    };
  }, [
    state.touched.amount,
    state.touched.reference,
    state.mode,
    state.errors.amount,
    state.errors.reference,
    smartAmount,
    effectiveAmount,
    effectiveReference,
    validateReference,
  ]);

  /** Canonical reference used for duplicate checks and backend recovery. */
  const canonicalReference = useMemo(() => {
    const trimmed = effectiveReference.trim();
    if (!trimmed || validateReference(trimmed)) return null;
    if (state.provider === "TELEBIRR") return normalizeDepositReceiptCode(trimmed);
    if (isCbeManual) {
      return normalizeCbeManualReceiptReference(trimmed, providerConfig?.receiptBaseUrl ?? undefined);
    }
    if (state.provider === "CBE") {
      return normalizeCbeAutoReceiptReference(trimmed, providerConfig?.receiptBaseUrl ?? undefined);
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
        .then(async (res) => {
          if (cancelled) return;
          if (res.code !== "UNDER_REVIEW" && res.code !== "ALREADY_USED") {
            dispatch({ type: "setDuplicate", duplicate: null });
            return;
          }
          const recent = await walletApi
            .getMyDeposits(1, 20)
            .then((page) => page.items)
            .catch(() => [] as DepositRecord[]);
          if (cancelled) return;
          recent.forEach((d) => d.id && knownDepositIdsRef.current.add(d.id));
          const own = isOwnDuplicateDeposit(
            provider,
            canonicalReference,
            walletStorage.getPendingAttempt(userId),
            recent,
          );
          const credited = !own && isOwnCreditedDeposit(provider, canonicalReference, recent);
          dispatch({
            type: "setDuplicate",
            duplicate: { code: res.code, message: res.message, own, credited },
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
      idempotencyKeyRef.current = null;
      haptics.notification("success");
      void queryClient.invalidateQueries({ queryKey: walletKeys.all });
    },
    [queryClient, userId],
  );

  const showPendingAttempt = useCallback(
    (attempt: PendingDepositVerificationResponse) => {
      if (userId) {
        walletStorage.setPendingAttempt(userId, {
          attemptId: attempt.attemptId,
          provider: attempt.provider,
          amount: attempt.amount,
          transactionRef: attempt.transactionRef,
        });
      }
      dispatch({
        type: "setCard",
        card: { kind: "verificationPending", attempt, retryAt: retryAtFrom(attempt) },
      });
    },
    [userId],
  );

  /** Reconciles a tracked deposit/attempt against recent server deposits (fallback for missed events / 404). */
  const reconcileWithRecentDeposits = useCallback(
    async (criteria: {
      depositId?: string;
      provider?: PaymentProvider | null;
      transactionRef?: string;
    }): Promise<"approved" | "rejected" | "pending" | "not_found"> => {
      try {
        const recent = await walletApi.getMyDeposits(1, 10);
        const match = matchDepositRecord(recent.items, criteria);
        if (!match) return "not_found";
        const meta: DepositSummaryMeta = {
          provider: isPaymentProvider(match.provider) ? match.provider : criteria.provider,
          amount: match.amount,
          transactionRef: match.transactionRef,
        };
        if (match.status === "APPROVED") {
          markApproved(meta);
          return "approved";
        }
        if (match.status === "REJECTED") {
          if (userId) walletStorage.clearPendingAttempt(userId);
          haptics.notification("error");
          dispatch({
            type: "setCard",
            card: {
              kind: "rejected",
              message: match.rejectionReason || "",
              retryLabel: "fix",
              ...meta,
            },
          });
          void queryClient.invalidateQueries({ queryKey: walletKeys.depositsAll() });
          return "rejected";
        }
        if (match.status === "PENDING") {
          if (userId) walletStorage.clearPendingAttempt(userId);
          dispatch({
            type: "setCard",
            card: {
              kind: "submitted",
              depositId: match.id,
              transactionRef: match.transactionRef,
              provider: meta.provider,
              amount: meta.amount,
            },
          });
          return "pending";
        }
        return "not_found";
      } catch {
        return "not_found";
      }
    },
    [markApproved, queryClient, userId],
  );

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
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: "",
            hint: { key: "depositTelebirrBusy" },
            retryLabel: "tryAgain",
            ...meta,
          },
        });
        return;
      }
      if (code === "AMOUNT_MISMATCH") {
        dispatch({
          type: "setErrors",
          errors: { amount: { key: "depositAmountMismatch" } },
        });
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message,
            hint: message ? undefined : { key: "depositAmountMismatch" },
            retryLabel: "fix",
            ...meta,
          },
        });
        return;
      }
      if (code === "SETTLEMENT_MISMATCH") {
        dispatch({
          type: "setErrors",
          errors: { reference: { key: "depositReceiverMismatch" } },
        });
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message,
            hint: message ? undefined : { key: "depositReceiverMismatch" },
            retryLabel: "fix",
            ...meta,
          },
        });
        return;
      }
      if (code === "INVALID_TRANSACTION" || code === "INVALID_RECEIPT") {
        dispatch({
          type: "setErrors",
          errors: { reference: { key: "depositReceiptInvalid" } },
        });
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message,
            hint: message ? undefined : { key: "depositReceiptInvalid" },
            retryLabel: "fix",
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
    [configQuery],
  );

  /** Restores a saved pending Verification Attempt (or cross-device pending manual Deposit) on mount. */
  const restorePendingAttempt = useCallback(async () => {
    if (!userId) return;
    const stored = walletStorage.getPendingAttempt(userId);
    if (!stored) {
      try {
        const recent = await walletApi.getMyDeposits(1, 5);
        if (cardRef.current.kind !== "none") return;
        const pendingDeposit = recent.items.find(
          (item) => item.status === "PENDING" && isPaymentProvider(item.provider),
        );
        if (pendingDeposit && isPaymentProvider(pendingDeposit.provider)) {
          const active = await walletApi
            .getActiveVerificationAttempt(
              pendingDeposit.provider,
              pendingDeposit.transactionRef,
            )
            .catch(() => null);
          if (cardRef.current.kind !== "none") return;
          if (active) {
            showPendingAttempt(active);
          } else {
            dispatch({
              type: "setCard",
              card: {
                kind: "submitted",
                depositId: pendingDeposit.id,
                transactionRef: pendingDeposit.transactionRef,
                provider: pendingDeposit.provider,
                amount: pendingDeposit.amount,
              },
            });
          }
        }
      } catch {
        // Non-blocking best-effort cross-device sync.
      }
      return;
    }

    try {
      const active = await walletApi.getActiveVerificationAttempt(
        stored.provider,
        stored.transactionRef,
      );
      if (!active) {
        // Attempt finished or expired while we were away: reconcile against deposit history first.
        const outcome = await reconcileWithRecentDeposits({
          provider: stored.provider,
          transactionRef: stored.transactionRef,
        });
        walletStorage.clearPendingAttempt(userId);
        if (outcome === "not_found" && cardRef.current.kind === "verificationPending") {
          dispatch({ type: "setCard", card: { kind: "none" } });
          void queryClient.invalidateQueries({ queryKey: walletKeys.all });
        }
        return;
      }
      showPendingAttempt(active);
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
  }, [userId, queryClient, showPendingAttempt, reconcileWithRecentDeposits]);

  /**
   * Resumes Verify.ET polling for the active Verification Attempt via
   * `POST /deposits/verification-attempts/:attemptId/check`.
   */
  const checkAgain = useCallback(async () => {
    if (!userId || checkingRef.current || cancellingRef.current) return;

    const currentCard = cardRef.current;
    const stored = walletStorage.getPendingAttempt(userId);
    const attempt =
      currentCard.kind === "verificationPending"
        ? currentCard.attempt
        : stored
          ? {
              verificationStatus: "pending" as const,
              attemptId: stored.attemptId,
              code: "VERIFICATION_PENDING" as const,
              message: "",
              retryAfterSeconds: DEFAULT_RETRY_AFTER_SECONDS,
              provider: stored.provider,
              amount: stored.amount,
              transactionRef: stored.transactionRef,
            }
          : null;

    if (!attempt) {
      await restorePendingAttempt();
      return;
    }

    const meta: DepositSummaryMeta = {
      provider: attempt.provider,
      amount: attempt.amount,
      transactionRef: attempt.transactionRef,
    };

    checkingRef.current = true;
    dispatch({ type: "setChecking", value: true });
    haptics.selection();

    try {
      const result = await walletApi.checkVerificationAttempt(attempt.attemptId);

      if (isPendingDepositVerification(result)) {
        haptics.impact("light");
        showPendingAttempt(result);
        return;
      }
      if (result.status === "APPROVED") {
        markApproved({
          provider: result.provider,
          amount: result.amount,
          transactionRef: result.transactionRef,
        });
        return;
      }
      if (result.status === "REJECTED") {
        walletStorage.clearPendingAttempt(userId);
        haptics.notification("error");
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: result.rejectionReason || "",
            retryLabel: "fix",
            provider: result.provider,
            amount: result.amount,
            transactionRef: result.transactionRef,
          },
        });
        void queryClient.invalidateQueries({ queryKey: walletKeys.depositsAll() });
        return;
      }

      walletStorage.clearPendingAttempt(userId);
      dispatch({
        type: "setCard",
        card: {
          kind: "submitted",
          depositId: result.id,
          transactionRef: result.transactionRef,
          provider: result.provider,
          amount: result.amount,
        },
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        // Attempt expired or already resolved: check recent deposits before clearing.
        const outcome = await reconcileWithRecentDeposits({
          provider: attempt.provider,
          transactionRef: attempt.transactionRef,
        });
        walletStorage.clearPendingAttempt(userId);
        if (outcome === "not_found") {
          dispatch({
            type: "setCard",
            card: {
              kind: "rejected",
              message: "",
              hint: { key: "depositAttemptExpiredHint" },
              retryLabel: "tryAgain",
              ...meta,
            },
          });
          void queryClient.invalidateQueries({ queryKey: walletKeys.all });
        }
        return;
      }

      if (isTimeoutOrTransientError(err)) {
        // Keep the attempt resumable instead of losing attemptId on a transient timeout.
        showPendingAttempt({
          ...attempt,
          code: "VERIFICATION_UNAVAILABLE",
          retryAfterSeconds: DEFAULT_RETRY_AFTER_SECONDS,
        });
        return;
      }

      // Terminal verification failure (INVALID_TRANSACTION, AMOUNT_MISMATCH, SETTLEMENT_MISMATCH, etc.)
      walletStorage.clearPendingAttempt(userId);
      handleSubmitError(err, meta);
    } finally {
      checkingRef.current = false;
      dispatch({ type: "setChecking", value: false });
    }
  }, [
    userId,
    restorePendingAttempt,
    showPendingAttempt,
    markApproved,
    reconcileWithRecentDeposits,
    queryClient,
    handleSubmitError,
  ]);

  /**
   * Cancels an in-progress Verification Attempt via
   * `POST /deposits/verification-attempts/:attemptId/cancel` so the player can
   * edit the amount or reference and resubmit immediately without waiting 15 minutes.
   */
  const cancelPendingAttempt = useCallback(async () => {
    if (!userId || cancellingRef.current || checkingRef.current) return;
    const currentCard = cardRef.current;
    if (currentCard.kind !== "verificationPending") return;

    const { attempt } = currentCard;
    cancellingRef.current = true;
    dispatch({ type: "setCancelling", value: true });
    haptics.selection();

    try {
      await walletApi.cancelVerificationAttempt(attempt.attemptId);
      walletStorage.clearPendingAttempt(userId);
      dispatch({
        type: "prefillFromCancelled",
        provider: attempt.provider,
        amount: attempt.amount,
        reference: attempt.transactionRef,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        // Already expired or resolved: reconcile first, otherwise release into form.
        const outcome = await reconcileWithRecentDeposits({
          provider: attempt.provider,
          transactionRef: attempt.transactionRef,
        });
        walletStorage.clearPendingAttempt(userId);
        if (outcome === "not_found") {
          dispatch({
            type: "prefillFromCancelled",
            provider: attempt.provider,
            amount: attempt.amount,
            reference: attempt.transactionRef,
          });
        }
        return;
      }
      handleSubmitError(err, {
        provider: attempt.provider,
        amount: attempt.amount,
        transactionRef: attempt.transactionRef,
      });
    } finally {
      cancellingRef.current = false;
      dispatch({ type: "setCancelling", value: false });
    }
  }, [userId, reconcileWithRecentDeposits, handleSubmitError]);

  useEffect(() => {
    void restorePendingAttempt();
  }, [restorePendingAttempt]);

  // Realtime: resolve tracked deposit / attempt on deposit:updated AND wallet:updated fallback.
  useEffect(() => {
    if (!userId) return;
    const unsubDeposit = socketService.on(SOCKET_EVENTS.DEPOSIT_UPDATED, (raw: unknown) => {
      const payload = (Array.isArray(raw) ? raw[0] : raw) as DepositUpdatedPayload | null;
      if (!payload?.status) return;
      const card = cardRef.current;
      const matches =
        (card.kind === "submitted" &&
          (payload.id === card.depositId ||
            (payload.transactionRef === card.transactionRef &&
              (!payload.provider || payload.provider === card.provider)))) ||
        (card.kind === "verificationPending" &&
          payload.transactionRef === card.attempt.transactionRef &&
          (!payload.provider || payload.provider === card.attempt.provider)) ||
        (card.kind === "underReview" &&
          payload.transactionRef &&
          payload.transactionRef === card.transactionRef &&
          (!payload.provider || payload.provider === card.provider));
      if (!matches) return;

      const meta: DepositSummaryMeta = {
        provider: isPaymentProvider(payload.provider)
          ? payload.provider
          : card.kind === "verificationPending"
            ? card.attempt.provider
            : card.provider,
        amount:
          payload.amount ??
          (card.kind === "verificationPending" ? card.attempt.amount : card.amount),
        transactionRef:
          payload.transactionRef ??
          (card.kind === "verificationPending" ? card.attempt.transactionRef : card.transactionRef),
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

    // Fallback (matches mobile): if wallet:updated arrives while tracking a pending deposit, reconcile.
    const unsubWallet = socketService.on(SOCKET_EVENTS.WALLET_UPDATED, () => {
      const card = cardRef.current;
      if (card.kind === "submitted") {
        void reconcileWithRecentDeposits({
          depositId: card.depositId,
          provider: card.provider,
          transactionRef: card.transactionRef,
        });
      } else if (card.kind === "verificationPending") {
        void reconcileWithRecentDeposits({
          provider: card.attempt.provider,
          transactionRef: card.attempt.transactionRef,
        });
      }
    });

    return () => {
      unsubDeposit();
      unsubWallet();
    };
  }, [userId, markApproved, reconcileWithRecentDeposits]);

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
      dispatch({
        type: "setErrors",
        errors: { amount: amountError, reference: referenceError },
        touchAll: true,
      });
      haptics.notification("warning");
      return;
    }

    submittingRef.current = true;
    dispatch({ type: "setCard", card: { kind: "verifying" } });
    haptics.impact("medium");

    const amount = effectiveAmount.trim();
    const trimmedRef = effectiveReference.trim();
    const payload: CreateDepositDto = { provider, amount, transactionRef: trimmedRef };
    let canonicalSubmittedRef = trimmedRef.toUpperCase();

    try {
      if (provider === "TELEBIRR") {
        payload.transactionRef = normalizeDepositReceiptCode(trimmedRef);
        canonicalSubmittedRef = payload.transactionRef;
        const mode = providerConfig.approvalMode;
        if ((mode === "local" || mode === "local_with_fallback") && telebirrConfig) {
          const preview = await previewTelebirrReceipt(payload.transactionRef, amount, telebirrConfig);
          if (preview.status === "valid" && preview.receipt) {
            payload.receiptParseStatus = "parsed";
            payload.clientReceipt = preview.receipt;
          } else if (preview.status === "previewUnavailable") {
            payload.receiptParseStatus = "unavailable";
          } else {
            const previewError: ValidationError =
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
                  ? { amount: previewError }
                  : { reference: previewError },
              touchAll: true,
            });
            haptics.notification("error");
            return;
          }
        }
      } else if (provider === "CBE" && isCbeManual) {
        const normalizedCbe =
          normalizeCbeManualReceiptReference(trimmedRef, providerConfig.receiptBaseUrl ?? undefined) ??
          trimmedRef;
        canonicalSubmittedRef = normalizedCbe;
        // Official receipt URLs are sent raw; the backend extracts and verifies the token.
        payload.transactionRef = isReceiptUrlInput(trimmedRef) ? trimmedRef : normalizedCbe;
      } else if (provider === "CBE") {
        const normalizedCbeAuto =
          normalizeCbeAutoReceiptReference(trimmedRef, providerConfig.receiptBaseUrl ?? undefined) ??
          trimmedRef.toUpperCase();
        payload.transactionRef = normalizedCbeAuto;
        canonicalSubmittedRef = normalizedCbeAuto;
      } else {
        payload.transactionRef = trimmedRef.toUpperCase();
        canonicalSubmittedRef = payload.transactionRef;
      }

      if (!idempotencyKeyRef.current) {
        idempotencyKeyRef.current = createIdempotencyKey("dep");
      }
      const submittedAtMs = Date.now();
      const knownDepositIds = collectKnownDepositIds(queryClient, knownDepositIdsRef.current);
      const result = await createDeposit.mutateAsync({
        payload,
        idempotencyKey: idempotencyKeyRef.current,
      });

      if (isPendingDepositVerification(result)) {
        idempotencyKeyRef.current = null;
        haptics.impact("light");
        showPendingAttempt(result);
        return;
      }
      if (isReplayedDeposit(result, { submittedAtMs, knownDepositIds })) {
        // The backend returned this user's earlier, already-credited deposit for the same
        // receipt: nothing new was credited, so don't claim "Deposit successful".
        idempotencyKeyRef.current = null;
        haptics.notification("warning");
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: "",
            hint: { key: "depositAlreadyCreditedHint" },
            retryLabel: null,
            provider: result.provider,
            amount: result.amount,
            transactionRef: result.transactionRef,
          },
        });
        void queryClient.invalidateQueries({ queryKey: walletKeys.all });
        return;
      }
      if (result.status === "APPROVED") {
        idempotencyKeyRef.current = null;
        markApproved({
          provider: result.provider,
          amount: result.amount,
          transactionRef: result.transactionRef,
        });
        return;
      }
      if (result.status === "REJECTED") {
        idempotencyKeyRef.current = null;
        dispatch({
          type: "setCard",
          card: {
            kind: "rejected",
            message: result.rejectionReason || "",
            retryLabel: "fix",
            provider: result.provider,
            amount: result.amount,
            transactionRef: result.transactionRef,
          },
        });
        return;
      }
      idempotencyKeyRef.current = null;
      haptics.notification("success");
      dispatch({
        type: "setCard",
        card: {
          kind: "submitted",
          depositId: result.id,
          transactionRef: result.transactionRef,
          provider: result.provider,
          amount: result.amount,
        },
      });
      dispatch({ type: "resetAfterSuccess" });
    } catch (err) {
      const meta: DepositSummaryMeta = {
        provider,
        amount,
        transactionRef: canonicalSubmittedRef,
      };
      // Timeout/504 recovery: the backend may have created a Verification Attempt or Deposit.
      if (isTimeoutOrTransientError(err)) {
        const active = await walletApi
          .getActiveVerificationAttempt(provider, canonicalSubmittedRef)
          .catch(() => null);
        if (active) {
          haptics.impact("light");
          showPendingAttempt(active);
          return;
        }
        const outcome = await reconcileWithRecentDeposits({
          provider,
          transactionRef: canonicalSubmittedRef,
        });
        if (outcome !== "not_found") {
          return;
        }
      }
      handleSubmitError(err, meta);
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
    reconcileWithRecentDeposits,
    handleSubmitError,
    queryClient,
  ]);

  const switchToManualFromSmart = useCallback(() => {
    const parsedRef = smartResult?.status === "success" ? smartResult.transactionRef : "";
    const parsedAmt = smartResult?.status === "success" ? (smartResult.amount ?? state.amount) : state.amount;
    dispatch({
      type: "setMode",
      mode: "manual",
      ...(parsedRef ? { prefillReference: parsedRef } : {}),
      ...(parsedAmt ? { prefillAmount: parsedAmt } : {}),
    });
  }, [smartResult, state.amount]);

  const retryFromCard = useCallback(() => {
    const current = cardRef.current;
    if (current.kind === "rejected") {
      if (current.retryLabel === "tryAgain") {
        if (
          state.provider !== null &&
          (state.reference.trim().length > 0 || state.smartText.trim().length > 0)
        ) {
          dispatch({ type: "setCard", card: { kind: "none" } });
          void submit();
          return;
        }
        if (current.provider && isPaymentProvider(current.provider)) {
          dispatch({
            type: "prefillFromRejected",
            provider: current.provider,
            amount: current.amount ?? "",
            reference: current.transactionRef ?? "",
          });
          return;
        }
      }
      if (
        current.provider &&
        isPaymentProvider(current.provider) &&
        (state.provider === null ||
          state.provider !== current.provider ||
          !state.reference.trim() ||
          !state.amount.trim())
      ) {
        dispatch({
          type: "prefillFromRejected",
          provider: current.provider,
          amount: current.amount ?? state.amount,
          reference: current.transactionRef ?? state.reference,
        });
        return;
      }
    }
    dispatch({ type: "setCard", card: { kind: "none" } });
  }, [submit, state.provider, state.reference, state.smartText, state.amount]);

  const canSubmit =
    Boolean(state.provider) &&
    Boolean(providerConfig) &&
    // Mobile parity: a pending verification / review never locks the form — resubmitting the
    // same reference resumes it server-side. Only an in-flight submit blocks.
    state.card.kind !== "verifying" &&
    effectiveReference.trim().length > 0 &&
    validateDepositAmount(effectiveAmount) === null &&
    (state.duplicate === null || state.duplicate.own);

  return {
    state,
    visibleErrors,
    providers,
    providerConfig,
    telebirrConfig,
    settlementAccounts,
    smartResult,
    smartAmount,
    isCbeManual,
    canSubmit,
    isSubmitting: state.card.kind === "verifying",
    isChecking: state.isChecking,
    isCancelling: state.isCancelling,
    configQuery,
    selectProvider: (provider: PaymentProvider | null) => {
      idempotencyKeyRef.current = null;
      dispatch({ type: "selectProvider", provider });
    },
    setMode: (mode: DepositMode) => {
      idempotencyKeyRef.current = null;
      dispatch({
        type: "setMode",
        mode: mode === "smart" && !supportsSmartDeposit(state.provider) ? "manual" : mode,
      });
    },
    switchToManualFromSmart,
    setSmartText: (value: string) => {
      idempotencyKeyRef.current = null;
      dispatch({ type: "setSmartText", value });
    },
    setAmount: (value: string) => {
      idempotencyKeyRef.current = null;
      dispatch({ type: "setAmount", value });
    },
    setReference: (value: string) => {
      idempotencyKeyRef.current = null;
      dispatch({ type: "setReference", value });
    },
    dismissCard: () => dispatch({ type: "setCard", card: { kind: "none" } }),
    retryFromCard,
    checkAgain,
    cancelPendingAttempt,
    submit,
  };
}
