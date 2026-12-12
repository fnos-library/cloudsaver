import axios, { AxiosInstance, AxiosHeaders } from "axios";
import { createAxiosInstance } from "../utils/axiosInstance";
import GlobalSetting from "../models/GlobalSetting";
import { GlobalSettingAttributes } from "../models/GlobalSetting";
import * as cheerio from "cheerio";
import { config } from "../config";
import { logger } from "../utils/logger";
import { injectable } from "inversify";

export interface sourceItem {
  messageId?: string;
  title?: string;
  completeTitle?: string;
  link?: string;
  pubDate?: string;
  content?: string;
  description?: string;
  image?: string;
  cloudLinks?: string[];
  tags?: string[];
  cloudType?: string;
  pwd?: string;
  source?: string;
}

function isBaiduLink(url: string): boolean {
  return /^https?:\/\/(?:pan|yun)\.baidu\.com\//i.test((url || "").trim());
}

function extractPwdFromUrlOrText(url: string, pwd?: string): string {
  if (pwd && pwd.trim()) return pwd.trim();
  try {
    const u = new URL(url);
    const p = u.searchParams.get("pwd");
    if (p) return p.trim();
  } catch {
    // ignore
  }
  return "";
}

@injectable()
export class Searcher {
  private static instance: Searcher;
  private api: AxiosInstance | null = null;

  constructor() {
    this.initAxiosInstance();
    Searcher.instance = this;
  }

  private async initAxiosInstance(isUpdate: boolean = false) {
    let globalSetting = {} as GlobalSettingAttributes;
    if (isUpdate) {
      const settings = await GlobalSetting.findOne();
      globalSetting = settings?.dataValues || ({} as GlobalSettingAttributes);
    }
    this.api = createAxiosInstance(
      config.telegram.baseUrl,
      AxiosHeaders.from({
        accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
        "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
        "cache-control": "max-age=0",
        "sec-ch-ua": '"Microsoft Edge";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"macOS"',
      }),
      globalSetting?.isProxyEnabled,
      globalSetting?.isProxyEnabled
        ? { host: globalSetting?.httpProxyHost, port: globalSetting?.httpProxyPort }
        : undefined
    );
  }

  public static async updateAxiosInstance(): Promise<void> {
    if (Searcher.instance) {
      await Searcher.instance.initAxiosInstance(true);
    }
  }

  // 仅提取百度网盘链接
  private extractBaiduLinks(text: string): { links: string[]; cloudType: string } {
    const pattern = config.cloudPatterns.baiduPan;
    const matches = text.match(pattern) || [];
    const unique = [...new Set(matches.map((m) => m.trim()).filter(isBaiduLink))];
    return {
      links: unique,
      cloudType: unique.length > 0 ? "baiduPan" : "",
    };
  }

  private async searchPanSou(keyword: string): Promise<any | null> {
    const pansouBase = (process.env.PANSOU_API_URL || "http://pansou:8888").replace(/\/+$/, "");
    if (!keyword || !keyword.trim()) {
      return null;
    }
    try {
      const res = await axios.get(`${pansouBase}/api/search`, {
        params: {
          kw: keyword.trim(),
          cloud_types: "baidu",
        },
        proxy: false,
        timeout: 35000,
      });

      const payload = res.data;
      if (!payload || payload.code !== 0) {
        logger.warn(`PanSou 返回异常: ${payload?.message || "unknown"}`);
        return null;
      }

      const rawBaiduItems: any[] = payload.data?.merged_by_type?.baidu || [];
      const seenUrls = new Set<string>();
      const list: sourceItem[] = [];

      for (let i = 0; i < rawBaiduItems.length; i++) {
        const it = rawBaiduItems[i];
        const rawUrl = String(it?.url || "").trim();
        if (!isBaiduLink(rawUrl)) continue;
        if (seenUrls.has(rawUrl)) continue;
        seenUrls.add(rawUrl);

        const pwd = extractPwdFromUrlOrText(rawUrl, it?.password);
        let fullUrl = rawUrl;
        if (pwd && !rawUrl.includes("pwd=")) {
          fullUrl += (rawUrl.includes("?") ? "&" : "?") + `pwd=${encodeURIComponent(pwd)}`;
        }

        const note = String(it?.note || "")
          .replace(/\s+/g, " ")
          .trim();
        const title = note || keyword.trim();
        const src = String(it?.source || "PanSou");
        const tags: string[] = ["百度网盘"];
        if (/4K|2160p/i.test(note)) tags.push("4K");
        else if (/1080p|蓝光|BD/i.test(note)) tags.push("1080P");
        if (/杜比|HDR|DV/i.test(note)) tags.push("HDR/杜比");
        if (/国粤|双语|国语|中字|简繁/i.test(note)) tags.push("中字/双语");

        list.push({
          messageId: `pansou-${i}`,
          title,
          content: note,
          pubDate: it?.datetime || "",
          image: "",
          cloudLinks: [fullUrl],
          cloudType: "baiduPan",
          pwd,
          source: src,
          tags,
        });
      }

      return {
        list,
        channelInfo: {
          id: "pansou",
          name: "PanSou 百度网盘聚合",
          channelLogo: "",
        },
        id: "pansou",
      };
    } catch (error) {
      logger.error(`PanSou 搜索失败 (${pansouBase}):`, error);
      return null;
    }
  }

  async searchAll(keyword: string, channelId?: string, messageId?: string) {
    const allResults: any[] = [];

    // 1. 优先查本地 PanSou（仅百度网盘）
    if (!channelId || channelId === "pansou") {
      const pansouGroup = await this.searchPanSou(keyword);
      if (pansouGroup && pansouGroup.list.length > 0) {
        allResults.push(pansouGroup);
      }
    }

    // 2. 可选 TG 频道（同样严格仅保留百度网盘）
    const channelList: any[] = channelId
      ? config.telegram.channels.filter((channel: any) => channel.id === channelId)
      : config.telegram.channels;

    if (channelList.length > 0) {
      const searchPromises = channelList.map(async (channel) => {
        try {
          const messageIdparams = messageId ? `before=${messageId}` : "";
          const url = `/${channel.id}${keyword ? `?q=${encodeURIComponent(keyword)}&${messageIdparams}` : `?${messageIdparams}`}`;
          const results = await this.searchInWeb(url);
          if (results.items.length > 0) {
            const channelResults = results.items
              .filter(
                (item: sourceItem) =>
                  item.cloudType === "baiduPan" && item.cloudLinks && item.cloudLinks.length > 0
              )
              .map((item: sourceItem) => ({
                ...item,
                channel: channel.name,
                channelId: channel.id,
              }));

            if (channelResults.length > 0) {
              allResults.push({
                list: channelResults,
                channelInfo: {
                  ...channel,
                  channelLogo: results.channelLogo,
                },
                id: channel.id,
              });
            }
          }
        } catch (error) {
          logger.error(`搜索频道 ${channel.name} 失败:`, error);
        }
      });

      await Promise.all(searchPromises);
    }

    return {
      data: allResults,
    };
  }

  async searchInWeb(url: string) {
    try {
      if (!this.api) {
        throw new Error("Axios instance is not initialized");
      }
      const response = await this.api.get(url);
      const html = response.data;
      const $ = cheerio.load(html);
      const items: sourceItem[] = [];
      let channelLogo = "";
      $(".tgme_header_link").each((_, element) => {
        channelLogo = $(element).find("img").attr("src") || "";
      });
      $(".tgme_widget_message_wrap").each((_, element) => {
        const messageEl = $(element);
        const messageId = messageEl
          .find(".tgme_widget_message")
          .data("post")
          ?.toString()
          .split("/")[1];
        const title =
          messageEl
            .find(".js-message_text")
            .html()
            ?.split("<br>")[0]
            .replace(/<[^>]+>/g, "")
            .replace(/\n/g, "") || "";
        const content =
          messageEl
            .find(".js-message_text")
            .html()
            ?.replace(title, "")
            .split("<a")[0]
            .replace(/<br>/g, "")
            .trim() || "";
        const pubDate = messageEl.find("time").attr("datetime");
        const image = messageEl
          .find(".tgme_widget_message_photo_wrap")
          .attr("style")
          ?.match(/url\('(.+?)'\)/)?.[1];
        const tags: string[] = ["百度网盘"];
        const links = messageEl
          .find(".tgme_widget_message_text a")
          .map((_, el) => $(el).attr("href"))
          .get();
        messageEl.find(".tgme_widget_message_text a").each((_, element) => {
          const tagText = $(element).text();
          if (tagText && tagText.startsWith("#")) {
            tags.push(tagText);
          }
        });
        const cloudInfo = this.extractBaiduLinks(links.join(" "));
        if (cloudInfo.links.length > 0) {
          items.unshift({
            messageId,
            title,
            pubDate,
            content,
            image,
            cloudLinks: cloudInfo.links,
            cloudType: "baiduPan",
            pwd: extractPwdFromUrlOrText(cloudInfo.links[0]),
            tags,
          });
        }
      });
      return { items, channelLogo };
    } catch (error) {
      logger.error(`搜索错误: ${url}`, error);
      return {
        items: [],
        channelLogo: "",
      };
    }
  }
}

export default new Searcher();
