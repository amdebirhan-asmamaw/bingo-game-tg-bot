import { toast } from "sonner";
import { getWelcomeBonusDeniedMessage } from "./auth-errors";

export function markWelcomeBonusShown(userId: string): void {
  if (typeof window === "undefined" || !userId) return;
  window.sessionStorage.setItem(`fb_welcome_notice:${userId}`, "1");
}

export function showInteractiveBonusToast(options: {
  userId?: string;
  baseSuccessMessage: string;
  awarded?: number;
  deniedReason?: string | null;
}): void {
  const { userId, baseSuccessMessage, awarded, deniedReason } = options;
  if (userId && (awarded || deniedReason)) {
    markWelcomeBonusShown(userId);
  }
  const bonusSuffix =
    awarded && awarded > 0 ? ` 🎉 Awarded ${awarded} Free Cartelas!` : "";
  const successMsg = `${baseSuccessMessage}${bonusSuffix}`;
  toast.success(successMsg);

  if (!awarded) {
    const deniedMsg = getWelcomeBonusDeniedMessage(deniedReason);
    if (deniedMsg) {
      toast.info(deniedMsg);
    }
  }
}
