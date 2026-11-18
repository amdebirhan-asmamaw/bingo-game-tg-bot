/**
 * Resilient Per-Install Device Identity
 * Generates a persistent random UUID per client install so multi-device
 * sessions, token rotation, and per-device logouts do not collide.
 */

const DEVICE_ID_KEY = "fb_device_id";

function generateUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return "tma-" + Date.now().toString(36) + "-" + Math.random().toString(36).substring(2, 10);
}

export function getDeviceId(): string {
  if (typeof window === "undefined") {
    return "telegram-miniapp-ssr";
  }

  try {
    let deviceId = localStorage.getItem(DEVICE_ID_KEY);
    if (!deviceId || deviceId.trim().length === 0 || deviceId === "telegram-miniapp") {
      deviceId = generateUUID();
      localStorage.setItem(DEVICE_ID_KEY, deviceId);
    }
    return deviceId;
  } catch {
    return "telegram-miniapp-fallback";
  }
}
