import "dotenv/config";
import { createBot } from "./bot";

async function runPolling() {
  console.log("🤖 Starting Friends Bingo Telegram Bot in long-polling mode...");
  const bot = createBot();

  await bot.start({
    onStart: (info) => {
      console.log(`✅ Bot @${info.username} is running and listening for messages!`);
    },
  });
}

runPolling().catch((err) => {
  console.error("❌ Failed to start bot polling:", err);
  process.exit(1);
});
