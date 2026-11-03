import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import iconv from 'iconv-lite';

const globals = ['Capacitor', 'androidBridge', 'window'] as const;
const descriptors = globals.map(key => Object.getOwnPropertyDescriptor(globalThis, key));
const requests: Array<{ url: string; method: string; headers: Record<string, string>; data?: string }> = [];
const cookieSyncs: Array<{ uid: string; cid: string }> = [];
let storedReply = '';

Object.defineProperty(globalThis, 'androidBridge', { configurable: true, value: {} });
Object.defineProperty(globalThis, 'window', { configurable: true, value: { atob: globalThis.atob } });
Object.defineProperty(globalThis, 'Capacitor', { configurable: true, writable: true, value: {
  PluginHeaders: [{ name: 'CapacitorHttp', methods: [{ name: 'request', rtype: 'promise' }] }, { name: 'NgaAuth', methods: [{ name: 'syncCookies', rtype: 'promise' }] }],
  nativePromise: async (plugin: string, method: string, request: typeof requests[number]) => {
    if (plugin === 'NgaAuth') {
      assert.equal(method, 'syncCookies');
      cookieSyncs.push(request as unknown as typeof cookieSyncs[number]);
      return {};
    }
    assert.equal(plugin, 'CapacitorHttp');
    assert.equal(method, 'request');
    requests.push(request);
    const url = new URL(request.url);
    const content = new URLSearchParams(request.data).get('post_content');
    if (content !== null) {
      storedReply = url.searchParams.get('__inchst') === 'UTF8' ? content
        : iconv.decode(Buffer.from(content, 'utf8'), 'gb18030');
    }
    const output = url.pathname.endsWith('bbs_index_data.js')
      ? `window.script_muti_get_var_store=${JSON.stringify({ data: { 0: { all: { wow: { name: '\u9b54\u517d\u4e16\u754c' } } } } })}`
      : JSON.stringify({ data: { message: '\u53d1\u5e16\u5b8c\u6bd5' } });
    return { status: 200, url: request.url, data: (url.searchParams.get('__output') === '11'
      ? Buffer.from(output, 'utf8') : iconv.encode(output, 'gb18030')).toString('base64') };
  },
} });
const { fetchNgaNative, canUseNativeNgaTransport } = await import('../src/services/ngaNative');
afterEach(() => { requests.length = 0; cookieSyncs.length = 0; storedReply = ''; });
after(() => globals.forEach((key, index) => {
  if (descriptors[index]) Object.defineProperty(globalThis, key, descriptors[index]!);
  else Reflect.deleteProperty(globalThis, key);
}));

test('Android reply submission declares UTF-8 input and stores the original Chinese text', async () => {
  assert.equal(canUseNativeNgaTransport(), true);
  const content = 'plus \u5efa\u8bae\u7ee7\u7eed\u8ba8\u8bba plus2 [s:ac:\u54ed\u7b11] \u{1f600} & + %\n\u4e0b\u4e00\u884c';
  const result = await fetchNgaNative('https://bbs.nga.cn/post.php?action=reply&__output=8', 'POST',
    { step: 2, tid: '123', pid: '0', post_content: content }, null, null);
  assert.equal(storedReply, content);
  const request = requests[0];
  assert.equal(new URL(request.url).searchParams.get('__inchst'), 'UTF8');
  assert.equal(new URL(request.url).searchParams.get('__output'), '8');
  assert.equal(request.headers['Content-Type'], 'application/x-www-form-urlencoded; charset=UTF-8');
  assert.equal(new URLSearchParams(request.data).get('post_content'), content);
  assert.equal(result.data.message, '\u53d1\u5e16\u5b8c\u6bd5');
});

test('POST input encoding is explicit for empty bodies and pre-encoded forms too', async () => {
  for (const body of ['', undefined, 'post_content=%E4%B8%AD%E6%96%87%2B']) {
    await fetchNgaNative('https://bbs.nga.cn/nuke.php?__output=8&__inchst=GBK', 'POST', body, null, null);
    assert.equal(new URL(requests.at(-1)!.url).searchParams.get('__inchst'), 'UTF8');
  }
  assert.equal(storedReply, '\u4e2d\u6587+');
});

test('GET requests and UTF-8 response decoding remain unchanged', async () => {
  const url = 'https://bbs.nga.cn/read.php?tid=123&__output=11';
  const result = await fetchNgaNative(url, 'GET', undefined, null, null);
  assert.equal(requests[0].url, url);
  assert.equal(requests[0].data, undefined);
  assert.equal(requests[0].headers['Content-Type'], undefined);
  assert.equal(result.data.message, '\u53d1\u5e16\u5b8c\u6bd5');
});

test('Android decodes the public GBK-wrapped directory without a login cookie', async () => {
  const result = await fetchNgaNative('https://img4.nga.cn/proxy/cache_attach/bbs_index_data.js?v=1', 'GET', undefined, null, null);
  assert.equal(result.data[0].all.wow.name, '\u9b54\u517d\u4e16\u754c');
  assert.equal(requests[0].headers.Cookie, undefined);
});

test('Android check-in uses the same scoped compatibility header as the local proxy', async () => {
  await fetchNgaNative('https://bbs.nga.cn/nuke.php?__lib=check_in&__act=check_in&__output=8', 'POST', {}, null, null);
  assert.equal(requests[0].method, 'POST');
  assert.equal(requests[0].headers['X-User-Agent'], 'Nga_Official');
  await fetchNgaNative('https://bbs.nga.cn/read.php?tid=123&__output=8', 'GET', undefined, null, null);
  assert.equal(requests[1].headers['X-User-Agent'], undefined);
});

test('authenticated native requests synchronize through the scoped auth plugin and still send explicit cookies', async () => {
  await fetchNgaNative('https://bbs.nga.cn/read.php?tid=123&__output=8', 'GET', undefined, '123', 'test-only-token');
  assert.deepEqual(cookieSyncs, [{ uid: '123', cid: 'test-only-token' }]);
  assert.equal(requests[0].headers.Cookie, 'ngaPassportUid=123; ngaPassportCid=test-only-token');
});
