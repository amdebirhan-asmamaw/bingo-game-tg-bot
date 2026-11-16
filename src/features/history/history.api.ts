import { apiClient } from "@/lib/http/api-client";

export interface AttendedGameEntry {
  game: {
    id: string;
    gameNumber: number;
    prizeAmount: number;
    entryFee: number;
    ruleType?: string;
    finishedAt: string;
    calledNumbers?: Array<{ number: number; order: number; letter: string }>;
  };
  myCartelas: Array<{
    id: string;
    cartelaNumber: number;
    matrix: number[][];
    isWinner?: boolean;
  }>;
  hasWinningCartela: boolean;
}

export const historyApi = {
  async getAttendedHistory(): Promise<AttendedGameEntry[]> {
    const { data } = await apiClient.get<AttendedGameEntry[]>("/games/history/attended");
    return Array.isArray(data) ? data : (data as { items?: AttendedGameEntry[] })?.items || [];
  },
};
