export interface DabberOption {
  id: string;
  name: string;
  hex: string;
  twBg: string;
  twText: string;
  twBorder: string;
}

export const DABBER_OPTIONS: DabberOption[] = [
  {
    id: "emerald",
    name: "Emerald",
    hex: "#10b981",
    twBg: "bg-emerald-500",
    twText: "text-emerald-400",
    twBorder: "border-emerald-500",
  },
  {
    id: "amber",
    name: "Amber",
    hex: "#f59e0b",
    twBg: "bg-amber-500",
    twText: "text-amber-400",
    twBorder: "border-amber-500",
  },
  {
    id: "blue",
    name: "Electric Blue",
    hex: "#3b82f6",
    twBg: "bg-blue-500",
    twText: "text-blue-400",
    twBorder: "border-blue-500",
  },
  {
    id: "purple",
    name: "Neon Violet",
    hex: "#a855f7",
    twBg: "bg-purple-500",
    twText: "text-purple-400",
    twBorder: "border-purple-500",
  },
  {
    id: "rose",
    name: "Ruby Rose",
    hex: "#f43f5e",
    twBg: "bg-rose-500",
    twText: "text-rose-400",
    twBorder: "border-rose-500",
  },
];

const DABBER_STORAGE_KEY = "fb_selected_dabber";

export const getSelectedDabber = (): DabberOption => {
  if (typeof window === "undefined") return DABBER_OPTIONS[0];
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(DABBER_STORAGE_KEY);
  } catch {
    saved = null;
  }
  return DABBER_OPTIONS.find((opt) => opt.id === saved) || DABBER_OPTIONS[0];
};

const dabberListeners = new Set<() => void>();

export const setSelectedDabber = (id: string): void => {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DABBER_STORAGE_KEY, id);
  } catch {
    // storage blocked: the choice still applies for this page view
  }
  dabberListeners.forEach((cb) => cb());
};

/** Subscribe to dabber changes from this tab and from other tabs. */
export function subscribeDabber(onChange: () => void): () => void {
  dabberListeners.add(onChange);
  const onStorage = (e: StorageEvent) => {
    if (e.key === DABBER_STORAGE_KEY) onChange();
  };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => {
    dabberListeners.delete(onChange);
    if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
  };
}
