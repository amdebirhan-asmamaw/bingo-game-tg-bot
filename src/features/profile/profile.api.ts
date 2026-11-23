import { apiClient } from "@/lib/http/api-client";
import type { User } from "@/features/auth/auth.types";

export const profileApi = {
  async getProfile(): Promise<User> {
    const { data } = await apiClient.get<User>("/users/me");
    return data;
  },
};
