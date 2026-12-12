import fs from "fs";
import path from "path";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { JellyfinService, JellyfinLibraryItem } from "./JellyfinService";
import { LibraryKey } from "./BaiduPanService";
import { VIDEO_EXTENSIONS } from "../utils/mediaStaging";
import { logger } from "../utils/logger";

export interface LocalLibraryJellyfinMatch {
  id: string;
  name: string;
  type: "Movie" | "Series";
  played?: boolean;
  resolution?: string;
  sizeBytes?: number;
  playUrl: string;
  streamUrl?: string;
}

export interface LocalLibraryEntry {
  id: string;
  name: string;
  library: LibraryKey;
  isDir: boolean;
  sizeBytes: number;
  sizeGB: number;
  mtime: string;
  videoCount: number;
  jellyfin?: LocalLibraryJellyfinMatch;
  isDuplicate: boolean;
}

function normalizeTitleForMatch(raw: string): string {
  return raw
    .replace(/\.[a-z0-9]{2,4}$/i, "")
    .replace(/[\(\[（【]\s*(?:19|20)\d{2}\s*[\)\]）】]/g, " ")
    .replace(/\b(?:19|20)\d{2}\b/g, " ")
    .replace(
      /\b(?:2160p|1080p|720p|4k|uhd|hdr10?|dv|dolby|atmos|remux|bluray|blu-ray|bdrip|web-?dl|webrip|h\.?26[45]|x26[45]|hevc|aac|dts|truehd)\b/gi,
      " "
    )
    .replace(/(?:国粤|国英|中英|双语|中字|简繁|原盘|蓝光|杜比|未删减|完整版|全集|高码)/g, " ")
    .replace(/[\s·\-_:：!！?？,.，。()（）【】[\]]+/g, "")
    .toLowerCase()
    .trim();
}

async function computeDirStats(targetPath: string, isDir: boolean): Promise<{ sizeBytes: number; videoCount: number }> {
  if (!isDir) {
    try {
      const st = await fs.promises.lstat(targetPath);
      const ext = path.extname(targetPath).toLowerCase();
      return {
        sizeBytes: st.size,
        videoCount: VIDEO_EXTENSIONS.has(ext) ? 1 : 0,
      };
    } catch {
      return { sizeBytes: 0, videoCount: 0 };
    }
  }

  let sizeBytes = 0;
  let videoCount = 0;
  const stack: string[] = [targetPath];

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
      } else if (entry.isFile()) {
        try {
          const st = await fs.promises.lstat(fullPath);
          sizeBytes += st.size;
          const ext = path.extname(entry.name).toLowerCase();
          if (VIDEO_EXTENSIONS.has(ext)) {
            videoCount += 1;
          }
        } catch {
          // ignore unreadable files
        }
      }
    }
  }

  return { sizeBytes, videoCount };
}

@injectable()
export class LocalLibraryService {
  constructor(@inject(TYPES.JellyfinService) private jellyfinService: JellyfinService) {}

  private getLibraryDirs(): Array<{ key: LibraryKey; dir: string }> {
    return [
      { key: "movies", dir: process.env.DOWNLOAD_MOVIES_DIR || "/downloads/movies" },
      { key: "tv", dir: process.env.DOWNLOAD_TV_DIR || "/downloads/tv" },
      { key: "anime", dir: process.env.DOWNLOAD_ANIME_DIR || "/downloads/anime" },
      { key: "concerts", dir: process.env.DOWNLOAD_CONCERTS_DIR || "/downloads/concerts" },
    ];
  }

  private getDirForLibrary(library: LibraryKey): string {
    if (library === "tv") return process.env.DOWNLOAD_TV_DIR || "/downloads/tv";
    if (library === "anime") return process.env.DOWNLOAD_ANIME_DIR || "/downloads/anime";
    if (library === "concerts") return process.env.DOWNLOAD_CONCERTS_DIR || "/downloads/concerts";
    return process.env.DOWNLOAD_MOVIES_DIR || "/downloads/movies";
  }

  private findJellyfinMatch(
    normName: string,
    jellyfinMap: Map<string, JellyfinLibraryItem>
  ): LocalLibraryJellyfinMatch | undefined {
    if (!normName) return undefined;
    let found = jellyfinMap.get(normName);
    if (!found) {
      for (const [key, item] of jellyfinMap.entries()) {
        if (key.length >= 2 && (normName.includes(key) || key.includes(normName))) {
          found = item;
          break;
        }
      }
    }
    if (!found) return undefined;
    return {
      id: found.id,
      name: found.name,
      type: found.type,
      played: found.played,
      resolution: found.resolution,
      sizeBytes: found.sizeBytes,
      playUrl: found.playUrl,
      streamUrl: found.streamUrl,
    };
  }

  public async listLocal(): Promise<LocalLibraryEntry[]> {
    const jellyfinItems = await this.jellyfinService.getLibrary();
    const jellyfinMap = new Map<string, JellyfinLibraryItem>();
    for (const jf of jellyfinItems) {
      const k1 = normalizeTitleForMatch(jf.name);
      if (k1) jellyfinMap.set(k1, jf);
      if (jf.originalTitle) {
        const k2 = normalizeTitleForMatch(jf.originalTitle);
        if (k2 && !jellyfinMap.has(k2)) jellyfinMap.set(k2, jf);
      }
    }

    const rawEntries: Array<LocalLibraryEntry & { _norm: string }> = [];

    for (const { key, dir } of this.getLibraryDirs()) {
      if (!fs.existsSync(dir)) continue;
      let dirents: fs.Dirent[];
      try {
        dirents = await fs.promises.readdir(dir, { withFileTypes: true });
      } catch (err) {
        logger.warn(`读取媒体库目录失败 (${dir}): ${(err as Error).message}`);
        continue;
      }

      for (const entry of dirents) {
        if (entry.name.startsWith(".")) continue;
        if (entry.isSymbolicLink()) continue;
        const fullPath = path.join(dir, entry.name);
        let st: fs.Stats;
        try {
          st = await fs.promises.lstat(fullPath);
        } catch {
          continue;
        }
        const isDir = st.isDirectory();
        const { sizeBytes, videoCount } = await computeDirStats(fullPath, isDir);
        const sizeGB = Math.round((sizeBytes / 1024 ** 3) * 100) / 100;
        const norm = normalizeTitleForMatch(entry.name);
        const jellyfin = this.findJellyfinMatch(norm, jellyfinMap);

        rawEntries.push({
          id: `${key}:${entry.name}`,
          name: entry.name,
          library: key,
          isDir,
          sizeBytes,
          sizeGB,
          mtime: st.mtime.toISOString(),
          videoCount,
          jellyfin,
          isDuplicate: false,
          _norm: norm,
        });
      }
    }

    const normCounts = new Map<string, number>();
    for (const item of rawEntries) {
      if (item._norm) {
        normCounts.set(item._norm, (normCounts.get(item._norm) || 0) + 1);
      }
    }

    const entries: LocalLibraryEntry[] = rawEntries.map(({ _norm, ...rest }) => ({
      ...rest,
      isDuplicate: Boolean(_norm && (normCounts.get(_norm) || 0) > 1),
    }));

    entries.sort((a, b) => Date.parse(b.mtime) - Date.parse(a.mtime));
    return entries;
  }

  public async deleteLocal(
    library: string,
    name: string
  ): Promise<{ ok: boolean; library: LibraryKey; deleted: string }> {
    if (library !== "movies" && library !== "tv" && library !== "anime" && library !== "concerts") {
      throw new Error("无效的媒体库参数 library（仅支持 movies / tv / anime / concerts）");
    }
    const cleanName = String(name || "").trim();
    if (
      !cleanName ||
      cleanName.startsWith(".") ||
      cleanName.includes("/") ||
      cleanName.includes("\\") ||
      cleanName.includes("..") ||
      cleanName.includes("\0") ||
      path.basename(cleanName) !== cleanName
    ) {
      throw new Error("非法的文件或目录名");
    }

    const baseDir = path.resolve(this.getDirForLibrary(library));
    const targetPath = path.resolve(baseDir, cleanName);

    if (path.dirname(targetPath) !== baseDir || targetPath === baseDir) {
      throw new Error("禁止越权删除非直接子目录路径");
    }
    if (!fs.existsSync(targetPath)) {
      throw new Error("目标文件或目录不存在");
    }

    await fs.promises.rm(targetPath, { recursive: true, force: true });
    logger.info(`已删除本地片库条目: ${targetPath}`);
    await this.jellyfinService.triggerLibraryRefresh();

    return { ok: true, library, deleted: cleanName };
  }
}
