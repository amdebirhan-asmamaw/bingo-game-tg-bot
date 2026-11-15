import { Context } from "grammy";
import { getMainMenuKeyboard } from "../keyboards/main-menu.keyboard";

export async function handleHelpCommand(ctx: Context) {
  const helpText = `
ℹ️ *Friends Bingo — Rules & Guide*

1. *Registration:*
   Choose and register one or more cartelas before a game round begins (status: READY).
2. *Live Draw:*
   Numbers (1-75) under columns B-I-N-G-O are drawn sequentially.
3. *Marking:*
   Tap numbers on your cartela as they appear, or enable Auto-Mark in your Profile settings.
4. *Winning BINGO:*
   Complete any winning pattern (horizontal, vertical, diagonal, or 4 corners) and hit the **BINGO!** button before the round finishes!

Need support? Contact our 24/7 team in the app support tab.
`;

  await ctx.reply(helpText, {
    parse_mode: "Markdown",
    reply_markup: getMainMenuKeyboard(),
  });
}
