import { Request, Response } from "express";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { DoubanService } from "../services/DoubanService";
import { BaseController } from "./BaseController";

@injectable()
export class DoubanController extends BaseController {
  constructor(@inject(TYPES.DoubanService) private doubanService: DoubanService) {
    super();
  }

  async getDoubanHotList(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const { type = "movie", tag = "热门", page_limit = "50", page_start = "0" } = req.query;
      return await this.doubanService.getHotList({
        type: type as string,
        tag: tag as string,
        page_limit: page_limit as string,
        page_start: page_start as string,
      });
    });
  }

  async discover(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const {
        sort = "U",
        range = "0,10",
        tags = "",
        genres = "",
        countries = "",
        year_range = "",
        start = "0",
        limit = "30",
      } = req.query;
      return await this.doubanService.discover({
        sort: String(sort),
        range: String(range),
        tags: String(tags),
        genres: String(genres),
        countries: String(countries),
        year_range: String(year_range),
        start: String(start),
        limit: String(limit),
      });
    });
  }

  async proxyImage(req: Request, res: Response): Promise<void> {
    try {
      const url = String(req.query.url || "").trim();
      if (!url) {
        res.status(400).send("Missing url");
        return;
      }
      const img = await this.doubanService.fetchPosterImage(url);
      res.setHeader("Content-Type", img.contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(img.data);
    } catch {
      res.status(404).send("Image not found");
    }
  }
}
