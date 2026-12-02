"use client";

import React, { useState } from "react";
import { Modal } from "@/components/ui/modal";
import { useChangePasswordMutation, useRequestSetPasswordOtpMutation, useSetPasswordMutation } from "../auth.queries";
import { getAuthErrorMessage } from "../auth-errors";
import { OtpCodeInput } from "./otp-code-input";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";

interface SecurityPasswordModalProps {
  isOpen: boolean;
  onClose: () => void;
  hasPassword?: boolean;
  onPasswordSet?: () => void | Promise<void>;
}

export function SecurityPasswordModal({
  isOpen,
  onClose,
  hasPassword = true,
  onPasswordSet,
}: SecurityPasswordModalProps) {
  if (!isOpen) return null;
  return (
    <SecurityPasswordModalForm
      key={hasPassword ? "has-password" : "no-password"}
      onClose={onClose}
      hasPassword={hasPassword}
      onPasswordSet={onPasswordSet}
    />
  );
}

function SecurityPasswordModalForm({
  onClose,
  hasPassword,
  onPasswordSet,
}: {
  onClose: () => void;
  hasPassword: boolean;
  onPasswordSet?: () => void | Promise<void>;
}) {
  const mode: "change" | "set" = hasPassword ? "change" : "set";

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
    if (newPassword.length < 6 || newPassword.length > 72) {
      const errLen = "New password must be 6-72 characters";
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
      const msg = getAuthErrorMessage(err, "Failed to change password");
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
      const msg = getAuthErrorMessage(err, "Failed to send OTP");
      toast.error(msg);
    }
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 4) {
      const errOtp = "Please enter the 4-digit OTP received on SMS";
      toast.error(errOtp);
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      const errLen = "New password must be 6-72 characters";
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
      await onPasswordSet?.();
      onClose();
    } catch (err: unknown) {
      haptics.notification("error");
      const msg = getAuthErrorMessage(err, "Failed to set password");
      toast.error(msg);
    }
  };

  return (
    <Modal onClose={onClose} className="max-w-sm space-y-4 p-5">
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
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-foreground">
                    SMS Verification Code (4 digits)
                  </label>
                  <OtpCodeInput
                    length={4}
                    value={otp}
                    onChange={setOtp}
                    disabled={setPasswordMutation.isPending}
                    onResend={handleRequestOtp}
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
                  disabled={setPasswordMutation.isPending}
                  className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-black text-white shadow-md transition hover:bg-emerald-500 active:scale-95 disabled:opacity-50"
                >
                  {setPasswordMutation.isPending ? "Setting..." : "Confirm & Set Password"}
                </button>
              </>
            )}
          </form>
        )}
    </Modal>
  );
}
