import express from "express";
import { createServer as createViteServer } from "vite";
import axios from "axios";
import iconv from "iconv-lite";
import path from "path";
import { getNgaRequestHeaders, isNgaForumUrl, isPublicCatalogUrl, isRepeatableRead } from "./src/services/ngaRequestHeaders";
import { parseNgaPayload } from "./src/services/ngaResponseParser";

const endpoints = new Set(['/thread.php', '/read.php', '/nuke.php', '/post.php']);

function encodeForm(data: unknown) {
  if (!data || typeof data !== 'object') return data ? iconv.encode(String(data), 'gbk') : undefined;
  const encode = (value: string) => Array.from(iconv.encode(value, 'gbk'),
    byte => '%' + byte.toString(16).padStart(2, '0').toUpperCase()).join('');
  return Object.entries(data).filter(([, value]) => value != null)
    .map(([key, value]) => `${encode(key)}=${encode(String(value))}`).join('&');
}

async function startServer() {
  const app = express();
  const PORT = 3000;
  app.use(express.json());

  app.post("/api/nga", async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { url, uid, cid, method = "GET", postData } = req.body || {};
    if (typeof url !== 'string' || !URL.canParse(url) || !['GET', 'POST'].includes(method)) {
      return res.status(400).json({ error: ['请求格式不正确'] });
    }
    const original = new URL(url);
    const catalog = isPublicCatalogUrl(original) && method === 'GET';
    if (!catalog && (!isNgaForumUrl(original) || !endpoints.has(original.pathname))) {
      return res.status(400).json({ error: ['不支持的 NGA 接口'] });
    }
    const headers: Record<string, string> = {
      ...getNgaRequestHeaders(url),
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
      "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
      "Referer": "https://bbs.nga.cn/",
    };
    if (!catalog && uid && cid) {
      headers.Cookie = `ngaPassportUid=${uid}; ngaPassportCid=${cid}; guestJs=${Math.floor(Date.now() / 1000)};`;
    }
    if (method === 'POST') headers["Content-Type"] = "application/x-www-form-urlencoded; charset=GBK";

    let current = original;
    let redirects = 0;
    let retried = false;
    while (!res.destroyed) {
      try {
        const response = await axios({
          method, url: current.href, headers,
          data: method === 'POST' ? encodeForm(postData) : undefined,
          responseType: "arraybuffer", timeout: 10000, maxRedirects: 0,
          validateStatus: status => status === 200 || status === 301 || status === 302 || status === 403,
        });
        if (response.status === 301 || response.status === 302) {
          const next = new URL(response.headers.location || '', current);
          if (next.searchParams.get('__lib') === 'login') {
            return res.status(403).json({ error: ["15:访客不能直接访问，请登录"] });
          }
          if (!isRepeatableRead(current, method) || ++redirects > 3 || next.origin !== original.origin
              || !isRepeatableRead(next, method) || next.pathname !== original.pathname) {
            return res.status(502).json({ error: ['NGA 返回了无法跟随的跳转'] });
          }
          const output = original.searchParams.get('__output');
          if (output && !next.searchParams.has('__output')) next.searchParams.set('__output', output);
          current = next;
          continue;
        }
        const decoded = current.searchParams.get('__output') === '11'
          ? Buffer.from(response.data).toString('utf8') : iconv.decode(response.data, 'gb18030');
        try {
          return res.status(response.status).json(parseNgaPayload(decoded));
        } catch {
          const message = response.status === 403 ? 'NGA 拒绝访问，请检查登录状态' :
            method === 'POST' ? '未能确认请求结果，请刷新后核对' : 'NGA 返回内容异常，请稍后重试';
          return res.status(response.status === 403 ? 403 : 502).json({ error: [message] });
        }
      } catch (error) {
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        if (!retried && isRepeatableRead(current, method) && (!status || status >= 500)) {
          retried = true;
          continue;
        }
        return res.status(502).json({ error: [method === 'POST' ? '未能确认请求结果，请刷新后核对' : '暂时无法连接 NGA，请稍后重试'] });
      }
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`Server running on http://127.0.0.1:${PORT}`);
  });
}

startServer();
