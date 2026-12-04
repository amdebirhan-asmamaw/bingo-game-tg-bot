import type { TelebirrReceiptFields } from "./telebirr-receipt";

/** The fields of a cheki `/verify` answer the Telebirr preview reads. */
export interface ChekiTelebirrAnswer {
  success?: boolean;
  verified?: boolean;
  decodedOnly?: boolean;
  code?: string;
  invoiceNumber?: string;
  transactionStatus?: string;
  settledAmount?: number;
  amount?: number;
  totalPaid?: number;
  receiverName?: string;
  receiverAccount?: string;
}

export type ChekiLookup =
  | { ok: true; receipt: TelebirrReceiptFields }
  | { ok: false; reason: "not_found" | "unparsable" | "upstream_error"; status?: number };

const money = (value: number | undefined) =>
  typeof value === "number" && Number.isFinite(value) ? value.toFixed(2) : null;

/**
 * Turns cheki's answer into the receipt route's lookup result, so the client
 * preview treats it exactly like a receipt it parsed from Ethio Telecom.
 *
 * - 200 + verified: the receipt fields (all five must be present).
 * - 422 notFound: not_found. Other 422s (bank answered, receipt not
 *   confirmed): unparsable. The backend makes the final decision.
 * - Anything else (401, 429, 5xx, geo-block): upstream_error, retried later.
 */
export function chekiAnswerToLookup(status: number, body: ChekiTelebirrAnswer | null): ChekiLookup {
  if (status === 200 && body?.success === true) {
    if (body.verified !== true || body.decodedOnly === true) return { ok: false, reason: "unparsable" };
    const settledAmount = money(body.settledAmount ?? body.amount);
    const receipt = {
      invoiceNumber: body.invoiceNumber?.trim() ?? "",
      transactionStatus: body.transactionStatus?.trim() ?? "",
      settledAmount: settledAmount ?? "",
      creditedPartyName: body.receiverName?.trim() ?? "",
      creditedPartyAccountNo: body.receiverAccount?.trim() ?? "",
    };
    if (Object.values(receipt).some((value) => !value)) return { ok: false, reason: "unparsable" };
    return { ok: true, receipt: { ...receipt, totalPaidAmount: money(body.totalPaid) } };
  }
  if (status === 422) {
    return body?.code === "notFound"
      ? { ok: false, reason: "not_found", status: 404 }
      : { ok: false, reason: "unparsable" };
  }
  return { ok: false, reason: "upstream_error", status };
}
