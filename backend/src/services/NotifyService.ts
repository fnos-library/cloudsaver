import axios from "axios";
import { injectable } from "inversify";
import { logger } from "../utils/logger";

export interface NotifyConfig {
  notifyWebhookUrl?: string;
  notifyBarkUrl?: string;
  notifyLarkWebhookUrl?: string;
}

export interface NotifyPayload {
  event:
    | "download_completed"
    | "download_failed"
    | "disk_warning"
    | "cookie_expired"
    | "watchlist_found";
  title: string;
  body: string;
  url?: string;
}

function isHttpUrl(raw?: string): raw is string {
  if (!raw) return false;
  const trimmed = raw.trim();
  return /^https?:\/\/.+/i.test(trimmed);
}

function isLarkWebhook(url: string): boolean {
  return /open\.(feishu\.cn|larksuite\.com)\/open-apis\/bot\/v2\/hook\//i.test(url);
}

function buildLarkCard(payload: NotifyPayload) {
  const templateMap: Record<NotifyPayload["event"], string> = {
    download_completed: "green",
    download_failed: "red",
    disk_warning: "orange",
    cookie_expired: "red",
    watchlist_found: "blue",
  };
  const elements: any[] = [
    {
      tag: "markdown",
      content: payload.body,
    },
  ];
  if (payload.url) {
    elements.push({
      tag: "action",
      actions: [
        {
          tag: "button",
          text: {
            tag: "plain_text",
            content: payload.event === "download_completed" ? "前往观看 / 查看" : "打开 HomeFlix",
          },
          type: "primary",
          url: payload.url,
        },
      ],
    });
  }
  return {
    msg_type: "interactive",
    card: {
      config: { wide_screen_mode: true },
      header: {
        template: templateMap[payload.event] || "blue",
        title: {
          tag: "plain_text",
          content: `HomeFlix · ${payload.title}`,
        },
      },
      elements,
    },
  };
}

@injectable()
export class NotifyService {
  public notify(config: NotifyConfig, payload: NotifyPayload): void {
    const tasks: Promise<void>[] = [];

    if (isHttpUrl(config.notifyLarkWebhookUrl)) {
      const larkUrl = config.notifyLarkWebhookUrl.trim();
      tasks.push(
        axios
          .post(larkUrl, buildLarkCard(payload), {
            proxy: false,
            timeout: 8000,
            headers: { "Content-Type": "application/json" },
          })
          .then(() => undefined)
          .catch((err) => {
            logger.warn(`飞书卡片推送失败 (${larkUrl}): ${(err as Error).message}`);
          })
      );
    }

    if (isHttpUrl(config.notifyWebhookUrl)) {
      const webhookUrl = config.notifyWebhookUrl.trim();
      const body = isLarkWebhook(webhookUrl)
        ? buildLarkCard(payload)
        : {
            event: payload.event,
            title: payload.title,
            body: payload.body,
            url: payload.url || "",
            timestamp: new Date().toISOString(),
          };
      tasks.push(
        axios
          .post(webhookUrl, body, {
            proxy: false,
            timeout: 8000,
            headers: { "Content-Type": "application/json" },
          })
          .then(() => undefined)
          .catch((err) => {
            logger.warn(`Webhook 推送失败 (${webhookUrl}): ${(err as Error).message}`);
          })
      );
    }

    if (isHttpUrl(config.notifyBarkUrl)) {
      const barkUrl = config.notifyBarkUrl.trim().replace(/\/+$/, "");
      tasks.push(
        axios
          .post(
            barkUrl,
            {
              title: payload.title,
              body: payload.body,
              url: payload.url || undefined,
              group: "HomeFlix",
            },
            {
              proxy: false,
              timeout: 8000,
              headers: { "Content-Type": "application/json" },
            }
          )
          .then(() => undefined)
          .catch((err) => {
            logger.warn(`Bark 推送失败 (${barkUrl}): ${(err as Error).message}`);
          })
      );
    }

    if (tasks.length > 0) {
      Promise.allSettled(tasks).catch(() => {});
    }
  }
}
