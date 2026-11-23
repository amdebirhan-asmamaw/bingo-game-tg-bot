"use client";

import { useSyncExternalStore } from "react";
import { DABBER_OPTIONS, getSelectedDabber, subscribeDabber, type DabberOption } from "./dabber-theme";

/** The player's dabber colour; every card shares one subscription and updates in the same tab. */
export function useSelectedDabber(): DabberOption {
  return useSyncExternalStore(subscribeDabber, getSelectedDabber, () => DABBER_OPTIONS[0]);
}
