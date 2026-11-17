export interface AvatarPreset {
  id: string;
  label: string;
  emoji: string;
  bgGradient: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  { id: "gold-crown", label: "Crown", emoji: "👑", bgGradient: "from-amber-400 to-amber-600" },
  { id: "purple-star", label: "Star", emoji: "⭐", bgGradient: "from-purple-500 to-indigo-600" },
  { id: "green-lucky", label: "Lucky", emoji: "🍀", bgGradient: "from-emerald-500 to-teal-600" },
  { id: "blue-diamond", label: "Diamond", emoji: "💎", bgGradient: "from-cyan-400 to-blue-600" },
  { id: "orange-fire", label: "Fire", emoji: "🔥", bgGradient: "from-orange-500 to-rose-600" },
  { id: "rocket-sky", label: "Rocket", emoji: "🚀", bgGradient: "from-blue-600 to-violet-600" },
  { id: "game-dice", label: "Dice", emoji: "🎲", bgGradient: "from-fuchsia-500 to-pink-600" },
  { id: "lion-king", label: "Lion", emoji: "🦁", bgGradient: "from-amber-500 to-yellow-600" },
  { id: "cool-fox", label: "Fox", emoji: "🦊", bgGradient: "from-orange-400 to-red-500" },
  { id: "target-bullseye", label: "Bullseye", emoji: "🎯", bgGradient: "from-red-500 to-rose-700" },
];

export function getSavedAvatarId(userId?: string): string | null {
  if (typeof window === "undefined" || !userId) return null;
  return localStorage.getItem(`fb_avatar_${userId}`) || null;
}

export function saveAvatarId(userId: string, avatarId: string | null): void {
  if (typeof window === "undefined") return;
  if (!avatarId) {
    localStorage.removeItem(`fb_avatar_${userId}`);
  } else {
    localStorage.setItem(`fb_avatar_${userId}`, avatarId);
  }
}
