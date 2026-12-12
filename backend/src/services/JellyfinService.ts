import axios from "axios";
import { injectable } from "inversify";
import { logger } from "../utils/logger";

export interface JellyfinLibraryItem {
  id: string;
  name: string;
  originalTitle?: string;
  year?: number;
  type: "Movie" | "Series";
  playUrl: string;
  played?: boolean;
  resolution?: string;
  sizeBytes?: number;
  streamUrl?: string;
}

export interface JellyfinHomeItem {
  id: string;
  name: string;
  seriesName?: string;
  episodeTitle?: string;
  year?: number;
  type: string;
  progressPercent?: number;
  imageUrl: string;
  playUrl: string;
}

export interface JellyfinHomeData {
  resume: JellyfinHomeItem[];
  latest: JellyfinHomeItem[];
}

interface JellyfinAuthSession {
  accessToken: string;
  userId: string;
  serverId: string;
  fetchedAt: number;
}

const MEDIA_BROWSER_HEADER =
  'MediaBrowser Client="CloudSaver", Device="CloudSaver-Backend", DeviceId="cloudsaver-backend-1", Version="1.0.0"';

const ALLOWED_IMAGE_TYPES = new Set(["Primary", "Backdrop", "Thumb", "Banner", "Logo"]);

@injectable()
export class JellyfinService {
  private authCache: JellyfinAuthSession | null = null;
  private libraryCache: { items: JellyfinLibraryItem[]; fetchedAt: number } | null = null;

  private static readonly AUTH_CACHE_TTL_MS = 30 * 60 * 1000;
  private static readonly LIBRARY_CACHE_TTL_MS = 60 * 1000;

  private getInternalUrl(): string {
    return (process.env.JELLYFIN_INTERNAL_URL || "http://jellyfin:8096/jellyfin").replace(/\/+$/, "");
  }

  private getPublicUrlBase(): string {
    const raw = process.env.JELLYFIN_PUBLIC_URL || "/jellyfin";
    return raw.replace(/\/+$/, "");
  }

  private getApiKey(): string {
    return (process.env.JELLYFIN_API_KEY || "").trim();
  }

  private getUsername(): string {
    return process.env.JELLYFIN_USER || "admin";
  }

  private getPassword(): string {
    return process.env.JELLYFIN_PASS !== undefined && process.env.JELLYFIN_PASS !== ""
      ? process.env.JELLYFIN_PASS
      : "123";
  }

  private buildAuthHeader(token: string): string {
    return `${MEDIA_BROWSER_HEADER}, Token="${token}"`;
  }

  private async authenticateWithApiKey(apiKey: string): Promise<JellyfinAuthSession> {
    const baseUrl = this.getInternalUrl();
    const headers = { Authorization: this.buildAuthHeader(apiKey) };
    const [usersRes, infoRes] = await Promise.all([
      axios.get(`${baseUrl}/Users`, { proxy: false, timeout: 8000, headers }),
      axios
        .get(`${baseUrl}/System/Info/Public`, { proxy: false, timeout: 5000 })
        .catch(() => ({ data: {} })),
    ]);

    const users: Array<Record<string, unknown>> = Array.isArray(usersRes.data) ? usersRes.data : [];
    const targetName = this.getUsername().toLowerCase();
    const matched =
      users.find((u) => String(u?.Name || "").toLowerCase() === targetName) || users[0];
    const userId = String(matched?.Id || "");
    if (!userId) {
      throw new Error("Jellyfin API Key 无法解析用户 ID");
    }
    const serverId = String((infoRes.data as Record<string, unknown>)?.Id || "");
    return {
      accessToken: apiKey,
      userId,
      serverId,
      fetchedAt: Date.now(),
    };
  }

  private async authenticate(forceRefresh = false): Promise<JellyfinAuthSession> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.authCache &&
      now - this.authCache.fetchedAt < JellyfinService.AUTH_CACHE_TTL_MS
    ) {
      return this.authCache;
    }

    const apiKey = this.getApiKey();
    if (apiKey) {
      this.authCache = await this.authenticateWithApiKey(apiKey);
      return this.authCache;
    }

    const baseUrl = this.getInternalUrl();
    const res = await axios.post(
      `${baseUrl}/Users/AuthenticateByName`,
      {
        Username: this.getUsername(),
        Pw: this.getPassword(),
      },
      {
        proxy: false,
        timeout: 8000,
        headers: {
          "Content-Type": "application/json",
          Authorization: MEDIA_BROWSER_HEADER,
        },
      }
    );

    const accessToken = String(res.data?.AccessToken || "");
    const userId = String(res.data?.User?.Id || "");
    const serverId = String(res.data?.ServerId || "");

    if (!accessToken || !userId) {
      throw new Error("Jellyfin 认证响应缺少 AccessToken 或 User.Id");
    }

    this.authCache = {
      accessToken,
      userId,
      serverId,
      fetchedAt: now,
    };
    return this.authCache;
  }

  private async withSessionRetry<T>(fn: (session: JellyfinAuthSession) => Promise<T>): Promise<T> {
    let session = await this.authenticate();
    try {
      return await fn(session);
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.status === 401) {
        this.authCache = null;
        session = await this.authenticate(true);
        return await fn(session);
      }
      throw err;
    }
  }

  private buildPlayUrl(itemId: string, serverId: string): string {
    const publicBase = this.getPublicUrlBase();
    const serverSuffix = serverId ? `&serverId=${encodeURIComponent(serverId)}` : "";
    return `${publicBase}/web/index.html#!/details?id=${encodeURIComponent(itemId)}${serverSuffix}`;
  }

  private mapHomeItem(raw: unknown, serverId: string): JellyfinHomeItem | null {
    if (!raw || typeof raw !== "object") return null;
    const entry = raw as Record<string, unknown>;
    const id = String(entry.Id || "").trim();
    const rawName = String(entry.Name || "").trim();
    const type = String(entry.Type || "").trim() || "Movie";
    if (!id || !rawName) return null;

    const seriesName =
      typeof entry.SeriesName === "string" && entry.SeriesName.trim()
        ? entry.SeriesName.trim()
        : undefined;
    const isEpisode = type === "Episode";
    const name = isEpisode && seriesName ? seriesName : rawName;
    const episodeTitle = isEpisode ? rawName : undefined;

    let progressPercent: number | undefined;
    const userData =
      entry.UserData && typeof entry.UserData === "object"
        ? (entry.UserData as Record<string, unknown>)
        : undefined;
    if (userData && typeof userData.PlayedPercentage === "number" && Number.isFinite(userData.PlayedPercentage)) {
      progressPercent = Math.min(100, Math.max(0, Math.round(userData.PlayedPercentage)));
    } else if (
      userData &&
      typeof userData.PlaybackPositionTicks === "number" &&
      typeof entry.RunTimeTicks === "number" &&
      entry.RunTimeTicks > 0
    ) {
      progressPercent = Math.min(
        100,
        Math.max(0, Math.round((userData.PlaybackPositionTicks / entry.RunTimeTicks) * 100))
      );
    }

    const item: JellyfinHomeItem = {
      id,
      name,
      type,
      imageUrl: `/api/jellyfin/image?itemId=${encodeURIComponent(id)}&type=Primary`,
      playUrl: this.buildPlayUrl(id, serverId),
    };

    if (seriesName) item.seriesName = seriesName;
    if (episodeTitle) item.episodeTitle = episodeTitle;
    if (typeof entry.ProductionYear === "number" && Number.isFinite(entry.ProductionYear)) {
      item.year = entry.ProductionYear;
    }
    if (progressPercent !== undefined) {
      item.progressPercent = progressPercent;
    }

    return item;
  }

  private buildStreamUrl(itemId: string): string {
    const publicBase = this.getPublicUrlBase();
    return `${publicBase}/Videos/${encodeURIComponent(itemId)}/stream?static=true`;
  }

  private extractMediaInfo(entry: Record<string, unknown>): {
    resolution?: string;
    sizeBytes?: number;
  } {
    const sources = Array.isArray(entry.MediaSources)
      ? (entry.MediaSources as Array<Record<string, unknown>>)
      : [];
    const primary = sources[0];
    if (!primary || typeof primary !== "object") return {};

    const sizeBytes =
      typeof primary.Size === "number" && Number.isFinite(primary.Size) && primary.Size > 0
        ? primary.Size
        : undefined;

    let resolution: string | undefined;
    const streams = Array.isArray(primary.MediaStreams)
      ? (primary.MediaStreams as Array<Record<string, unknown>>)
      : [];
    const videoStream = streams.find((s) => String(s?.Type || "") === "Video");
    if (videoStream) {
      const width = typeof videoStream.Width === "number" ? videoStream.Width : 0;
      const height = typeof videoStream.Height === "number" ? videoStream.Height : 0;
      if (width >= 3800 || height >= 2000) {
        resolution = "4K";
      } else if (width >= 1900 || height >= 1000) {
        resolution = "1080p";
      } else if (width >= 1200 || height >= 700) {
        resolution = "720p";
      } else if (height > 0) {
        resolution = `${height}p`;
      }
    }

    return { resolution, sizeBytes };
  }

  private async fetchLibraryItems(session: JellyfinAuthSession): Promise<JellyfinLibraryItem[]> {
    const baseUrl = this.getInternalUrl();
    const res = await axios.get(`${baseUrl}/Users/${encodeURIComponent(session.userId)}/Items`, {
      proxy: false,
      timeout: 8000,
      params: {
        IncludeItemTypes: "Movie,Series",
        Recursive: "true",
        Fields: "OriginalTitle,ProductionYear,MediaSources,UserData",
      },
      headers: {
        Authorization: this.buildAuthHeader(session.accessToken),
      },
    });

    const rawItems: unknown[] = Array.isArray(res.data?.Items) ? res.data.Items : [];
    const items: JellyfinLibraryItem[] = [];

    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const entry = raw as Record<string, unknown>;
      const typeRaw = String(entry.Type || "");
      if (typeRaw !== "Movie" && typeRaw !== "Series") continue;
      const id = String(entry.Id || "").trim();
      const name = String(entry.Name || "").trim();
      if (!id || !name) continue;

      const userData =
        entry.UserData && typeof entry.UserData === "object"
          ? (entry.UserData as Record<string, unknown>)
          : undefined;
      const played = Boolean(
        userData?.Played === true ||
          (typeRaw === "Series" && userData?.UnplayedItemCount === 0 && userData?.Played !== false)
      );
      const { resolution, sizeBytes } = this.extractMediaInfo(entry);

      const item: JellyfinLibraryItem = {
        id,
        name,
        type: typeRaw,
        playUrl: this.buildPlayUrl(id, session.serverId),
        played,
      };

      if (typeof entry.OriginalTitle === "string" && entry.OriginalTitle.trim()) {
        item.originalTitle = entry.OriginalTitle.trim();
      }
      if (typeof entry.ProductionYear === "number" && Number.isFinite(entry.ProductionYear)) {
        item.year = entry.ProductionYear;
      }
      if (resolution) {
        item.resolution = resolution;
      }
      if (sizeBytes !== undefined) {
        item.sizeBytes = sizeBytes;
      }
      if (typeRaw === "Movie") {
        item.streamUrl = this.buildStreamUrl(id);
      }

      items.push(item);
    }

    return items;
  }

  public async getSeriesEpisodeKeys(title: string): Promise<Set<string>> {
    const result = new Set<string>();
    const normTarget = title.trim().toLowerCase().replace(/[\s·\-_:：!！?？,.，。()（）【】[\]]+/g, "");
    if (!normTarget) return result;

    try {
      const library = await this.getLibrary();
      const matchedSeries = library.find((it) => {
        if (it.type !== "Series") return false;
        const normName = it.name.toLowerCase().replace(/[\s·\-_:：!！?？,.，。()（）【】[\]]+/g, "");
        const normOrig = (it.originalTitle || "")
          .toLowerCase()
          .replace(/[\s·\-_:：!！?？,.，。()（）【】[\]]+/g, "");
        return normName === normTarget || (normOrig && normOrig === normTarget);
      });
      if (!matchedSeries) return result;

      const baseUrl = this.getInternalUrl();
      await this.withSessionRetry(async (session) => {
        const res = await axios.get(`${baseUrl}/Shows/${encodeURIComponent(matchedSeries.id)}/Episodes`, {
          proxy: false,
          timeout: 8000,
          params: { UserId: session.userId },
          headers: { Authorization: this.buildAuthHeader(session.accessToken) },
        });
        const eps: unknown[] = Array.isArray(res.data?.Items) ? res.data.Items : [];
        for (const raw of eps) {
          if (!raw || typeof raw !== "object") continue;
          const e = raw as Record<string, unknown>;
          const s = typeof e.ParentIndexNumber === "number" ? e.ParentIndexNumber : 1;
          const ep = typeof e.IndexNumber === "number" ? e.IndexNumber : -1;
          if (ep >= 0) {
            result.add(`S${String(s).padStart(2, "0")}E${String(ep).padStart(2, "0")}`);
          }
        }
      });
    } catch (err) {
      logger.warn(`查询 Jellyfin 剧集列表失败 (${title}): ${(err as Error).message}`);
    }
    return result;
  }

  public invalidateCache(): void {
    this.libraryCache = null;
  }

  public async getLibrary(forceRefresh = false): Promise<JellyfinLibraryItem[]> {
    const now = Date.now();
    if (
      !forceRefresh &&
      this.libraryCache &&
      now - this.libraryCache.fetchedAt < JellyfinService.LIBRARY_CACHE_TTL_MS
    ) {
      return this.libraryCache.items;
    }

    try {
      const items = await this.withSessionRetry((session) => this.fetchLibraryItems(session));
      this.libraryCache = { items, fetchedAt: Date.now() };
      return items;
    } catch (err) {
      logger.warn(`获取 Jellyfin 媒体库失败 (${this.getInternalUrl()}): ${(err as Error).message}`);
      return [];
    }
  }

  public async getHome(): Promise<JellyfinHomeData> {
    const baseUrl = this.getInternalUrl();
    try {
      return await this.withSessionRetry(async (session) => {
        const headers = { Authorization: this.buildAuthHeader(session.accessToken) };
        const userId = encodeURIComponent(session.userId);
        const [resumeRes, latestRes] = await Promise.all([
          axios.get(`${baseUrl}/Users/${userId}/Items/Resume`, {
            proxy: false,
            timeout: 8000,
            params: { Limit: "12", MediaTypes: "Video" },
            headers,
          }),
          axios.get(`${baseUrl}/Users/${userId}/Items/Latest`, {
            proxy: false,
            timeout: 8000,
            params: { Limit: "16", IncludeItemTypes: "Movie,Series" },
            headers,
          }),
        ]);

        const resumeRaw: unknown[] = Array.isArray(resumeRes.data?.Items) ? resumeRes.data.Items : [];
        const latestRaw: unknown[] = Array.isArray(latestRes.data)
          ? latestRes.data
          : Array.isArray(latestRes.data?.Items)
            ? latestRes.data.Items
            : [];

        const resume = resumeRaw
          .map((it) => this.mapHomeItem(it, session.serverId))
          .filter((it): it is JellyfinHomeItem => it !== null);
        const latest = latestRaw
          .map((it) => this.mapHomeItem(it, session.serverId))
          .filter((it): it is JellyfinHomeItem => it !== null);

        return { resume, latest };
      });
    } catch (err) {
      logger.warn(`获取 Jellyfin 首页数据失败 (${baseUrl}): ${(err as Error).message}`);
      return { resume: [], latest: [] };
    }
  }

  public async fetchItemImage(
    itemId: string,
    imageType = "Primary"
  ): Promise<{ data: Buffer; contentType: string }> {
    const cleanId = itemId.trim();
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(cleanId)) {
      throw new Error("无效的 Jellyfin itemId");
    }
    const safeType = ALLOWED_IMAGE_TYPES.has(imageType) ? imageType : "Primary";
    const baseUrl = this.getInternalUrl();

    return await this.withSessionRetry(async (session) => {
      const res = await axios.get<ArrayBuffer>(
        `${baseUrl}/Items/${encodeURIComponent(cleanId)}/Images/${safeType}`,
        {
          proxy: false,
          responseType: "arraybuffer",
          timeout: 10000,
          params: { maxWidth: "480", quality: "85" },
          headers: {
            Authorization: this.buildAuthHeader(session.accessToken),
          },
        }
      );
      return {
        data: Buffer.from(res.data),
        contentType: String(res.headers["content-type"] || "image/jpeg"),
      };
    });
  }

  public async triggerLibraryRefresh(): Promise<boolean> {
    const baseUrl = this.getInternalUrl();
    try {
      await this.withSessionRetry(async (session) => {
        await axios.post(`${baseUrl}/Library/Refresh`, null, {
          proxy: false,
          timeout: 10000,
          headers: {
            Authorization: this.buildAuthHeader(session.accessToken),
          },
        });
      });
      this.invalidateCache();
      logger.info("已触发 Jellyfin 媒体库扫描刷新");
      return true;
    } catch (err) {
      logger.warn(`触发 Jellyfin 媒体库刷新失败 (${baseUrl}): ${(err as Error).message}`);
      return false;
    }
  }
}
