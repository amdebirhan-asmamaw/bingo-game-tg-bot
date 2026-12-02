#!/usr/bin/env node
/**
 * Syncs the `walletFlow` message namespace from the Flutter app's ARB files so
 * the Mini App wallet screens use the same wording/translations as mobile.
 *
 * Keys are discovered by scanning wallet sources for string literals that are
 * known ARB keys (or local extras below). Re-run after adding wallet UI text:
 *
 *   node scripts/sync-wallet-messages.mjs [path/to/flutter/lib/l10n]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const ARB_DIR = path.resolve(ROOT, process.argv[2] ?? "../friends-bingo-mobile/lib/l10n");
const MESSAGES_DIR = path.join(ROOT, "src/messages");
const LOCALES = ["en", "am", "om", "ti"];
const NAMESPACE = "walletFlow";
const SCAN_DIRS = ["src/features/wallet", "src/app/[locale]/wallet"];

/** Mini App-only strings (no mobile equivalent). English is used for every locale. */
const EXTRAS = {
  retry: "Try again",
  walletGuestTitle: "Friends Bingo Wallet",
  walletGuestMessage:
    "Sign in to deposit with Telebirr or bank transfer, play live rounds, and withdraw your winnings.",
  walletGuestSignIn: "Sign in to access wallet",
  depositNoAccountConfigured: "No account is configured for this provider yet. Contact support.",
  depositConfigUnavailableTitle: "Deposits are unavailable",
  depositConfigUnavailableMessage: "We could not load payment methods. Please try again.",
  depositReferenceRequired: "Transaction reference is required.",
  depositCbeReceiptInvalid: "Enter a valid CBE receipt ID or official receipt URL.",
  depositTelebirrBusy: "Telebirr is temporarily busy. Please tap Try Again in a moment.",
  depositAttemptExpiredHint:
    "This verification attempt expired before completing. Please submit the receipt again.",
  depositCancelAndEdit: "Cancel & Edit",
  depositCancelling: "Cancelling…",
  depositCheckingStatus: "Checking…",
  depositNetworkError: "Failed to process deposit. Please check your connection and try again.",
  depositReferenceInvalid: "Enter a valid transaction reference.",
  depositTryAgainButton: "Try Again",
  dismiss: "Dismiss",
  recentActivity: "Recent Activity",
  seeAll: "See All",
  withdrawReceiverPhoneRequired: "Receiver phone is required.",
  withdrawReceiverAccountRequired: "Receiver account is required.",
  withdrawReceiverPhone: "Receiver phone",
  withdrawReceiverAccount: "Receiver account",
  withdrawCbeDigitsOnly: "CBE account must be numbers only.",
  withdrawCbeStartsWith1000: "CBE account should start with 1000.",
  withdrawCbeFullAccount: "Enter your full CBE account number.",
  withdrawOtherNumberWarning: "Other number — payout goes here (not your account phone).",
  withdrawUseMine: "Use mine",
  withdrawPasswordLabel: "Account password",
  withdrawShowPassword: "Show password",
  withdrawHidePassword: "Hide password",
  withdrawSetPassword: "Set password",
  withdrawCancel: "Cancel",
  txTypeDEPOSIT: "Deposit",
  txTypeWITHDRAW_REQUEST: "Withdraw request",
  txTypeWITHDRAW_PAID: "Withdraw paid",
  txTypeWITHDRAW_REFUND: "Withdraw refund",
  txTypeGAME_ENTRY: "Game entry",
  txTypePRIZE_WIN: "Prize win",
  txTypeREFUND: "Refund",
  txTypeADMIN_ADJUSTMENT: "Admin adjustment",
  txTypeREGISTRATION_CASHBACK: "Cartela cashback",
  txTypeOther: "Wallet activity",
  txFilterAll: "All",
  depositStatusPENDING: "Pending",
  depositStatusAPPROVED: "Approved",
  depositStatusREJECTED: "Rejected",
  historyRefresh: "Refresh",
  historyLoadMore: "Load more",
};

/** Keys built from templates at runtime (e.g. `${prefix}${step}`). */
const DYNAMIC_KEY_PATTERNS = [/^depositGuide(Telebirr|Cbe|Awash|Boa)Step[1-3]$/];

function readArb(locale) {
  const file = path.join(ARB_DIR, `app_${locale}.arb`);
  if (!fs.existsSync(file)) return {};
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  return Object.fromEntries(
    Object.entries(raw).filter(([key, value]) => !key.startsWith("@") && typeof value === "string"),
  );
}

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name)) yield full;
  }
}

const arbs = Object.fromEntries(LOCALES.map((locale) => [locale, readArb(locale)]));
const english = arbs.en;
if (Object.keys(english).length === 0) {
  console.error(`No ARB files found in ${ARB_DIR}`);
  process.exit(1);
}

const known = new Set([...Object.keys(english), ...Object.keys(EXTRAS)]);
const used = new Set(Object.keys(EXTRAS).filter((k) => k.startsWith("txType") || k.startsWith("depositStatus")));
for (const key of Object.keys(english)) {
  if (DYNAMIC_KEY_PATTERNS.some((re) => re.test(key))) used.add(key);
}
for (const dir of SCAN_DIRS) {
  for (const file of walk(path.join(ROOT, dir))) {
    const source = fs.readFileSync(file, "utf8");
    for (const match of source.matchAll(/["'`]([a-z][A-Za-z0-9_]+)["'`]/g)) {
      if (known.has(match[1])) used.add(match[1]);
    }
  }
}

const sortedKeys = [...used].sort();
for (const locale of LOCALES) {
  const file = path.join(MESSAGES_DIR, `${locale}.json`);
  const messages = JSON.parse(fs.readFileSync(file, "utf8"));
  const namespace = {};
  for (const key of sortedKeys) {
    namespace[key] = arbs[locale][key] ?? english[key] ?? EXTRAS[key];
  }
  messages[NAMESPACE] = namespace;
  fs.writeFileSync(file, `${JSON.stringify(messages, null, 2)}\n`, "utf8");
}

const missing = LOCALES.flatMap((locale) =>
  sortedKeys.filter((key) => !arbs[locale][key]).map((key) => `${locale}:${key}`),
);
console.log(`walletFlow: ${sortedKeys.length} keys written for ${LOCALES.join(", ")}`);
console.log(`English fallbacks used: ${missing.length}`);
