import { apiClient } from "@/lib/http/api-client";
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

/**
 * Fetches the official Telebirr receipt (via our server route) and validates it
 * the same way the mobile app does before submitting a LOCAL-mode deposit.
 * Lookup failures resolve to `previewUnavailable` so the deposit can continue.
 */
export async function previewTelebirrReceipt(
  transactionRef: string,
  submittedAmount: string,
  config: TelebirrDepositConfig,
): Promise<TelebirrReceiptPreview> {
  let lookup: LookupResponse;
  try {
    const { data } = await apiClient.get<LookupResponse>(
      `/telebirr-receipt/${encodeURIComponent(transactionRef)}`,
      {
        baseUrl: "/api",
        params: config.receiptBaseUrl ? { baseUrl: config.receiptBaseUrl } : undefined,
        timeoutMs: 12_000,
      },
    );
    lookup = data;
  } catch (err) {
    const detail = err instanceof Error ? err.message : "request_failed";
    void walletApi.reportTelebirrLookupFailure(transactionRef, `proxy_error: ${detail}`);
    return { status: "previewUnavailable" };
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
