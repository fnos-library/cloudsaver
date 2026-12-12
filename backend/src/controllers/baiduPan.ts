import { Request, Response } from "express";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { BaiduPanService, LibraryKey } from "../services/BaiduPanService";
import { BaseController } from "./BaseController";

@injectable()
export class BaiduPanController extends BaseController {
  constructor(@inject(TYPES.BaiduPanService) private baiduPanService: BaiduPanService) {
    super();
  }

  async status(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const data = await this.baiduPanService.getStatus();
      return { data };
    });
  }

  async shareInfo(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const url = String(req.query.url || "").trim();
      const pwd = req.query.pwd ? String(req.query.pwd).trim() : undefined;
      const dir = req.query.dir ? String(req.query.dir).trim() : undefined;
      const page = req.query.page ? Number(req.query.page) : 1;
      if (!url) {
        throw new Error("缺少 url 参数");
      }
      const data = await this.baiduPanService.listShareFiles(url, pwd, dir, page);
      return { data };
    });
  }

  async verifyBatch(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { items } = req.body || {};
      if (!Array.isArray(items)) {
        throw new Error("缺少 items 数组参数");
      }
      const normalized = items.map((it: any) => ({
        url: String(it?.url || ""),
        pwd: it?.pwd ? String(it.pwd) : undefined,
      }));
      const data = await this.baiduPanService.verifyBatch(normalized);
      return { data };
    });
  }

  async download(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { url, pwd, title, canonicalName, fsIds, library, category, fileNames, download } = req.body || {};
      if (!url) {
        throw new Error("缺少百度网盘分享链接 url");
      }
      const normalizedLib =
        library === "movies" ||
        library === "tv" ||
        library === "anime" ||
        library === "concerts" ||
        library === "auto"
          ? (library as LibraryKey | "auto")
          : "auto";
      const data = await this.baiduPanService.startTransferAndDownload({
        url: String(url),
        pwd: pwd ? String(pwd) : undefined,
        title: title ? String(title) : undefined,
        canonicalName: canonicalName ? String(canonicalName) : undefined,
        fsIds: Array.isArray(fsIds) ? fsIds.map(String) : undefined,
        library: normalizedLib,
        category: category ? String(category) : undefined,
        fileNames: Array.isArray(fileNames) ? fileNames.map(String) : undefined,
        download: download !== false,
      });
      return { data };
    });
  }

  async tasks(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      return { data: this.baiduPanService.getTasks() };
    });
  }

  streamTasks(req: Request, res: Response): void {
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders();

    const writeSnapshot = (tasks: unknown) => {
      try {
        res.write(`data: ${JSON.stringify(tasks)}\n\n`);
      } catch {
        // ignore write errors on closed socket
      }
    };

    writeSnapshot(this.baiduPanService.getTasks());

    const unsubscribe = this.baiduPanService.subscribeTasks((tasks) => {
      writeSnapshot(tasks);
    });

    const keepalive = setInterval(() => {
      try {
        res.write(": keepalive\n\n");
      } catch {
        // ignore
      }
    }, 15_000);

    req.on("close", () => {
      clearInterval(keepalive);
      unsubscribe();
    });
  }

  async retryTask(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { id } = req.params;
      const data = await this.baiduPanService.retryTask(id);
      return { data };
    });
  }

  async deleteTask(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { id } = req.params;
      return { data: this.baiduPanService.cancelOrRemoveTask(id) };
    });
  }

  async updateCookie(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { cookie } = req.body || {};
      const data = await this.baiduPanService.updateCookie(String(cookie || ""));
      return { data };
    });
  }

  async getPreferences(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      return { data: this.baiduPanService.getPreferences() };
    });
  }

  async savePreferences(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const {
        autoCleanBaiduRemote,
        notifyWebhookUrl,
        notifyBarkUrl,
        maxDownloadRate,
        nightWindowEnabled,
        nightWindowStart,
        nightWindowEnd,
      } = req.body || {};
      const data = await this.baiduPanService.savePreferences({
        autoCleanBaiduRemote:
          typeof autoCleanBaiduRemote === "boolean" ? autoCleanBaiduRemote : undefined,
        notifyWebhookUrl: typeof notifyWebhookUrl === "string" ? notifyWebhookUrl : undefined,
        notifyBarkUrl: typeof notifyBarkUrl === "string" ? notifyBarkUrl : undefined,
        maxDownloadRate: typeof maxDownloadRate === "string" ? (maxDownloadRate as any) : undefined,
        nightWindowEnabled:
          typeof nightWindowEnabled === "boolean" ? nightWindowEnabled : undefined,
        nightWindowStart: typeof nightWindowStart === "string" ? nightWindowStart : undefined,
        nightWindowEnd: typeof nightWindowEnd === "string" ? nightWindowEnd : undefined,
      });
      return { data };
    });
  }
}
