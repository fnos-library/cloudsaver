import request from "@/utils/request";

export interface BaiduLibrary {
  key: "movies" | "concerts";
  label: string;
  dir: string;
}

export interface BaiduStatus {
  cookieConfigured: boolean;
  cookieValid: boolean;
  cookieMessage: string;
  pcsReady: boolean;
  pcsLoggedIn: boolean;
  baiduSaveDir: string;
  libraries: BaiduLibrary[];
  activeDownloads: number;
}

export interface BaiduShareFile {
  fs_id: string;
  server_filename: string;
  path: string;
  size: number;
  sizeText: string;
  isdir: boolean;
}

export interface BaiduDownloadTask {
  id: string;
  title: string;
  shareUrl: string;
  pwd: string;
  remotePaths: string[];
  library: "movies" | "concerts";
  saveToDir: string;
  download: boolean;
  status: "transferring" | "downloading" | "completed" | "failed" | "cancelled";
  progress: number;
  speed: string;
  downloaded: string;
  totalSize: string;
  message: string;
  logs: string[];
  createdAt: string;
  updatedAt: string;
}

export const baiduApi = {
  async getStatus() {
    const res = await request.get<BaiduStatus>("/api/baidu/status");
    return res.data;
  },
  async getShareInfo(url: string, pwd?: string, dir?: string) {
    const res = await request.get<{ meta: any; list: BaiduShareFile[] }>("/api/baidu/share-info", {
      params: { url, pwd, dir },
      timeout: 30000,
    });
    return res.data;
  },
  async startDownload(payload: {
    url: string;
    pwd?: string;
    title?: string;
    fsIds?: string[];
    library?: "movies" | "concerts";
    download?: boolean;
  }) {
    const res = await request.post<BaiduDownloadTask>("/api/baidu/download", payload, {
      timeout: 30000,
    });
    return res.data;
  },
  async getTasks() {
    const res = await request.get<BaiduDownloadTask[]>("/api/baidu/tasks");
    return res.data || [];
  },
  async deleteTask(id: string) {
    return await request.delete(`/api/baidu/tasks/${encodeURIComponent(id)}`);
  },
  async updateCookie(cookie: string) {
    const res = await request.post<{ ok: boolean; message: string }>(
      "/api/baidu/cookie",
      { cookie },
      { timeout: 30000 }
    );
    return res.data;
  },
};
