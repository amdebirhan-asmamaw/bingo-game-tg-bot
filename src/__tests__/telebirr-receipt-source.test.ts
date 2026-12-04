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
        headers: { Authorization: "Bearer secret-key" },
      },
    );
  });

  it("needs both the URL and the key", () => {
    for (const env of [{ CHEKI_BASE_URL: "https://cheki.example.com" }, { CHEKI_API_KEY: "k" }]) {
      assert.equal(resolveTelebirrReceiptSource(env).baseUrl, "https://transactioninfo.ethiotelecom.et/receipt");
    }
  });
});
