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
      if (!url) {
        throw new Error("缺少 url 参数");
      }
      const data = await this.baiduPanService.listShareFiles(url, pwd, dir);
      return { data };
    });
  }

  async download(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { url, pwd, title, fsIds, library, download } = req.body || {};
      if (!url) {
        throw new Error("缺少百度网盘分享链接 url");
      }
      const data = await this.baiduPanService.startTransferAndDownload({
        url: String(url),
        pwd: pwd ? String(pwd) : undefined,
        title: title ? String(title) : undefined,
        fsIds: Array.isArray(fsIds) ? fsIds.map(String) : undefined,
        library: (library as LibraryKey) || "movies",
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
}
