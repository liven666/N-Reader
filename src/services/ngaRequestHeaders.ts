const forumHosts = new Set(['bbs.nga.cn', 'ngabbs.com', 'www.ngabbs.com', 'nga.178.com']);

export function isNgaForumUrl(url: URL) {
  return url.protocol === 'https:' && !url.username && !url.password && !url.port && forumHosts.has(url.hostname);
}

export function isPublicCatalogUrl(url: URL) {
  return url.origin === 'https://img4.nga.cn' && !url.username && !url.password
    && url.pathname === '/proxy/cache_attach/bbs_index_data.js';
}

// Some NGA endpoints use GET even for writes. Only known reads can be replayed.
export function isRepeatableRead(url: URL, method: string) {
  if (method !== 'GET') return false;
  if (isPublicCatalogUrl(url)) return true;
  if (!isNgaForumUrl(url)) return false;
  if (url.pathname === '/read.php' || url.pathname === '/thread.php') return true;
  const params = url.searchParams;
  return url.pathname === '/nuke.php' && params.get('__lib') === 'forum_favor2' && params.get('action') === 'get';
}

export function getNgaRequestHeaders(rawUrl: string): Record<string, string> {
  const url = new URL(rawUrl);
  if (isNgaForumUrl(url)
    && url.pathname === '/nuke.php' && url.searchParams.get('__lib') === 'check_in') {
    // NGA's legacy check-in handler expects the app-compatible request header.
    return { 'X-User-Agent': 'Nga_Official' };
  }
  return {};
}
