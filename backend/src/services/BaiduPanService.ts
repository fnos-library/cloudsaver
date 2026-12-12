import axios, { AxiosInstance } from "axios";
import { spawn, execFile, ChildProcess } from "child_process";
import { promisify } from "util";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { JellyfinService } from "./JellyfinService";
import { NotifyService } from "./NotifyService";
import { logger } from "../utils/logger";
import {
  prepareStagedEntries,
  resolveUniqueDest,
  detectMediaLibrary,
  collectVideoFileNames,
} from "../utils/mediaStaging";

const execFileAsync = promisify(execFile);

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ERRNO_HINTS: Record<number, string> = {
  [-6]: "百度网盘 Cookie 已过期或未登录",
  [-9]: "提取码缺失或错误",
  [-21]: "分享链接已失效、被删除或不可访问",
  12: "批量转存失败（请检查网盘目标目录或空间配额）",
};

const MAX_TASKS = 50;
const ALLOWED_DOWNLOAD_RATES = new Set(["", "5M", "10M", "20M", "40M"]);

export interface ShareFileItem {
  fs_id: string;
  server_filename: string;
  path: string;
  size: number;
  sizeText: string;
  isdir: boolean;
}

export interface ShareMeta {
  surl: string;
  shareid: number;
  uk: number;
  bdstoken: string;
  randsk: string;
  share_page: string;
}

export interface VerifyBatchItemResult {
  url: string;
  ok: boolean;
  fileCount?: number;
  totalSize?: number;
  totalSizeText?: string;
  sampleName?: string;
  error?: string;
}

export type DownloadRateLimit = "" | "5M" | "10M" | "20M" | "40M";

export interface UserPreferences {
  autoCleanBaiduRemote: boolean;
  notifyWebhookUrl: string;
  notifyBarkUrl: string;
  notifyLarkWebhookUrl: string;
  maxDownloadRate: DownloadRateLimit;
  nightWindowEnabled: boolean;
  nightWindowStart: string;
  nightWindowEnd: string;
}

export type LibraryKey = "movies" | "tv" | "anime" | "concerts";

export interface DownloadTask {
  id: string;
  title: string;
  canonicalName?: string;
  hasExplicitCanonicalName?: boolean;
  shareUrl: string;
  pwd: string;
  fsIds?: string[];
  remotePaths: string[];
  library: LibraryKey;
  autoDetectLibrary?: boolean;
  category?: string;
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

export type TaskTerminalListener = (task: DownloadTask) => void;

function fmtSize(n: number): string {
  const units = ["B", "KB", "MB", "GB", "TB"];
  let val = n;
  for (const u of units) {
    if (val < 1024) {
      return u === "B" ? `${Math.round(val)}B` : `${val.toFixed(1)}${u}`;
    }
    val /= 1024;
  }
  return `${val.toFixed(1)}PB`;
}

function parseSizeToBytes(str: string): number {
  const m = str.trim().match(/^([\d.]+)\s*(B|KB|MB|GB|TB|KiB|MiB|GiB|TiB)?$/i);
  if (!m) return 0;
  const num = parseFloat(m[1]);
  const unit = (m[2] || "B").toUpperCase();
  const map: Record<string, number> = {
    B: 1,
    KB: 1024,
    KIB: 1024,
    MB: 1024 ** 2,
    MIB: 1024 ** 2,
    GB: 1024 ** 3,
    GIB: 1024 ** 3,
    TB: 1024 ** 4,
    TIB: 1024 ** 4,
  };
  return num * (map[unit] || 1);
}

function parseTimeToMinutes(hhmm: string, fallbackMinutes: number): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallbackMinutes;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (h < 0 || h > 23 || min < 0 || min > 59) return fallbackMinutes;
  return h * 60 + min;
}

function atomicWriteJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmpPath, filePath);
}

@injectable()
export class BaiduPanService {
  private tasks: DownloadTask[] = [];
  private activeProcs = new Map<string, ChildProcess>();
  private runningTaskIds = new Set<string>();
  private taskQueue: string[] = [];
  private taskSubscribers = new Set<(tasks: DownloadTask[]) => void>();
  private terminalListeners: TaskTerminalListener[] = [];
  private sseEmitTimer: NodeJS.Timeout | null = null;
  private tasksFile = path.resolve(process.env.DOWNLOAD_TASKS_FILE || "/app/data/download-tasks.json");
  private preferencesFile = path.resolve(process.env.PREFERENCES_FILE || "/app/data/preferences.json");
  private preferences: UserPreferences = {
    autoCleanBaiduRemote: false,
    notifyWebhookUrl: "",
    notifyBarkUrl: "",
    notifyLarkWebhookUrl: "",
    maxDownloadRate: "",
    nightWindowEnabled: false,
    nightWindowStart: "23:00",
    nightWindowEnd: "07:00",
  };
  private shareMetaCache = new Map<string, { meta: ShareMeta; expiresAt: number }>();
  private verifyBatchCache = new Map<string, { result: VerifyBatchItemResult; expiresAt: number }>();
  private cookieStatusCache: {
    cookieFile: string;
    cookieMtimeMs: number;
    cookieValid: boolean;
    cookieMessage: string;
    checkedAt: number;
  } | null = null;

  private static readonly COOKIE_STATUS_CACHE_TTL_MS = 120_000;
  private static readonly COOKIE_PROBE_INTERVAL_MS = 6 * 60 * 60 * 1000;
  private static readonly COOKIE_ALERT_COOLDOWN_MS = 24 * 60 * 60 * 1000;
  private static readonly SHARE_META_CACHE_TTL_MS = 10 * 60 * 1000;
  private static readonly VERIFY_BATCH_CACHE_TTL_MS = 10 * 60 * 1000;
  private lastCookieAlertAt = 0;

  constructor(
    @inject(TYPES.JellyfinService) private jellyfinService: JellyfinService,
    @inject(TYPES.NotifyService) private notifyService: NotifyService
  ) {
    this.loadTasks();
    this.loadPreferences();
    this.startNightWindowWatcher();
    this.startCookieLivenessProbe();
  }

  public onTaskTerminal(listener: TaskTerminalListener): void {
    this.terminalListeners.push(listener);
  }

  private emitTaskTerminal(task: DownloadTask): void {
    for (const listener of this.terminalListeners) {
      try {
        listener(task);
      } catch (err) {
        logger.warn("任务结束回调异常:", err);
      }
    }
  }

  public subscribeTasks(listener: (tasks: DownloadTask[]) => void): () => void {
    this.taskSubscribers.add(listener);
    return () => {
      this.taskSubscribers.delete(listener);
    };
  }

  private emitTasksUpdate(immediate = false): void {
    if (this.taskSubscribers.size === 0) return;
    if (immediate) {
      if (this.sseEmitTimer) {
        clearTimeout(this.sseEmitTimer);
        this.sseEmitTimer = null;
      }
      for (const sub of this.taskSubscribers) {
        try {
          sub(this.tasks);
        } catch {
          // ignore broken subscriber
        }
      }
      return;
    }
    if (!this.sseEmitTimer) {
      this.sseEmitTimer = setTimeout(() => {
        this.sseEmitTimer = null;
        for (const sub of this.taskSubscribers) {
          try {
            sub(this.tasks);
          } catch {
            // ignore broken subscriber
          }
        }
      }, 250);
      this.sseEmitTimer.unref();
    }
  }

  public getLibraries(): Array<{ key: LibraryKey; label: string; dir: string }> {
    return [
      {
        key: "movies",
        label: "电影",
        dir: process.env.DOWNLOAD_MOVIES_DIR || "/downloads/movies",
      },
      {
        key: "tv",
        label: "电视剧",
        dir: process.env.DOWNLOAD_TV_DIR || "/downloads/tv",
      },
      {
        key: "anime",
        label: "动漫",
        dir: process.env.DOWNLOAD_ANIME_DIR || "/downloads/anime",
      },
      {
        key: "concerts",
        label: "演唱会",
        dir: process.env.DOWNLOAD_CONCERTS_DIR || "/downloads/concerts",
      },
    ];
  }

  public getLibraryDir(library: LibraryKey): string {
    const found = this.getLibraries().find((l) => l.key === library);
    return found ? found.dir : this.getLibraries()[0].dir;
  }

  private getStagingRoot(): string {
    return path.resolve(process.env.DOWNLOAD_STAGING_DIR || "/downloads/.staging");
  }

  private getTaskStagingDir(taskId: string): string {
    return path.join(this.getStagingRoot(), taskId);
  }

  private getMaxConcurrentDownloads(): number {
    const parsed = parseInt(process.env.MAX_CONCURRENT_DOWNLOADS || "2", 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 2;
  }

  private getPcsBin(): string {
    return process.env.BAIDUPCS_BIN || "/usr/local/bin/BaiduPCS-Go";
  }

  private getPcsConfigDir(): string {
    return process.env.BAIDUPCS_CONFIG_DIR || "/app/pcs-config";
  }

  private buildPcsEnv(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env };
    for (const key of [
      "HTTP_PROXY",
      "HTTPS_PROXY",
      "ALL_PROXY",
      "http_proxy",
      "https_proxy",
      "all_proxy",
    ]) {
      delete env[key];
    }
    env.BAIDUPCS_GO_CONFIG_DIR = this.getPcsConfigDir();
    return env;
  }

  private startNightWindowWatcher(): void {
    const timer = setInterval(() => {
      if (this.taskQueue.length > 0 && this.isWithinNightWindow()) {
        this.drainQueue();
      }
    }, 60_000);
    timer.unref();
  }

  private startCookieLivenessProbe(): void {
    const runProbe = async () => {
      try {
        this.cookieStatusCache = null;
        const st = await this.getStatus();
        if (st.cookieConfigured && !st.cookieValid) {
          const now = Date.now();
          if (now - this.lastCookieAlertAt >= BaiduPanService.COOKIE_ALERT_COOLDOWN_MS) {
            this.lastCookieAlertAt = now;
            logger.warn(`百度网盘 Cookie 探活失效: ${st.cookieMessage}`);
            this.notifyService.notify(this.preferences, {
              event: "cookie_expired",
              title: "百度网盘 Cookie 已失效",
              body: `定时探活检测到百度网盘 Cookie 不可用（${st.cookieMessage}），请前往「设置」页面更新 Cookie，以免影响自动追更与下载。`,
              url: "http://tv.lan/setting",
            });
          }
        } else if (st.cookieValid) {
          this.lastCookieAlertAt = 0;
        }
      } catch (err) {
        logger.warn(`百度网盘 Cookie 定时探活异常: ${(err as Error).message}`);
      }
    };
    const timer = setInterval(() => {
      void runProbe();
    }, BaiduPanService.COOKIE_PROBE_INTERVAL_MS);
    timer.unref();
  }

  public isWithinNightWindow(now = new Date()): boolean {
    if (!this.preferences.nightWindowEnabled) return true;
    const startMin = parseTimeToMinutes(this.preferences.nightWindowStart, 23 * 60);
    const endMin = parseTimeToMinutes(this.preferences.nightWindowEnd, 7 * 60);
    const curMin = now.getHours() * 60 + now.getMinutes();
    if (startMin === endMin) return true;
    if (startMin < endMin) {
      return curMin >= startMin && curMin < endMin;
    }
    return curMin >= startMin || curMin < endMin;
  }

  private async applyPcsRateLimit(rate: DownloadRateLimit): Promise<void> {
    const pcsBin = this.getPcsBin();
    if (!fs.existsSync(pcsBin)) return;
    const rateArg = rate ? `${rate}B` : "0";
    try {
      await execFileAsync(pcsBin, ["config", "set", "--max_download_rate", rateArg], {
        env: this.buildPcsEnv(),
        timeout: 10_000,
      });
    } catch (err) {
      logger.warn(`设置 BaiduPCS-Go 限速失败 (${rateArg}): ${(err as Error).message}`);
    }
  }

  private loadPreferences(): void {
    try {
      if (fs.existsSync(this.preferencesFile)) {
        const raw = fs.readFileSync(this.preferencesFile, "utf-8");
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const rawRate = typeof parsed.maxDownloadRate === "string" ? parsed.maxDownloadRate.trim() : "";
          this.preferences = {
            autoCleanBaiduRemote: Boolean(parsed.autoCleanBaiduRemote),
            notifyWebhookUrl: typeof parsed.notifyWebhookUrl === "string" ? parsed.notifyWebhookUrl.trim() : "",
            notifyBarkUrl: typeof parsed.notifyBarkUrl === "string" ? parsed.notifyBarkUrl.trim() : "",
            notifyLarkWebhookUrl:
              typeof parsed.notifyLarkWebhookUrl === "string" ? parsed.notifyLarkWebhookUrl.trim() : "",
            maxDownloadRate: ALLOWED_DOWNLOAD_RATES.has(rawRate) ? (rawRate as DownloadRateLimit) : "",
            nightWindowEnabled: Boolean(parsed.nightWindowEnabled),
            nightWindowStart:
              typeof parsed.nightWindowStart === "string" && /^\d{2}:\d{2}$/.test(parsed.nightWindowStart)
                ? parsed.nightWindowStart
                : "23:00",
            nightWindowEnd:
              typeof parsed.nightWindowEnd === "string" && /^\d{2}:\d{2}$/.test(parsed.nightWindowEnd)
                ? parsed.nightWindowEnd
                : "07:00",
          };
        }
      }
    } catch (err) {
      logger.warn("加载偏好设置失败:", err);
    }
  }

  public getPreferences(): UserPreferences {
    return { ...this.preferences };
  }

  public async savePreferences(input: Partial<UserPreferences>): Promise<UserPreferences> {
    const rawRate =
      typeof input.maxDownloadRate === "string"
        ? input.maxDownloadRate.trim()
        : this.preferences.maxDownloadRate;
    const nextRate: DownloadRateLimit = ALLOWED_DOWNLOAD_RATES.has(rawRate)
      ? (rawRate as DownloadRateLimit)
      : this.preferences.maxDownloadRate;

    const next: UserPreferences = {
      autoCleanBaiduRemote:
        typeof input.autoCleanBaiduRemote === "boolean"
          ? input.autoCleanBaiduRemote
          : this.preferences.autoCleanBaiduRemote,
      notifyWebhookUrl:
        typeof input.notifyWebhookUrl === "string"
          ? input.notifyWebhookUrl.trim()
          : this.preferences.notifyWebhookUrl,
      notifyBarkUrl:
        typeof input.notifyBarkUrl === "string"
          ? input.notifyBarkUrl.trim()
          : this.preferences.notifyBarkUrl,
      notifyLarkWebhookUrl:
        typeof input.notifyLarkWebhookUrl === "string"
          ? input.notifyLarkWebhookUrl.trim()
          : this.preferences.notifyLarkWebhookUrl,
      maxDownloadRate: nextRate,
      nightWindowEnabled:
        typeof input.nightWindowEnabled === "boolean"
          ? input.nightWindowEnabled
          : this.preferences.nightWindowEnabled,
      nightWindowStart:
        typeof input.nightWindowStart === "string" && /^\d{2}:\d{2}$/.test(input.nightWindowStart)
          ? input.nightWindowStart
          : this.preferences.nightWindowStart,
      nightWindowEnd:
        typeof input.nightWindowEnd === "string" && /^\d{2}:\d{2}$/.test(input.nightWindowEnd)
          ? input.nightWindowEnd
          : this.preferences.nightWindowEnd,
    };

    const rateChanged = next.maxDownloadRate !== this.preferences.maxDownloadRate;
    this.preferences = next;

    try {
      atomicWriteJson(this.preferencesFile, next);
    } catch (err) {
      logger.warn("保存偏好设置失败:", err);
    }

    if (rateChanged) {
      await this.applyPcsRateLimit(next.maxDownloadRate);
    }

    if (this.taskQueue.length > 0 && this.isWithinNightWindow()) {
      this.drainQueue();
    }

    return { ...this.preferences };
  }

  private async moveStagedToLibrary(
    stagedPaths: string[],
    destDir: string,
    task: DownloadTask
  ): Promise<string[]> {
    fs.mkdirSync(destDir, { recursive: true });
    const movedDestinations: string[] = [];

    for (const src of stagedPaths) {
      if (!fs.existsSync(src)) continue;
      const entryName = path.basename(src);
      const isDir = fs.statSync(src).isDirectory();
      const dest = resolveUniqueDest(destDir, entryName, task.id, isDir);
      try {
        fs.renameSync(src, dest);
        movedDestinations.push(dest);
      } catch (err) {
        const code = (err as NodeJS.ErrnoException).code;
        if (code === "EXDEV") {
          await fs.promises.cp(src, dest, { recursive: true });
          await fs.promises.rm(src, { recursive: true, force: true });
          await this.fixDownloadedPermissions([dest], task);
          movedDestinations.push(dest);
        } else {
          throw err;
        }
      }
    }
    return movedDestinations;
  }

  private cleanupStagingDir(taskId: string): void {
    const dir = this.getTaskStagingDir(taskId);
    try {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    } catch (err) {
      logger.warn(`清理暂存目录失败 (${dir}): ${(err as Error).message}`);
    }
  }

  private cleanupOrphanStagingDirs(): void {
    const root = this.getStagingRoot();
    try {
      if (!fs.existsSync(root)) return;
      const activeIds = new Set<string>(
        this.tasks
          .filter((t) => t.status === "queued" || t.status === "transferring" || t.status === "downloading")
          .map((t) => t.id)
      );
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (activeIds.has(entry.name)) continue;
        const fullPath = path.join(root, entry.name);
        try {
          fs.rmSync(fullPath, { recursive: true, force: true });
          logger.info(`启动清理残留暂存目录: ${entry.name}`);
        } catch (err) {
          logger.warn(`清理残留暂存目录失败 (${fullPath}): ${(err as Error).message}`);
        }
      }
    } catch (err) {
      logger.warn(`扫描暂存根目录失败 (${root}): ${(err as Error).message}`);
    }
  }

  private async cleanBaiduRemotePaths(remotePaths: string[], task: DownloadTask): Promise<void> {
    if (!this.preferences.autoCleanBaiduRemote || remotePaths.length === 0) return;
    const pcsBin = this.getPcsBin();
    if (!fs.existsSync(pcsBin)) return;

    for (const remotePath of remotePaths) {
      try {
        await execFileAsync(pcsBin, ["rm", remotePath], {
          env: this.buildPcsEnv(),
          timeout: 30000,
        });
        this.appendLog(task, `已清理百度网盘临时转存: ${remotePath}`);
      } catch (err) {
        const msg = (err as Error).message;
        logger.warn(`清理百度网盘远端文件失败 (${remotePath}): ${msg}`);
        this.appendLog(task, `清理网盘临时文件跳过 (${path.basename(remotePath)}): ${msg}`);
      }
    }
  }

  private getDiskSpace(
    targetDir: string
  ): { freeGB: number; totalGB: number; usedPercent: number } | undefined {
    try {
      if (!fs.existsSync(targetDir)) {
        return undefined;
      }
      const stat = fs.statfsSync(targetDir);
      const totalBytes = Number(stat.blocks) * Number(stat.bsize);
      const freeBytes = Number(stat.bavail) * Number(stat.bsize);
      if (!Number.isFinite(totalBytes) || totalBytes <= 0) {
        return undefined;
      }
      const GB = 1024 ** 3;
      const totalGB = Math.round((totalBytes / GB) * 10) / 10;
      const freeGB = Math.round((freeBytes / GB) * 10) / 10;
      const usedPercent = Math.min(
        100,
        Math.max(0, Math.round(((totalBytes - freeBytes) / totalBytes) * 100))
      );
      return { freeGB, totalGB, usedPercent };
    } catch (err) {
      logger.warn(`获取磁盘空间失败 (${targetDir}): ${(err as Error).message}`);
      return undefined;
    }
  }

  private async fixDownloadedPermissions(targets: string[], task: DownloadTask): Promise<void> {
    const rawOwner = (process.env.DOWNLOAD_OWNER_UID_GID || "1000:1001").trim();
    const owner = /^\d+:\d+$/.test(rawOwner) ? rawOwner : "1000:1001";
    if (owner !== rawOwner) {
      logger.warn(`无效的 DOWNLOAD_OWNER_UID_GID=${rawOwner}，回退为 ${owner}`);
    }
    for (const target of targets) {
      if (!fs.existsSync(target)) continue;
      try {
        await execFileAsync("chown", ["-R", owner, "--", target]);
        await execFileAsync("chmod", ["-R", "a+rX", "--", target]);
      } catch (err) {
        const msg = (err as Error).message;
        logger.warn(`修正下载目录权限失败 (${target}): ${msg}`);
        this.appendLog(task, `权限修正警告 (${path.basename(target)}): ${msg}`);
      }
    }
  }

  private resolveCookieFile(): string | null {
    const candidates = [
      "/app/data/baidu_cookie",
      process.env.BAIDU_COOKIE_FILE || "",
      "/app/config/baidu_cookie",
    ].filter(Boolean);
    for (const p of candidates) {
      if (fs.existsSync(p) && fs.statSync(p).size > 0) {
        return p;
      }
    }
    return null;
  }

  private readCookie(): string {
    const file = this.resolveCookieFile();
    if (!file) {
      throw new Error("未找到百度网盘 Cookie 文件，请先在设置页配置或挂载 /app/config/baidu_cookie");
    }
    return fs.readFileSync(file, "utf-8").trim();
  }

  private createBaiduClient(extraCookies: Record<string, string> = {}): AxiosInstance {
    const rawCookie = this.readCookie();
    const merged: Record<string, string> = {};
    for (const part of rawCookie.split(";")) {
      const idx = part.indexOf("=");
      if (idx > 0) {
        merged[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
      }
    }
    Object.assign(merged, extraCookies);
    const cookieHeader = Object.entries(merged)
      .map(([k, v]) => `${k}=${v}`)
      .join("; ");

    return axios.create({
      proxy: false,
      timeout: 20000,
      headers: {
        "User-Agent": UA,
        Referer: "https://pan.baidu.com/disk/main",
        Cookie: cookieHeader,
      },
    });
  }

  private loadTasks(): void {
    try {
      if (fs.existsSync(this.tasksFile)) {
        const raw = fs.readFileSync(this.tasksFile, "utf-8");
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.tasks = parsed.slice(0, MAX_TASKS).map((t: DownloadTask) => {
            if (t.status === "queued" || t.status === "transferring" || t.status === "downloading") {
              return {
                ...t,
                status: "failed",
                message: "容器重启，下载任务中断",
              };
            }
            return t;
          });
        }
      }
    } catch (err) {
      logger.warn("加载下载任务记录失败:", err);
      this.tasks = [];
    }
    this.cleanupOrphanStagingDirs();
  }

  private saveTasks(): void {
    try {
      if (this.tasks.length > MAX_TASKS) {
        this.tasks = this.tasks.slice(0, MAX_TASKS);
      }
      atomicWriteJson(this.tasksFile, this.tasks);
    } catch (err) {
      logger.warn("保存下载任务记录失败:", err);
    }
    this.emitTasksUpdate(true);
  }

  public getTasks(): DownloadTask[] {
    return this.tasks;
  }

  public async getStatus() {
    const pcsBin = this.getPcsBin();
    const pcsConfigDir = this.getPcsConfigDir();
    const pcsReady = fs.existsSync(pcsBin);
    const pcsLoggedIn = fs.existsSync(path.join(pcsConfigDir, "pcs_config.json"));
    const cookieFile = this.resolveCookieFile();
    let cookieValid = false;
    let cookieMessage = cookieFile ? "已配置" : "未配置 Cookie";

    if (cookieFile) {
      let cookieMtimeMs = 0;
      try {
        cookieMtimeMs = fs.statSync(cookieFile).mtimeMs;
      } catch {
        cookieMtimeMs = 0;
      }
      const now = Date.now();
      if (
        this.cookieStatusCache &&
        this.cookieStatusCache.cookieFile === cookieFile &&
        this.cookieStatusCache.cookieMtimeMs === cookieMtimeMs &&
        now - this.cookieStatusCache.checkedAt < BaiduPanService.COOKIE_STATUS_CACHE_TTL_MS
      ) {
        cookieValid = this.cookieStatusCache.cookieValid;
        cookieMessage = this.cookieStatusCache.cookieMessage;
      } else {
        try {
          const client = this.createBaiduClient();
          const res = await client.get("https://pan.baidu.com/api/list", {
            params: { dir: "/", num: "1", web: "1" },
            timeout: 8000,
          });
          if (res.data?.errno === 0) {
            cookieValid = true;
            cookieMessage = "百度网盘已连接";
          } else {
            cookieMessage = ERRNO_HINTS[res.data?.errno] || `errno=${res.data?.errno}`;
          }
        } catch (err) {
          cookieMessage = (err as Error).message;
        }
        this.cookieStatusCache = {
          cookieFile,
          cookieMtimeMs,
          cookieValid,
          cookieMessage,
          checkedAt: now,
        };
      }
    } else {
      this.cookieStatusCache = null;
    }

    const moviesDir = this.getLibraryDir("movies");
    const disk = this.getDiskSpace(moviesDir);

    return {
      cookieConfigured: Boolean(cookieFile),
      cookieValid,
      cookieMessage,
      pcsReady,
      pcsLoggedIn,
      baiduSaveDir: process.env.BAIDU_SAVE_DIR || "/media",
      libraries: this.getLibraries(),
      activeDownloads: this.tasks.filter(
        (t) => t.status === "queued" || t.status === "downloading" || t.status === "transferring"
      ).length,
      ...(disk ? { disk, diskFreeGB: disk.freeGB, diskTotalGB: disk.totalGB } : {}),
    };
  }

  public async updateCookie(cookie: string): Promise<{ ok: boolean; message: string }> {
    const clean = cookie.trim();
    if (!clean || !clean.includes("BDUSS=")) {
      throw new Error("Cookie 无效，至少需要包含 BDUSS=...");
    }
    const target = "/app/data/baidu_cookie";
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, clean, { encoding: "utf-8", mode: 0o600 });
    this.cookieStatusCache = null;
    this.shareMetaCache.clear();

    const pcsBin = this.getPcsBin();
    const pcsConfigDir = this.getPcsConfigDir();
    if (fs.existsSync(pcsBin)) {
      fs.mkdirSync(pcsConfigDir, { recursive: true });
      await new Promise<void>((resolve, reject) => {
        const proc = spawn(pcsBin, ["login", `-cookies=${clean}`], {
          env: this.buildPcsEnv(),
        });
        let stderr = "";
        proc.stderr.on("data", (d) => (stderr += d.toString()));
        proc.on("close", (code) => {
          if (code === 0) resolve();
          else reject(new Error(`BaiduPCS-Go 登录失败 (code=${code}): ${stderr.slice(0, 200)}`));
        });
        proc.on("error", reject);
      });
    }

    const status = await this.getStatus();
    return {
      ok: status.cookieValid,
      message: status.cookieValid ? "Cookie 已保存并同步登录 BaiduPCS-Go" : status.cookieMessage,
    };
  }

  public parseShareUrl(rawUrl: string, pwd?: string): { surl: string; pwd: string } {
    const trimmed = rawUrl.trim();
    const u = new URL(trimmed);
    let finalPwd = (pwd || "").trim();
    if (!finalPwd) {
      finalPwd = (u.searchParams.get("pwd") || "").trim();
    }
    const parts = u.pathname.replace(/\/+$/, "").split("/");
    const fullId = parts[parts.length - 1] || "";
    if (!fullId) {
      throw new Error(`无法解析百度网盘分享链接: ${rawUrl}`);
    }
    const surl = fullId.startsWith("1") ? fullId.slice(1) : fullId;
    return { surl, pwd: finalPwd };
  }

  public async verifyAndMeta(rawUrl: string, pwd?: string): Promise<ShareMeta> {
    const { surl, pwd: finalPwd } = this.parseShareUrl(rawUrl, pwd);
    const cacheKey = `${surl}:${finalPwd}`;
    const cached = this.shareMetaCache.get(cacheKey);
    if (cached) {
      if (Date.now() < cached.expiresAt) {
        return cached.meta;
      }
      this.shareMetaCache.delete(cacheKey);
    }

    const sharePage = `https://pan.baidu.com/s/1${surl}`;
    const extraCookies: Record<string, string> = {};
    let randsk = "";

    if (finalPwd) {
      const client = this.createBaiduClient();
      const body = new URLSearchParams({ pwd: finalPwd, vcode: "", vcode_str: "" }).toString();
      const verifyRes = await client.post("https://pan.baidu.com/share/verify", body, {
        params: { surl, t: "1", channel: "chunlei", web: "1", clienttype: "0" },
        headers: {
          Referer: sharePage,
          "Content-Type": "application/x-www-form-urlencoded",
        },
      });
      const j = verifyRes.data || {};
      if (j.errno !== 0 && j.errno !== undefined && j.errno !== null) {
        const hint = ERRNO_HINTS[j.errno] || j.err_msg || `errno=${j.errno}`;
        throw new Error(`提取码校验失败: ${hint}`);
      }
      randsk = j.randsk || "";
      if (randsk) {
        extraCookies["BDCLND"] = randsk;
      }
    }

    const client = this.createBaiduClient(extraCookies);
    const htmlRes = await client.get(sharePage, { responseType: "text" });
    const html: string = typeof htmlRes.data === "string" ? htmlRes.data : String(htmlRes.data);

    let meta: ShareMeta | null = null;

    const localsMatch = html.match(/locals\.mset\((\{[\s\S]*?\})\);/);
    if (localsMatch) {
      try {
        const info = JSON.parse(localsMatch[1]);
        if (info.shareid && info.share_uk) {
          meta = {
            surl,
            shareid: Number(info.shareid),
            uk: Number(info.share_uk),
            bdstoken: info.bdstoken || "",
            randsk,
            share_page: sharePage,
          };
        }
      } catch {
        // fall through to regex fallback
      }
    }

    if (!meta) {
      const shareidMatch = html.match(/"shareid"\s*:\s*(\d+)/);
      const ukMatch = html.match(/"share_uk"\s*:\s*"?(\d+)"?/) || html.match(/"uk"\s*:\s*"?(\d+)"?/);
      const bdstokenMatch = html.match(/"bdstoken"\s*:\s*"([^"]*)"/);
      if (!shareidMatch || !ukMatch) {
        throw new Error("无法解析分享元数据（链接可能已失效、提取码错误或触发验证码）");
      }

      meta = {
        surl,
        shareid: Number(shareidMatch[1]),
        uk: Number(ukMatch[1]),
        bdstoken: bdstokenMatch ? bdstokenMatch[1] : "",
        randsk,
        share_page: sharePage,
      };
    }

    this.shareMetaCache.set(cacheKey, {
      meta,
      expiresAt: Date.now() + BaiduPanService.SHARE_META_CACHE_TTL_MS,
    });
    return meta;
  }

  public async listShareFiles(
    rawUrl: string,
    pwd?: string,
    dirPath?: string,
    page = 1
  ): Promise<{ meta: ShareMeta; list: ShareFileItem[]; dir: string; hasMore: boolean }> {
    const meta = await this.verifyAndMeta(rawUrl, pwd);
    const extraCookies: Record<string, string> = {};
    if (meta.randsk) {
      extraCookies["BDCLND"] = meta.randsk;
    }
    const client = this.createBaiduClient(extraCookies);
    const safePage = Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
    const params: Record<string, string> = {
      uk: String(meta.uk),
      shareid: String(meta.shareid),
      order: "name",
      desc: "0",
      page: String(safePage),
      num: "200",
      clienttype: "0",
      web: "1",
      channel: "chunlei",
      sekey: decodeURIComponent(meta.randsk || ""),
    };
    if (dirPath && dirPath !== "/") {
      params.dir = dirPath;
    } else {
      params.root = "1";
    }

    const res = await client.get("https://pan.baidu.com/share/list", {
      params,
      headers: { Referer: meta.share_page },
    });
    const j = res.data || {};
    if (j.errno !== 0) {
      const hint = ERRNO_HINTS[j.errno] || `errno=${j.errno}`;
      throw new Error(`读取分享文件列表失败: ${hint}`);
    }

    const list: ShareFileItem[] = (j.list || []).map((it: any) => ({
      fs_id: String(it.fs_id),
      server_filename: it.server_filename || "",
      path: it.path || "",
      size: Number(it.size || 0),
      sizeText: it.isdir ? "文件夹" : fmtSize(Number(it.size || 0)),
      isdir: Boolean(it.isdir),
    }));

    return {
      meta,
      list,
      dir: dirPath || "/",
      hasMore: list.length >= 200,
    };
  }

  public async verifyBatch(
    items: Array<{ url: string; pwd?: string }>
  ): Promise<VerifyBatchItemResult[]> {
    const slice = items.slice(0, 5);
    const results: VerifyBatchItemResult[] = new Array(slice.length);
    let cursor = 0;

    const worker = async (): Promise<void> => {
      while (cursor < slice.length) {
        const idx = cursor++;
        const item = slice[idx];
        const rawUrl = String(item?.url || "").trim();
        const rawPwd = item?.pwd ? String(item.pwd).trim() : undefined;
        if (!rawUrl) {
          results[idx] = { url: rawUrl, ok: false, error: "缺少分享链接" };
          continue;
        }

        let cacheKey = `${rawUrl}:${rawPwd || ""}`;
        try {
          const parsed = this.parseShareUrl(rawUrl, rawPwd);
          cacheKey = `${parsed.surl}:${parsed.pwd}`;
        } catch {
          // keep fallback cacheKey
        }

        const cached = this.verifyBatchCache.get(cacheKey);
        if (cached && Date.now() < cached.expiresAt) {
          results[idx] = { ...cached.result, url: rawUrl };
          continue;
        }

        try {
          const { list } = await this.listShareFiles(rawUrl, rawPwd);
          const totalSize = list.reduce((sum, f) => sum + (f.isdir ? 0 : f.size), 0);
          const res: VerifyBatchItemResult = {
            url: rawUrl,
            ok: list.length > 0,
            fileCount: list.length,
            totalSize,
            totalSizeText: totalSize > 0 ? fmtSize(totalSize) : `${list.length} 项`,
            sampleName: list[0]?.server_filename || "",
            ...(list.length === 0 ? { error: "分享目录为空" } : {}),
          };
          this.verifyBatchCache.set(cacheKey, {
            result: res,
            expiresAt: Date.now() + BaiduPanService.VERIFY_BATCH_CACHE_TTL_MS,
          });
          results[idx] = res;
        } catch (err) {
          const res: VerifyBatchItemResult = {
            url: rawUrl,
            ok: false,
            error: (err as Error).message || "校验失败",
          };
          this.verifyBatchCache.set(cacheKey, {
            result: res,
            expiresAt: Date.now() + BaiduPanService.VERIFY_BATCH_CACHE_TTL_MS,
          });
          results[idx] = res;
        }
      }
    };

    const concurrency = Math.min(2, slice.length);
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    return results;
  }

  public async transferShare(
    rawUrl: string,
    pwd: string | undefined,
    targetDir: string,
    fsIds?: string[]
  ): Promise<string[]> {
    let meta: ShareMeta;
    let rawIds: string[];

    if (fsIds && fsIds.length > 0) {
      meta = await this.verifyAndMeta(rawUrl, pwd);
      rawIds = fsIds.map((id) => String(id).trim());
    } else {
      const listed = await this.listShareFiles(rawUrl, pwd);
      meta = listed.meta;
      rawIds = listed.list.map((it) => String(it.fs_id).trim());
    }

    const validIds = rawIds.filter((id) => /^\d+$/.test(id));
    if (validIds.length === 0) {
      throw new Error("分享链接中没有可转存的有效文件 ID");
    }
    if (validIds.length !== rawIds.length) {
      throw new Error("包含无效的 64 位文件 fs_id");
    }

    const fsidlistJson = `[${validIds.join(",")}]`;

    const extraCookies: Record<string, string> = {};
    if (meta.randsk) {
      extraCookies["BDCLND"] = meta.randsk;
    }
    const client = this.createBaiduClient(extraCookies);

    await client
      .post(
        "https://pan.baidu.com/api/create",
        new URLSearchParams({ path: targetDir, isdir: "1", block_list: "[]" }).toString(),
        {
          params: {
            a: "commit",
            bdstoken: meta.bdstoken,
            channel: "chunlei",
            web: "1",
            clienttype: "0",
          },
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
        }
      )
      .catch(() => {});

    const res = await client.post(
      "https://pan.baidu.com/share/transfer",
      new URLSearchParams({
        fsidlist: fsidlistJson,
        path: targetDir,
      }).toString(),
      {
        params: {
          shareid: String(meta.shareid),
          from: String(meta.uk),
          ondup: "newcopy",
          async: "1",
          channel: "chunlei",
          web: "1",
          clienttype: "0",
          bdstoken: meta.bdstoken,
        },
        headers: {
          Referer: meta.share_page,
          "Content-Type": "application/x-www-form-urlencoded",
        },
      }
    );

    const j = res.data || {};
    if (j.errno !== 0) {
      const hint = ERRNO_HINTS[j.errno] || `errno=${j.errno}`;
      throw new Error(`转存到百度网盘失败: ${hint}`);
    }

    const savedPaths: string[] = (j.extra?.list || [])
      .map((x: any) => x.to)
      .filter((p: unknown): p is string => typeof p === "string" && p.length > 0);

    return savedPaths;
  }

  public async startTransferAndDownload(opts: {
    url: string;
    pwd?: string;
    title?: string;
    canonicalName?: string;
    fsIds?: string[];
    library?: LibraryKey | "auto";
    category?: string;
    fileNames?: string[];
    download?: boolean;
  }): Promise<DownloadTask> {
    const isExplicitLibrary =
      opts.library === "movies" ||
      opts.library === "tv" ||
      opts.library === "anime" ||
      opts.library === "concerts";
    const detected = isExplicitLibrary
      ? { library: opts.library as LibraryKey, reason: "手动指定" }
      : detectMediaLibrary({
          title: opts.canonicalName || opts.title,
          category: opts.category,
          fileNames: opts.fileNames,
        });
    const library: LibraryKey = detected.library;
    const saveToDir = this.getLibraryDir(library);
    const doDownload = opts.download !== false;
    const now = new Date().toISOString();
    const explicitCanonicalName = (opts.canonicalName || "").trim();
    const resolvedCanonicalName = explicitCanonicalName || (opts.title || "").trim() || undefined;
    const cleanFsIds =
      Array.isArray(opts.fsIds) && opts.fsIds.length > 0
        ? opts.fsIds.map((id) => String(id).trim()).filter((id) => /^\d+$/.test(id))
        : undefined;

    const waitingNight = this.preferences.nightWindowEnabled && !this.isWithinNightWindow();
    const libLabel = this.getLibraries().find((l) => l.key === library)?.label || library;
    const task: DownloadTask = {
      id: crypto.randomUUID(),
      title: opts.title || "百度网盘资源",
      canonicalName: resolvedCanonicalName,
      hasExplicitCanonicalName: Boolean(explicitCanonicalName),
      shareUrl: opts.url,
      pwd: opts.pwd || "",
      fsIds: cleanFsIds && cleanFsIds.length > 0 ? cleanFsIds : undefined,
      remotePaths: [],
      library,
      autoDetectLibrary: !isExplicitLibrary,
      category: opts.category ? String(opts.category).trim() : undefined,
      saveToDir,
      download: doDownload,
      status: "queued",
      progress: 0,
      speed: "",
      downloaded: "",
      totalSize: "",
      message: waitingNight
        ? `等待夜间下载窗口 (${this.preferences.nightWindowStart} - ${this.preferences.nightWindowEnd})...`
        : `已加入下载队列（目标：${libLabel}）...`,
      logs: [`[${new Date().toLocaleTimeString()}] 已加入下载队列，目标库：${libLabel}（${detected.reason}）`],
      createdAt: now,
      updatedAt: now,
    };

    this.tasks.unshift(task);
    this.saveTasks();

    this.taskQueue.push(task.id);
    this.drainQueue();

    return task;
  }

  public async retryTask(id: string): Promise<DownloadTask> {
    const existing = this.tasks.find((t) => t.id === id);
    if (!existing) {
      throw new Error("未找到对应的下载任务");
    }
    return await this.startTransferAndDownload({
      url: existing.shareUrl,
      pwd: existing.pwd || undefined,
      title: existing.title,
      canonicalName: existing.hasExplicitCanonicalName ? existing.canonicalName : undefined,
      fsIds: existing.fsIds,
      library: existing.library,
      download: existing.download,
    });
  }

  private drainQueue(): void {
    if (!this.isWithinNightWindow()) {
      let updated = false;
      for (const taskId of this.taskQueue) {
        const t = this.tasks.find((item) => item.id === taskId);
        if (t && t.status === "queued") {
          const msg = `等待夜间下载窗口 (${this.preferences.nightWindowStart} - ${this.preferences.nightWindowEnd})...`;
          if (t.message !== msg) {
            t.message = msg;
            updated = true;
          }
        }
      }
      if (updated) this.saveTasks();
      return;
    }

    const maxConcurrent = this.getMaxConcurrentDownloads();
    while (this.runningTaskIds.size < maxConcurrent && this.taskQueue.length > 0) {
      const nextId = this.taskQueue.shift();
      if (!nextId) break;
      const task = this.tasks.find((t) => t.id === nextId);
      if (!task || this.isCancelled(task)) continue;

      this.runningTaskIds.add(task.id);
      const baiduSaveDir = process.env.BAIDU_SAVE_DIR || "/media";
      this.runTask(task, baiduSaveDir)
        .catch((err) => {
          logger.error(`任务 ${task.id} 异常:`, err);
        })
        .finally(() => {
          this.runningTaskIds.delete(task.id);
          this.drainQueue();
        });
    }
  }

  private appendLog(task: DownloadTask, line: string) {
    const clean = line.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "").trim();
    if (!clean) return;
    task.logs.push(clean);
    if (task.logs.length > 60) {
      task.logs = task.logs.slice(-60);
    }
    task.updatedAt = new Date().toISOString();
  }

  private isCancelled(task: DownloadTask): boolean {
    return task.status === "cancelled";
  }

  private async runTask(task: DownloadTask, baiduSaveDir: string): Promise<void> {
    const stagingDir = this.getTaskStagingDir(task.id);
    try {
      if (this.isCancelled(task)) return;

      task.status = "transferring";
      task.message = `正在转存到百度网盘 ${baiduSaveDir}...`;
      this.appendLog(task, `开始转存到百度网盘 ${baiduSaveDir}`);
      this.saveTasks();

      const savedPaths = await this.transferShare(task.shareUrl, task.pwd, baiduSaveDir, task.fsIds);
      if (this.isCancelled(task)) {
        this.cleanupStagingDir(task.id);
        return;
      }

      task.remotePaths = savedPaths;
      this.appendLog(task, `转存成功: ${savedPaths.join(", ")}`);

      if (!task.download) {
        task.status = "completed";
        task.progress = 100;
        task.message = `已转存至百度网盘: ${savedPaths.join(", ")}`;
        this.saveTasks();
        this.emitTaskTerminal(task);
        return;
      }

      const pcsBin = this.getPcsBin();
      if (!fs.existsSync(pcsBin)) {
        throw new Error(`容器内未找到 BaiduPCS-Go (${pcsBin})`);
      }

      // Apply configured download rate limit before launching BaiduPCS-Go
      await this.applyPcsRateLimit(this.preferences.maxDownloadRate);

      fs.mkdirSync(stagingDir, { recursive: true });
      fs.mkdirSync(task.saveToDir, { recursive: true });

      task.status = "downloading";
      task.message = `正在通过 BaiduPCS-Go 下载到暂存区...`;
      this.saveTasks();

      const parallel = process.env.BAIDUPCS_PARALLEL || "8";
      const totalFiles = savedPaths.length;

      for (let i = 0; i < totalFiles; i++) {
        if (this.isCancelled(task)) {
          this.cleanupStagingDir(task.id);
          return;
        }
        const remotePath = savedPaths[i];
        this.appendLog(task, `开始下载 (${i + 1}/${totalFiles}): ${remotePath}`);

        await new Promise<void>((resolve, reject) => {
          const proc = spawn(
            pcsBin,
            ["d", remotePath, "--saveto", stagingDir, "-p", parallel, "--retry", "5"],
            {
              env: this.buildPcsEnv(),
            }
          );
          this.activeProcs.set(task.id, proc);

          const handleChunk = (buf: Buffer) => {
            const text = buf.toString("utf-8");
            const lines = text.split(/[\r\n]+/);
            for (const raw of lines) {
              const clean = raw.replace(/\x1b\[[0-9;]*[a-zA-Z]/g, "").trim();
              if (!clean) continue;

              const progMatch = clean.match(
                /([\d.]+\s*(?:B|KB|MB|GB|TB|KiB|MiB|GiB|TiB))\/([\d.]+\s*(?:B|KB|MB|GB|TB|KiB|MiB|GiB|TiB))\s+([\d.]+\s*(?:B|KB|MB|GB|TB|KiB|MiB|GiB|TiB)\/s)/i
              );
              if (progMatch) {
                task.downloaded = progMatch[1].replace(/\s+/g, "");
                task.totalSize = progMatch[2].replace(/\s+/g, "");
                task.speed = progMatch[3].replace(/\s+/g, "");
                const dBytes = parseSizeToBytes(task.downloaded);
                const tBytes = parseSizeToBytes(task.totalSize);
                if (tBytes > 0) {
                  const filePct = Math.min(100, (dBytes / tBytes) * 100);
                  task.progress = Math.min(
                    99,
                    Math.round(((i + filePct / 100) / totalFiles) * 100)
                  );
                }
                const prefix = totalFiles > 1 ? `[${i + 1}/${totalFiles}] ` : "";
                task.message = `${prefix}下载中 ${task.downloaded}/${task.totalSize} (${task.speed})`;
                task.updatedAt = new Date().toISOString();
                this.emitTasksUpdate(false);
              } else {
                this.appendLog(task, clean);
              }
            }
          };

          proc.stdout.on("data", handleChunk);
          proc.stderr.on("data", handleChunk);

          proc.on("close", (code) => {
            this.activeProcs.delete(task.id);
            if (this.isCancelled(task)) {
              resolve();
              return;
            }
            if (code === 0) {
              task.progress = Math.min(99, Math.round(((i + 1) / totalFiles) * 100));
              this.emitTasksUpdate(true);
              resolve();
            } else {
              reject(new Error(`BaiduPCS-Go 退出码 ${code}`));
            }
          });
          proc.on("error", (err) => {
            this.activeProcs.delete(task.id);
            reject(err);
          });
        });
      }

      if (this.isCancelled(task)) {
        this.cleanupStagingDir(task.id);
        return;
      }

      // 1 & 2. 清理广告/空目录 + 单视频/多文件目录包裹 + 剧集规范化
      const stagedEntries = prepareStagedEntries(stagingDir, {
        canonicalName: task.canonicalName,
        title: task.title,
        hasExplicitCanonicalName: task.hasExplicitCanonicalName,
        onLog: (msg) => this.appendLog(task, msg),
      });

      // 2.5 若开启智能识别，依据实际落盘视频文件二次确认目标媒体库（电影 / 电视剧 / 演唱会）
      if (task.autoDetectLibrary) {
        const stagedVideos = collectVideoFileNames(stagedEntries);
        const refined = detectMediaLibrary({
          title: task.canonicalName || task.title,
          category: task.category,
          fileNames: stagedVideos,
          videoCount: stagedVideos.length,
        });
        if (refined.library !== task.library) {
          task.library = refined.library;
          task.saveToDir = this.getLibraryDir(refined.library);
          const nextLabel = this.getLibraries().find((l) => l.key === refined.library)?.label || refined.library;
          this.appendLog(task, `智能校正目标媒体库 -> ${nextLabel}（${refined.reason}）`);
        }
      }

      // 3. 修正文件归属与权限
      await this.fixDownloadedPermissions(stagedEntries, task);

      // 4. 原子移动到正式媒体库目录（跨盘异步回退）
      const movedPaths = await this.moveStagedToLibrary(stagedEntries, task.saveToDir, task);
      this.cleanupStagingDir(task.id);

      // 5. 自动触发 Jellyfin 媒体库刷新
      const refreshed = await this.jellyfinService.triggerLibraryRefresh();
      if (refreshed) {
        this.appendLog(task, "已自动触发 Jellyfin 媒体库刷新");
      }

      // 6. 可选清理百度网盘远端临时转存
      await this.cleanBaiduRemotePaths(savedPaths, task);

      task.status = "completed";
      task.progress = 100;
      task.speed = "";
      task.message = `已下载入库 (${task.saveToDir})`;
      this.appendLog(
        task,
        `全部下载完成，已入库: ${movedPaths.map((p) => path.basename(p)).join(", ") || task.saveToDir}`
      );
      this.saveTasks();
      this.emitTaskTerminal(task);

      // 7. 推送下载完成通知 & 磁盘空间预警
      this.notifyService.notify(this.preferences, {
        event: "download_completed",
        title: `下载完成：${task.canonicalName || task.title}`,
        body: `已入库到 ${task.saveToDir} 并触发 Jellyfin 扫描`,
        url: "http://tv.lan/jellyfin",
      });

      const disk = this.getDiskSpace(this.getLibraryDir("movies"));
      if (disk && disk.usedPercent > 90) {
        this.notifyService.notify(this.preferences, {
          event: "disk_warning",
          title: `NAS 磁盘空间预警 (${disk.usedPercent}%)`,
          body: `影视库剩余空间仅 ${disk.freeGB}GB / ${disk.totalGB}GB，请及时清理`,
          url: "http://tv.lan/",
        });
      }
    } catch (err) {
      this.cleanupStagingDir(task.id);
      if (!this.isCancelled(task)) {
        task.status = "failed";
        task.speed = "";
        task.message = (err as Error).message || "下载失败";
        this.appendLog(task, `错误: ${task.message}`);
        this.saveTasks();
        this.emitTaskTerminal(task);

        this.notifyService.notify(this.preferences, {
          event: "download_failed",
          title: `下载失败：${task.canonicalName || task.title}`,
          body: task.message,
          url: "http://tv.lan/",
        });
      }
    }
  }

  public cancelOrRemoveTask(id: string): { ok: boolean } {
    const task = this.tasks.find((t) => t.id === id);
    const proc = this.activeProcs.get(id);

    if (
      task &&
      (task.status === "queued" || task.status === "transferring" || task.status === "downloading")
    ) {
      task.status = "cancelled";
      task.speed = "";
      task.message = "已取消下载";
      this.appendLog(task, "用户取消了下载任务");
      this.taskQueue = this.taskQueue.filter((qId) => qId !== id);
      if (proc) {
        proc.kill("SIGTERM");
        this.activeProcs.delete(id);
      }
      this.cleanupStagingDir(id);
      this.saveTasks();
      this.emitTaskTerminal(task);
      return { ok: true };
    }

    this.taskQueue = this.taskQueue.filter((qId) => qId !== id);
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.cleanupStagingDir(id);
    this.saveTasks();
    return { ok: true };
  }
}
