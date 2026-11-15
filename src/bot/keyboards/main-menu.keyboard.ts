import { InlineKeyboard } from "grammy";
import { appConfig } from "@/config/app-config";

export function getMainMenuKeyboard() {
  const tmaUrl = appConfig.tmaUrl;

  return new InlineKeyboard()
    .webApp("🎮 Play Friends Bingo", tmaUrl)
    .row()
    .webApp("💰 Wallet & Deposits", `${tmaUrl}/wallet`)
    .text("ℹ️ Rules & How to Play", "cmd_help");
}
