import { apiClient } from "@/lib/http/api-client";
import { GameSession, OperationsCurrentResponse } from "./games.types";

export const gamesApi = {
  async getCurrentOperations(): Promise<OperationsCurrentResponse> {
    const { data } = await apiClient.get<OperationsCurrentResponse>("/games/operations/current");
    return data;
  },

  async getSession(sessionId: string): Promise<GameSession> {
    const { data } = await apiClient.get<GameSession>(`/games/sessions/${sessionId}`);
    return data;
  },

  async getCalledNumbers(sessionId: string): Promise<Array<{ number: number; order: number; letter: string }>> {
    const { data } = await apiClient.get<Array<{ number: number; order: number; letter: string }>>(
      `/called-numbers/${sessionId}`,
    );
    return data;
  },
};
