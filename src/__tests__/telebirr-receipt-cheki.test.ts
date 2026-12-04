import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveChekiConfig } from "../config/deposit-config";
import { chekiAnswerToLookup } from "../features/wallet/domain/cheki-receipt";

const VERIFIED = {
  success: true,
  verified: true,
  invoiceNumber: "DGS1BJ2WJ3",
  transactionStatus: "Completed",
  settledAmount: 150,
  totalPaid: 151.5,
  receiverName: "Sample Receiver",
  receiverAccount: "2519****3287",
};

describe("cheki config", () => {
  it("is off unless both the URL and the key are set", () => {
    assert.equal(resolveChekiConfig({}), null);
    assert.equal(resolveChekiConfig({ CHEKI_BASE_URL: "https://cheki.example.com" }), null);
    assert.equal(resolveChekiConfig({ CHEKI_API_KEY: "k" }), null);
  });

  it("trims the URL and its trailing slashes", () => {
    assert.deepEqual(
      resolveChekiConfig({ CHEKI_BASE_URL: " https://cheki.example.com// ", CHEKI_API_KEY: " key " }),
      { baseUrl: "https://cheki.example.com", apiKey: "key" },
    );
  });
});

describe("cheki answer → receipt lookup", () => {
  it("maps a verified Telebirr receipt to the preview fields", () => {
    assert.deepEqual(chekiAnswerToLookup(200, VERIFIED), {
      ok: true,
      receipt: {
        invoiceNumber: "DGS1BJ2WJ3",
        transactionStatus: "Completed",
        settledAmount: "150.00",
        creditedPartyName: "Sample Receiver",
        creditedPartyAccountNo: "2519****3287",
        totalPaidAmount: "151.50",
      },
    });
  });

  it("never passes a receipt that is unconfirmed or missing a field", () => {
    assert.deepEqual(chekiAnswerToLookup(200, { ...VERIFIED, verified: false }), { ok: false, reason: "unparsable" });
    assert.deepEqual(chekiAnswerToLookup(200, { ...VERIFIED, receiverAccount: undefined }), {
      ok: false,
      reason: "unparsable",
    });
  });

  it("separates not found, not confirmed and unreachable", () => {
    assert.deepEqual(chekiAnswerToLookup(422, { success: false, code: "notFound" }), {
      ok: false,
      reason: "not_found",
      status: 404,
    });
    assert.deepEqual(chekiAnswerToLookup(422, { success: false, code: "gate:status" }), {
      ok: false,
      reason: "unparsable",
    });
    for (const status of [401, 429, 502]) {
      assert.deepEqual(chekiAnswerToLookup(status, { success: false }), { ok: false, reason: "upstream_error", status });
    }
  });
});
