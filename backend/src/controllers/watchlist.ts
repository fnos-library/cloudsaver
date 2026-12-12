import { Request, Response } from "express";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { WatchlistService } from "../services/WatchlistService";
import { BaseController } from "./BaseController";

@injectable()
export class WatchlistController extends BaseController {
  constructor(@inject(TYPES.WatchlistService) private watchlistService: WatchlistService) {
    super();
  }

  async list(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      return { data: this.watchlistService.list() };
    });
  }

  async add(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { title, year, cover, rate, doubanUrl, type, library, quality, autoDownload } =
        req.body || {};
      const data = this.watchlistService.add({
        title: String(title || ""),
        year: year !== undefined ? String(year) : undefined,
        cover: cover !== undefined ? String(cover) : undefined,
        rate: rate !== undefined ? String(rate) : undefined,
        doubanUrl: doubanUrl !== undefined ? String(doubanUrl) : undefined,
        type: type !== undefined ? String(type) : undefined,
        library: library === "concerts" ? "concerts" : library === "movies" ? "movies" : undefined,
        quality: quality !== undefined ? String(quality) : undefined,
        autoDownload: Boolean(autoDownload),
      });
      return { data };
    });
  }

  async remove(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { id } = req.params;
      return { data: this.watchlistService.remove(id) };
    });
  }

  async check(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { id } = req.params;
      const data = await this.watchlistService.checkItem(id);
      return { data };
    });
  }
}
