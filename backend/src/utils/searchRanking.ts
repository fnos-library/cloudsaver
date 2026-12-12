export interface PanSouSourceItem {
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

export function isBaiduLink(url: string): boolean {
  return /^https?:\/\/(?:pan|yun)\.baidu\.com\//i.test((url || "").trim());
}

export function extractPwdFromUrlOrText(url: string, pwd?: string): string {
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

export function extractBaiduSurl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    const qSurl = (u.searchParams.get("surl") || "").trim();
    if (qSurl) {
      return qSurl.startsWith("1") && qSurl.length > 1 ? qSurl.slice(1) : qSurl;
    }
    const parts = u.pathname.replace(/\/+$/, "").split("/").filter(Boolean);
    const sIdx = parts.indexOf("s");
    if (sIdx >= 0 && parts[sIdx + 1]) {
      const id = parts[sIdx + 1];
      return id.startsWith("1") && id.length > 1 ? id.slice(1) : id;
    }
    const last = parts[parts.length - 1] || "";
    if (last && /^[A-Za-z0-9_-]{6,}$/.test(last)) {
      return last.startsWith("1") && last.length > 1 ? last.slice(1) : last;
    }
  } catch {
    // ignore
  }
  return null;
}

export function normalizeBaiduUrl(rawUrl: string, pwd: string): string {
  const cleanUrl = rawUrl.trim();
  if (!pwd) return cleanUrl;
  try {
    const u = new URL(cleanUrl);
    if (!u.searchParams.get("pwd")) {
      u.searchParams.set("pwd", pwd);
    }
    return u.toString();
  } catch {
    if (cleanUrl.includes("pwd=")) return cleanUrl;
    return `${cleanUrl}${cleanUrl.includes("?") ? "&" : "?"}pwd=${encodeURIComponent(pwd)}`;
  }
}

export function parseTimestamp(pubDate?: string): number {
  if (!pubDate) return 0;
  const ts = Date.parse(pubDate);
  return Number.isFinite(ts) ? ts : 0;
}

export function scorePanSouItem(
  item: PanSouSourceItem,
  keyword: string,
  nowMs = Date.now()
): number {
  const text = `${item.title || ""} ${item.content || ""}`.trim();
  let score = 0;

  if (/4K|2160p|UHD/i.test(text)) {
    score += 40;
  } else if (/1080p|蓝光|BD|WEB-?DL/i.test(text)) {
    score += 20;
  }
  if (/Remux|原盘/i.test(text)) {
    score += 12;
  }
  if (/(?:^|[\s._\-\[\(【（])(TS|TC|CAM)(?:$|[\s._\-\]\)】）])|枪版|抢先版/i.test(text)) {
    score -= 30;
  }

  if (/杜比|Dolby|HDR10|HDR|DV|Atmos|全景声/i.test(text)) {
    score += 20;
  }

  if (/中字|中英|双语|国粤|国语|简繁|特效字幕|内封|内嵌/i.test(text)) {
    score += 15;
  }

  if (/全集|完整版|未删减|导演剪辑|合集/i.test(text)) {
    score += 8;
  }

  const kw = keyword.trim().toLowerCase();
  if (kw && text.toLowerCase().includes(kw)) {
    score += 10;
  }

  const ts = parseTimestamp(item.pubDate);
  if (ts > 0) {
    const ageDays = Math.max(0, (nowMs - ts) / 86_400_000);
    if (ageDays <= 30) {
      score += 15;
    } else if (ageDays <= 180) {
      score += 10;
    } else if (ageDays <= 365) {
      score += 5;
    }
  }

  return score;
}

export function processRawPanSouBaiduItems(
  rawBaiduItems: Array<Record<string, unknown>>,
  keyword: string,
  nowMs = Date.now()
): PanSouSourceItem[] {
  const dedupByKey = new Map<string, PanSouSourceItem>();
  const list: PanSouSourceItem[] = [];

  for (let i = 0; i < rawBaiduItems.length; i++) {
    const it = rawBaiduItems[i] || {};
    const rawUrl = String(it.url || "").trim();
    if (!isBaiduLink(rawUrl)) continue;

    const surl = extractBaiduSurl(rawUrl);
    const dedupKey = surl ? `surl:${surl}` : `url:${rawUrl}`;
    const pwd = extractPwdFromUrlOrText(rawUrl, typeof it.password === "string" ? it.password : undefined);
    const fullUrl = normalizeBaiduUrl(rawUrl, pwd);

    const note = String(it.note || "")
      .replace(/\s+/g, " ")
      .trim();
    const title = note || keyword.trim();
    const src = String(it.source || "PanSou");
    const tags: string[] = ["百度网盘"];
    if (/4K|2160p/i.test(note)) tags.push("4K");
    else if (/1080p|蓝光|BD/i.test(note)) tags.push("1080P");
    if (/杜比|HDR|DV/i.test(note)) tags.push("HDR/杜比");
    if (/国粤|双语|国语|中字|简繁/i.test(note)) tags.push("中字/双语");

    const existing = dedupByKey.get(dedupKey);
    if (existing) {
      if (!existing.pwd && pwd) {
        existing.pwd = pwd;
        if (existing.cloudLinks && existing.cloudLinks.length > 0) {
          existing.cloudLinks[0] = normalizeBaiduUrl(existing.cloudLinks[0], pwd);
        }
      }
      if (existing.tags) {
        for (const t of tags) {
          if (!existing.tags.includes(t)) existing.tags.push(t);
        }
      }
      if (note.length > (existing.content || "").length) {
        existing.content = note;
        if (!existing.title || existing.title === keyword.trim()) {
          existing.title = title;
        }
      }
      if (!existing.pubDate && typeof it.datetime === "string" && it.datetime) {
        existing.pubDate = it.datetime;
      }
      continue;
    }

    const item: PanSouSourceItem = {
      messageId: `pansou-${i}`,
      title,
      content: note,
      pubDate: typeof it.datetime === "string" ? it.datetime : "",
      image: "",
      cloudLinks: [fullUrl],
      cloudType: "baiduPan",
      pwd,
      source: src,
      tags,
    };
    dedupByKey.set(dedupKey, item);
    list.push(item);
  }

  return list
    .map((item, idx) => ({
      item,
      score: scorePanSouItem(item, keyword, nowMs),
      ts: parseTimestamp(item.pubDate),
      idx,
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.ts !== a.ts) return b.ts - a.ts;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}
