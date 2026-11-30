"use client";

import React, { useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { ArrowLeft, X } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";
import { haptics } from "@/lib/telegram/haptics";
import { AuthModalMode } from "../auth.types";
import { useAuth, useAuthModal } from "../use-auth";
import { ConnectTelegramView } from "./views/connect-telegram-view";
import { ForgotPasswordView } from "./views/forgot-password-view";
import { LoginView } from "./views/login-view";
import { RegisterView } from "./views/register-view";

export function AuthModal() {
  const { authModalOpen, authModalMode, pendingPhoneTicket, pendingPhoneExpiresAt } = useAuthModal();
  const { openAuthModal, closeAuthModal, refetchUser } = useAuth();

  if (!authModalOpen) return null;

  return (
    <AuthModalContent
      key={`${authModalMode}:${pendingPhoneTicket ?? ""}`}
      authModalMode={authModalMode}
      pendingPhoneTicket={pendingPhoneTicket}
      pendingPhoneExpiresAt={pendingPhoneExpiresAt}
      openAuthModal={openAuthModal}
      closeAuthModal={closeAuthModal}
      refetchUser={refetchUser}
    />
  );
}

export interface AuthModalContentProps {
  authModalMode: AuthModalMode;
  pendingPhoneTicket: string | null;
  pendingPhoneExpiresAt: string | null;
  openAuthModal: (mode?: AuthModalMode, ticket?: string | null) => void;
  closeAuthModal: (options?: { keepPendingAction?: boolean }) => void;
  refetchUser: () => Promise<unknown>;
}

export function AuthModalContent({
  authModalMode,
  pendingPhoneTicket,
  pendingPhoneExpiresAt,
  openAuthModal,
  closeAuthModal,
  refetchUser,
}: AuthModalContentProps) {
  const tAuthModal = useTranslations("authModal");
  const [localMode, setLocalMode] = useState<AuthModalMode | null>(null);

  const rawMode = localMode ?? authModalMode;
  const currentMode: AuthModalMode =
    rawMode === "link_phone" && !pendingPhoneTicket ? "login" : rawMode;

  const handleNavigate = (mode: AuthModalMode, ticket?: string) => {
    haptics.selection();
    if (ticket) {
      openAuthModal(mode, ticket);
    }
    setLocalMode(mode);
  };

  // Signed in: any action queued by `requireAuth` still runs cleanly.
  const handleSuccess = async () => {
    setLocalMode(null);
    await refetchUser();
    closeAuthModal({ keepPendingAction: true });
  };

  const handleClose = () => {
    haptics.selection();
    setLocalMode(null);
    closeAuthModal();
  };

  const isPrimaryTabMode = currentMode === "login" || currentMode === "register";
  const showBackButton = currentMode === "forgot_password" || currentMode === "link_phone";

  return (
    <Modal
      onClose={handleClose}
      placement="sheetOnMobile"
      className="max-h-[92dvh] max-w-md overflow-y-auto px-5 pb-6 pt-4 sm:p-6"
    >
      {/* Drag indicator on phones */}
      <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-border sm:hidden" />

      {/* Top Chrome: Back / Brand Identity + Close */}
      <div className="mb-4 flex items-center justify-between gap-3">
        {showBackButton ? (
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setLocalMode("login");
            }}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-surface-raised text-muted-foreground transition hover:text-foreground active:scale-95"
            aria-label={tAuthModal("back")}
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
        ) : (
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#F5C542]/45 bg-gradient-to-br from-[#2B0A57] to-[#4C1D95] p-1 shadow-md shadow-[#2B0A57]/20">
              <Image
                src="/app-logo.png"
                alt="Friends Bingo"
                width={36}
                height={36}
                className="h-full w-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-black tracking-tight text-foreground">
                FRIENDS BINGO
              </p>
              <p className="truncate text-[11px] font-medium text-muted-foreground">
                {tAuthModal("brandSubtitle")}
              </p>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={handleClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border/80 bg-surface-raised text-muted-foreground transition hover:text-foreground active:scale-95"
          aria-label={tAuthModal("close")}
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Direct Switcher between Sign In & Create Account */}
      {isPrimaryTabMode && (
        <div
          role="tablist"
          aria-label="Authentication mode"
          className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-border/75 bg-surface-raised p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={currentMode === "login"}
            onClick={() => handleNavigate("login")}
            className={cn(
              "rounded-xl py-2 text-xs font-black transition-all",
              currentMode === "login"
                ? "bg-card text-[#4C1D95] shadow-sm dark:bg-[#231936] dark:text-[#F5C542]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tAuthModal("signInTab")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={currentMode === "register"}
            onClick={() => handleNavigate("register")}
            className={cn(
              "rounded-xl py-2 text-xs font-black transition-all",
              currentMode === "register"
                ? "bg-card text-[#4C1D95] shadow-sm dark:bg-[#231936] dark:text-[#F5C542]"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tAuthModal("createAccountTab")}
          </button>
        </div>
      )}

      {/* Active Auth Flow */}
      {currentMode === "login" && (
        <LoginView
          onSuccess={handleSuccess}
          onNavigate={handleNavigate}
        />
      )}

      {currentMode === "register" && (
        <RegisterView
          onSuccess={handleSuccess}
          onNavigate={handleNavigate}
        />
      )}

      {currentMode === "forgot_password" && (
        <ForgotPasswordView
          onNavigate={handleNavigate}
        />
      )}

      {currentMode === "link_phone" && pendingPhoneTicket && (
        <ConnectTelegramView
          ticket={pendingPhoneTicket}
          expiresAt={pendingPhoneExpiresAt}
          onSuccess={handleSuccess}
          onBackToSignIn={() => handleNavigate("login")}
        />
      )}
    </Modal>
  );
}
