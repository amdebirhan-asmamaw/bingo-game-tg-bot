import { Context, InlineKeyboard } from "grammy";
import { appConfig } from "@/config/app-config";

export async function handleWalletCommand(ctx: Context) {
  const keyboard = new InlineKeyboard()
    .webApp("💳 Open Wallet & Deposit", `${appConfig.tmaUrl}/wallet`)
    .row()
    .webApp("🎮 Play Bingo", appConfig.tmaUrl);

  const walletInfo = `
💼 *Friends Bingo Wallet*

• Top-up instantly via **Telebirr**, **CBE Birr**, **Awash Bank**, or **Bank of Abyssinia**.
• Fast withdrawal processing to your preferred bank account or mobile wallet.
• View real-time balances, bonus cartelas, and transaction ledgers.

Open your wallet below to manage funds:
`;

  await ctx.reply(walletInfo, {
    parse_mode: "Markdown",
    reply_markup: keyboard,
  });
}
