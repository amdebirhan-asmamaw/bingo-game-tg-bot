"use client";

import React from "react";
import { SettingsAccountSection } from "./settings-account-section";
import { SettingsPreferencesSection } from "./settings-preferences-section";
import { SettingsProfileSection } from "./settings-profile-section";

/**
 * Unified Profile & Settings tab screen combining player identity, avatar customization,
 * wallet snapshot, Telegram linking, gameplay automation, appearance, security, and support.
 */
export function SettingsView() {
  return (
    <div className="space-y-3 pb-8">
      <SettingsProfileSection />
      <SettingsPreferencesSection />
      <SettingsAccountSection />
    </div>
  );
}
