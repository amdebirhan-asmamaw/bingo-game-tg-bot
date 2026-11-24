#!/usr/bin/env node
/**
 * Syncs Mini App message namespaces (`walletFlow`, `messagesFlow`) from the
 * Flutter app's ARB files so these screens use the same wording/translations
 * as mobile.
 *
 * For each namespace, keys are discovered by scanning its sources for string
 * literals that are known ARB keys (or that namespace's web-only extras).
 * Re-run after adding UI text:
 *
 *   node scripts/sync-mobile-messages.mjs [path/to/flutter/lib/l10n]
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, "$1")), "..");
const ARB_DIR = path.resolve(ROOT, process.argv[2] ?? "../friends-bingo-mobile/lib/l10n");
const MESSAGES_DIR = path.join(ROOT, "src/messages");
const LOCALES = ["en", "am", "om", "ti"];
/** Wallet: Mini App-only strings (no mobile equivalent). English is used for every locale. */
const WALLET_EXTRAS = {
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
  depositNetworkError: "Failed to process deposit. Please check your connection and try again.",
  depositTryAgainButton: "Try Again",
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

/** Notifications / announcements / support / notification settings: web-only strings. */
const MESSAGES_EXTRAS = {
  retry: "Try again",
  historyLoadMore: "Load more",
  historyRefresh: "Refresh",
  supportContactTitle: "Contact us",
  supportTelegramButton: "Message @{username} on Telegram",
  supportNewBadge: "New",
  supportSignIn: "Sign in",
  supportSignInToSend: "Sign in to send",
  supportSignInToView: "Sign in to see your messages and replies",
  supportLoadError: "Could not load your messages.",
  supportReplyToast: "Support replied to your message",
  supportReplyToastView: "View",
  supportFaqTitle: "Frequently asked questions",
  supportFaq1Q: "How are Telebirr and CBE deposits verified?",
  supportFaq1A:
    "Send money to the account shown in Wallet → Deposit, then paste your SMS or enter the receipt code. Your wallet is credited once the payment is verified.",
  supportFaq2Q: "Why do I need my password to withdraw?",
  supportFaq2A:
    "Withdrawals need your account password so nobody else can move your balance. Set one in Settings if you signed up with Telegram.",
  supportFaq3Q: "What if several players get BINGO on the same ball?",
  supportFaq3A:
    "All valid claims made before the winner window closes share the round prize equally.",
  supportFaq4Q: "How do bonus cartelas and Big Game tickets work?",
  supportFaq4A:
    "Bonus cartelas can be used in eligible regular rounds; Big Game tickets enter the special high-prize rounds. Cashback rewards can grant free cartelas.",
  accountBannedDefaultReason:
    "Your account has been suspended. If you think this is a mistake, contact support.",
  announcementsSubtitle: "Announcements from Friends Bingo",
  announcementsSignIn: "Sign in to see announcements",
  announcementsCategoryNotice: "Notice",
  announcementsCategoryForced: "Important",
  announcementsForcedTitle: "Important notice",
  announcementsForcedContact: "Need help? Contact support:",
  announcementsOpenInbox: "Open messages",
  headerSignIn: "Sign in",
  headerGreeting: "Hi, {name}",
  headerTagline: "Play & win real ETB",
  headerRealtimeConnected: "Realtime connected",
  headerRealtimeReconnecting: "Reconnecting…",
  headerAnnouncements: "Announcements",
  headerSupport: "Support",
  notifSettingsTitle: "Notifications",
  notifSettingsSubtitle: "Choose which game alerts you receive.",
  notifSettingsGameAlertsTitle: "Game alerts",
  gamePushModeALWAYS: "All game alerts",
  gamePushModeALWAYSDescription: "Include registration open and big-game reminders.",
  gamePushModeREGISTERED_ONLY: "Only when I'm playing",
  gamePushModeREGISTERED_ONLYDescription: "Only alerts for games where you have a cartela.",
  gamePushModeOFF: "Off",
  gamePushModeOFFDescription: "No game notifications.",
  notifSettingsSaved: "Game alert preference saved",
  notifSettingsSaveFailed: "Could not save game alert preference.",
  notifSettingsTelegramNote:
    "Alerts for deposits, withdrawals, games and support replies are sent by the Friends Bingo bot in Telegram. Wallet and support alerts are always on.",
  notifSettingsTelegramBlocked: "Not receiving alerts? Open the bot and press Start.",
  notifSettingsOpenBot: "Open the bot",
};

const NAMESPACES = [
  {
    name: "walletFlow",
    scan: ["src/features/wallet", "src/app/[locale]/wallet"],
    extras: WALLET_EXTRAS,
    // Keys built from templates at runtime (e.g. `${prefix}${step}`).
    dynamic: [/^depositGuide(Telebirr|Cbe|Awash|Boa)Step[1-3]$/],
    alwaysIncludeExtras: (key) => key.startsWith("txType") || key.startsWith("depositStatus"),
  },
  {
    name: "messagesFlow",
    scan: [
      "src/features/notifications",
      "src/features/support",
      "src/features/security",
      "src/app/[locale]/notifications",
      "src/app/[locale]/support",
      "src/app/[locale]/settings/notifications",
      "src/features/settings/components/notification-settings-screen.tsx",
      "src/components/shared/header.tsx",
    ],
    extras: MESSAGES_EXTRAS,
    dynamic: [/^supportFaq[1-4][QA]$/, /^gamePushMode/],
    alwaysIncludeExtras: (key) => /^supportFaq[1-4][QA]$/.test(key) || key.startsWith("gamePushMode"),
  },
];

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

function* scanFiles(target) {
  const full = path.join(ROOT, target);
  if (!fs.existsSync(full)) return;
  if (fs.statSync(full).isFile()) yield full;
  else yield* walk(full);
}

const messagesByLocale = Object.fromEntries(
  LOCALES.map((locale) => [
    locale,
    JSON.parse(fs.readFileSync(path.join(MESSAGES_DIR, `${locale}.json`), "utf8")),
  ]),
);

for (const ns of NAMESPACES) {
  const known = new Set([...Object.keys(english), ...Object.keys(ns.extras)]);
  const used = new Set(Object.keys(ns.extras).filter(ns.alwaysIncludeExtras));
  for (const key of known) {
    if (ns.dynamic.some((re) => re.test(key))) used.add(key);
  }
  for (const target of ns.scan) {
    for (const file of scanFiles(target)) {
      const source = fs.readFileSync(file, "utf8");
      for (const match of source.matchAll(/["'`]([a-z][A-Za-z0-9_]+)["'`]/g)) {
        if (known.has(match[1])) used.add(match[1]);
      }
    }
  }

  const sortedKeys = [...used].sort();
  let fallbacks = 0;
  for (const locale of LOCALES) {
    const namespace = {};
    for (const key of sortedKeys) {
      if (!arbs[locale][key]) fallbacks += 1;
      namespace[key] = arbs[locale][key] ?? english[key] ?? ns.extras[key];
    }
    messagesByLocale[locale][ns.name] = namespace;
  }
  console.log(`${ns.name}: ${sortedKeys.length} keys; English fallbacks used: ${fallbacks}`);
}

for (const locale of LOCALES) {
  fs.writeFileSync(
    path.join(MESSAGES_DIR, `${locale}.json`),
    `${JSON.stringify(messagesByLocale[locale], null, 2)}
`,
    "utf8",
  );
}
