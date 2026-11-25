import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const MESSAGES_DIR = path.resolve(process.cwd(), "src/messages");

function loadLocale(code: string): Record<string, unknown> {
  return JSON.parse(fs.readFileSync(path.join(MESSAGES_DIR, `${code}.json`), "utf8"));
}

function flattenKeys(obj: Record<string, unknown>, prefix = ""): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      for (const [ck, cv] of flattenKeys(v as Record<string, unknown>, full)) {
        out.set(ck, cv);
      }
    } else if (typeof v === "string") {
      out.set(full, v);
    }
  }
  return out;
}

test("all 4 locales (en, am, om, ti) have 100% key parity and no empty values", () => {
  const enMap = flattenKeys(loadLocale("en"));
  assert.ok(enMap.has("walletFlow.depositReferenceInvalid"), "depositReferenceInvalid must exist");
  assert.ok(
    !String(enMap.get("messagesFlow.supportFaq4A")).toLowerCase().includes("grant free cartelas"),
    "supportFaq4A should state ETB cashback, not free cartelas",
  );

  for (const code of ["am", "om", "ti"]) {
    const locMap = flattenKeys(loadLocale(code));
    const missing = [...enMap.keys()].filter((k) => !locMap.has(k));
    assert.deepEqual(missing, [], `${code}.json is missing keys: ${missing.join(", ")}`);

    for (const [k, val] of locMap.entries()) {
      assert.ok(val.trim().length > 0, `${code}.json has empty string at ${k}`);
    }
  }
});

test("messagesFlow and walletFlow are actually translated in am, om, and ti (no English copy-paste regressions)", () => {
  const enMap = flattenKeys(loadLocale("en"));
  const allowedIdentical = new Set(["messagesFlow.supportAdminName"]);

  for (const code of ["am", "om", "ti"]) {
    const locMap = flattenKeys(loadLocale(code));
    const untranslated: string[] = [];
    for (const [k, enVal] of enMap.entries()) {
      if (!k.startsWith("messagesFlow.") && !k.startsWith("walletFlow.")) continue;
      if (allowedIdentical.has(k)) continue;
      if (locMap.get(k) === enVal) {
        untranslated.push(k);
      }
    }
    assert.deepEqual(
      untranslated,
      [],
      `${code}.json has untranslated keys identical to English: ${untranslated.slice(0, 10).join(", ")}`,
    );
  }
});
