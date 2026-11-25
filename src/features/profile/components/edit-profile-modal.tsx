"use client";

import React, { useEffect, useState } from "react";
import { AVATAR_PRESETS, saveAvatarId } from "../avatar-presets";
import { haptics } from "@/lib/telegram/haptics";
import { toast } from "sonner";

export function getUserInitials(name?: string | null): string {
  const parts = (name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "FB";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface EditProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  currentFullName: string;
  currentAvatarId: string | null;
  onAvatarChanged: (newAvatarId: string | null) => void;
}

export function EditProfileModal({
  isOpen,
  onClose,
  userId,
  currentFullName,
  currentAvatarId,
  onAvatarChanged,
}: EditProfileModalProps) {
  const [selectedAvatarId, setSelectedAvatarId] = useState<string | null>(currentAvatarId);

  useEffect(() => {
    if (isOpen) {
      setSelectedAvatarId(currentAvatarId);
    }
  }, [isOpen, currentAvatarId]);

  if (!isOpen) return null;

  const initials = getUserInitials(currentFullName);

  const handleSelect = (id: string | null) => {
    haptics.selection();
    setSelectedAvatarId(id);
  };

  const handleSave = () => {
    saveAvatarId(userId, selectedAvatarId);
    onAvatarChanged(selectedAvatarId);
    haptics.notification("success");
    const okMsg = "Profile avatar updated!";
    toast.success(okMsg);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-in fade-in-0">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 text-foreground shadow-2xl space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <span className="text-xl">🎨</span>
            <h3 className="text-base font-black text-foreground">Choose Avatar</h3>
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

        {/* Current Preview */}
        <div className="flex flex-col items-center justify-center py-2">
          {selectedAvatarId ? (
            (() => {
              const preset = AVATAR_PRESETS.find((p) => p.id === selectedAvatarId);
              return (
                <div
                  className={`flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-tr ${
                    preset?.bgGradient || "from-purple-800 to-amber-500"
                  } text-4xl shadow-xl shadow-purple-900/20 ring-4 ring-white/10`}
                >
                  {preset?.emoji || "👤"}
                </div>
              );
            })()
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-3xl bg-gradient-to-tr from-purple-800 via-indigo-600 to-amber-500 text-2xl font-black text-white shadow-xl shadow-purple-900/20 ring-4 ring-white/10">
              {initials}
            </div>
          )}
          <p className="mt-2 text-xs font-bold text-foreground">
            {selectedAvatarId
              ? AVATAR_PRESETS.find((p) => p.id === selectedAvatarId)?.label
              : "Initials Avatar"}
          </p>
        </div>

        {/* Presets Grid */}
        <div className="grid grid-cols-5 gap-2.5 max-h-48 overflow-y-auto p-1">
          {/* Option for initials */}
          <button
            type="button"
            onClick={() => handleSelect(null)}
            className={`flex flex-col items-center justify-center aspect-square rounded-2xl border transition ${
              selectedAvatarId === null
                ? "border-purple-600 bg-purple-600/20 ring-2 ring-purple-600/40"
                : "border-border bg-surface-raised hover:border-amber-500/40"
            }`}
          >
            <span className="text-xs font-black text-foreground">{initials}</span>
            <span className="text-[9px] text-muted-foreground font-medium mt-0.5">Initials</span>
          </button>

          {AVATAR_PRESETS.map((preset) => {
            const isSelected = selectedAvatarId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelect(preset.id)}
                className={`flex flex-col items-center justify-center aspect-square rounded-2xl border transition ${
                  isSelected
                    ? "border-amber-500 bg-amber-500/20 ring-2 ring-amber-500/50 scale-105"
                    : "border-border bg-surface-raised hover:border-amber-500/40"
                }`}
              >
                <span className="text-xl">{preset.emoji}</span>
                <span className="text-[9px] text-muted-foreground font-medium truncate max-w-[48px] mt-0.5">
                  {preset.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-2xl border border-border bg-surface-raised py-3 text-xs font-bold text-foreground transition hover:border-amber-500/40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 rounded-2xl bg-purple-700 dark:bg-amber-500 py-3 text-xs font-black text-white dark:text-slate-950 shadow-md transition hover:opacity-90 active:scale-95"
          >
            Save Avatar
          </button>
        </div>
      </div>
    </div>
  );
}
