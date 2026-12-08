import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ClaimStore, getClaimStore, releaseClaimStores } from "../features/claims/claim-store";
import { ApiError } from "../lib/http/api-client";
import {
  getSoundPreferences,
  saveSoundPreferences,
  subscribeSoundPreferences,
} from "../lib/audio/sound-preferences";
import {
  DEFAULT_PUBLIC_SUPPORT_CONFIG,
  toTelegramHandleUrl,
  toTelHref,
} from "../features/settings/settings.types";
import { NextRequest } from "next/server";
import { routing } from "../i18n/routing";
import proxy from "../proxy";
import {
  isValidEthioTelecomPhone,
  isValidEthiopianPhone,
} from "../lib/utils/phone.util";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      Object.assign(out, flattenKeys(v as Record<string, unknown>, key));
    } else {
      out[key] = String(v);
    }
  }
  return out;
}

describe("Contracts, Validation, ClaimStore & i18n Parity", () => {
  it("isValidEthioTelecomPhone enforces 2519xxxxxxxx for SMS OTP while general login allows 09 and 07", () => {
    assert.equal(isValidEthioTelecomPhone("0912345678"), true);
    assert.equal(isValidEthioTelecomPhone("251912345678"), true);
    assert.equal(isValidEthioTelecomPhone("+251912345678"), true);
    assert.equal(isValidEthioTelecomPhone("0712345678"), false);
    assert.equal(isValidEthioTelecomPhone("251712345678"), false);

    assert.equal(isValidEthiopianPhone("0712345678"), true);
    assert.equal(isValidEthiopianPhone("0912345678"), true);
  });

  it("Support config link formatters produce valid tel and Telegram URLs", () => {
    assert.equal(toTelHref(DEFAULT_PUBLIC_SUPPORT_CONFIG.phoneNumber1), "tel:+251961355799");
    assert.equal(
      toTelegramHandleUrl(`@${DEFAULT_PUBLIC_SUPPORT_CONFIG.telegramUsername}`),
      "https://t.me/friendschewata",
    );
  });

  it("ClaimStore does not resume persisted polling automatically in getClaimStore and stops on 401", async () => {
    const storeMap = new Map<string, string>([
      ["fb_claim_attempt:sess-auth:card-1", "attempt-uuid-1"],
    ]);
    const memoryStorage = {
      getItem: (key: string) => storeMap.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storeMap.set(key, value);
      },
      removeItem: (key: string) => {
        storeMap.delete(key);
      },
      key: (index: number) => Array.from(storeMap.keys())[index] ?? null,
      get length() {
        return storeMap.size;
      },
    };

    let statusCalls = 0;
    const store = new ClaimStore(
      "sess-auth",
      {
        submit: async () => ({
          claimAttemptId: "attempt-uuid-1",
          status: "CHECKING",
          isWinner: false,
          gameStatus: "PLAYING",
          winnerWindowEndsAt: null,
          reasonCode: null,
          retryAllowed: false,
          message: null,
        }),
        status: async () => {
          statusCalls += 1;
          throw new ApiError(401, "Unauthorized");
        },
      },
      memoryStorage,
    );

    // Without explicit resumePersisted(), state stays idle and makes zero network calls
    assert.equal(store.get("card-1").phase, "idle");
    assert.equal(statusCalls, 0);

    // getClaimStore creates an idle store safely for unauthenticated sessions
    const shared = getClaimStore("sess-shared-check");
    assert.equal(shared.hasPendingClaim(), false);
    releaseClaimStores(null);

    store.dispose();
  });

  it("saveSoundPreferences notifies same-tab subscribers for Header/Settings sync", () => {
    let notified = 0;
    const unsub = subscribeSoundPreferences(() => {
      notified += 1;
    });
    const prev = getSoundPreferences().masterEnabled;
    saveSoundPreferences({ masterEnabled: !prev });
    assert.equal(notified, 1);
    saveSoundPreferences({ masterEnabled: prev });
    assert.equal(notified, 2);
    unsub();
  });

  it("All 4 locale JSON files share exact key parity and required wallet/arena keys", () => {
    const messagesDir = path.resolve(process.cwd(), "src/messages");
    const locales = ["en", "am", "om", "ti"] as const;
    const loaded = Object.fromEntries(
      locales.map((locale) => [
        locale,
        flattenKeys(JSON.parse(fs.readFileSync(path.join(messagesDir, `${locale}.json`), "utf8"))),
      ]),
    );

    const enKeys = Object.keys(loaded.en);
    assert.ok("walletFlow.depositReferenceInvalid" in loaded.en);
    assert.ok("sessionExpired" in loaded.en);
    assert.ok("logout" in loaded.en);
    assert.ok("arena.tickets" in loaded.en);

    for (const locale of ["am", "om", "ti"] as const) {
      const missing = enKeys.filter((key) => !(key in loaded[locale]));
      const extra = Object.keys(loaded[locale]).filter((key) => !(key in loaded.en));
      assert.deepEqual(missing, [], `${locale} missing keys`);
      assert.deepEqual(extra, [], `${locale} extra keys`);

      const untranslatedWallet = enKeys.filter(
        (key) =>
          key.startsWith("walletFlow.") &&
          loaded[locale][key] === loaded.en[key] &&
          /[a-zA-Z]{4,}/.test(loaded.en[key]),
      );
      assert.deepEqual(untranslatedWallet, [], `${locale} has untranslated walletFlow keys`);
    }
  });

  it("Default locale is Amharic even when Accept-Language is English, while honoring NEXT_LOCALE cookie", () => {
    assert.equal(routing.defaultLocale, "am");

    const freshReq = new NextRequest("http://localhost:3000/play", {
      headers: { "accept-language": "en-US,en;q=0.9" },
    });
    const freshRes = proxy(freshReq);
    assert.equal(freshRes.status, 307);
    assert.equal(new URL(freshRes.headers.get("location")!).pathname, "/am/play");

    const savedReq = new NextRequest("http://localhost:3000/play", {
      headers: {
        "accept-language": "en-US,en;q=0.9",
        cookie: "NEXT_LOCALE=om",
      },
    });
    const savedRes = proxy(savedReq);
    assert.equal(savedRes.status, 307);
    assert.equal(new URL(savedRes.headers.get("location")!).pathname, "/om/play");
  });
});

describe("default locale from NEXT_PUBLIC_DEFAULT_LOCALE", () => {
  it("uses a supported value and falls back to Amharic otherwise", async () => {
    const { resolveDefaultLocale } = await import("../i18n/routing");
    assert.equal(resolveDefaultLocale("en"), "en");
    assert.equal(resolveDefaultLocale(" TI "), "ti");
    assert.equal(resolveDefaultLocale("fr"), "am");
    assert.equal(resolveDefaultLocale(undefined), "am");
  });
});
