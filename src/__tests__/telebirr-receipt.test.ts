import test from "node:test";
import assert from "node:assert/strict";
import {
  evaluateTelebirrReceipt,
  extractTelebirrReceipt,
  type TelebirrReceiverConfig,
} from "../features/wallet/domain/telebirr-receipt";
import { parseReceiptHtml } from "../lib/telebirr/receipt-html";

/** Mirrors the live Telebirr receipt layout (Amharic + English label per cell). */
function buildReceiptHtml(opts: {
  invoiceNumber: string;
  receiverName: string;
  receiverAccount: string;
  transactionStatus?: string;
  settledAmount?: string;
  totalPaidAmount?: string;
}): string {
  const {
    invoiceNumber,
    receiverName,
    receiverAccount,
    transactionStatus = "Completed",
    settledAmount = "10 Birr",
    totalPaidAmount = "10.16 Birr",
  } = opts;
  return `
<html><body>
  <table>
    <tr><td>የገንዘብ ተቀባይ ስም/Credited Party name</td><td>${receiverName}</td></tr>
    <tr><td>የገንዘብ ተቀባይ ቴሌብር ቁ./Credited party account no</td><td>${receiverAccount}</td></tr>
    <tr><td>የክፍያው ሁኔታ/transaction status</td><td>${transactionStatus}</td></tr>
    <tr><td>ጠቅላላ የተከፈለ/Total Paid Amount</td><td>${totalPaidAmount}</td></tr>
  </table>
  <table>
    <tr><td>የክፍያ ቁጥር/Invoice No.</td><td>የክፍያ ቀን/Payment date</td><td>የተከፈለው መጠን/Settled Amount</td></tr>
    <tr><td>${invoiceNumber}</td><td>28-07-2026 16:54:42</td><td>${settledAmount}</td></tr>
  </table>
</body></html>`;
}

const config: TelebirrReceiverConfig = {
  receiverName: "Yonas shiferaw yowhans",
  receiverPhoneLast4: "3287",
  accounts: [
    { settlementAccount: "0952723287", receiverName: "Yonas shiferaw yowhans", receiverPhoneLast4: "3287" },
    { settlementAccount: "0961355799", receiverName: "bisrat teklay gebreslassie", receiverPhoneLast4: "5799" },
  ],
};

function preview(
  receiverName: string,
  receiverAccount: string,
  submittedAmount = "10",
  overrideConfig: TelebirrReceiverConfig = config,
) {
  const { tables, bodyText } = parseReceiptHtml(
    buildReceiptHtml({ invoiceNumber: "DGS1BJ2WJ3", receiverName, receiverAccount }),
  );
  const fields = extractTelebirrReceipt(tables, bodyText, "DGS1BJ2WJ3");
  assert.ok(fields, "receipt fields should be extracted");
  return evaluateTelebirrReceipt(fields, "DGS1BJ2WJ3", submittedAmount, overrideConfig);
}

test("extracts all receipt fields from the live layout", () => {
  const { tables, bodyText } = parseReceiptHtml(
    buildReceiptHtml({
      invoiceNumber: "DGS1BJ2WJ3",
      receiverName: "Yonas shiferaw yowhans",
      receiverAccount: "2519****3287",
    }),
  );
  assert.deepEqual(extractTelebirrReceipt(tables, bodyText, "DGS1BJ2WJ3"), {
    invoiceNumber: "DGS1BJ2WJ3",
    transactionStatus: "Completed",
    settledAmount: "10",
    totalPaidAmount: "10.16",
    creditedPartyName: "Yonas shiferaw yowhans",
    creditedPartyAccountNo: "2519****3287",
  });
});

test("accepts a receipt whose receiver name is spelled differently", () => {
  const result = preview("Yonas Shiferaw Yohanes", "2519****3287");
  assert.equal(result.status, "valid");
  assert.equal(result.receipt?.settledAmount, "10");
  assert.equal(result.receipt?.creditedPartyAccountNo, "2519****3287");
});

test("accepts a receipt paid to the second configured account", () => {
  assert.equal(preview("Bisrat Teklay Gebresilassie", "2519****5799").status, "valid");
});

test("rejects a receipt paid to an unknown phone number", () => {
  const result = preview("Yonas shiferaw yowhans", "2519****1111");
  assert.equal(result.status, "receiverMismatch");
  assert.equal(result.receipt, undefined);
});

test("derives last4 from the settlement account when not configured", () => {
  const cfg: TelebirrReceiverConfig = {
    receiverName: "",
    receiverPhoneLast4: "",
    accounts: [{ settlementAccount: "0952723287", receiverName: "", receiverPhoneLast4: "" }],
  };
  assert.equal(preview("Any Spelling", "2519****3287", "10", cfg).status, "valid");
});

test("falls back to an exact name match when no digits are configured", () => {
  const cfg: TelebirrReceiverConfig = {
    receiverName: "",
    receiverPhoneLast4: "",
    accounts: [{ settlementAccount: "TELEBIRR", receiverName: "Exact Name", receiverPhoneLast4: "" }],
  };
  assert.equal(preview("exact name", "2519****3287", "10", cfg).status, "valid");
  assert.equal(preview("Someone Else", "2519****3287", "10", cfg).status, "receiverMismatch");
});

test("reports the settled amount when the typed amount differs", () => {
  const result = preview("Yonas shiferaw yowhans", "2519****3287", "10.16");
  assert.equal(result.status, "amountMismatch");
  assert.equal(result.settledAmount, "10");
});

test("rejects non-completed receipts", () => {
  const { tables, bodyText } = parseReceiptHtml(
    buildReceiptHtml({
      invoiceNumber: "DGS1BJ2WJ3",
      receiverName: "x",
      receiverAccount: "2519****3287",
      transactionStatus: "Failed",
    }),
  );
  const fields = extractTelebirrReceipt(tables, bodyText, "DGS1BJ2WJ3");
  assert.ok(fields);
  assert.equal(evaluateTelebirrReceipt(fields, "DGS1BJ2WJ3", "10", config).status, "invalidReceipt");
});

test("blocks (invalidReceipt, mobile parity) when creditedPartyName or creditedPartyAccountNo is empty", () => {
  const { tables, bodyText } = parseReceiptHtml(
    buildReceiptHtml({
      invoiceNumber: "DGS1BJ2WJ3",
      receiverName: "",
      receiverAccount: "2519****3287",
    }),
  );
  const fields = extractTelebirrReceipt(tables, bodyText, "DGS1BJ2WJ3");
  assert.ok(fields);
  assert.equal(
    evaluateTelebirrReceipt(fields, "DGS1BJ2WJ3", "10", config).status,
    "invalidReceipt",
  );
});
