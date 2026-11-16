import { webhookCallback } from "grammy";
import { getBot } from "@/bot/bot";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;

  // Strict header verification for Telegram Webhook
  if (secretToken) {
    const receivedSecret = req.headers.get("x-telegram-bot-api-secret-token");
    if (receivedSecret !== secretToken) {
      console.warn("[Telegram Webhook] Unauthorized request: secret token mismatch");
      return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const bot = getBot();
    const handleUpdate = webhookCallback(
      bot,
      "std/http",
      secretToken ? { secretToken, timeoutMilliseconds: 10000 } : { timeoutMilliseconds: 10000 },
    );

    return await handleUpdate(req);
  } catch (error) {
    console.error("[Telegram Webhook Error]", error);
    // Return 200 or 500 quickly so Telegram doesn't aggressively retry broken requests
    return NextResponse.json({ ok: false, error: "Handled error" }, { status: 200 });
  }
}

export async function GET() {
  return NextResponse.json({
    status: "active",
    service: "Friends Bingo Telegram Bot Webhook",
    timestamp: new Date().toISOString(),
  });
}
