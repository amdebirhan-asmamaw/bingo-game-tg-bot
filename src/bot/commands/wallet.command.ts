import { Context, InlineKeyboard } from "grammy";
import { appConfig } from "@/config/app-config";

export async function handleWalletCommand(ctx: Context) {
  const isAmharic = ctx.from?.language_code?.toLowerCase().startsWith("am");

  const keyboard = new InlineKeyboard()
    .webApp(
      isAmharic ? "💳 ዋሌት ክፈት እና ገንዘብ አስገባ" : "💳 Open Wallet & Deposit",
      `${appConfig.tmaUrl}/wallet`,
    )
    .row()
    .webApp(
      isAmharic ? "🎮 ቢንጎ ተጫወት" : "🎮 Play Bingo",
      appConfig.tmaUrl,
    );

  const walletInfoEn = `
💼 *Friends Bingo Wallet*

• Top-up instantly via **Telebirr**, **CBE Birr**, **Awash Bank**, or **Bank of Abyssinia**.
• Fast withdrawal processing to your preferred bank account or mobile wallet.
• View real-time balances, bonus cartelas, and transaction ledgers.

Open your wallet below to manage funds:
`;

  const walletInfoAm = `
💼 *የፍሬንድስ ቢንጎ ዋሌት*

• በ**ቴሌብር**፣ በ**ንግድ ባንክ**፣ በ**አዋሽ ባንክ** ወይም በ**አቢሲኒያ ባንክ** በፍጥነት ገንዘብ ያስገቡ።
• ያሸነፉትን ገንዘብ ወዲያውኑ ወደ ባንክ ሂሳብዎ ወይም ሞባይል ዋሌትዎ ማውጣት ይችላሉ።
• ሂሳብዎን፣ የቦነስ ካርቴላዎችን እና የግብይት ታሪክዎን በቅጽበት ይመልከቱ።

ሂሳብዎን ለማስተዳደር ከታች ያለውን ይጫኑ:
`;

  await ctx.reply(isAmharic ? walletInfoAm : walletInfoEn, {
    parse_mode: "Markdown",
    reply_markup: keyboard,
  });
}
