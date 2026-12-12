import fs from "fs";
import path from "path";

export const AD_JUNK_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".txt",
  ".url",
  ".html",
  ".apk",
  ".exe",
]);

export const PRESERVE_ARTWORK_PATTERN = /(?:poster|fanart|backdrop|thumb|banner|season)/i;

export const VIDEO_EXTENSIONS = new Set([
  ".mp4",
  ".mkv",
  ".avi",
  ".mov",
  ".wmv",
  ".flv",
  ".ts",
  ".m2ts",
  ".iso",
  ".rmvb",
  ".webm",
  ".mpg",
  ".mpeg",
]);

export const SUBTITLE_EXTENSIONS = new Set([".srt", ".ass", ".ssa", ".vtt"]);

export const MAX_AD_JUNK_BYTES = 5 * 1024 * 1024;

export interface EpisodeInfo {
  season: number;
  episode: number;
  key: string;
}

export type MediaLibraryTarget = "movies" | "tv" | "anime" | "concerts";

const CONCERT_PATTERN = /(?:演唱会|巡回|巡演|音乐会|独唱会|live\s*tour|concert|unplugged|mtv)/i;
const ANIME_PATTERN = /(?:动漫|国漫|日漫|番剧|新番|动画片|里番|\bOVA\b|\bOAD\b|\banime\b)/i;
const TV_TITLE_PATTERN =
  /(?:第\s*\d+\s*[季部集话話]|全\s*\d+\s*[集话話]|更新至|更至|连载|美剧|韩剧|日剧|国产剧|英剧|泰剧|港剧|台剧|电视剧|剧集|综艺|season\s*\d+|\bS\d{1,2}\b|\bEP?\d{1,3}\b)/i;

export function detectMediaLibrary(opts: {
  title?: string;
  category?: string;
  fileNames?: string[];
  videoCount?: number;
}): { library: MediaLibraryTarget; reason: string } {
  const title = (opts.title || "").trim();
  const category = (opts.category || "").trim();
  const fileNames = (opts.fileNames || []).filter(Boolean);

  if (
    /演唱会|音乐/i.test(category) ||
    CONCERT_PATTERN.test(title) ||
    fileNames.some((n) => CONCERT_PATTERN.test(n))
  ) {
    return { library: "concerts", reason: "匹配演唱会/音乐现场特征" };
  }

  if (
    /动漫|动画|番剧/i.test(category) ||
    ANIME_PATTERN.test(title) ||
    fileNames.some((n) => ANIME_PATTERN.test(n))
  ) {
    return { library: "anime", reason: category ? `来自「${category}」频道` : "匹配动漫/番剧特征" };
  }

  const videoFiles = fileNames.filter((n) => {
    const ext = path.extname(n).toLowerCase();
    return VIDEO_EXTENSIONS.has(ext);
  });
  const effectiveVideoCount = Math.max(videoFiles.length, opts.videoCount || 0);
  const hasEpisodeFile = fileNames.some(
    (n) => Boolean(parseEpisodeInfo(n)) || /(?:season\s*\d+|第\s*\d+\s*季|全\s*\d+\s*[集话話])/i.test(n)
  );

  if (hasEpisodeFile) {
    return { library: "tv", reason: "检测到分集命名文件" };
  }
  if (effectiveVideoCount >= 2) {
    return { library: "tv", reason: `检测到多集视频（${effectiveVideoCount} 个）` };
  }
  if (/电视剧|剧集|综艺|纪录片/i.test(category)) {
    return { library: "tv", reason: `来自「${category}」频道` };
  }
  if (TV_TITLE_PATTERN.test(title)) {
    return { library: "tv", reason: "片名含剧集/季数特征" };
  }
  if (/电影/i.test(category)) {
    return { library: "movies", reason: "来自「电影」频道" };
  }
  return { library: "movies", reason: "默认归入电影库" };
}

export function collectVideoFileNames(paths: string[]): string[] {
  const results: string[] = [];
  const stack = [...paths];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    let st: fs.Stats;
    try {
      st = fs.lstatSync(cur);
    } catch {
      continue;
    }
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) {
      try {
        for (const entry of fs.readdirSync(cur)) {
          stack.push(path.join(cur, entry));
        }
      } catch {
        // ignore
      }
    } else if (st.isFile()) {
      const ext = path.extname(cur).toLowerCase();
      if (VIDEO_EXTENSIONS.has(ext)) {
        results.push(path.basename(cur));
      }
    }
  }
  return results;
}

export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function sanitizeDirName(raw: string): string {
  return raw
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+|[.\s]+$/g, "")
    .slice(0, 120)
    .trim();
}

export function looksObfuscatedDirName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return true;
  if (/^[0-9a-f]{6,}$/i.test(trimmed)) return true;
  if (/^\d{1,8}$/.test(trimmed)) return true;
  if (/^[A-Za-z0-9_-]{1,5}$/.test(trimmed)) return true;
  if (/(?:防和谐|解压|关注|公众号|资源分享|新建文件夹|网盘|合集|下载)/i.test(trimmed)) return true;
  if (/^[【\[]/.test(trimmed)) return true;
  return false;
}

export function parseEpisodeInfo(filename: string): EpisodeInfo | null {
  const base = path.basename(filename, path.extname(filename));

  // S01E02 / S1.E2 / S01_E02
  const seMatch = base.match(/S(\d{1,2})\s*[._-]?\s*E(\d{1,3})/i);
  if (seMatch) {
    const season = parseInt(seMatch[1], 10);
    const episode = parseInt(seMatch[2], 10);
    if (season >= 0 && episode >= 0) {
      return { season, episode, key: `S${pad2(season)}E${pad2(episode)}` };
    }
  }

  // 第1季 第02集 / 第2季第3话
  const cnSeasonEp = base.match(/第\s*(\d{1,2})\s*季[^\d]{0,12}第\s*(\d{1,3})\s*[集话話]/);
  if (cnSeasonEp) {
    const season = parseInt(cnSeasonEp[1], 10);
    const episode = parseInt(cnSeasonEp[2], 10);
    return { season, episode, key: `S${pad2(season)}E${pad2(episode)}` };
  }

  // 第02集 / 第02话
  const cnEp = base.match(/第\s*(\d{1,3})\s*[集话話]/);
  if (cnEp) {
    const episode = parseInt(cnEp[1], 10);
    return { season: 1, episode, key: `S01E${pad2(episode)}` };
  }

  // EP02 / E02 bounded by separators
  const epMatch = base.match(/(?:^|[\s._\-\[\(【（])(?:EP|E)\s*(\d{1,3})(?:$|[\s._\-\]\)】）])/i);
  if (epMatch) {
    const episode = parseInt(epMatch[1], 10);
    return { season: 1, episode, key: `S01E${pad2(episode)}` };
  }

  return null;
}

export function removeAdJunkInDir(dirPath: string): number {
  let removed = 0;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return 0;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      removed += removeAdJunkInDir(fullPath);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (!AD_JUNK_EXTENSIONS.has(ext)) continue;
      if (
        (ext === ".png" || ext === ".jpg" || ext === ".jpeg") &&
        PRESERVE_ARTWORK_PATTERN.test(entry.name)
      ) {
        continue;
      }
      try {
        const st = fs.statSync(fullPath);
        if (st.size < MAX_AD_JUNK_BYTES) {
          fs.unlinkSync(fullPath);
          removed += 1;
        }
      } catch {
        // ignore individual file cleanup errors
      }
    }
  }
  return removed;
}

export function removeEmptySubdirs(dirPath: string, isRoot = true): void {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      removeEmptySubdirs(path.join(dirPath, entry.name), false);
    }
  }
  if (!isRoot) {
    try {
      if (fs.readdirSync(dirPath).length === 0) {
        fs.rmdirSync(dirPath);
      }
    } catch {
      // ignore
    }
  }
}

function collectFilesRecursive(dirPath: string, out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectFilesRecursive(fullPath, out);
    } else if (entry.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

function extractSubtitleLangSuffix(videoStem: string, subName: string): string {
  const subExt = path.extname(subName);
  const subStem = subName.slice(0, -subExt.length);
  if (subStem.startsWith(videoStem)) {
    const rest = subStem.slice(videoStem.length);
    if (/^\.[A-Za-z0-9_-]{2,12}$/.test(rest)) {
      return rest;
    }
  }
  return "";
}

export function normalizeTvEpisodesInDir(rootDir: string, cleanTitle: string): number {
  const allFiles = collectFilesRecursive(rootDir);
  const videoMatches: Array<{ filePath: string; info: EpisodeInfo }> = [];

  for (const filePath of allFiles) {
    const ext = path.extname(filePath).toLowerCase();
    if (!VIDEO_EXTENSIONS.has(ext)) continue;
    const info = parseEpisodeInfo(path.basename(filePath));
    if (info) {
      videoMatches.push({ filePath, info });
    }
  }

  if (videoMatches.length === 0) return 0;

  // Build map of subtitles by directory
  const subsByDir = new Map<string, string[]>();
  for (const filePath of allFiles) {
    const ext = path.extname(filePath).toLowerCase();
    if (!SUBTITLE_EXTENSIONS.has(ext)) continue;
    const dir = path.dirname(filePath);
    const list = subsByDir.get(dir) || [];
    list.push(filePath);
    subsByDir.set(dir, list);
  }

  let normalizedCount = 0;
  const movedSubs = new Set<string>();

  for (const { filePath, info } of videoMatches) {
    if (!fs.existsSync(filePath)) continue;
    const ext = path.extname(filePath);
    const srcDir = path.dirname(filePath);
    const origStem = path.basename(filePath, ext);
    const seasonDir = path.join(rootDir, `Season ${pad2(info.season)}`);
    const targetStem = `${cleanTitle} - ${info.key}`;
    const targetPath = path.join(seasonDir, `${targetStem}${ext}`);

    if (path.resolve(filePath) !== path.resolve(targetPath) && !fs.existsSync(targetPath)) {
      fs.mkdirSync(seasonDir, { recursive: true });
      fs.renameSync(filePath, targetPath);
      normalizedCount += 1;
    }

    // Move matching external subtitles alongside the video
    const dirSubs = subsByDir.get(srcDir) || [];
    for (const subPath of dirSubs) {
      if (movedSubs.has(subPath) || !fs.existsSync(subPath)) continue;
      const subName = path.basename(subPath);
      const subExt = path.extname(subName);
      const subInfo = parseEpisodeInfo(subName);
      const stemMatches = subName.startsWith(origStem);
      const epMatches = subInfo !== null && subInfo.key === info.key;

      if (stemMatches || epMatches) {
        const langSuffix = extractSubtitleLangSuffix(origStem, subName);
        const targetSubPath = path.join(seasonDir, `${targetStem}${langSuffix}${subExt}`);
        if (path.resolve(subPath) !== path.resolve(targetSubPath) && !fs.existsSync(targetSubPath)) {
          fs.mkdirSync(seasonDir, { recursive: true });
          fs.renameSync(subPath, targetSubPath);
          movedSubs.add(subPath);
        }
      }
    }
  }

  removeEmptySubdirs(rootDir, true);
  return normalizedCount;
}

export function resolveUniqueDest(
  destDir: string,
  entryName: string,
  taskId: string,
  isDir: boolean
): string {
  const baseDest = path.join(destDir, entryName);
  if (!fs.existsSync(baseDest)) {
    return baseDest;
  }
  const suffix = taskId.slice(0, 6);
  if (isDir) {
    return path.join(destDir, `${entryName} (${suffix})`);
  }
  const ext = path.extname(entryName);
  const stem = ext ? entryName.slice(0, -ext.length) : entryName;
  return path.join(destDir, `${stem} (${suffix})${ext}`);
}

export interface PrepareStagingOptions {
  canonicalName?: string;
  title?: string;
  hasExplicitCanonicalName?: boolean;
  onLog?: (msg: string) => void;
}

export function prepareStagedEntries(
  stagingDir: string,
  opts: PrepareStagingOptions
): string[] {
  const log = opts.onLog || (() => {});

  // 1. Clean ad junk (<5MB) preserving artwork
  const removed = removeAdJunkInDir(stagingDir);
  if (removed > 0) {
    log(`已自动清理 ${removed} 个广告/冗余文件`);
  }

  // 2. Remove empty subdirs
  removeEmptySubdirs(stagingDir, true);

  let topEntries: string[] = [];
  try {
    topEntries = fs.readdirSync(stagingDir);
  } catch {
    return [];
  }

  const cleanName = sanitizeDirName(opts.canonicalName || opts.title || "");
  const hasCleanName = Boolean(cleanName) && cleanName !== "百度网盘资源";

  if (topEntries.length === 1 && hasCleanName) {
    const onlyName = topEntries[0];
    const onlyPath = path.join(stagingDir, onlyName);
    try {
      const st = fs.statSync(onlyPath);
      if (st.isFile()) {
        const ext = path.extname(onlyName).toLowerCase();
        if (VIDEO_EXTENSIONS.has(ext)) {
          const wrapDir = path.join(stagingDir, cleanName);
          fs.mkdirSync(wrapDir, { recursive: true });
          fs.renameSync(onlyPath, path.join(wrapDir, onlyName));
          log(`已为单视频创建规范目录: ${cleanName}/${onlyName}`);
        }
      } else if (st.isDirectory() && onlyName !== cleanName) {
        const shouldRename =
          Boolean(opts.hasExplicitCanonicalName) ||
          looksObfuscatedDirName(onlyName) ||
          (cleanName.length <= 60 && !/https?:\/\//i.test(cleanName));
        if (shouldRename) {
          const renamedPath = path.join(stagingDir, cleanName);
          if (!fs.existsSync(renamedPath)) {
            fs.renameSync(onlyPath, renamedPath);
            log(`已重命名目录以适配 Jellyfin 刮削: ${onlyName} -> ${cleanName}`);
          }
        }
      }
    } catch {
      // ignore
    }
  } else if (topEntries.length > 1 && hasCleanName) {
    // Wrap loose multi-file downloads (e.g. multi-episode or video + subtitles) into cleanName folder
    const wrapDir = path.join(stagingDir, cleanName);
    const alreadyExists = fs.existsSync(wrapDir);
    if (!alreadyExists) {
      fs.mkdirSync(wrapDir, { recursive: true });
      for (const entryName of topEntries) {
        if (entryName === cleanName) continue;
        const src = path.join(stagingDir, entryName);
        const dest = path.join(wrapDir, entryName);
        try {
          fs.renameSync(src, dest);
        } catch {
          // ignore
        }
      }
      log(`已将 ${topEntries.length} 个散落文件整理入目录: ${cleanName}`);
    }
  }

  // 4. Normalize TV episode filenames inside single top-level directory
  try {
    const afterEntries = fs.readdirSync(stagingDir);
    if (afterEntries.length === 1 && hasCleanName) {
      const onlyDir = path.join(stagingDir, afterEntries[0]);
      if (fs.statSync(onlyDir).isDirectory()) {
        const normalized = normalizeTvEpisodesInDir(onlyDir, cleanName);
        if (normalized > 0) {
          log(`已规范化 ${normalized} 个剧集文件为 Season/SxxExx 结构`);
        }
      }
    }
    return fs.readdirSync(stagingDir).map((name) => path.join(stagingDir, name));
  } catch {
    return [];
  }
}
