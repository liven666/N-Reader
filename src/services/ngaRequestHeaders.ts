export function getNgaRequestHeaders(rawUrl: string): Record<string, string> {
  const url = new URL(rawUrl);
  const ngaHosts = ['bbs.nga.cn', 'ngabbs.com', 'nga.178.com'];
  if (url.protocol === 'https:' && ngaHosts.includes(url.hostname)
    && url.pathname === '/nuke.php' && url.searchParams.get('__lib') === 'check_in') {
    // NGA's legacy check-in handler expects the app-compatible request header.
    return { 'X-User-Agent': 'Nga_Official' };
  }
  return {};
}
