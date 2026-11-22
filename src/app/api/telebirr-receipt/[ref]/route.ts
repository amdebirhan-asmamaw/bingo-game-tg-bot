import { NextRequest, NextResponse } from "next/server";
import { resolveServerAccessToken } from "@/lib/auth/bff-session";
import { extractTelebirrReceipt } from "@/features/wallet/domain/telebirr-receipt";
import { parseReceiptHtml } from "@/lib/telebirr/receipt-html";

/**
 * Server-side Telebirr receipt lookup. The official receipt page cannot be
 * fetched from the Mini App webview (CORS), so the mobile app's on-device
 * preview runs here instead. Only the fixed Ethio Telecom origin is ever
 * fetched; the client can only choose the receipt code.
 */
export const runtime = "nodejs";

const RECEIPT_BASE_URL = (
  process.env.TELEBIRR_RECEIPT_BASE_URL || "https://transactioninfo.ethiotelecom.et/receipt"
).replace(/\/+$/, "");
const REF_PATTERN = /^[A-Z0-9]{6,20}$/;
const FETCH_TIMEOUT_MS = 8_000;
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_MAX_ENTRIES = 500;

type LookupResult =
  | { ok: true; receipt: ReturnType<typeof extractTelebirrReceipt> }
  | { ok: false; reason: "not_found" | "unparsable" | "upstream_error" | "timeout"; status?: number };

const cache = new Map<string, { at: number; result: LookupResult }>();

function remember(ref: string, result: LookupResult) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(ref, { at: Date.now(), result });
}

async function lookup(ref: string): Promise<LookupResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(`${RECEIPT_BASE_URL}/${ref}`, {
      signal: controller.signal,
      cache: "no-store",
      headers: { Accept: "text/html" },
    });
    if (response.status === 404) return { ok: false, reason: "not_found", status: 404 };
    if (!response.ok) return { ok: false, reason: "upstream_error", status: response.status };
    const html = await response.text();
    if (!html.trim()) return { ok: false, reason: "unparsable" };
    const { tables, bodyText } = parseReceiptHtml(html);
    const receipt = extractTelebirrReceipt(tables, bodyText, ref);
    return receipt ? { ok: true, receipt } : { ok: false, reason: "unparsable" };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    return { ok: false, reason: aborted ? "timeout" : "upstream_error" };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ ref: string }> }) {
  const { accessToken } = await resolveServerAccessToken(req, { allowTelegramFallback: false });
  if (!accessToken) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }

  const { ref: rawRef } = await context.params;
  const ref = decodeURIComponent(rawRef ?? "").trim().toUpperCase();
  if (!REF_PATTERN.test(ref)) {
    return NextResponse.json({ message: "Invalid receipt code" }, { status: 400 });
  }

  const cached = cache.get(ref);
  let result: LookupResult;
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    result = cached.result;
  } else {
    result = await lookup(ref);
    // Only cache definitive answers; transient upstream failures should be retried.
    if (result.ok || result.reason === "not_found") remember(ref, result);
  }

  return NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "private, no-store" },
  });
}
