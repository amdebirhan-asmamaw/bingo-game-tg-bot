import { getTelegramInitData } from "@/lib/telegram/telegram-sdk";
import {
  evaluateTelebirrReceipt,
  type TelebirrReceiptFields,
  type TelebirrReceiptPreview,
} from "./domain/telebirr-receipt";
import { walletApi } from "./wallet.api";
import type { TelebirrDepositConfig } from "./wallet.types";

type LookupResponse =
  | { ok: true; receipt: TelebirrReceiptFields }
  | { ok: false; reason: "not_found" | "unparsable" | "upstream_error" | "timeout"; status?: number };

const PREVIEW_TIMEOUT_MS = 12_000;

function freshTelegramInitData(): string | null {
  if (typeof window === "undefined") return null;
  const initData = getTelegramInitData();
  if (!initData) return null;
  try {
    const authDate = Number(new URLSearchParams(initData).get("auth_date"));
    if (Number.isNaN(authDate)) return null;
    const nowSeconds = Math.floor(Date.now() / 1000);
    return authDate <= nowSeconds + 300 && nowSeconds - authDate <= 86_400 ? initData : null;
  } catch {
    return null;
  }
}

/**
 * Fetches the official Telebirr receipt (via our server route) and validates it
 * the same way the mobile app does before submitting a LOCAL-mode deposit.
 * Lookup/auth failures resolve to `previewUnavailable` without triggering global logout.
 */
export async function previewTelebirrReceipt(
  transactionRef: string,
  submittedAmount: string,
  config: TelebirrDepositConfig,
): Promise<TelebirrReceiptPreview> {
  let lookup: LookupResponse;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PREVIEW_TIMEOUT_MS);

  try {
    const headers: Record<string, string> = {};
    const initData = freshTelegramInitData();
    if (initData) {
      headers["x-telegram-init-data"] = initData;
    }

    const response = await fetch(
      `/api/telebirr-receipt/${encodeURIComponent(transactionRef)}`,
      {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers,
        signal: controller.signal,
      },
    );
    if (!response.ok) {
      return { status: "previewUnavailable" };
    }
    lookup = (await response.json()) as LookupResponse;
  } catch {
    return { status: "previewUnavailable" };
  } finally {
    clearTimeout(timer);
  }

  if (!lookup?.ok) {
    const reason = lookup?.reason;
    const transient =
      reason === "timeout" ||
      (reason === "upstream_error" &&
        (lookup.status === undefined || lookup.status === 429 || lookup.status >= 500));
    if (transient) {
      void walletApi.reportTelebirrLookupFailure(
        transactionRef,
        `${reason}${lookup.status ? ` HTTP ${lookup.status}` : ""}`,
      );
    }
    return { status: "previewUnavailable" };
  }

  return evaluateTelebirrReceipt(lookup.receipt, transactionRef, submittedAmount, config);
}
