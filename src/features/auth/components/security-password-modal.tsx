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

  if (!isOpen) return null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword,
        newPassword,
      });
      haptics.notification("success");
      toast.success("Password changed successfully!");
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
      toast.success("OTP sent to your registered phone number!");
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
      toast.error("Please enter the OTP received on SMS");
      return;
    }
    if (newPassword.length < 6) {
      toast.error("New password must be at least 6 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    try {
      await setPasswordMutation.mutateAsync({
        otp,
        newPassword,
      });
      haptics.notification("success");
      toast.success("Password set successfully!");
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
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in-0">
      <div className="w-full max-w-sm rounded-3xl border border-slate-800 bg-slate-900 p-5 shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">🔒</span>
            <h3 className="text-base font-black text-white">
              {mode === "change" ? "Change Password" : "Set Account Password"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-slate-400 hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Mode Switcher if user wants to switch between change and set */}
        <div className="flex rounded-xl border border-slate-800 bg-slate-950 p-0.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => {
              haptics.selection();
              setMode("change");
            }}
            className={`flex-1 rounded-lg py-1.5 transition ${
              mode === "change"
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-400 hover:text-white"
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
                ? "bg-blue-600 text-white shadow-sm"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Set via OTP
          </button>
        </div>

        {mode === "change" ? (
          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="text-xs font-bold text-slate-300">Current Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-300">New Password</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="At least 6 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-slate-300">Confirm New Password</label>
              <input
                type="password"
                required
                minLength={6}
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={changePasswordMutation.isPending}
              className="w-full rounded-2xl bg-blue-600 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500 active:scale-95 disabled:opacity-50"
            >
              {changePasswordMutation.isPending ? "Updating..." : "Update Password"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSetPassword} className="space-y-3">
            {!otpSent ? (
              <div className="space-y-3 text-center py-2">
                <p className="text-xs text-slate-400">
                  We will send a one-time verification SMS code to your registered phone number.
                </p>
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={requestOtpMutation.isPending}
                  className="w-full rounded-2xl bg-blue-600 py-3 text-sm font-black text-white shadow-lg shadow-blue-600/30 transition hover:bg-blue-500 active:scale-95 disabled:opacity-50"
                >
                  {requestOtpMutation.isPending ? "Sending OTP..." : "📱 Send SMS Verification Code"}
                </button>
              </div>
            ) : (
              <>
                <div>
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-300">SMS Verification Code</label>
                    <button
                      type="button"
                      onClick={handleRequestOtp}
                      disabled={requestOtpMutation.isPending}
                      className="text-[10px] font-bold text-blue-400 hover:text-blue-300"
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
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm font-mono text-center text-white placeholder-slate-500 tracking-widest focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300">Set New Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="At least 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-300">Confirm Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    placeholder="Repeat password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={setPasswordMutation.isPending}
                  className="w-full rounded-2xl bg-emerald-600 py-3 text-sm font-black text-white shadow-lg shadow-emerald-600/30 transition hover:bg-emerald-500 active:scale-95 disabled:opacity-50"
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
