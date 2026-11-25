import test from "node:test";
import assert from "node:assert/strict";
import {
  extractBackendErrorDetails,
  extractBackendErrorMessage,
  unwrapBackendData,
} from "../lib/auth/backend-fetch";
import {
  isValidEthiopianPhone,
  normalizeEthiopianPhone,
  toLocalEthiopianPhone,
} from "../lib/utils/phone.util";

test("extractBackendErrorDetails unwraps NestJS HttpExceptionFilter USER_BLOCKED envelope", () => {
  const envelope = {
    success: false,
    error: {
      statusCode: 403,
      code: "USER_BLOCKED",
      message: "Account is blocked",
      details: { reason: "Suspected multi-account bonus abuse" },
    },
  };
  const details = extractBackendErrorDetails(envelope);
  assert.equal(details.code, "USER_BLOCKED");
  assert.equal(details.message, "Account is blocked");
  assert.equal(details.reason, "Suspected multi-account bonus abuse");
});

test("extractBackendErrorMessage unwraps validation message arrays and flat 401 errors", () => {
  assert.equal(
    extractBackendErrorMessage({
      success: false,
      error: { message: ["password must be at least 6 characters", "phoneNumber invalid"] },
    }),
    "password must be at least 6 characters",
  );
  assert.equal(
    extractBackendErrorMessage({ statusCode: 401, message: "Current password is incorrect" }),
    "Current password is incorrect",
  );
  assert.equal(extractBackendErrorMessage(null, "Fallback error"), "Fallback error");
});

test("unwrapBackendData extracts data from { success: true, data } envelopes", () => {
  assert.deepEqual(unwrapBackendData({ success: true, data: { ok: 1 } }), { ok: 1 });
  assert.deepEqual(unwrapBackendData({ ok: 2 }), { ok: 2 });
});

test("Ethio Telecom phone validation accepts 09/+2519 and rejects 07 Safaricom numbers", () => {
  assert.equal(isValidEthiopianPhone("0912345678"), true);
  assert.equal(isValidEthiopianPhone("+251912345678"), true);
  assert.equal(isValidEthiopianPhone("251912345678"), true);
  assert.equal(normalizeEthiopianPhone("0912345678"), "251912345678");
  assert.equal(toLocalEthiopianPhone("251912345678"), "0912345678");

  // Backend OTP strictly requires ^2519\d{8}$
  assert.equal(isValidEthiopianPhone("0712345678"), false);
  assert.equal(isValidEthiopianPhone("+251712345678"), false);
  assert.equal(isValidEthiopianPhone("091234567"), false);
});
