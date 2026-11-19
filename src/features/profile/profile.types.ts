import type { User } from "@/features/auth";

export interface ProfileDetails extends User {
  avatarId?: string | null;
}
