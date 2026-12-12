import request from "@/utils/request";

export interface LocalLibraryJellyfinMatch {
  id?: string;
  name?: string;
  played?: boolean;
  resolution?: string;
  playUrl?: string;
  streamUrl?: string;
  year?: number;
  type?: string;
}

export interface LocalLibraryEntry {
  id: string;
  name: string;
  library: "movies" | "tv" | "anime" | "concerts" | string;
  isDir: boolean;
  sizeBytes: number;
  sizeGB: number;
  mtime: string;
  videoCount: number;
  jellyfin?: LocalLibraryJellyfinMatch | null;
  isDuplicate?: boolean;
}

export const libraryApi = {
  async getLocal(): Promise<LocalLibraryEntry[]> {
    const res: any = await request.get<LocalLibraryEntry[]>("/api/library/local", {
      timeout: 30000,
    });
    const data = res?.data;
    if (Array.isArray(data)) return data as LocalLibraryEntry[];
    if (Array.isArray(data?.items)) return data.items as LocalLibraryEntry[];
    return [];
  },

  async deleteLocal(entry: { id?: string; library: string; name: string }): Promise<void> {
    await request.delete("/api/library/local", {
      data: {
        id: entry.id,
        library: entry.library,
        name: entry.name,
      },
      params: {
        library: entry.library,
        name: entry.name,
      },
      timeout: 30000,
    });
  },
};
