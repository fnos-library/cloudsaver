import { Request, Response } from "express";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { JellyfinService } from "../services/JellyfinService";
import { BaseController } from "./BaseController";

@injectable()
export class JellyfinController extends BaseController {
  constructor(@inject(TYPES.JellyfinService) private jellyfinService: JellyfinService) {
    super();
  }

  async library(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
      const data = await this.jellyfinService.getLibrary(forceRefresh);
      return { data };
    });
  }

  async home(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const data = await this.jellyfinService.getHome();
      return { data };
    });
  }

  async proxyImage(req: Request, res: Response): Promise<void> {
    try {
      const itemId = String(req.query.itemId || "").trim();
      const imageType = String(req.query.type || "Primary").trim();
      if (!itemId) {
        res.status(400).send("missing itemId");
        return;
      }
      const { data, contentType } = await this.jellyfinService.fetchItemImage(itemId, imageType);
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(data);
    } catch {
      res.status(404).send("image unavailable");
    }
  }
}
