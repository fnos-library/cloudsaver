import axios, { AxiosHeaders, AxiosInstance } from "axios";

interface DoubanSubject {
  id: string;
  title: string;
  rate: string;
  cover: string;
  url: string;
  is_new: boolean;
}

export class DoubanService {
  private baseUrl: string;
  private api: AxiosInstance;

  constructor() {
    this.baseUrl = "https://movie.douban.com/j";
    this.api = axios.create({
      baseURL: this.baseUrl,
      proxy: false,
      timeout: 15000,
      headers: AxiosHeaders.from({
        accept: "*/*",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        "user-agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Safari/537.36",
        "x-requested-with": "XMLHttpRequest",
        Referer: "https://movie.douban.com/",
      }),
    });
  }

  async getHotList(params: {
    type: string;
    tag: string;
    page_limit: string;
    page_start: string;
  }): Promise<{ data: DoubanSubject[] }> {
    try {
      const response = await this.api.get("/search_subjects", {
        params,
      });
      if (response.data && response.data.subjects) {
        return {
          data: response.data.subjects,
        };
      }
      return { data: [] };
    } catch (error) {
      console.error("Error fetching hot list:", error);
      throw error;
    }
  }

  async fetchPosterImage(url: string): Promise<{ data: Buffer; contentType: string }> {
    const parsed = new URL(url);
    if (!/doubanio\.com$/i.test(parsed.hostname)) {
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
