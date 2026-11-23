import type { User } from "@/features/auth/auth.types";

export interface ProfileDetails extends User {
  avatarId?: string | null;
}
