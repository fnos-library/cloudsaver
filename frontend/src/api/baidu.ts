import request from "@/utils/request";

export interface BaiduLibrary {
  key: "movies" | "concerts";
  label: string;
  dir: string;
}

export interface BaiduDiskInfo {
  freeGB: number;
  totalGB: number;
  usedPercent: number;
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
  disk?: BaiduDiskInfo;
}

export interface BaiduShareFile {
  fs_id: string;
  server_filename: string;
  path: string;
  size: number;
  sizeText: string;
  isdir: boolean;
}

export interface BaiduShareInfoResult {
  meta: any;
  list: BaiduShareFile[];
  dir?: string;
  hasMore?: boolean;
}

export interface BaiduVerifyBatchItem {
  url: string;
  pwd?: string;
}

export interface BaiduVerifyBatchResult {
  url: string;
  valid: boolean;
  fileCount?: number;
  totalSize?: number;
  totalSizeText?: string;
  error?: string;
}

export interface BaiduPreferences {
  autoCleanBaiduRemote: boolean;
  notifyWebhookUrl: string;
  notifyBarkUrl: string;
  notifyLarkWebhookUrl?: string;
  maxDownloadRate?: string;
  nightWindowEnabled?: boolean;
  nightWindowStart?: string;
  nightWindowEnd?: string;
}

export interface BaiduDownloadTask {
  id: string;
  title: string;
  canonicalName?: string;
  shareUrl: string;
  pwd: string;
  fsIds?: string[];
  remotePaths: string[];
  library: "movies" | "tv" | "anime" | "concerts";
  saveToDir: string;
  download: boolean;
  status: "queued" | "transferring" | "downloading" | "completed" | "failed" | "cancelled";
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
  async getShareInfo(url: string, pwd?: string, dir?: string, page?: number) {
    const res = await request.get<BaiduShareInfoResult>("/api/baidu/share-info", {
      params: { url, pwd, dir, page },
      timeout: 30000,
    });
    return res.data;
  },
  async verifyBatch(items: BaiduVerifyBatchItem[]) {
    const res = await request.post<BaiduVerifyBatchResult[]>(
      "/api/baidu/verify-batch",
      { items },
      { timeout: 45000 }
    );
    return res.data || [];
  },
  async startDownload(payload: {
    url: string;
    pwd?: string;
    title?: string;
    canonicalName?: string;
    fsIds?: string[];
    library?: "movies" | "tv" | "anime" | "concerts" | "auto";
    category?: string;
    fileNames?: string[];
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
  async retryTask(id: string) {
    const res = await request.post<BaiduDownloadTask>(
      `/api/baidu/tasks/${encodeURIComponent(id)}/retry`,
      {},
      { timeout: 30000 }
    );
    return res.data;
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
  async getPreferences() {
    const res = await request.get<BaiduPreferences>("/api/baidu/preferences");
    return res.data;
  },
  async savePreferences(prefs: Partial<BaiduPreferences>) {
    const res = await request.post<BaiduPreferences>("/api/baidu/preferences", prefs);
    return res.data;
  },
};
