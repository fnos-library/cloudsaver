import { Container } from "inversify";
import { TYPES } from "./core/types";

// Services
import { DatabaseService } from "./services/DatabaseService";
import { Cloud115Service } from "./services/Cloud115Service";
import { QuarkService } from "./services/QuarkService";
import { Searcher } from "./services/Searcher";
import { DoubanService } from "./services/DoubanService";
import { UserService } from "./services/UserService";
import { ImageService } from "./services/ImageService";
import { SettingService } from "./services/SettingService";
import { SponsorsService } from "./services/SponsorsService";
import { BaiduPanService } from "./services/BaiduPanService";
import { JellyfinService } from "./services/JellyfinService";
import { NotifyService } from "./services/NotifyService";
import { WatchlistService } from "./services/WatchlistService";
import { LocalLibraryService } from "./services/LocalLibraryService";
// Controllers
import { Cloud115Controller } from "./controllers/cloud115";
import { QuarkController } from "./controllers/quark";
import { ResourceController } from "./controllers/resource";
import { DoubanController } from "./controllers/douban";
import { ImageController } from "./controllers/teleImages";
import { SettingController } from "./controllers/setting";
import { UserController } from "./controllers/user";
import { SponsorsController } from "./controllers/sponsors";
import { BaiduPanController } from "./controllers/baiduPan";
import { JellyfinController } from "./controllers/jellyfin";
import { WatchlistController } from "./controllers/watchlist";
import { LibraryController } from "./controllers/library";
const container = new Container();

// Services
container.bind<DatabaseService>(TYPES.DatabaseService).to(DatabaseService).inSingletonScope();
container.bind<Cloud115Service>(TYPES.Cloud115Service).to(Cloud115Service).inSingletonScope();
container.bind<QuarkService>(TYPES.QuarkService).to(QuarkService).inSingletonScope();
container.bind<Searcher>(TYPES.Searcher).to(Searcher).inSingletonScope();
container.bind<ImageService>(TYPES.ImageService).to(ImageService).inSingletonScope();
container.bind<SettingService>(TYPES.SettingService).to(SettingService).inSingletonScope();
container.bind<DoubanService>(TYPES.DoubanService).to(DoubanService).inSingletonScope();
container.bind<UserService>(TYPES.UserService).to(UserService).inSingletonScope();
container.bind<SponsorsService>(TYPES.SponsorsService).to(SponsorsService).inSingletonScope();
container.bind<BaiduPanService>(TYPES.BaiduPanService).to(BaiduPanService).inSingletonScope();
container.bind<JellyfinService>(TYPES.JellyfinService).to(JellyfinService).inSingletonScope();
container.bind<NotifyService>(TYPES.NotifyService).to(NotifyService).inSingletonScope();
container.bind<WatchlistService>(TYPES.WatchlistService).to(WatchlistService).inSingletonScope();
container.bind<LocalLibraryService>(TYPES.LocalLibraryService).to(LocalLibraryService).inSingletonScope();
// Controllers
container.bind<Cloud115Controller>(TYPES.Cloud115Controller).to(Cloud115Controller);
container.bind<QuarkController>(TYPES.QuarkController).to(QuarkController);
container.bind<ResourceController>(TYPES.ResourceController).to(ResourceController);
container.bind<DoubanController>(TYPES.DoubanController).to(DoubanController);
container.bind<ImageController>(TYPES.ImageController).to(ImageController);
container.bind<SettingController>(TYPES.SettingController).to(SettingController);
container.bind<UserController>(TYPES.UserController).to(UserController);
container.bind<SponsorsController>(TYPES.SponsorsController).to(SponsorsController);
container.bind<BaiduPanController>(TYPES.BaiduPanController).to(BaiduPanController);
container.bind<JellyfinController>(TYPES.JellyfinController).to(JellyfinController);
container.bind<WatchlistController>(TYPES.WatchlistController).to(WatchlistController);
container.bind<LibraryController>(TYPES.LibraryController).to(LibraryController);

export { container };
