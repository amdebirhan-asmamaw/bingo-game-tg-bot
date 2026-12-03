import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import enMessages from "../messages/en.json";
import amMessages from "../messages/am.json";
import omMessages from "../messages/om.json";
import tiMessages from "../messages/ti.json";
import {
  DEFAULT_CBE_RECEIPT_BASE_URL,
  DEFAULT_TELEBIRR_RECEIPT_BASE_URL,
  resolveTelebirrReceiptBaseUrl,
} from "../config/deposit-config";
import { appConfig } from "../config/app-config";
import {
  DEFAULT_BFF_DEPOSIT_CHECK_TIMEOUT_MS,
  DEFAULT_BFF_DEPOSIT_CREATE_TIMEOUT_MS,
  DEFAULT_BFF_TIMEOUT_MS,
  DEFAULT_TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS,
  resolveBffUpstreamTimeoutMs,
  resolveTelebirrReceiptFetchTimeoutMs,
} from "../lib/auth/bff-timeouts";
import { DepositGuide } from "../features/wallet/components/deposit/deposit-sections";
import { DepositStatusCard } from "../features/wallet/components/deposit/deposit-status-card";
import { WithdrawRequestsTable } from "../features/wallet/components/withdraw/withdraw-requests-table";
import {
  parseCbeSmartDepositInput,
  parseTelebirrSmartDepositInput,
} from "../features/wallet/domain/smart-deposit-parsers";
import {
  normalizeCbeAutoReceiptReference,
  normalizeCbeManualReceiptReference,
  normalizeDepositReceiptCode,
} from "../features/wallet/domain/receipt-codes";
import { youtubeVideoIdFromUrl } from "../features/wallet/domain/youtube-video-id";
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
  assert.equal(
    normalizeCbeAutoReceiptReference("https://mbreciept.cbe.com.et/receipt?id=ft26152zn0xy"),
    "FT26152ZN0XY",
  );
  assert.equal(normalizeCbeAutoReceiptReference("https://evil.example/receipt?id=FT123456"), null);
  assert.equal(normalizeCbeAutoReceiptReference("ft123456"), "FT123456");
});

test("youtubeVideoIdFromUrl extracts 11-char IDs across supported URL shapes", () => {
  assert.equal(youtubeVideoIdFromUrl("https://youtu.be/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeVideoIdFromUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeVideoIdFromUrl("https://www.youtube.com/shorts/dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeVideoIdFromUrl("dQw4w9WgXcQ"), "dQw4w9WgXcQ");
  assert.equal(youtubeVideoIdFromUrl("https://example.com/not-a-video"), null);
  assert.equal(youtubeVideoIdFromUrl("short"), null);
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

test("BFF upstream timeouts allow Verify.ET deposit create/check routes without timing out at 15s", () => {
  assert.equal(resolveBffUpstreamTimeoutMs("POST", "deposits", {}), DEFAULT_BFF_DEPOSIT_CREATE_TIMEOUT_MS);
  assert.equal(
    resolveBffUpstreamTimeoutMs(
      "POST",
      "deposits/verification-attempts/123e4567-e89b-12d3-a456-426614174000/check",
      {},
    ),
    DEFAULT_BFF_DEPOSIT_CHECK_TIMEOUT_MS,
  );
  assert.equal(resolveBffUpstreamTimeoutMs("GET", "deposits/me", {}), DEFAULT_BFF_TIMEOUT_MS);
  assert.equal(resolveBffUpstreamTimeoutMs("POST", "withdrawals", {}), DEFAULT_BFF_TIMEOUT_MS);

  assert.equal(
    resolveBffUpstreamTimeoutMs("POST", "deposits", { BFF_DEPOSIT_CREATE_TIMEOUT_MS: "75000" }),
    75_000,
  );
  assert.equal(
    resolveTelebirrReceiptFetchTimeoutMs({ TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS: "10000" }),
    10_000,
  );
  assert.equal(
    resolveTelebirrReceiptFetchTimeoutMs({ TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS: "invalid" }),
    DEFAULT_TELEBIRR_RECEIPT_FETCH_TIMEOUT_MS,
  );
});

test("walletFlow i18n keys stay in sync across en, am, om, ti", () => {
  const enKeys = Object.keys(enMessages.walletFlow).sort();
  for (const [locale, messages] of [
    ["am", amMessages],
    ["om", omMessages],
    ["ti", tiMessages],
  ] as const) {
    assert.deepEqual(
      Object.keys(messages.walletFlow).sort(),
      enKeys,
      `walletFlow key mismatch for locale ${locale}`,
    );
  }
});

test("DepositStatusCard renders Check Again, Cancel & Edit, and transaction summary for pending attempts", () => {
  const IntlProvider = NextIntlClientProvider as React.ComponentType<{
    locale: string;
    messages: typeof enMessages;
    children?: React.ReactNode;
  }>;

  const html = renderToStaticMarkup(
    React.createElement(
      IntlProvider,
      { locale: "en", messages: enMessages },
      React.createElement(DepositStatusCard, {
        card: {
          kind: "verificationPending",
          attempt: {
            verificationStatus: "pending",
            attemptId: "attempt-1",
            code: "VERIFICATION_PENDING",
            message: "Still verifying",
            retryAfterSeconds: 0,
            provider: "TELEBIRR",
            amount: "250",
            transactionRef: "DFE8V9NO7E",
          },
          retryAt: Date.now() - 1000,
        },
        onCheckAgain: () => {},
        onCancelPending: () => {},
        onRetry: () => {},
      }),
    ),
  );

  assert.match(html, /Check Again/);
  assert.match(html, /Cancel &amp; Edit/);
  assert.match(html, /DFE8V9NO7E/);
  assert.match(html, /Telebirr/);
});

test("WithdrawRequestsTable displays receiver destination and payout reference", () => {
  const IntlProvider = NextIntlClientProvider as React.ComponentType<{
    locale: string;
    messages: typeof enMessages;
    children?: React.ReactNode;
  }>;

  const html = renderToStaticMarkup(
    React.createElement(
      IntlProvider,
      { locale: "en", messages: enMessages },
      React.createElement(WithdrawRequestsTable, {
        showProvider: true,
        items: [
          {
            id: "wd-1",
            provider: "CBE",
            amount: "500",
            receiverAccount: "1000123456789",
            payoutRef: "FT99988877",
            status: "PAID",
            createdAt: "2026-12-01T10:00:00.000Z",
          },
        ],
      }),
    ),
  );

  assert.match(html, /1000123456789/);
  assert.match(html, /FT99988877/);
  assert.match(html, /Approved/);
});

test("DepositGuide renders Steps & Video tabs with step guide images", () => {
  const IntlProvider = NextIntlClientProvider as React.ComponentType<{
    locale: string;
    messages: typeof enMessages;
    children?: React.ReactNode;
  }>;

  const html = renderToStaticMarkup(
    React.createElement(
      IntlProvider,
      { locale: "en", messages: enMessages },
      React.createElement(DepositGuide, {
        provider: "TELEBIRR",
        guideVideoUrl: "https://youtu.be/dQw4w9WgXcQ",
      }),
    ),
  );

  assert.match(html, /How to deposit/);
  assert.match(html, /Steps/);
  assert.match(html, /Video/);
  assert.match(html, /\/images\/deposit_guides\/telebirr\/step_1\.webp/);
  assert.match(html, /Tap to enlarge/);
});

test("DepositStatusCard renders retry guidance for fixable rejections", () => {
  const IntlProvider = NextIntlClientProvider as React.ComponentType<{
    locale: string;
    messages: typeof enMessages;
    children?: React.ReactNode;
  }>;

  const html = renderToStaticMarkup(
    React.createElement(
      IntlProvider,
      { locale: "en", messages: enMessages },
      React.createElement(DepositStatusCard, {
        card: {
          kind: "rejected",
          message: "Amount mismatch",
          retryLabel: "fix",
          provider: "CBE",
          amount: "100",
          transactionRef: "FT26152ZN0XY",
        },
        onCheckAgain: () => {},
        onRetry: () => {},
      }),
    ),
  );

  assert.match(html, /Fix and submit again/);
  assert.match(html, /You can fix the details and submit again/);
});

test("looksLikeCbeInput rejects mixed Telebirr SMS code even without trailing spaces", () => {
  const mixed = "Ref: DL45XYZ789. FT26152ZN0XY ETB 500.00";
  const parsed = parseCbeSmartDepositInput(mixed);
  assert.equal(parsed.status, "incomplete");
});

test("DepositGuide normalizes bare 11-char YouTube IDs to a watch URL instead of relative href", () => {
  const IntlProvider = NextIntlClientProvider as React.ComponentType<{
    locale: string;
    messages: typeof enMessages;
    children?: React.ReactNode;
  }>;

  const html = renderToStaticMarkup(
    React.createElement(
      IntlProvider,
      { locale: "en", messages: enMessages },
      React.createElement(DepositGuide, {
        provider: "TELEBIRR",
        guideVideoUrl: "dQw4w9WgXcQ",
        defaultTab: "video",
      }),
    ),
  );

  assert.match(html, /href="https:\/\/www\.youtube\.com\/watch\?v=dQw4w9WgXcQ"/);
});

test("deposit config constants & Telebirr receipt URL resolver match mobile defaults", () => {
  assert.equal(appConfig.telebirrReceiptBaseUrl, DEFAULT_TELEBIRR_RECEIPT_BASE_URL);
  assert.equal(appConfig.cbeReceiptBaseUrl, DEFAULT_CBE_RECEIPT_BASE_URL);
  assert.equal(resolveTelebirrReceiptBaseUrl({}), DEFAULT_TELEBIRR_RECEIPT_BASE_URL);
  assert.equal(resolveTelebirrReceiptBaseUrl({ TELEBIRR_RECEIPT_BASE_URL: "  " }), DEFAULT_TELEBIRR_RECEIPT_BASE_URL);
  assert.equal(
    resolveTelebirrReceiptBaseUrl({ TELEBIRR_RECEIPT_BASE_URL: "https://receipt.example.com/path///" }),
    "https://receipt.example.com/path",
  );
});
