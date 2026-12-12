import axios from "axios";
import { STORAGE_KEYS } from "@/constants/storage";

export interface JellyfinLibraryItem {
  id: string;
  name: string;
  originalTitle?: string;
  year?: number;
  type: "Movie" | "Series" | string;
  playUrl: string;
  played?: boolean;
  resolution?: string;
  sizeBytes?: number;
  streamUrl?: string;
}

export interface JellyfinHomeItem {
  id: string;
  name: string;
  seriesName?: string;
  episodeTitle?: string;
  year?: number;
  type: "Movie" | "Series" | "Episode" | string;
  progressPercent?: number;
  imageUrl: string;
  playUrl: string;
}

export interface JellyfinHomeData {
  resume: JellyfinHomeItem[];
  latest: JellyfinHomeItem[];
}

export function resolveJellyfinUrl(path = "/jellyfin"): string {
  const target = path || "/jellyfin";
  if (/^https?:\/\//i.test(target)) {
    return target;
  }
  const normalized = target.startsWith("/") ? target : `/${target}`;
  if (typeof window !== "undefined" && window.location.port === "8008") {
    return `${window.location.protocol}//${window.location.hostname}:8096${normalized}`;
  }
  return normalized;
}

export const jellyfinApi = {
  async getLibrary(forceRefresh = false): Promise<JellyfinLibraryItem[]> {
    try {
      const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
      if (!token) return [];
      const baseURL = (import.meta.env.VITE_API_BASE_URL as string) || "";
      const res = await axios.get(`${baseURL}/api/jellyfin/library`, {
        params: forceRefresh ? { refresh: "1" } : undefined,
        timeout: 12000,
        withCredentials: true,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const payload = res?.data;
      if (Array.isArray(payload?.data)) {
        return payload.data as JellyfinLibraryItem[];
      }
      if (Array.isArray(payload)) {
        return payload as JellyfinLibraryItem[];
      }
      return [];
    } catch {
      return [];
    }
  },

  async getHome(): Promise<JellyfinHomeData> {
    try {
      const token = localStorage.getItem(STORAGE_KEYS.TOKEN);
      if (!token) return { resume: [], latest: [] };
      const baseURL = (import.meta.env.VITE_API_BASE_URL as string) || "";
      const res = await axios.get(`${baseURL}/api/jellyfin/home`, {
        timeout: 12000,
        withCredentials: true,
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = res?.data?.data || res?.data;
      return {
        resume: Array.isArray(data?.resume) ? data.resume : [],
        latest: Array.isArray(data?.latest) ? data.latest : [],
      };
    } catch {
      return { resume: [], latest: [] };
    }
  },
};
