"use client";

import React, { useState } from "react";
import { useChangePasswordMutation, useRequestSetPasswordOtpMutation, useSetPasswordMutation } from "../auth.queries";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";

interface SecurityPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  hasPassword?: boolean;
}

export function SecurityPasswordModal({
  isOpen,
  onClose,
  hasPassword = true,
}: SecurityPasswordModalProps) {
  if (!isOpen) return null;
  return (
    <SecurityPasswordModalForm
      key={hasPassword ? "has-password" : "no-password"}
      onClose={onClose}
      hasPassword={hasPassword}
    />
  );
}

function SecurityPasswordModalForm({
  onClose,
  hasPassword,
}: {
  onClose: () => void;
  hasPassword: boolean;
}) {
  const [mode, setMode] = useState<"change" | "set">(hasPassword ? "change" : "set");

  // Change password fields
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Set password fields
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const changePasswordMutation = useChangePasswordMutation();
  const requestOtpMutation = useRequestSetPasswordOtpMutation();
  const setPasswordMutation = useSetPasswordMutation();

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      const errLen = "New password must be at least 6 characters";
      toast.error(errLen);
      return;
    }
    if (newPassword !== confirmPassword) {
      const errMatch = "Passwords do not match";
      toast.error(errMatch);
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword,
        newPassword,
      });
      haptics.notification("success");
      const successChangeMsg = "Password changed successfully!";
      toast.success(successChangeMsg);
      onClose();
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to change password";
      toast.error(msg);
    }
  };

  const handleRequestOtp = async () => {
    try {
      await requestOtpMutation.mutateAsync();
      setOtpSent(true);
      haptics.notification("success");
      const otpSentMsg = "OTP sent to your registered phone number!";
      toast.success(otpSentMsg);
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to send OTP";
      toast.error(msg);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 4) {
      const errOtp = "Please enter the OTP received on SMS";
      toast.error(errOtp);
      return;
    }
    if (newPassword.length < 6) {
      const errLen = "New password must be at least 6 characters";
      toast.error(errLen);
      return;
    }
    if (newPassword !== confirmPassword) {
      const errMatch = "Passwords do not match";
      toast.error(errMatch);
      return;
    }

    try {
      await setPasswordMutation.mutateAsync({
        otp,
        newPassword,
      });
      haptics.notification("success");
      const successSetMsg = "Password set successfully!";
      toast.success(successSetMsg);
      onClose();
    } catch (err: unknown) {
      haptics.notification("error");
      const msg =
        (err as { response?: { data?: { message?: string } } })?.response?.data?.message ||
        "Failed to set password";
      toast.error(msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in-0">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">🔒</span>
            <h3 className="text-base font-black text-foreground">
              {mode === "change" ? "Change Password" : "Set Account Password"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-muted-foreground hover:text-foreground"
          >
            ✕
          </button>
        </div>

        {/* Mode Switcher when user already has a password and wants Change vs OTP reset */}
        {hasPassword && (
          <div className="flex rounded-xl border border-border bg-surface-raised p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setMode("change");
              }}
              className={`flex-1 rounded-lg py-1.5 transition ${
                mode === "change"
                  ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Change Existing
            </button>
            <button
              type="button"
              onClick={() => {
                haptics.selection();
                setMode("set");
              }}
              className={`flex-1 rounded-lg py-1.5 transition ${
                mode === "set"
                  ? "bg-purple-700 dark:bg-amber-500 text-white dark:text-slate-950 shadow-sm font-black"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Set via OTP
            </button>
          </div>
        )}

        {mode === "change" ? (
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="text-xs font-bold text-foreground">Current Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-foreground">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-foreground">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={changePasswordMutation.isPending}
              className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-sm font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95 disabled:opacity-50"
            >
              {changePasswordMutation.isPending ? "Updating..." : "Update Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSetPassword} className="space-y-3">
            {!otpSent ? (
              <div className="space-y-3 text-center py-2">
                <p className="text-xs text-muted-foreground">
                  We will send a one-time verification SMS code to your registered phone number.
                </p>
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={requestOtpMutation.isPending}
                  className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-sm font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95 disabled:opacity-50"
                >
                  {requestOtpMutation.isPending ? "Sending OTP..." : "📱 Send SMS Verification Code"}
                </button>
              </div>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-foreground">SMS Verification Code</label>
                    <button
                      type="button"
                      onClick={handleRequestOtp}
                      disabled={requestOtpMutation.isPending}
                      className="text-[10px] font-bold text-purple-700 dark:text-amber-400 hover:opacity-80"
                    >
                      Resend SMS
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    maxLength={8}
                    placeholder="123456"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm font-mono text-center text-foreground placeholder:text-muted-foreground/70 tracking-widest focus:border-purple-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-foreground">Set New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-foreground">Confirm Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={setPasswordMutation.isPending}
                  className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-black text-white shadow-md transition hover:bg-emerald-500 active:scale-95 disabled:opacity-50"
                >
                  {setPasswordMutation.isPending ? "Setting..." : "Confirm & Set Password"}
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
