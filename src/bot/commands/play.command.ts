import { Context } from "grammy";
import { getMainMenuKeyboard } from "../keyboards/main-menu.keyboard";

export async function handlePlayCommand(ctx: Context) {
  await ctx.reply("🎯 *Ready to play?* Click below to enter the live game arena!", {
    parse_mode: "Markdown",
    reply_markup: getMainMenuKeyboard(),
  });
}
