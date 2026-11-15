import { Context } from "grammy";
import { getMainMenuKeyboard } from "../keyboards/main-menu.keyboard";

export async function handleStartCommand(ctx: Context) {
  const firstName = ctx.from?.first_name || "Friend";

  const welcomeMessage = `
🎉 *Welcome to Friends Bingo, ${firstName}!*

Experience real-time Ethiopian multiplayer Bingo directly inside Telegram!

✨ *Features:*
• 🏆 Real cash prize pools & instant payouts
• 💳 Instant deposits with Telebirr, CBE, Awash & BOA
• 🔢 Live ball drawing with sound and auto-mark
• ⚡ Fast, secure, and authenticated with Telegram

Tap the button below to join the active game lobby!
`;

  await ctx.reply(welcomeMessage, {
    parse_mode: "Markdown",
    reply_markup: getMainMenuKeyboard(),
  });
}
