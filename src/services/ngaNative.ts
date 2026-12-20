import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { parseNgaPayload } from "./ngaResponseParser";
import { getNgaRequestHeaders, isNgaForumUrl } from "./ngaRequestHeaders";
import { syncNgaBrowserCookies } from './ngaCredentials';

type NgaMethod = "GET" | "POST";

export function canUseNativeNgaTransport() {
  return Capacitor.isNativePlatform();
}

function getNgaError(data: any, fallback: string) {
  if (!data || !data.error) return fallback;
  if (typeof data.error === "string") return data.error;
  if (Array.isArray(data.error)) return data.error[0] || fallback;
  return String(Object.values(data.error)[0] || fallback);
}

export async function fetchNgaNative(
  url: string,
  method: NgaMethod,
  postData: unknown,
  uid: string | null,
  cid: string | null
) {
  const headers: Record<string, string> = {
    ...getNgaRequestHeaders(url),
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    "Connection": "keep-alive",
    "Upgrade-Insecure-Requests": "1",
    "Referer": "https://bbs.nga.cn/",
  };

  if (uid && cid && isNgaForumUrl(new URL(url))) {
    headers["Cookie"] = `ngaPassportUid=${uid}; ngaPassportCid=${cid}`;
    await syncNgaBrowserCookies({ uid, cid }).catch(() => { /* Explicit request cookies remain available if browser synchronization fails. */ });
  }

  let requestBody: string | undefined;
  if (method === "POST") {
    // Capacitor sends UTF-8 forms; NGA otherwise interprets input as GBK.
    const requestUrl = new URL(url);
    requestUrl.searchParams.set("__inchst", "UTF8");
    url = requestUrl.toString();
    headers["Content-Type"] = "application/x-www-form-urlencoded; charset=UTF-8";
  }
  if (method === "POST" && postData) {
    if (typeof postData === "string") {
      requestBody = postData;
    } else if (typeof postData === "object") {
      const formData = new URLSearchParams();
      for (const [key, value] of Object.entries(postData as Record<string, unknown>)) {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      }
      requestBody = formData.toString();
    } else {
      requestBody = String(postData);
    }
  }

  const response = await CapacitorHttp.request({
    url,
    method,
    headers,
    data: requestBody,
    responseType: "arraybuffer",
    connectTimeout: 10000,
    readTimeout: 10000,
  });
  let data: any;

  try {
    data = parseNgaPayload(decodeNgaResponse(response.data, url));
  } catch {
    throw new Error(method === 'POST' ? '未能确认请求结果，请刷新后核对' : 'NGA 返回内容异常，请稍后重试');
  }

  if (response.status < 200 || response.status >= 300) {
    throw new Error(getNgaError(data, `NGA 请求失败（${response.status}）`));
  }

  return data;
}

function decodeNgaResponse(raw: unknown, url: string) {
  if (!raw) return "{}";
  const charset = url.includes("__output=11") ? "utf-8" : "gb18030";

  if (typeof raw === "string") {
    try {
      const base64 = raw.replace(/\s/g, "");
      const binary = window.atob(base64);
      const bytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index += 1) {
        bytes[index] = binary.charCodeAt(index);
      }
      return new TextDecoder(charset).decode(bytes);
    } catch {
      return raw;
    }
  }

  if (raw instanceof ArrayBuffer) {
    return new TextDecoder(charset).decode(raw);
  }

  if (ArrayBuffer.isView(raw)) {
    return new TextDecoder(charset).decode(raw);
  }

  return String(raw);
}
