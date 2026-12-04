import { NextRequest, NextResponse } from "next/server";
import {
  applySessionCookieUpdates,
  resolveServerAccessToken,
} from "@/lib/auth/bff-session";
import { resolveChekiConfig, resolveTelebirrReceiptBaseUrl } from "@/config/deposit-config";
import { chekiAnswerToLookup, type ChekiTelebirrAnswer } from "@/features/wallet/domain/cheki-receipt";
import { resolveTelebirrReceiptFetchTimeoutMs } from "@/lib/auth/bff-timeouts";
import { extractTelebirrReceipt } from "@/features/wallet/domain/telebirr-receipt";
import { parseReceiptHtml } from "@/lib/telebirr/receipt-html";

/**
 * Server-side Telebirr receipt lookup. The official receipt page cannot be
 * fetched from the Mini App webview (CORS), so the mobile app's on-device
 * preview runs here instead. The client can only choose the receipt code.
 *
 * Ethio Telecom only answers Ethiopian IPs. With CHEKI_BASE_URL/CHEKI_API_KEY
 * set, the lookup goes through the self-hosted cheki service on an Ethiopian
 * network; otherwise the fixed Ethio Telecom origin is fetched directly
 * (works only when this server runs in Ethiopia, e.g. local development).
 */
export const runtime = "nodejs";

const RECEIPT_BASE_URL = resolveTelebirrReceiptBaseUrl();
const CHEKI = resolveChekiConfig();
const REF_PATTERN = /^[A-Z0-9]{6,20}$/;
const CACHE_OK_TTL_MS = 5 * 60_000;
const CACHE_NOT_FOUND_TTL_MS = 20_000;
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

function logFailure(ref: string, what: string) {
  console.warn(`[telebirr-receipt] ${CHEKI ? "cheki" : "direct"} lookup ${what} for ****${ref.slice(-4)}`);
}

async function lookupViaCheki(ref: string, signal: AbortSignal): Promise<LookupResult> {
  const response = await fetch(`${CHEKI!.baseUrl}/verify`, {
    method: "POST",
    signal,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${CHEKI!.apiKey}` },
    body: JSON.stringify({ bank: "telebirr", reference: ref }),
  });
  const body = (await response.json().catch(() => null)) as ChekiTelebirrAnswer | null;
  const result = chekiAnswerToLookup(response.status, body);
  if (!result.ok) logFailure(ref, `HTTP ${response.status} (${result.reason})`);
  return result;
}

async function lookupDirect(ref: string, signal: AbortSignal): Promise<LookupResult> {
  const response = await fetch(`${RECEIPT_BASE_URL}/${ref}`, {
    signal,
    cache: "no-store",
    headers: {
      Accept: "text/html,application/xhtml+xml",
      "User-Agent": "FriendsBingo/1.0",
    },
  });
  if (!response.ok) logFailure(ref, `HTTP ${response.status}`);
  if (response.status === 404) return { ok: false, reason: "not_found", status: 404 };
  if (!response.ok) return { ok: false, reason: "upstream_error", status: response.status };
  const html = await response.text();
  if (!html.trim()) return { ok: false, reason: "unparsable" };
  const { tables, bodyText } = parseReceiptHtml(html);
  const receipt = extractTelebirrReceipt(tables, bodyText, ref);
  return receipt ? { ok: true, receipt } : { ok: false, reason: "unparsable" };
}

async function lookup(ref: string): Promise<LookupResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), resolveTelebirrReceiptFetchTimeoutMs());
  try {
    return CHEKI ? await lookupViaCheki(ref, controller.signal) : await lookupDirect(ref, controller.signal);
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    // Direct lookups from a non-Ethiopian host (Vercel) end here: set CHEKI_BASE_URL.
    logFailure(ref, `${aborted ? "timeout" : "error"}: ${error instanceof Error ? error.message : String(error)}`);
    return { ok: false, reason: aborted ? "timeout" : "upstream_error" };
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ ref: string }> }) {
  const { accessToken, updatedJwt, clearCookie, isHttps } = await resolveServerAccessToken(req, {
    allowTelegramFallback: true,
  });
  if (!accessToken) {
    const res = NextResponse.json({ message: "Unauthorized" }, { status: 401 });
    await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
    return res;
  }

  const { ref: rawRef } = await context.params;
  const ref = decodeURIComponent(rawRef ?? "").trim().toUpperCase();
  if (!REF_PATTERN.test(ref)) {
    const res = NextResponse.json({ message: "Invalid receipt code" }, { status: 400 });
    await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
    return res;
  }

  const cached = cache.get(ref);
  let result: LookupResult;
  const cacheTtlMs = cached?.result.ok ? CACHE_OK_TTL_MS : CACHE_NOT_FOUND_TTL_MS;
  if (cached && Date.now() - cached.at < cacheTtlMs) {
    result = cached.result;
  } else {
    result = await lookup(ref);
    // Only cache definitive answers; transient upstream failures should be retried.
    if (result.ok || result.reason === "not_found") remember(ref, result);
  }

  const res = NextResponse.json(result, {
    status: 200,
    headers: { "Cache-Control": "private, no-store" },
  });
  await applySessionCookieUpdates(res, updatedJwt, clearCookie, isHttps);
  return res;
}
