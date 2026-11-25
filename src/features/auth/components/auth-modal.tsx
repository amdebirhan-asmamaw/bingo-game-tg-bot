"use client";

import React, { useEffect, useState } from "react";
import { useAuth } from "../use-auth";
import { AuthModalMode } from "../auth.types";
import { LoginView } from "./views/login-view";
import { RegisterView } from "./views/register-view";
import { ForgotPasswordView } from "./views/forgot-password-view";
import { PhoneLinkView } from "./views/phone-link-view";
import { GuestPromptView } from "./views/guest-prompt-view";
import { haptics } from "@/lib/telegram/haptics";
import { X, ArrowLeft } from "lucide-react";

export function AuthModal() {
  const {
    authModalOpen,
    authModalMode,
    pendingPhoneTicket,
    pendingPhoneInitial,
    openAuthModal,
    closeAuthModal,
    refetchUser,
  } = useAuth();

  const [localMode, setLocalMode] = useState<AuthModalMode | null>(null);

  // Reset local navigation override whenever external authModalMode or modal open state changes
  useEffect(() => {
    setLocalMode(null);
  }, [authModalMode, authModalOpen]);

  if (!authModalOpen) return null;

  const rawMode = localMode ?? authModalMode;
  const currentMode: AuthModalMode =
    rawMode === "link_phone" && !pendingPhoneTicket ? "guest_prompt" : rawMode;

  const handleNavigate = (mode: AuthModalMode, ticket?: string) => {
    haptics.selection();
    if (ticket) {
      openAuthModal(mode, ticket);
    }
    setLocalMode(mode);
  };

  const handleSuccess = async () => {
    setLocalMode(null);
    await refetchUser();
    closeAuthModal();
  };

  const handleClose = () => {
    haptics.selection();
    setLocalMode(null);
    closeAuthModal();
  };

  const showBackButton =
    currentMode === "login" ||
    currentMode === "register" ||
    currentMode === "forgot_password";

  const handleBack = () => {
    haptics.selection();
    if (currentMode === "forgot_password") {
      setLocalMode("login");
    } else {
      setLocalMode("guest_prompt");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-md animate-in fade-in duration-200">
      {/* Backdrop overlay */}
      <div
        className="fixed inset-0"
        onClick={handleClose}
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 w-full max-w-sm rounded-t-3xl sm:rounded-3xl border border-border bg-card p-6 text-foreground shadow-2xl animate-in slide-in-from-bottom duration-250 sm:slide-in-from-bottom-4 transition-colors max-h-[90vh] overflow-y-auto"
      >
        {/* Header Controls: Back & Close Buttons */}
        <div className="mb-2 flex items-center justify-between">
          {showBackButton ? (
            <button
              type="button"
              onClick={handleBack}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-raised border border-border text-muted-foreground hover:text-foreground active:scale-95 transition"
              aria-label="Back"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : (
            <div className="h-8 w-8" />
          )}

          {/* Close button */}
          <button
            type="button"
            onClick={handleClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-raised border border-border text-muted-foreground hover:text-foreground active:scale-95 transition"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Dynamic View Controller */}
        {currentMode === "guest_prompt" && (
          <GuestPromptView
            onSuccess={handleSuccess}
            onNavigate={handleNavigate}
          />
        )}

        {currentMode === "login" && (
          <LoginView
            onSuccess={handleSuccess}
            onNavigate={handleNavigate}
          />
        )}

        {currentMode === "register" && (
          <RegisterView
            onSuccess={handleSuccess}
            onNavigate={(mode) => {
              haptics.selection();
              setLocalMode(mode);
            }}
          />
        )}

        {currentMode === "forgot_password" && (
          <ForgotPasswordView
            onNavigate={(mode) => {
              haptics.selection();
              setLocalMode(mode);
            }}
          />
        )}

        {currentMode === "link_phone" && pendingPhoneTicket && (
          <PhoneLinkView
            ticket={pendingPhoneTicket}
            initialPhone={pendingPhoneInitial}
            onSuccess={handleSuccess}
          />
        )}
      </div>
    </div>
  );
}
