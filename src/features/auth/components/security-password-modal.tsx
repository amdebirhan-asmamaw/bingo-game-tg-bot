"use client";

import React, { useEffect, useState } from "react";
import {
  useChangePasswordMutation,
  useRequestSetPasswordOtpMutation,
  useSetPasswordMutation,
} from "../auth.queries";
import { OtpCodeInput } from "./otp-code-input";
import { getReadableApiError } from "@/lib/http/api-client";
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
  const mode: "change" | "set" = hasPassword ? "change" : "set";

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);

  const changePasswordMutation = useChangePasswordMutation();
  const requestOtpMutation = useRequestSetPasswordOtpMutation();
  const setPasswordMutation = useSetPasswordMutation();

  // Clear form state whenever modal opens/closes or hasPassword changes
  useEffect(() => {
    if (!isOpen) {
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setOtp("");
      setOtpSent(false);
    }
  }, [isOpen, hasPassword]);

  if (!isOpen) return null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      const msg = "New password must be at least 6 characters";
      toast.error(msg);
      return;
    }
    if (newPassword.length > 72) {
      const msg = "New password cannot exceed 72 characters";
      toast.error(msg);
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match";
      toast.error(msg);
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword,
        newPassword,
      });
      haptics.notification("success");
      const okMsg = "Password changed successfully!";
      toast.success(okMsg);
      onClose();
    } catch (err: unknown) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to change password"));
    }
  };

  const handleRequestOtp = async () => {
    try {
      await requestOtpMutation.mutateAsync();
      setOtpSent(true);
      haptics.notification("success");
      const okMsg = "4-digit verification code sent to your registered phone!";
      toast.success(okMsg);
    } catch (err: unknown) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to send OTP"));
      throw err;
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 4) {
      const msg = "Please enter the 4-digit OTP received via SMS";
      toast.error(msg);
      return;
    }
    if (newPassword.length < 6) {
      const msg = "New password must be at least 6 characters";
      toast.error(msg);
      return;
    }
    if (newPassword.length > 72) {
      const msg = "New password cannot exceed 72 characters";
      toast.error(msg);
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = "Passwords do not match";
      toast.error(msg);
      return;
    }

    try {
      await setPasswordMutation.mutateAsync({
        otp,
        newPassword,
      });
      haptics.notification("success");
      const okMsg = "Password set successfully!";
      toast.success(okMsg);
      onClose();
    } catch (err: unknown) {
      haptics.notification("error");
      toast.error(getReadableApiError(err, "Failed to set password"));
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
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {mode === "change" ? (
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="text-xs font-bold text-foreground">Current Password</label>
              <input
                type="password"
                required
                maxLength={72}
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
                maxLength={72}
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
                maxLength={72}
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
                  We will send a 4-digit verification SMS code to your registered phone number.
                </p>
                <button
                  type="button"
                  onClick={() => void handleRequestOtp().catch(() => {})}
                  disabled={requestOtpMutation.isPending}
                  className="w-full rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-sm font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95 disabled:opacity-50"
                >
                  {requestOtpMutation.isPending ? "Sending OTP..." : "📱 Send SMS Verification Code"}
                </button>
              </div>
            ) : (
              <>
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-foreground">
                    4-Digit SMS Verification Code
                  </label>
                  <OtpCodeInput
                    value={otp}
                    length={4}
                    resendCooldownSeconds={30}
                    onChange={setOtp}
                    onResend={handleRequestOtp}
                    disabled={setPasswordMutation.isPending}
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-foreground">Set New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={72}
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
                    maxLength={72}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border bg-surface-raised px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:border-purple-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={setPasswordMutation.isPending || otp.length < 4}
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
