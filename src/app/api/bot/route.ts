import { webhookCallback } from "grammy";
import { getBot } from "@/bot/bot";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const bot = getBot();
    const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;

    const handleUpdate = webhookCallback(
      bot,
      "std/http",
      secretToken ? { secretToken, timeoutMilliseconds: 25000 } : { timeoutMilliseconds: 25000 },
    );

    return await handleUpdate(req);
  } catch (error) {
    console.error("[Telegram Webhook Error]", error);
    return NextResponse.json({ ok: false, error: "Internal Error" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ status: "active", message: "Friends Bingo Telegram Bot Webhook" });
}
