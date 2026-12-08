import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveTelebirrReceiptSource } from "../config/deposit-config";

describe("Telebirr receipt source", () => {
  it("fetches Ethio Telecom directly when cheki is not configured", () => {
    assert.deepEqual(resolveTelebirrReceiptSource({}), {
      baseUrl: "https://transactioninfo.ethiotelecom.et/receipt",
      headers: {},
    });
  });

  it("reads the page through the cheki passthrough with its key", () => {
    assert.deepEqual(
      resolveTelebirrReceiptSource({
        CHEKI_BASE_URL: " https://cheki.example.com/ ",
        CHEKI_API_KEY: " secret-key ",
      }),
      {
        baseUrl: "https://cheki.example.com/telebirr/receipt",
        headers: { Authorization: "Bearer secret-key", "X-Api-Key": "secret-key" },
      },
    );
  });

  it("works without a key, sending no auth headers", () => {
    assert.deepEqual(resolveTelebirrReceiptSource({ CHEKI_BASE_URL: "https://cheki.example.com" }), {
      baseUrl: "https://cheki.example.com/telebirr/receipt",
      headers: {},
    });
  });

  it("ignores a key without a URL", () => {
    assert.equal(
      resolveTelebirrReceiptSource({ CHEKI_API_KEY: "k" }).baseUrl,
      "https://transactioninfo.ethiotelecom.et/receipt",
    );
  });
});
