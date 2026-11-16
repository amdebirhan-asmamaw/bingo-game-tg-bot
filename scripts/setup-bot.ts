import "dotenv/config";
import { createBot } from "../src/bot/bot";
import { appConfig } from "../src/config/app-config";

async function setupBot() {
  console.log("==================================================");
  console.log("🤖 Friends Bingo Telegram Bot Configuration Script");
  console.log("==================================================\n");

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    console.error("❌ Error: TELEGRAM_BOT_TOKEN is not set in environment or .env file.");
    process.exit(1);
  }

  const bot = createBot();

  try {
    // 1. Verify Bot Token and identity
    console.log("📡 Connecting to Telegram Bot API...");
    const me = await bot.api.getMe();
    console.log(`✅ Authenticated as: ${me.first_name} (@${me.username}) [ID: ${me.id}]\n`);

    // 2. Set Default Commands (English)
    console.log("⚙️  Setting bot commands (English)...");
    await bot.api.setMyCommands([
      { command: "start", description: "Start Friends Bingo & view lobby" },
      { command: "play", description: "Launch real-time multiplayer Bingo" },
      { command: "wallet", description: "Check balance, deposits & withdrawals" },
      { command: "rules", description: "Game rules and winning patterns" },
      { command: "help", description: "Assistance & customer support" },
    ]);
    console.log("✅ English commands registered successfully.");

    // 3. Set Amharic Commands
    console.log("⚙️  Setting bot commands (Amharic)...");
    await bot.api.setMyCommands(
      [
        { command: "start", description: "ፍሬንድስ ቢንጎን ጀምር" },
        { command: "play", description: "የቀጥታ ቢንጎ ተጫወት" },
        { command: "wallet", description: "ዋሌት እና ገንዘብ ማስገቢያ" },
        { command: "rules", description: "የጨዋታው ሕጎች እና መመሪያ" },
        { command: "help", description: "የእርዳታ እና ድጋፍ አገልግሎት" },
      ],
      { language_code: "am" },
    );
    console.log("✅ Amharic commands registered successfully.");

    // 4. Configure Chat Menu Button (Persistent WebApp Launcher)
    const tmaUrl = appConfig.tmaUrl;
    console.log(`\n📱 Setting Chat Menu Button pointing to: ${tmaUrl}...`);
    await bot.api.setChatMenuButton({
      menu_button: {
        type: "web_app",
        text: "🎮 Play Bingo",
        web_app: {
          url: tmaUrl,
        },
      },
    });
    console.log("✅ Chat Menu Button configured successfully (players can launch Mini App directly from chat bar).");

    // 5. Handle Webhook flags if provided
    const args = process.argv.slice(2);
    const webhookFlagIndex = args.indexOf("--webhook");
    const deleteWebhookFlag = args.includes("--delete-webhook");

    if (deleteWebhookFlag) {
      console.log("\n🧹 Removing active webhook for polling development...");
      await bot.api.deleteWebhook({ drop_pending_updates: false });
      console.log("✅ Webhook removed. Long-polling mode is now active.");
    } else if (webhookFlagIndex !== -1 && args[webhookFlagIndex + 1]) {
      const webhookUrl = args[webhookFlagIndex + 1];
      const secretToken = process.env.TELEGRAM_WEBHOOK_SECRET;
      console.log(`\n🔗 Registering Webhook to: ${webhookUrl}...`);
      await bot.api.setWebhook(webhookUrl, {
        secret_token: secretToken || undefined,
        drop_pending_updates: false,
        allowed_updates: ["message", "callback_query"],
      });
      console.log("✅ Webhook set successfully.");
    }

    console.log("\n==================================================");
    console.log("🎉 Friends Bingo Bot Setup Complete!");
    console.log("==================================================");
  } catch (err) {
    console.error("❌ Failed to setup bot:", err);
    process.exit(1);
  }
}

setupBot();
