import test from "node:test";
import assert from "node:assert/strict";
import {
  parseCbeSmartDepositInput,
  parseTelebirrSmartDepositInput,
} from "../features/wallet/domain/smart-deposit-parsers";
import {
  normalizeCbeManualReceiptReference,
  normalizeDepositReceiptCode,
} from "../features/wallet/domain/receipt-codes";
import {
  filterAmountInput,
  phonesMatch,
  validateCbeReceiver,
  validateDepositAmount,
  validateWithdrawAmount,
} from "../features/wallet/domain/wallet-limits";

const TELEBIRR_SMS =
  "Dear Customer, You have transferred ETB 1,000.00 to Friends Bingo (2519****1234) on 21/11/2026. " +
  "Your transaction number is DKL7XY12AB. To download your payment information please click this link " +
  "https://transactioninfo.ethiotelecom.et/receipt/DKL7XY12AB.";

test("telebirr parser reads comma amounts and the receipt link code", () => {
  const res = parseTelebirrSmartDepositInput(TELEBIRR_SMS);
  assert.deepEqual(res, { status: "success", transactionRef: "DKL7XY12AB", amount: "1000" });
});

test("telebirr parser accepts a bare code and a receipt URL", () => {
  assert.deepEqual(parseTelebirrSmartDepositInput("dfe8v9no7e"), {
    status: "success",
    transactionRef: "DFE8V9NO7E",
    amount: null,
  });
  assert.equal(
    parseTelebirrSmartDepositInput("https://transactioninfo.ethiotelecom.et/receipt/DFE8V9NO7E")
      .status,
    "success",
  );
});

test("telebirr parser rejects CBE input instead of switching provider", () => {
  assert.equal(parseTelebirrSmartDepositInput("FT26152ZN0XY").status, "wrongProvider");
  assert.equal(
    parseTelebirrSmartDepositInput("https://mbreciept.cbe.com.et/receipt?id=FT26152ZN0XY").status,
    "wrongProvider",
  );
  // Telebirr code adjacent to punctuation (e.g. trailing period) must not falsely trigger CBE detection
  assert.equal(
    parseTelebirrSmartDepositInput("Ref DFE8V9NO7E. FT12345678").status,
    "success",
  );
});

test("cbe parser rejects telebirr SMS and unsupported prose", () => {
  assert.equal(parseCbeSmartDepositInput(TELEBIRR_SMS).status, "wrongProvider");
  assert.equal(parseCbeSmartDepositInput("Dear customer your account was debited").status, "unsupported");
  assert.deepEqual(parseCbeSmartDepositInput("ft26152zn0xy"), {
    status: "success",
    transactionRef: "FT26152ZN0XY",
    amount: null,
  });
});

test("receipt code normalizers", () => {
  assert.equal(normalizeDepositReceiptCode("https://x/receipt/abc123?x=1"), "ABC123");
  assert.equal(
    normalizeCbeManualReceiptReference("https://mbreciept.cbe.com.et/receipt/AbCdEf123"),
    "AbCdEf123",
  );
  assert.equal(normalizeCbeManualReceiptReference("https://evil.example/receipt/FT123456"), null);
});

test("amount validators enforce the mobile limits", () => {
  assert.equal(validateDepositAmount("9")?.key, "validatorDepositAmountMin");
  assert.equal(validateDepositAmount("10"), null);
  assert.equal(validateDepositAmount("10001")?.key, "validatorDepositAmountMax");
  assert.equal(validateWithdrawAmount("499", 5000)?.key, "validatorWithdrawAmountMin");
  assert.equal(validateWithdrawAmount("600", 550)?.key, "withdrawAmountExceedsAvailable");
  assert.equal(validateWithdrawAmount("500", 550), null);
  assert.equal(filterAmountInput("10001", "1000", 10_000), "1000");
  assert.equal(filterAmountInput("12.", "12", 10_000), "12.");
  assert.equal(filterAmountInput("12.345", "12.34", 10_000), "12.34");
});

test("receiver validators", () => {
  assert.ok(phonesMatch("+251912345678", "0912345678"));
  assert.equal(validateCbeReceiver("2000123")?.key, "withdrawCbeStartsWith1000");
  assert.equal(validateCbeReceiver("1000123456789"), null);
});
