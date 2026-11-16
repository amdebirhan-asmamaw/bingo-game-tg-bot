/**
 * Ethiopian SMS Receipt Parser for Telebirr and CBE Birr
 * Extracts transaction IDs, amounts, and dates from raw SMS text.
 */

export interface ParsedSmsReceipt {
  provider: "TELEBIRR" | "CBE" | "UNKNOWN";
  transactionId: string | null;
  amount: number | null;
  rawText: string;
}

export function parseEthiopianSmsReceipt(text: string): ParsedSmsReceipt {
  const trimmed = text.trim();

  // Telebirr pattern:
  // e.g. "You have transferred 100 ETB to Friends Bingo. Txn ID: CC345ABC12" or "credited with ETB 200.00... receipt: CC12345678"
  const telebirrTxMatch =
    trimmed.match(/(?:receipt|txn(?:\s*id)?|transaction(?:\s*id)?|ref(?:\s*no)?)\s*[:.]?\s*([A-Z0-9]{8,14})/i) ||
    trimmed.match(/\b([A-Z]{2}[0-9A-Z]{8,10})\b/);

  // CBE Birr pattern:
  // e.g. "Your account has been debited... FT24123ABCDE"
  const cbeTxMatch = trimmed.match(/\b(FT[0-9A-Z]{8,14})\b/i);

  // Amount pattern (ETB, Birr, or numeric followed by ETB)
  const amountMatch =
    trimmed.match(/(?:ETB|Birr)\s*([0-9]+(?:[.,][0-9]{1,2})?)/i) ||
    trimmed.match(/([0-9]+(?:[.,][0-9]{1,2})?)\s*(?:ETB|Birr)/i);

  let provider: "TELEBIRR" | "CBE" | "UNKNOWN" = "UNKNOWN";
  let transactionId: string | null = null;

  if (cbeTxMatch) {
    provider = "CBE";
    transactionId = cbeTxMatch[1].toUpperCase();
  } else if (telebirrTxMatch) {
    provider = "TELEBIRR";
    transactionId = telebirrTxMatch[1].toUpperCase();
  } else if (/telebirr/i.test(trimmed)) {
    provider = "TELEBIRR";
  } else if (/cbe|commercial bank/i.test(trimmed)) {
    provider = "CBE";
  }

  let amount: number | null = null;
  if (amountMatch) {
    const rawNum = amountMatch[1].replace(",", ".");
    const parsed = parseFloat(rawNum);
    if (!Number.isNaN(parsed) && parsed > 0) {
      amount = parsed;
    }
  }

  return {
    provider,
    transactionId,
    amount,
    rawText: trimmed,
  };
}
