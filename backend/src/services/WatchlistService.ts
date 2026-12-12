import fs from "fs";
import path from "path";
import crypto from "crypto";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { Searcher, sourceItem } from "./Searcher";
import { BaiduPanService, DownloadTask, LibraryKey, ShareFileItem } from "./BaiduPanService";
import { JellyfinService } from "./JellyfinService";
import {
  AD_JUNK_EXTENSIONS,
  MAX_AD_JUNK_BYTES,
  VIDEO_EXTENSIONS,
  parseEpisodeInfo,
  sanitizeDirName,
} from "../utils/mediaStaging";
import { logger } from "../utils/logger";

export interface WatchlistItem {
  id: string;
  title: string;
  year?: string;
  cover?: string;
  rate?: string;
  doubanUrl?: string;
  type?: string;
  library?: LibraryKey;
  quality?: string;
  autoDownload: boolean;
  status: "watching" | "found" | "downloading" | "completed" | "failed" | "not_found";
  matchedUrl?: string;
  matchedTitle?: string;
  taskId?: string;
  downloadedEpisodes?: string[];
  lastCheckedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AddWatchlistInput {
  title: string;
  year?: string;
  cover?: string;
  rate?: string;
  doubanUrl?: string;
  type?: string;
  library?: LibraryKey;
  quality?: string;
  autoDownload?: boolean;
}

const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

function isSeriesWatchlistItem(item: WatchlistItem): boolean {
  const t = `${item.type || ""}`.toLowerCase();
  return /(?:tv|series|剧|动漫|anime|番|综艺|纪录片)/.test(t);
}

function isAdJunkShareFile(f: ShareFileItem): boolean {
  if (f.isdir) return false;
  const ext = path.extname(f.server_filename).toLowerCase();
  return AD_JUNK_EXTENSIONS.has(ext) && f.size < MAX_AD_JUNK_BYTES;
}

function isVideoShareFile(f: ShareFileItem): boolean {
  if (f.isdir) return false;
  const ext = path.extname(f.server_filename).toLowerCase();
  return VIDEO_EXTENSIONS.has(ext);
}

function scanLocalEpisodeKeys(dirPath: string, out = new Set<string>()): Set<string> {
  if (!fs.existsSync(dirPath)) return out;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      scanLocalEpisodeKeys(full, out);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!VIDEO_EXTENSIONS.has(ext)) continue;
      const info = parseEpisodeInfo(entry.name);
      if (info) out.add(info.key);
    }
  }
  return out;
}

@injectable()
export class WatchlistService {
  private items: WatchlistItem[] = [];
  private filePath = path.resolve(process.env.WATCHLIST_FILE || "/app/data/watchlist.json");
  private isRunningScheduledCheck = false;

  constructor(
    @inject(TYPES.Searcher) private searcher: Searcher,
    @inject(TYPES.BaiduPanService) private baiduPanService: BaiduPanService,
    @inject(TYPES.JellyfinService) private jellyfinService: JellyfinService
  ) {
    this.load();
    this.baiduPanService.onTaskTerminal((task) => this.handleTaskTerminal(task));
    this.startBackgroundTimer();
  }

  private handleTaskTerminal(task: DownloadTask): void {
    const item = this.items.find((it) => it.taskId === task.id);
    if (!item) return;

    const now = new Date().toISOString();
    if (task.status === "completed") {
      item.status = isSeriesWatchlistItem(item) ? "watching" : "completed";
    } else if (task.status === "failed" || task.status === "cancelled") {
      item.status = "failed";
    }
    item.updatedAt = now;
    this.save();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, "utf-8");
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.items = parsed;
        }
      }
    } catch (err) {
      logger.warn("加载想看订阅列表失败:", err);
      this.items = [];
    }
  }

  private save(): void {
    try {
      fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
      const tmpPath = `${this.filePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(this.items, null, 2), "utf-8");
      fs.renameSync(tmpPath, this.filePath);
    } catch (err) {
      logger.warn("保存想看订阅列表失败:", err);
    }
  }

  private startBackgroundTimer(): void {
    const timer = setInterval(() => {
      this.checkAutoDownloadItems().catch((err) => {
        logger.warn("想看订阅定时巡检异常:", err);
      });
    }, CHECK_INTERVAL_MS);
    timer.unref();
  }

  private async checkAutoDownloadItems(): Promise<void> {
    if (this.isRunningScheduledCheck) return;
    this.isRunningScheduledCheck = true;
    try {
      const targets = this.items.filter(
        (it) => it.autoDownload && it.status !== "downloading" && it.status !== "completed"
      );
      for (const item of targets) {
        try {
          await this.checkItem(item.id);
        } catch (err) {
          logger.warn(`定时检测想看条目失败 (${item.title}): ${(err as Error).message}`);
        }
      }
    } finally {
      this.isRunningScheduledCheck = false;
    }
  }

  public list(): WatchlistItem[] {
    return this.items;
  }

  public add(input: AddWatchlistInput): WatchlistItem {
    const cleanTitle = String(input.title || "").trim();
    if (!cleanTitle) {
      throw new Error("缺少片名 title");
    }

    const now = new Date().toISOString();
    const norm = cleanTitle.toLowerCase();
    const resolvedLibrary: LibraryKey | undefined =
      input.library === "concerts" ||
      input.library === "tv" ||
      input.library === "anime" ||
      input.library === "movies"
        ? input.library
        : /演唱会|音乐/i.test(input.type || "")
          ? "concerts"
          : /动漫|动画|番剧/i.test(input.type || "")
            ? "anime"
            : /电视剧|剧集|综艺/i.test(input.type || "")
              ? "tv"
              : undefined;

    const existing = this.items.find((it) => it.title.trim().toLowerCase() === norm);
    if (existing) {
      if (input.year !== undefined) existing.year = input.year ? String(input.year).trim() : undefined;
      if (input.cover !== undefined) existing.cover = input.cover ? String(input.cover).trim() : undefined;
      if (input.rate !== undefined) existing.rate = input.rate ? String(input.rate).trim() : undefined;
      if (input.doubanUrl !== undefined) {
        existing.doubanUrl = input.doubanUrl ? String(input.doubanUrl).trim() : undefined;
      }
      if (input.type !== undefined) existing.type = input.type ? String(input.type).trim() : undefined;
      if (resolvedLibrary !== undefined) existing.library = resolvedLibrary;
      if (input.quality !== undefined) {
        existing.quality = input.quality ? String(input.quality).trim() : undefined;
      }
      if (typeof input.autoDownload === "boolean") {
        existing.autoDownload = input.autoDownload;
      }
      existing.updatedAt = now;
      this.save();
      return existing;
    }

    const item: WatchlistItem = {
      id: crypto.randomUUID(),
      title: cleanTitle,
      year: input.year ? String(input.year).trim() : undefined,
      cover: input.cover ? String(input.cover).trim() : undefined,
      rate: input.rate ? String(input.rate).trim() : undefined,
      doubanUrl: input.doubanUrl ? String(input.doubanUrl).trim() : undefined,
      type: input.type ? String(input.type).trim() : undefined,
      library: resolvedLibrary || "movies",
      quality: input.quality ? String(input.quality).trim() : undefined,
      autoDownload: Boolean(input.autoDownload),
      status: "watching",
      createdAt: now,
      updatedAt: now,
    };

    this.items.unshift(item);
    this.save();
    return item;
  }

  public remove(id: string): { ok: boolean } {
    this.items = this.items.filter((it) => it.id !== id);
    this.save();
    return { ok: true };
  }

  private async selectSmartFsIds(
    item: WatchlistItem,
    shareUrl: string,
    pwd: string | undefined,
    canonicalName: string
  ): Promise<{ fsIds?: string[]; newEpisodeKeys: string[]; alreadyUpToDate: boolean }> {
    try {
      const root = await this.baiduPanService.listShareFiles(shareUrl, pwd);
      let files = root.list;

      // If share root has a single folder, drill down 1 level for smart selection
      if (files.length === 1 && files[0].isdir && files[0].path) {
        try {
          const inner = await this.baiduPanService.listShareFiles(shareUrl, pwd, files[0].path);
          if (inner.list.length > 0) {
            files = inner.list;
          }
        } catch {
          // keep root listing
        }
      }

      const cleanFiles = files.filter((f) => !isAdJunkShareFile(f));
      if (cleanFiles.length === 0) {
        return { fsIds: undefined, newEpisodeKeys: [], alreadyUpToDate: false };
      }

      const videoFiles = cleanFiles.filter(isVideoShareFile);

      if (isSeriesWatchlistItem(item)) {
        const existingKeys = new Set<string>(item.downloadedEpisodes || []);
        const jellyfinKeys = await this.jellyfinService.getSeriesEpisodeKeys(item.title);
        for (const k of jellyfinKeys) existingKeys.add(k);

        const libDir = this.baiduPanService.getLibraryDir(item.library === "concerts" ? "concerts" : "movies");
        const cleanFolder = sanitizeDirName(canonicalName);
        if (cleanFolder) {
          scanLocalEpisodeKeys(path.join(libDir, cleanFolder), existingKeys);
        }
        const cleanTitleOnly = sanitizeDirName(item.title);
        if (cleanTitleOnly && cleanTitleOnly !== cleanFolder) {
          scanLocalEpisodeKeys(path.join(libDir, cleanTitleOnly), existingKeys);
        }

        const parsedVideos = videoFiles
          .map((f) => ({ file: f, ep: parseEpisodeInfo(f.server_filename) }))
          .filter((x) => x.ep !== null);

        if (parsedVideos.length > 0) {
          const fresh = parsedVideos.filter((x) => !existingKeys.has(x.ep!.key));
          if (fresh.length === 0) {
            return { fsIds: [], newEpisodeKeys: [], alreadyUpToDate: true };
          }
          return {
            fsIds: fresh.map((x) => x.file.fs_id),
            newEpisodeKeys: fresh.map((x) => x.ep!.key),
            alreadyUpToDate: false,
          };
        }

        // Fallback for nested season folders: select non-junk entries
        return {
          fsIds: cleanFiles.map((f) => f.fs_id),
          newEpisodeKeys: [],
          alreadyUpToDate: false,
        };
      }

      // Movie / concert: pick highest quality (largest) video file if multiple videos exist
      if (videoFiles.length > 0) {
        const largest = videoFiles.reduce((best, cur) => (cur.size > best.size ? cur : best), videoFiles[0]);
        return { fsIds: [largest.fs_id], newEpisodeKeys: [], alreadyUpToDate: false };
      }

      return {
        fsIds: cleanFiles.map((f) => f.fs_id),
        newEpisodeKeys: [],
        alreadyUpToDate: false,
      };
    } catch {
      return { fsIds: undefined, newEpisodeKeys: [], alreadyUpToDate: false };
    }
  }

  public async checkItem(id: string): Promise<{
    item: WatchlistItem;
    checkedCount: number;
    liveCount: number;
  }> {
    const item = this.items.find((it) => it.id === id);
    if (!item) {
      throw new Error("未找到对应的想看订阅条目");
    }

    const searchRes = await this.searcher.searchAll(item.title, "pansou", undefined, true);
    const groups: any[] = Array.isArray(searchRes?.data) ? searchRes.data : [];
    const allCandidates: sourceItem[] = [];
    for (const g of groups) {
      if (Array.isArray(g?.list)) {
        for (const entry of g.list) {
          if (entry?.cloudLinks && entry.cloudLinks.length > 0) {
            allCandidates.push(entry);
          }
        }
      }
    }

    let ordered = allCandidates;
    if (item.quality) {
      const q = item.quality.trim().toLowerCase();
      if (q) {
        const preferred = allCandidates.filter((c) =>
          `${c.title || ""} ${(c.tags || []).join(" ")}`.toLowerCase().includes(q)
        );
        if (preferred.length > 0) {
          const rest = allCandidates.filter((c) => !preferred.includes(c));
          ordered = [...preferred, ...rest];
        }
      }
    }

    const top3 = ordered.slice(0, 3);
    const verifyResults =
      top3.length > 0
        ? await this.baiduPanService.verifyBatch(
            top3.map((c) => ({
              url: c.cloudLinks![0],
              pwd: c.pwd,
            }))
          )
        : [];

    const now = new Date().toISOString();
    item.lastCheckedAt = now;
    item.updatedAt = now;

    const liveIdx = verifyResults.findIndex((r) => r.ok);
    const liveCount = verifyResults.filter((r) => r.ok).length;

    if (liveIdx >= 0) {
      const winner = top3[liveIdx];
      const winnerUrl = winner.cloudLinks![0];
      item.matchedUrl = winnerUrl;
      item.matchedTitle = winner.title || item.title;

      if (item.autoDownload && item.status !== "downloading" && item.status !== "completed") {
        const canonicalName = item.year ? `${item.title} (${item.year})` : item.title;
        const selection = await this.selectSmartFsIds(item, winnerUrl, winner.pwd, canonicalName);
        if (selection.alreadyUpToDate) {
          item.status = "watching";
        } else {
          const targetLibrary: LibraryKey | "auto" =
            item.library === "concerts" ||
            item.library === "tv" ||
            item.library === "anime" ||
            item.library === "movies"
              ? item.library
              : /演唱会|音乐/i.test(item.type || "")
                ? "concerts"
                : /动漫|动画|番剧/i.test(item.type || "")
                  ? "anime"
                  : /电视剧|剧集|综艺/i.test(item.type || "")
                    ? "tv"
                    : "auto";
          const task = await this.baiduPanService.startTransferAndDownload({
            url: winnerUrl,
            pwd: winner.pwd || undefined,
            title: item.title,
            canonicalName,
            fsIds: selection.fsIds,
            library: targetLibrary,
            category: item.type,
            download: true,
          });
          if (selection.newEpisodeKeys.length > 0) {
            const merged = new Set([...(item.downloadedEpisodes || []), ...selection.newEpisodeKeys]);
            item.downloadedEpisodes = Array.from(merged);
          }
          item.status = "downloading";
          item.taskId = task.id;
        }
      } else if (item.status !== "downloading" && item.status !== "completed") {
        item.status = "found";
      }
    } else if (item.status !== "downloading" && item.status !== "completed") {
      item.status = "not_found";
    }

    this.save();
    return {
      item,
      checkedCount: top3.length,
      liveCount,
    };
  }
}
