/**
 * Telebirr receipt extraction + validation, ported from the mobile app
 * (telebirr_receipt_preview_service.dart).
 *
 * Extraction works on a pre-parsed table model so it stays framework-free:
 * the server route turns the receipt HTML into `ReceiptTable[]`, and the
 * client evaluates the extracted fields against the submitted amount and the
 * configured settlement accounts.
 */
import type { TelebirrClientReceipt, TelebirrSettlementAccount } from "../wallet.types";

/** A table is a list of rows; a row is a list of cell texts. */
export type ReceiptTable = string[][];

export interface TelebirrReceiptFields extends TelebirrClientReceipt {
  totalPaidAmount: string | null;
}

export type TelebirrReceiptPreviewStatus =
  | "valid"
  | "invalidReceipt"
  | "amountMismatch"
  | "receiverMismatch"
  | "previewUnavailable";

export interface TelebirrReceiptPreview {
  status: TelebirrReceiptPreviewStatus;
  receipt?: TelebirrClientReceipt;
  settledAmount?: string | null;
}

export interface TelebirrReceiverConfig {
  receiverName: string;
  receiverPhoneLast4: string;
  accounts: TelebirrSettlementAccount[];
}

const INVOICE_LABELS = ["Invoice No", "Invoice No.", "Invoice Number", "Receipt Code"];

const normalizeText = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
const normalizeCode = (value: string) => value.trim().toUpperCase();
const digitsOnly = (value: string) => value.replace(/\D/g, "");
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function labelMatches(cellText: string, label: string): boolean {
  const cell = normalizeText(cellText);
  const target = normalizeText(label);
  if (cell === target || cell.endsWith(`/${target}`)) return true;
  const cellNoDot = cell.replace(/\./g, "");
  const targetNoDot = target.replace(/\./g, "");
  if (cellNoDot === targetNoDot || cellNoDot.endsWith(`/${targetNoDot}`)) return true;
  if (targetNoDot === "invoice no") {
    return cellNoDot.includes(`/${targetNoDot}`) || cellNoDot.endsWith(targetNoDot);
  }
  if (targetNoDot.length <= 6) return false;
  return cellNoDot.includes(targetNoDot);
}

function looksLikeColumnHeader(value: string): boolean {
  const n = normalizeText(value);
  return (
    n.includes("invoice details") ||
    n.includes("payment date") ||
    n.includes("settled amount") ||
    n.includes("invoice no")
  );
}

function rowLooksLikeColumnHeaderRow(cells: string[]): boolean {
  if (cells.length < 2) return false;
  const count = cells.filter((cell) => {
    const n = normalizeText(cell);
    return n.includes("invoice no") || n.includes("payment date") || n.includes("settled amount");
  }).length;
  return count >= 2;
}

function cleanMoney(raw: string | null | undefined): string | null {
  if (!raw) return null;
  return raw.replace(/,/g, "").match(/\d+(?:\.\d{1,2})?/)?.[0] ?? null;
}

function isPlausibleInvoiceNumber(value: string, transactionRef: string): boolean {
  const normalized = normalizeCode(value);
  if (!normalized || looksLikeColumnHeader(value)) return false;
  if (["INVOICE", "DETAILS", "PAYMENT"].some((word) => normalized.includes(word))) return false;
  if (normalized.includes(normalizeCode(transactionRef))) return true;
  return /^[A-Z0-9]{8,15}$/.test(normalized);
}

type Validate = (value: string) => boolean;

function findColumnTableValue(
  tables: ReceiptTable[],
  label: string,
  validate?: Validate,
): string | null {
  for (const rows of tables) {
    for (let r = 0; r < rows.length - 1; r += 1) {
      const header = rows[r];
      if (!rowLooksLikeColumnHeaderRow(header)) continue;
      const column = header.findIndex((cell) => labelMatches(cell, label));
      if (column < 0) continue;
      for (let d = r + 1; d < rows.length && d <= r + 4; d += 1) {
        const value = rows[d][column]?.trim();
        if (!value || looksLikeColumnHeader(value)) continue;
        if (validate && !validate(value)) continue;
        return value;
      }
    }
  }
  return null;
}

function findRowValue(tables: ReceiptTable[], label: string, validate?: Validate): string | null {
  for (const rows of tables) {
    for (const cells of rows) {
      for (let i = 0; i < cells.length; i += 1) {
        if (!labelMatches(cells[i], label)) continue;
        for (let v = i + 1; v < cells.length; v += 1) {
          const value = cells[v].trim();
          if (!value || labelMatches(value, label)) continue;
          if (validate && !validate(value)) continue;
          return value;
        }
      }
    }
  }
  return null;
}

function findTextValue(normalizedBody: string, label: string): string | null {
  const pattern = new RegExp(
    `${escapeRegExp(normalizeText(label))}\\s*[:：]?\\s*([a-z0-9*\\-./, ]{1,80})`,
    "i",
  );
  return normalizedBody.match(pattern)?.[1]?.trim() ?? null;
}

function findValue(tables: ReceiptTable[], normalizedBody: string, labels: string[]): string | null {
  for (const label of labels) {
    const value =
      findColumnTableValue(tables, label) ??
      findRowValue(tables, label) ??
      findTextValue(normalizedBody, label);
    if (value) return value;
  }
  return null;
}

function findInvoiceAndSettledAmount(
  tables: ReceiptTable[],
  transactionRef: string,
): { invoice: string; settled: string } | null {
  for (const rows of tables) {
    for (let r = 0; r < rows.length - 1; r += 1) {
      const header = rows[r];
      if (!rowLooksLikeColumnHeaderRow(header)) continue;
      let invoiceColumn = -1;
      let settledColumn = -1;
      header.forEach((cell, index) => {
        if (labelMatches(cell, "Invoice No") || labelMatches(cell, "Invoice No.")) {
          invoiceColumn = index;
        }
        if (labelMatches(cell, "Settled Amount")) settledColumn = index;
      });
      if (invoiceColumn < 0 || settledColumn < 0) continue;
      for (let d = r + 1; d < rows.length && d <= r + 6; d += 1) {
        const invoice = rows[d][invoiceColumn]?.trim() ?? "";
        const settled = rows[d][settledColumn]?.trim() ?? "";
        if (!isPlausibleInvoiceNumber(invoice, transactionRef)) continue;
        if (!settled || looksLikeColumnHeader(settled) || cleanMoney(settled) === null) continue;
        return { invoice, settled };
      }
    }
  }
  return null;
}

function findInvoiceNumber(
  tables: ReceiptTable[],
  normalizedBody: string,
  transactionRef: string,
): string | null {
  const plausible: Validate = (value) => isPlausibleInvoiceNumber(value, transactionRef);
  for (const label of INVOICE_LABELS) {
    const value = findColumnTableValue(tables, label, plausible);
    if (value) return value;
  }
  for (const label of INVOICE_LABELS) {
    const value = findRowValue(tables, label, plausible);
    if (value) return value;
  }
  const ref = normalizeCode(transactionRef);
  if (new RegExp(`\\b${escapeRegExp(ref)}\\b`, "i").test(normalizedBody)) return transactionRef;
  for (const label of INVOICE_LABELS) {
    const value = findTextValue(normalizedBody, label);
    if (value && plausible(value)) return value;
  }
  return null;
}

/** Extracts receipt fields, or `null` when the page does not look like a receipt for `ref`. */
export function extractTelebirrReceipt(
  tables: ReceiptTable[],
  bodyText: string,
  transactionRef: string,
): TelebirrReceiptFields | null {
  const normalizedBody = normalizeText(bodyText);
  const invoiceDetails = findInvoiceAndSettledAmount(tables, transactionRef);
  const invoiceNumber =
    invoiceDetails?.invoice ?? findInvoiceNumber(tables, normalizedBody, transactionRef);
  if (!invoiceNumber) return null;

  return {
    invoiceNumber,
    transactionStatus:
      findValue(tables, normalizedBody, ["Transaction Status", "transaction status"]) ?? "",
    settledAmount:
      cleanMoney(invoiceDetails?.settled ?? findValue(tables, normalizedBody, ["Settled Amount"])) ??
      "",
    totalPaidAmount: cleanMoney(
      findValue(tables, normalizedBody, ["Total Paid Amount", "Total Paid"]),
    ),
    creditedPartyName:
      findValue(tables, normalizedBody, [
        "Credited party name",
        "Credited Party name",
        "Credited Party Name",
      ]) ?? "",
    creditedPartyAccountNo:
      findValue(tables, normalizedBody, [
        "Credited party account no",
        "Credited party account no.",
        "Credited Party Account No",
      ]) ?? "",
  };
}

function resolveConfiguredLast4(account: TelebirrSettlementAccount): string | null {
  for (const candidate of [account.receiverPhoneLast4, account.settlementAccount]) {
    const digits = digitsOnly(candidate ?? "");
    if (digits.length >= 4) return digits.slice(-4);
  }
  return null;
}

/**
 * The masked account number is the only stable identifier on a receipt; names
 * are free text, so they are compared only when no last4 is configured.
 */
function accountReceiverMatches(
  account: TelebirrSettlementAccount,
  receiverName: string,
  receiverAccount: string,
): boolean {
  const last4 = resolveConfiguredLast4(account);
  if (last4) {
    const receiverDigits = digitsOnly(receiverAccount);
    return receiverDigits.length >= 4 && receiverDigits.endsWith(last4);
  }
  const configuredName = normalizeText(account.receiverName ?? "");
  return configuredName.length > 0 && normalizeText(receiverName) === configuredName;
}

function amountMatches(settled: string, submitted: string): boolean {
  const a = Number(settled);
  const b = Number(submitted);
  return Number.isFinite(a) && Number.isFinite(b) && a.toFixed(2) === b.toFixed(2);
}

export function evaluateTelebirrReceipt(
  fields: TelebirrReceiptFields,
  transactionRef: string,
  submittedAmount: string,
  config: TelebirrReceiverConfig,
): TelebirrReceiptPreview {
  if (!normalizeCode(fields.invoiceNumber).includes(normalizeCode(transactionRef))) {
    return { status: "invalidReceipt" };
  }
  if (normalizeText(fields.transactionStatus) !== "completed") {
    return { status: "invalidReceipt" };
  }
  if (!fields.settledAmount || !amountMatches(fields.settledAmount, submittedAmount)) {
    return { status: "amountMismatch", settledAmount: fields.settledAmount || null };
  }

  const accounts: TelebirrSettlementAccount[] =
    config.accounts.length > 0
      ? config.accounts
      : [
          {
            settlementAccount: "",
            receiverName: config.receiverName,
            receiverPhoneLast4: config.receiverPhoneLast4,
          },
        ];
  const receiverOk = accounts.some((account) =>
    accountReceiverMatches(account, fields.creditedPartyName, fields.creditedPartyAccountNo),
  );
  if (!receiverOk) return { status: "receiverMismatch" };

  const invoiceNumber = fields.invoiceNumber.trim().slice(0, 120);
  const transactionStatus = fields.transactionStatus.trim().slice(0, 60);
  const settledAmount = fields.settledAmount.trim().slice(0, 32);
  const creditedPartyName = fields.creditedPartyName.trim().slice(0, 200);
  const creditedPartyAccountNo = fields.creditedPartyAccountNo.trim().slice(0, 60);

  // Backend TelebirrClientReceiptDto requires all 5 fields to be non-empty. Mobile parity
  // (`TelebirrReceiptPreview.isValid` + `DepositSubmissionPreparer`): a receipt that loaded
  // but is missing a field blocks the submit; only a failed lookup is "unavailable".
  if (
    !invoiceNumber ||
    !transactionStatus ||
    !settledAmount ||
    !creditedPartyName ||
    !creditedPartyAccountNo
  ) {
    return { status: "invalidReceipt" };
  }

  return {
    status: "valid",
    settledAmount,
    receipt: {
      invoiceNumber,
      transactionStatus,
      settledAmount,
      creditedPartyName,
      creditedPartyAccountNo,
    },
  };
}
