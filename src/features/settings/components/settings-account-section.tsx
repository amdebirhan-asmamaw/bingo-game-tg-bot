"use client";

import React, { useState } from "react";
import {
  ChevronRight,
  FileText,
  HeadphonesIcon,
  History,
  LayoutGrid,
  Lock,
  LogOut,
  ShieldCheck,
  Smartphone,
  Trophy,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { useAuth } from "@/features/auth/auth-context";
import { SecurityPasswordModal } from "@/features/auth/components/security-password-modal";
import { useSupportConfigQuery } from "@/features/settings";
import { Link, useRouter } from "@/i18n/navigation";
import { haptics } from "@/lib/telegram/haptics";

export function SettingsAccountSection() {
  const t = useTranslations();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const { data: supportConfig } = useSupportConfigQuery();

  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
  const [isTermsOpen, setIsTermsOpen] = useState(false);
  const [isLogoutConfirmOpen, setIsLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    haptics.notification("warning");
    try {
      await logout();
      router.replace("/play");
    } catch (err) {
      const errMsg = err instanceof Error && err.message ? err.message : t("cancel");
      toast.error(errMsg);
    } finally {
      setIsLoggingOut(false);
      setIsLogoutConfirmOpen(false);
    }
  };

  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm divide-y divide-border">
        <div className="flex items-center gap-2 bg-surface-raised/40 px-4 py-2.5">
          <ShieldCheck className="h-3.5 w-3.5 text-primary dark:text-gold" />
          <h3 className="text-[11px] font-black uppercase tracking-wider text-muted-foreground">
            Activity, Security & Support
          </h3>
        </div>

        <Link
          href="/history"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <History className="h-4 w-4 text-primary dark:text-gold" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("gameHistory")}</p>
              <p className="text-[10px] text-muted-foreground">Past rounds, winning boards & ball replays</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <Link
          href="/leaderboard"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <Trophy className="h-4 w-4 text-amber-500" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("leaderboard")}</p>
              <p className="text-[10px] text-muted-foreground">House champions & cartela win rankings</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <Link
          href="/cartelas"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <LayoutGrid className="h-4 w-4 text-purple-700 dark:text-amber-400" />
            <div>
              <p className="text-xs font-bold text-foreground">{t("cartelas")}</p>
              <p className="text-[10px] text-muted-foreground">Rule catalog, winning patterns & dabber studio</p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        {isAuthenticated && (
          <>
            <Link
              href="/profile/sessions"
              onClick={() => haptics.selection()}
              className="flex items-center justify-between px-4 py-3 hover:bg-surface-raised/50"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="h-4 w-4 text-primary dark:text-gold" />
                <div>
                  <p className="text-xs font-bold text-foreground">{t("activeSessions")}</p>
                  <p className="text-[10px] text-muted-foreground">Inspect signed-in devices & sign out others</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Link>

            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setIsPasswordModalOpen(true);
              }}
              className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-surface-raised/50"
            >
              <div className="flex items-center gap-3">
                <Lock className="h-4 w-4 text-primary dark:text-gold" />
                <div>
                  <p className="text-xs font-bold text-foreground">
                    {user?.hasPassword ? "Change Account Password" : "Set Account Password"}
                  </p>
                  <p className="text-[10px] text-muted-foreground">Required for withdrawals & multi-device login</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </button>
          </>
        )}

        <Link
          href="/support"
          onClick={() => haptics.selection()}
          className="flex items-center justify-between px-4 py-3 hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <HeadphonesIcon className="h-4 w-4 text-primary dark:text-gold" />
            <span className="text-xs font-bold text-foreground">{t("contactSupport")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </Link>

        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setIsTermsOpen(true);
          }}
          className="flex w-full items-center justify-between px-4 py-3 text-left hover:bg-surface-raised/50"
        >
          <div className="flex items-center gap-3">
            <FileText className="h-4 w-4 text-primary dark:text-gold" />
            <span className="text-xs font-bold text-foreground">{t("termsConditions")}</span>
          </div>
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        </button>
      </div>

      {isAuthenticated && (
        <button
          type="button"
          onClick={() => {
            haptics.selection();
            setIsLogoutConfirmOpen(true);
          }}
          disabled={isLoggingOut}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3.5 text-xs font-black text-rose-500 hover:bg-rose-500/15 active:scale-[0.99] transition-all"
        >
          <LogOut className="h-4 w-4" />
          <span>{isLoggingOut ? "Logging out..." : "Log Out Session"}</span>
        </button>
      )}

      {/* Logout Confirmation Bottom Sheet */}
      <BottomSheet
        open={isLogoutConfirmOpen}
        dismissible={!isLoggingOut}
        onClose={() => setIsLogoutConfirmOpen(false)}
        title="End Current Session?"
        subtitle="You can sign back in anytime with your phone or Telegram account."
      >
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={() => setIsLogoutConfirmOpen(false)}
            className="rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-muted-foreground"
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            onClick={() => void handleConfirmLogout()}
            disabled={isLoggingOut}
            className="rounded-2xl bg-rose-600 py-3 text-xs font-black text-white hover:bg-rose-500 disabled:opacity-50"
          >
            Log Out
          </button>
        </div>
      </BottomSheet>

      {/* Terms & Conditions Bottom Sheet */}
      <BottomSheet
        open={isTermsOpen}
        onClose={() => setIsTermsOpen(false)}
        title={t("termsConditions")}
      >
        <div className="space-y-3 text-xs text-muted-foreground">
          {supportConfig?.termsText ? (
            <p className="whitespace-pre-line">{supportConfig.termsText}</p>
          ) : (
            <>
              <p className="font-bold text-foreground">1. Fair Draw Guarantee</p>
              <p>
                Friends Bingo runs verified server-authoritative draws. BINGO claims must be
                received within the active winner window; simultaneous valid claims split the prize
                pool evenly.
              </p>
              <p className="font-bold text-foreground">2. Deposits & Withdrawals</p>
              <p>
                Deposits and payouts use supported Ethiopian payment channels (Telebirr, CBE and
                configured providers). Duplicate receipt references and abusive automation are
                rejected server-side.
              </p>
              <p className="font-bold text-foreground">3. Security & Account Conduct</p>
              <p>
                Players must protect account passwords and OTP codes. Suspended or blocked accounts
                cannot place entries or withdraw until reviewed by house support.
              </p>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsTermsOpen(false)}
            className="w-full rounded-2xl bg-[#F5C542] py-2.5 text-xs font-black text-[#2B0A57]"
          >
            I Understand
          </button>
        </div>
      </BottomSheet>

      <SecurityPasswordModal
        isOpen={isPasswordModalOpen}
        onClose={() => setIsPasswordModalOpen(false)}
        hasPassword={user?.hasPassword ?? true}
      />
    </div>
  );
}
