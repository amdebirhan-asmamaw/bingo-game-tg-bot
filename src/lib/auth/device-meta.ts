import { getDeviceId } from "./device-id";
import { getTelegramWebApp } from "@/lib/telegram/telegram-sdk";

export interface ClientDeviceMeta {
  deviceId: string;
  platform: string;
  deviceLabel: string;
  userAgent: string;
}

function detectOsLabel(ua: string, tgPlatform?: string): string {
  const lowerTg = (tgPlatform || "").toLowerCase();
  if (lowerTg === "ios") return "iOS";
  if (lowerTg === "android") return "Android";
  if (lowerTg === "macos") return "macOS";
  if (lowerTg === "tdesktop" || lowerTg === "windows") return "Desktop";
  if (lowerTg === "weba" || lowerTg === "webk" || lowerTg === "web") return "Telegram Web";

  const lowerUa = ua.toLowerCase();
  if (lowerUa.includes("iphone") || lowerUa.includes("ipad")) return "iOS";
  if (lowerUa.includes("android")) return "Android";
  if (lowerUa.includes("mac os")) return "macOS";
  if (lowerUa.includes("windows")) return "Windows";
  if (lowerUa.includes("linux")) return "Linux";
  return "Browser";
}

export function getClientDeviceMeta(): ClientDeviceMeta {
  const deviceId = getDeviceId();
  if (typeof window === "undefined") {
    return {
      deviceId,
      platform: "web",
      deviceLabel: "Telegram Mini App",
      userAgent: "NextJS-SSR",
    };
  }

  const ua = navigator.userAgent || "Unknown";
  const webApp = getTelegramWebApp();
  const isTma = Boolean(webApp?.initData && webApp.initData.length > 0);
  const tgPlatform = (webApp as { platform?: string } | null)?.platform;
  const osLabel = detectOsLabel(ua, tgPlatform);

  return {
    deviceId,
    platform: isTma ? "telegram" : "web",
    deviceLabel: isTma ? `Telegram Mini App (${osLabel})` : `Web (${osLabel})`,
    userAgent: ua.slice(0, 250),
  };
}
