import { Request, Response } from "express";
import { injectable, inject } from "inversify";
import { TYPES } from "../core/types";
import { LocalLibraryService } from "../services/LocalLibraryService";
import { BaseController } from "./BaseController";

@injectable()
export class LibraryController extends BaseController {
  constructor(@inject(TYPES.LocalLibraryService) private localLibraryService: LocalLibraryService) {
    super();
  }

  async listLocal(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const data = await this.localLibraryService.listLocal();
      return { data };
    });
  }

  async deleteLocal(req: Request, res: Response): Promise<void> {
    await this.handleRequest(req, res, async () => {
      const body = req.body || {};
      let library = String(body.library || req.query.library || "").trim();
      let name = String(body.name || req.query.name || "").trim();
      const id = String(body.id || req.query.id || "").trim();

      if ((!library || !name) && id.includes(":")) {
        const idx = id.indexOf(":");
        library = library || id.slice(0, idx);
        name = name || id.slice(idx + 1);
      }

      const data = await this.localLibraryService.deleteLocal(library, name);
      return { data };
    });
  }
}
