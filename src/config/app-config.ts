export const appConfig = {
  name: process.env.NEXT_PUBLIC_APP_NAME || "Friends Bingo",
  description: "Play real-time multiplayer Bingo directly inside Telegram",
  currency: process.env.NEXT_PUBLIC_APP_CURRENCY || "ETB",
  defaultLocale: process.env.NEXT_PUBLIC_DEFAULT_LOCALE || "am",
  timezone: process.env.NEXT_PUBLIC_APP_TIMEZONE || "Africa/Addis_Ababa",
  apiUrl: process.env.NEXT_PUBLIC_API_URL || "http://localhost:3000/api/v1",
  socketUrl: process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:3000",
  tmaUrl: process.env.NEXT_PUBLIC_TMA_URL || "http://localhost:3000",
} as const;
