"use client";

import React, { useState } from "react";
import { useRequestTelegramOtpMutation, useCompleteTelegramAuthMutation } from "../auth.queries";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface PhoneLinkModalProps {
  ticket: string;
  onSuccess: () => void;
}

export function PhoneLinkModal({ ticket, onSuccess }: PhoneLinkModalProps) {
  const t = useTranslations();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [step, setStep] = useState<"phone" | "otp">("phone");

  const requestOtpMutation = useRequestTelegramOtpMutation();
  const completeAuthMutation = useCompleteTelegramAuthMutation();

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phone || phone.length < 9) {
      const invalidPhoneMsg = "Please enter a valid phone number (e.g. 0912345678)";
      toast.error(invalidPhoneMsg);
      return;
    }

    try {
      const res = await requestOtpMutation.mutateAsync({ ticket, phoneNumber: phone });
      const successMsg = res.message || "Verification code sent via SMS!";
      toast.success(successMsg);
      setStep("otp");
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Failed to send SMS code";
      toast.error(msg);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otp || otp.length < 4) {
      const invalidOtpMsg = "Please enter the 6-digit OTP code";
      toast.error(invalidOtpMsg);
      return;
    }

    try {
      await completeAuthMutation.mutateAsync({
        ticket,
        phoneNumber: phone,
        otp,
      });
      const successMsg = "Account successfully linked!";
      toast.success(successMsg);
      onSuccess();
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Invalid OTP code";
      toast.error(msg);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm rounded-2xl border border-slate-700 bg-slate-900 p-6 text-white shadow-2xl">
        <div className="mb-4 text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-blue-600/20 text-2xl text-blue-400">
            📱
          </div>
          <h2 className="text-xl font-bold tracking-tight">{t("linkPhone")}</h2>
          <p className="mt-1 text-xs text-slate-400">
            {step === "phone"
              ? "Link your Ethiopian phone number to withdraw winnings and save your cartelas."
              : `Enter the SMS code sent to ${phone}`}
          </p>
        </div>

        {step === "phone" ? (
          <form onSubmit={handleSendOtp} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-300">Phone Number</label>
              <input
                type="tel"
                placeholder="0912345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={requestOtpMutation.isPending}
              className="w-full rounded-xl bg-blue-600 py-2.5 font-semibold text-white hover:bg-blue-500"
            >
              {requestOtpMutation.isPending ? "Sending code..." : "Send Verification Code"}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div>
              <label className="text-xs font-medium text-slate-300">SMS Verification Code</label>
              <input
                type="text"
                maxLength={6}
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-center text-lg font-bold tracking-widest text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                required
              />
            </div>
            <Button
              type="submit"
              disabled={completeAuthMutation.isPending}
              className="w-full rounded-xl bg-emerald-600 py-2.5 font-semibold text-white hover:bg-emerald-500"
            >
              {completeAuthMutation.isPending ? "Verifying..." : "Confirm & Play"}
            </Button>
            <button
              type="button"
              onClick={() => setStep("phone")}
              className="w-full text-center text-xs text-slate-400 hover:text-white"
            >
              Change Phone Number
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
