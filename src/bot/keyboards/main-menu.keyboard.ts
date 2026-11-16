import { InlineKeyboard } from "grammy";
import { appConfig } from "@/config/app-config";

export function getMainMenuKeyboard(startParam?: string, lang: "en" | "am" = "en") {
  const tmaUrl = appConfig.tmaUrl;
  const playUrl = startParam ? `${tmaUrl}?startapp=${encodeURIComponent(startParam)}` : tmaUrl;
  const walletUrl = `${tmaUrl}/wallet`;

  const playLabel = lang === "am" ? "🎮 ፍሬንድስ ቢንጎ ተጫወት" : "🎮 Play Friends Bingo";
  const walletLabel = lang === "am" ? "💰 ዋሌት እና ገንዘብ ማስገቢያ" : "💰 Wallet & Deposits";
  const rulesLabel = lang === "am" ? "ℹ️ የጨዋታው ሕጎች" : "ℹ️ Rules & How to Play";

  return new InlineKeyboard()
    .webApp(playLabel, playUrl)
    .row()
    .webApp(walletLabel, walletUrl)
    .text(rulesLabel, "cmd_help");
}
