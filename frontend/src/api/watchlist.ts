import request from "@/utils/request";

export interface WatchlistItem {
  id: string;
  title: string;
  year?: number | string;
  cover?: string;
  rate?: string;
  doubanUrl?: string;
  type?: string;
  quality?: string;
  autoDownload?: boolean;
  status?: "watching" | "found" | "downloaded" | "failed" | string;
  lastCheckedAt?: string;
  createdAt?: string;
  message?: string;
}

export interface AddWatchlistPayload {
  title: string;
  year?: number | string;
  cover?: string;
  rate?: string;
  doubanUrl?: string;
  type?: string;
  quality?: string;
  autoDownload?: boolean;
}

export const watchlistApi = {
  async list(): Promise<WatchlistItem[]> {
    const res = await request.get<WatchlistItem[]>("/api/watchlist");
    return Array.isArray(res.data) ? res.data : [];
  },
  async add(item: AddWatchlistPayload): Promise<WatchlistItem> {
    const res = await request.post<WatchlistItem>("/api/watchlist", item);
    return res.data as WatchlistItem;
  },
  async remove(id: string): Promise<void> {
    await request.delete(`/api/watchlist/${encodeURIComponent(id)}`);
  },
  async checkNow(id: string): Promise<any> {
    const res = await request.post(`/api/watchlist/${encodeURIComponent(id)}/check`, {}, { timeout: 60000 });
    return res.data;
  },
};
