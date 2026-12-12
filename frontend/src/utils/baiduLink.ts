export interface ParsedBaiduShare {
  url: string;
  pwd: string;
}

export function parseBaiduShareInput(raw: string): ParsedBaiduShare | null {
  const text = (raw || "").trim();
  const urlMatch = text.match(/https?:\/\/(?:pan|yun)\.baidu\.com\/s\/[A-Za-z0-9_-]+(?:\?[^\s#]*)?/i);
  if (!urlMatch) return null;

  const fullUrl = urlMatch[0];
  let pwd = "";

  const queryPwdMatch = fullUrl.match(/[?&]pwd=([A-Za-z0-9]{4})/i);
  if (queryPwdMatch) {
    pwd = queryPwdMatch[1];
  } else {
    const textPwdMatch = text.match(/(?:提取码|密码|码|pwd)\s*[:：=]?\s*([A-Za-z0-9]{4})/i);
    if (textPwdMatch) {
      pwd = textPwdMatch[1];
    }
  }

  return {
    url: fullUrl,
    pwd,
  };
}
