export const appConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Friends Bingo",
  description: "Play real-time multiplayer Bingo directly inside Telegram",
  currency: process.env.NEXT_PUBLIC_APP_CURRENCY || "ETB",
  defaultLocale: process.env.NEXT_PUBLIC_DEFAULT_LOCALE || "am",
  timezone: process.env.NEXT_PUBLIC_APP_TIMEZONE || "Africa/Addis_Ababa",
  apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:3002",
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3002",
  tmaUrl: process.env.NEXT_PUBLIC_TMA_URL || "http://localhost:3000",
  /** Bot that sends player alerts (without "@"); the settings page links to it when set. */
  telegramBotUsername: (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "").replace(/^@/, ""),
} as const;
