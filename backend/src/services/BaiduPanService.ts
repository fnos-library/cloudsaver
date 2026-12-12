import axios, { AxiosInstance } from "axios";
import { spawn, execFile, ChildProcess } from "child_process";
import { promisify } from "util";
import fs from "fs";

const execFileAsync = promisify(execFile);
import path from "path";
import crypto from "crypto";
import { injectable } from "inversify";
import { logger } from "../utils/logger";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const ERRNO_HINTS: Record<number, string> = {
  [-6]: "百度网盘 Cookie 已过期或未登录",
  [-9]: "提取码缺失或错误",
  [-21]: "分享链接已失效、被删除或不可访问",
  12: "批量转存失败（请检查网盘目标目录或空间配额）",
};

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

export type LibraryKey = "movies" | "concerts";

export interface DownloadTask {
  id: string;
  title: string;
  shareUrl: string;
  pwd: string;
  remotePaths: string[];
  library: LibraryKey;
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

@injectable()
export class BaiduPanService {
  private tasks: DownloadTask[] = [];
  private activeProcs = new Map<string, ChildProcess>();
  private tasksFile = path.resolve(process.env.DOWNLOAD_TASKS_FILE || "/app/data/download-tasks.json");
  private cookieStatusCache: {
    cookieFile: string;
    cookieMtimeMs: number;
    cookieValid: boolean;
    cookieMessage: string;
    checkedAt: number;
  } | null = null;
  private static readonly COOKIE_STATUS_CACHE_TTL_MS = 120_000;

  constructor() {
    this.loadTasks();
  }

  public getLibraries(): Array<{ key: LibraryKey; label: string; dir: string }> {
    return [
      {
        key: "movies",
        label: "影视",
        dir: process.env.DOWNLOAD_MOVIES_DIR || "/downloads/movies",
      },
      {
        key: "concerts",
        label: "演唱会",
        dir: process.env.DOWNLOAD_CONCERTS_DIR || "/downloads/concerts",
      },
    ];
  }

  private getLibraryDir(library: LibraryKey): string {
    const found = this.getLibraries().find((l) => l.key === library);
    return found ? found.dir : this.getLibraries()[0].dir;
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
          this.tasks = parsed.map((t: DownloadTask) => {
            if (t.status === "transferring" || t.status === "downloading") {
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
  }

  private saveTasks(): void {
    try {
      fs.mkdirSync(path.dirname(this.tasksFile), { recursive: true });
      fs.writeFileSync(this.tasksFile, JSON.stringify(this.tasks.slice(0, 50), null, 2), "utf-8");
    } catch (err) {
      logger.warn("保存下载任务记录失败:", err);
    }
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

    return {
      cookieConfigured: Boolean(cookieFile),
      cookieValid,
      cookieMessage,
      pcsReady,
      pcsLoggedIn,
      baiduSaveDir: process.env.BAIDU_SAVE_DIR || "/media",
      libraries: this.getLibraries(),
      activeDownloads: this.tasks.filter((t) => t.status === "downloading" || t.status === "transferring").length,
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

    // 同步登录 BaiduPCS-Go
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

    const localsMatch = html.match(/locals\.mset\((\{[\s\S]*?\})\);/);
    if (localsMatch) {
      try {
        const info = JSON.parse(localsMatch[1]);
        if (info.shareid && info.share_uk) {
          return {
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

    const shareidMatch = html.match(/"shareid"\s*:\s*(\d+)/);
    const ukMatch = html.match(/"share_uk"\s*:\s*"?(\d+)"?/) || html.match(/"uk"\s*:\s*"?(\d+)"?/);
    const bdstokenMatch = html.match(/"bdstoken"\s*:\s*"([^"]*)"/);
    if (!shareidMatch || !ukMatch) {
      throw new Error("无法解析分享元数据（链接可能已失效、提取码错误或触发验证码）");
    }

    return {
      surl,
      shareid: Number(shareidMatch[1]),
      uk: Number(ukMatch[1]),
      bdstoken: bdstokenMatch ? bdstokenMatch[1] : "",
      randsk,
      share_page: sharePage,
    };
  }

  public async listShareFiles(
    rawUrl: string,
    pwd?: string,
    dirPath?: string
  ): Promise<{ meta: ShareMeta; list: ShareFileItem[] }> {
    const meta = await this.verifyAndMeta(rawUrl, pwd);
    const extraCookies: Record<string, string> = {};
    if (meta.randsk) {
      extraCookies["BDCLND"] = meta.randsk;
    }
    const client = this.createBaiduClient(extraCookies);
    const params: Record<string, string> = {
      uk: String(meta.uk),
      shareid: String(meta.shareid),
      order: "name",
      desc: "0",
      page: "1",
      num: "200",
      clienttype: "0",
      web: "1",
      channel: "chunlei",
      sekey: decodeURIComponent(meta.randsk || ""),
    };
    if (dirPath) {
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

    return { meta, list };
  }

  public async transferShare(
    rawUrl: string,
    pwd: string | undefined,
    targetDir: string,
    fsIds?: string[]
  ): Promise<string[]> {
    const { meta, list } = await this.listShareFiles(rawUrl, pwd);
    const chosenIds =
      fsIds && fsIds.length > 0 ? fsIds.map((id) => Number(id)) : list.map((it) => Number(it.fs_id));

    if (chosenIds.length === 0) {
      throw new Error("分享链接中没有可转存的文件");
    }

    const extraCookies: Record<string, string> = {};
    if (meta.randsk) {
      extraCookies["BDCLND"] = meta.randsk;
    }
    const client = this.createBaiduClient(extraCookies);

    // 确保网盘目标目录存在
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
        fsidlist: JSON.stringify(chosenIds),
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
    fsIds?: string[];
    library?: LibraryKey;
    download?: boolean;
  }): Promise<DownloadTask> {
    const library: LibraryKey = opts.library === "concerts" ? "concerts" : "movies";
    const saveToDir = this.getLibraryDir(library);
    const doDownload = opts.download !== false;
    const baiduSaveDir = process.env.BAIDU_SAVE_DIR || "/media";
    const now = new Date().toISOString();

    const task: DownloadTask = {
      id: crypto.randomUUID(),
      title: opts.title || "百度网盘资源",
      shareUrl: opts.url,
      pwd: opts.pwd || "",
      remotePaths: [],
      library,
      saveToDir,
      download: doDownload,
      status: "transferring",
      progress: 0,
      speed: "",
      downloaded: "",
      totalSize: "",
      message: `正在转存到百度网盘 ${baiduSaveDir}...`,
      logs: [`[${new Date().toLocaleTimeString()}] 开始转存到百度网盘 ${baiduSaveDir}`],
      createdAt: now,
      updatedAt: now,
    };

    this.tasks.unshift(task);
    this.saveTasks();

    // 异步执行转存 + 下载
    this.runTask(task, baiduSaveDir, opts.fsIds).catch((err) => {
      logger.error(`任务 ${task.id} 异常:`, err);
    });

    return task;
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

  private async runTask(task: DownloadTask, baiduSaveDir: string, fsIds?: string[]): Promise<void> {
    try {
      const savedPaths = await this.transferShare(task.shareUrl, task.pwd, baiduSaveDir, fsIds);
      task.remotePaths = savedPaths;
      this.appendLog(task, `转存成功: ${savedPaths.join(", ")}`);

      if (!task.download) {
        task.status = "completed";
        task.progress = 100;
        task.message = `已转存至百度网盘: ${savedPaths.join(", ")}`;
        this.saveTasks();
        return;
      }

      const pcsBin = this.getPcsBin();
      if (!fs.existsSync(pcsBin)) {
        throw new Error(`容器内未找到 BaiduPCS-Go (${pcsBin})`);
      }

      fs.mkdirSync(task.saveToDir, { recursive: true });
      const beforeEntries = new Set<string>(
        fs.existsSync(task.saveToDir) ? fs.readdirSync(task.saveToDir) : []
      );
      task.status = "downloading";
      task.message = `正在通过 BaiduPCS-Go 下载到 ${task.saveToDir}...`;
      this.saveTasks();

      const parallel = process.env.BAIDUPCS_PARALLEL || "8";

      for (let i = 0; i < savedPaths.length; i++) {
        if (this.isCancelled(task)) return;
        const remotePath = savedPaths[i];
        this.appendLog(task, `开始下载 (${i + 1}/${savedPaths.length}): ${remotePath}`);

        await new Promise<void>((resolve, reject) => {
          const proc = spawn(
            pcsBin,
            ["d", remotePath, "--saveto", task.saveToDir, "-p", parallel, "--retry", "5"],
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

              // 解析 BaiduPCS-Go 进度行: [1] ↓ 123.45MB/1.23GB 12.34MB/s in 10s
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
                  task.progress = Math.min(99, Math.round((dBytes / tBytes) * 100));
                }
                task.message = `下载中 ${task.downloaded}/${task.totalSize} (${task.speed})`;
                task.updatedAt = new Date().toISOString();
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

      if (!this.isCancelled(task)) {
        const permTargets = new Set<string>();
        if (fs.existsSync(task.saveToDir)) {
          for (const entry of fs.readdirSync(task.saveToDir)) {
            if (!beforeEntries.has(entry)) {
              permTargets.add(path.join(task.saveToDir, entry));
            }
          }
        }
        for (const remotePath of savedPaths) {
          const base = path.basename(remotePath);
          if (base) {
            permTargets.add(path.join(task.saveToDir, base));
          }
        }
        await this.fixDownloadedPermissions(Array.from(permTargets), task);

        task.status = "completed";
        task.progress = 100;
        task.speed = "";
        task.message = `已下载到 NAS (${task.saveToDir})`;
        this.appendLog(task, `全部下载完成，目标目录: ${task.saveToDir}`);
        this.saveTasks();
      }
    } catch (err) {
      if (!this.isCancelled(task)) {
        task.status = "failed";
        task.message = (err as Error).message || "下载失败";
        this.appendLog(task, `错误: ${task.message}`);
        this.saveTasks();
      }
    }
  }

  public cancelOrRemoveTask(id: string): { ok: boolean } {
    const proc = this.activeProcs.get(id);
    const task = this.tasks.find((t) => t.id === id);
    if (proc && task) {
      task.status = "cancelled";
      task.message = "已取消下载";
      this.appendLog(task, "用户取消了下载任务");
      proc.kill("SIGTERM");
      this.activeProcs.delete(id);
      this.saveTasks();
      return { ok: true };
    }
    this.tasks = this.tasks.filter((t) => t.id !== id);
    this.saveTasks();
    return { ok: true };
  }
}
