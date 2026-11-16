import { Bot } from "grammy";
import { handleStartCommand } from "./commands/start.command";
import { handlePlayCommand } from "./commands/play.command";
import { handleWalletCommand } from "./commands/wallet.command";
import { handleHelpCommand } from "./commands/help.command";

export function createBot(): Bot {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is not defined in environment variables");
  }

  const bot = new Bot(token);

  // Error boundary
  bot.catch((err) => {
    console.error("[Bot Error]", err.error);
  });

  // Commands
  bot.command("start", handleStartCommand);
  bot.command(["play", "lobby", "game"], handlePlayCommand);
  bot.command(["wallet", "balance", "deposit"], handleWalletCommand);
  bot.command(["help", "rules"], handleHelpCommand);

  // Callback query handlers
  bot.callbackQuery("cmd_help", async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleHelpCommand(ctx);
  });

  bot.callbackQuery("cmd_play", async (ctx) => {
    await ctx.answerCallbackQuery();
    await handlePlayCommand(ctx);
  });

  bot.callbackQuery("cmd_wallet", async (ctx) => {
    await ctx.answerCallbackQuery();
    await handleWalletCommand(ctx);
  });

  return bot;
}

// Global cached instance for serverless / edge runtime
let cachedBot: Bot | null = null;

export function getBot(): Bot {
  if (!cachedBot) {
    cachedBot = createBot();
  }
  return cachedBot;
}
