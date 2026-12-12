import { Router } from "express";
import { container } from "../inversify.config";
import { TYPES } from "../core/types";
import { ApiResponse } from "../core/ApiResponse";
import { Cloud115Controller } from "../controllers/cloud115";
import { QuarkController } from "../controllers/quark";
import { ResourceController } from "../controllers/resource";
import { DoubanController } from "../controllers/douban";
import { ImageController } from "../controllers/teleImages";
import { SettingController } from "../controllers/setting";
import { UserController } from "../controllers/user";
import { SponsorsController } from "../controllers/sponsors";
import { BaiduPanController } from "../controllers/baiduPan";
import { JellyfinController } from "../controllers/jellyfin";
import { WatchlistController } from "../controllers/watchlist";
import { LibraryController } from "../controllers/library";

const router = Router();

// 获取控制器实例
const cloud115Controller = container.get<Cloud115Controller>(TYPES.Cloud115Controller);
const quarkController = container.get<QuarkController>(TYPES.QuarkController);
const resourceController = container.get<ResourceController>(TYPES.ResourceController);
const doubanController = container.get<DoubanController>(TYPES.DoubanController);
const imageController = container.get<ImageController>(TYPES.ImageController);
const settingController = container.get<SettingController>(TYPES.SettingController);
const userController = container.get<UserController>(TYPES.UserController);
const sponsorsController = container.get<SponsorsController>(TYPES.SponsorsController);
const baiduPanController = container.get<BaiduPanController>(TYPES.BaiduPanController);
const jellyfinController = container.get<JellyfinController>(TYPES.JellyfinController);
const watchlistController = container.get<WatchlistController>(TYPES.WatchlistController);
const libraryController = container.get<LibraryController>(TYPES.LibraryController);

// 健康检查
router.get("/health", (_req, res) => {
  res.json(ApiResponse.success({ ok: true }));
});

// 用户相关路由
router.post("/user/login", (req, res) => userController.login(req, res));
router.post("/user/register", (req, res) => userController.register(req, res));

// 图片相关路由
router.get("/tele-images", (req, res) => imageController.getImages(req, res));

// 设置相关路由
router.get("/setting/get", (req, res) => settingController.get(req, res));
router.post("/setting/save", (req, res) => settingController.save(req, res));

// 资源搜索
router.get("/search", (req, res) => resourceController.search(req, res));

// 获取赞助者列表
router.get("/sponsors", (req, res) => sponsorsController.get(req, res));

// 115网盘相关
router.get("/cloud115/share-info", (req, res) => cloud115Controller.getShareInfo(req, res));
router.get("/cloud115/folders", (req, res) => cloud115Controller.getFolderList(req, res));
router.post("/cloud115/save", (req, res) => cloud115Controller.saveFile(req, res));

// 夸克网盘相关
router.get("/quark/share-info", (req, res) => quarkController.getShareInfo(req, res));
router.get("/quark/folders", (req, res) => quarkController.getFolderList(req, res));
router.post("/quark/save", (req, res) => quarkController.saveFile(req, res));

// 获取豆瓣热门列表、多维分类探索与海报代理
router.get("/douban/hot", (req, res) => doubanController.getDoubanHotList(req, res));
router.get("/douban/discover", (req, res) => doubanController.discover(req, res));
router.get("/douban/image", (req, res) => doubanController.proxyImage(req, res));

// 百度网盘转存与容器内 BaiduPCS-Go 下载
router.get("/baidu/status", (req, res) => baiduPanController.status(req, res));
router.get("/baidu/share-info", (req, res) => baiduPanController.shareInfo(req, res));
router.post("/baidu/verify-batch", (req, res) => baiduPanController.verifyBatch(req, res));
router.post("/baidu/download", (req, res) => baiduPanController.download(req, res));
router.get("/baidu/tasks", (req, res) => baiduPanController.tasks(req, res));
router.get("/baidu/tasks/stream", (req, res) => baiduPanController.streamTasks(req, res));
router.post("/baidu/tasks/:id/retry", (req, res) => baiduPanController.retryTask(req, res));
router.delete("/baidu/tasks/:id", (req, res) => baiduPanController.deleteTask(req, res));
router.post("/baidu/cookie", (req, res) => baiduPanController.updateCookie(req, res));
router.get("/baidu/preferences", (req, res) => baiduPanController.getPreferences(req, res));
router.post("/baidu/preferences", (req, res) => baiduPanController.savePreferences(req, res));

// Jellyfin 媒体库集成
router.get("/jellyfin/library", (req, res) => jellyfinController.library(req, res));
router.get("/jellyfin/home", (req, res) => jellyfinController.home(req, res));
router.get("/jellyfin/image", (req, res) => jellyfinController.proxyImage(req, res));

// 想看订阅
router.get("/watchlist", (req, res) => watchlistController.list(req, res));
router.post("/watchlist", (req, res) => watchlistController.add(req, res));
router.delete("/watchlist/:id", (req, res) => watchlistController.remove(req, res));
router.post("/watchlist/:id/check", (req, res) => watchlistController.check(req, res));

// 本地片库存储管理
router.get("/library/local", (req, res) => libraryController.listLocal(req, res));
router.delete("/library/local", (req, res) => libraryController.deleteLocal(req, res));

export default router;
