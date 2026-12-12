import axios, { AxiosHeaders, AxiosInstance } from "axios";

export interface DoubanSubject {
  id: string;
  title: string;
  rate: string;
  cover: string;
  url: string;
  is_new?: boolean;
  directors?: string[];
  casts?: string[];
}

interface CacheEntry {
  data: DoubanSubject[];
  expiresAt: number;
}

const CACHE_TTL_MS = 15 * 60 * 1000;

export class DoubanService {
  private baseUrl: string;
  private api: AxiosInstance;
  private cache = new Map<string, CacheEntry>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.baseUrl = "https://movie.douban.com/j";
    this.api = axios.create({
      baseURL: this.baseUrl,
      proxy: false,
      timeout: 15000,
      headers: AxiosHeaders.from({
        accept: "application/json, text/plain, */*",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
        "x-requested-with": "XMLHttpRequest",
        Referer: "https://movie.douban.com/",
      }),
    });
  }

  // 串行化发往豆瓣的请求并做轻微节流，防止并发突发触发豆瓣风控
  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(async () => {
      const result = await fn();
      await new Promise((r) => setTimeout(r, 220));
      return result;
    });
    this.queue = run.catch(() => {});
    return run;
  }

  private getCached(key: string): DoubanSubject[] | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }
    return entry.data;
  }

  private setCached(key: string, data: DoubanSubject[]): void {
    if (data.length > 0) {
      this.cache.set(key, { data, expiresAt: Date.now() + CACHE_TTL_MS });
    }
  }

  async getHotList(params: {
    type: string;
    tag: string;
    page_limit: string;
    page_start: string;
  }): Promise<{ data: DoubanSubject[] }> {
    const cacheKey = `hot:${params.type}:${params.tag}:${params.page_limit}:${params.page_start}`;
    const cached = this.getCached(cacheKey);
    if (cached) return { data: cached };

    const list = await this.enqueue(async () => {
      const response = await this.api.get("/search_subjects", { params });
      const subjects = Array.isArray(response.data?.subjects) ? response.data.subjects : [];
      return subjects.map((it: any) => ({
        id: String(it.id || ""),
        title: String(it.title || ""),
        rate: String(it.rate || ""),
        cover: String(it.cover || ""),
        url: String(it.url || ""),
        is_new: Boolean(it.is_new),
      }));
    });

    this.setCached(cacheKey, list);
    return { data: list };
  }

  async discover(params: {
    sort?: string;
    range?: string;
    tags?: string;
    genres?: string;
    countries?: string;
    year_range?: string;
    start?: string;
    limit?: string;
  }): Promise<{ data: DoubanSubject[] }> {
    const query: Record<string, string> = {
      sort: params.sort || "U",
      range: params.range || "0,10",
      start: params.start || "0",
      limit: params.limit || "30",
    };
    if (params.tags) query.tags = params.tags;
    if (params.genres) query.genres = params.genres;
    if (params.countries) query.countries = params.countries;
    if (params.year_range) query.year_range = params.year_range;

    const cacheKey = `discover:${JSON.stringify(query)}`;
    const cached = this.getCached(cacheKey);
    if (cached) return { data: cached };

    try {
      const list = await this.enqueue(async () => {
        const response = await this.api.get("/new_search_subjects", {
          params: query,
          headers: { Referer: "https://movie.douban.com/tag/" },
        });
        const raw = Array.isArray(response.data?.data) ? response.data.data : [];
        return raw.map((it: any) => ({
          id: String(it.id || ""),
          title: String(it.title || ""),
          rate: String(it.rate || ""),
          cover: String(it.cover || ""),
          url: String(it.url || ""),
          directors: Array.isArray(it.directors) ? it.directors : [],
          casts: Array.isArray(it.casts) ? it.casts : [],
        }));
      });

      if (list.length > 0) {
        this.setCached(cacheKey, list);
        return { data: list };
      }
    } catch (error) {
      console.error("Error discovering douban subjects, attempting fallback:", error);
    }

    // 兜底：无复杂筛选时回退到 search_subjects
    if (!params.genres && !params.year_range) {
      const type = params.tags === "电视剧" || params.tags === "动漫" ? "tv" : "movie";
      const tag =
        params.tags === "动漫"
          ? "日本动画"
          : params.countries === "中国大陆" && type === "tv"
            ? "国产剧"
            : params.sort === "S"
              ? "豆瓣高分"
              : "热门";
      try {
        return await this.getHotList({
          type,
          tag,
          page_limit: query.limit,
          page_start: query.start,
        });
      } catch {
        return { data: [] };
      }
    }

    return { data: [] };
  }

  async fetchPosterImage(url: string): Promise<{ data: Buffer; contentType: string }> {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !/(?:^|\.)doubanio\.com$/i.test(parsed.hostname)) {
      throw new Error("仅支持代理豆瓣海报图片");
    }
    const res = await axios.get<ArrayBuffer>(url, {
      proxy: false,
      responseType: "arraybuffer",
      timeout: 12000,
      headers: {
        Referer: "https://movie.douban.com/",
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
      },
    });
    return {
      data: Buffer.from(res.data),
      contentType: String(res.headers["content-type"] || "image/jpeg"),
    };
  }
}
