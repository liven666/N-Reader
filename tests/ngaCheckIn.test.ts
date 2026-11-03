import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { checkIn, clearNgaRuntimeCache, getCheckInStatus } from '../src/services/ngaApi';
import { getNgaRequestHeaders } from '../src/services/ngaRequestHeaders';

const originalFetch = globalThis.fetch;
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
} });
afterEach(() => { globalThis.fetch = originalFetch; clearNgaRuntimeCache(); storage.clear(); });

function signedRecord(lastDay: number, nowDay: number) {
  return { data: { 0: { uid: 999999999, continued: 1, sum: 9, last_day: lastDay, now_day: nowDay, last_time: 1793678400 },
    1: { uid: 999999999, money: 1 }, 2: ['check-in statistics'] }, time: 1793678400 };
}

function mockResponses(responses: unknown[]) {
  const requests: Array<{ url: URL; method: string; postData?: unknown }> = [];
  storage.set('nreader_uid', '999999999');
  storage.set('nreader_cid', 'test-cookie-not-a-real-credential');
  globalThis.fetch = async (_input, init) => {
    const request = JSON.parse(String(init?.body));
    requests.push({ ...request, url: new URL(request.url) });
    assert.ok(responses.length, 'unexpected additional request');
    const response = responses.shift();
    if (response instanceof Error) throw response;
    return Response.json(response);
  };
  return requests;
}

test('check-in submits POST once instead of GET and does not call unrelated missions', async () => {
  const requests = mockResponses([signedRecord(100, 101), { data: { 0: '签到成功 (任务进度更新)' } }]);
  assert.deepEqual(await checkIn(), { checked: true, message: '签到成功 (任务进度更新)' });
  assert.deepEqual(requests.map(request => [request.url.searchParams.get('__act'), request.method]), [['get_stat', 'GET'], ['check_in', 'POST']]);
  assert.deepEqual(requests[1].postData, {});
  assert.ok(requests.every(request => request.url.searchParams.get('__lib') === 'check_in'));
});

test('server day fields determine today status even after one prior consecutive sign-in', async () => {
  mockResponses([signedRecord(100, 101), signedRecord(101, 101), signedRecord(102, 101)]);
  assert.equal((await getCheckInStatus()).checked, false);
  assert.equal((await getCheckInStatus()).checked, true);
  assert.equal((await getCheckInStatus()).checked, null);
});

test('already-signed status skips submission and repeated sign-in errors are successful', async () => {
  const requests = mockResponses([signedRecord(101, 101)]);
  assert.equal((await checkIn()).checked, true);
  assert.equal(requests.length, 1);
  mockResponses([signedRecord(100, 101), { error: { 0: '今天已经签到了' } }]);
  assert.equal((await checkIn()).checked, true);
});

test('ambiguous or lost acknowledgements must be confirmed by a fresh status request', async () => {
  for (const reply of [{ data: {} }, new Error('request timed out')]) {
    const requests = mockResponses([signedRecord(100, 101), reply, signedRecord(101, 101)]);
    assert.equal((await checkIn()).checked, true);
    assert.equal(requests.length, 3);
  }
});

test('upstream request errors remain errors without mission fallbacks or false success', async () => {
  const requests = mockResponses([signedRecord(100, 101), { error: { 0: '请求错误' } }, signedRecord(100, 101)]);
  await assert.rejects(checkIn(), /请求错误/);
  assert.equal(requests.length, 3);
  assert.ok(requests.every(request => request.url.searchParams.get('__lib') === 'check_in'));
  mockResponses([signedRecord(100, 101), { data: {} }, { data: {} }]);
  await assert.rejects(checkIn(), /未能确认签到结果/);
});

test('login errors stop immediately and missing credentials never reach NGA', async () => {
  const requests = mockResponses([{ error: { 0: '你必须先登录论坛' } }]);
  await assert.rejects(checkIn(), /登录论坛/);
  assert.equal(requests.length, 1);
  storage.clear();
  await assert.rejects(checkIn(), /请先登录/);
  assert.equal(requests.length, 1);
  mockResponses([signedRecord(100, 101), { error: { 0: '登录凭证已失效' } }]);
  await assert.rejects(checkIn(), /登录凭证已失效/);
});

test('negative and unrelated messages cannot mark the account signed in', async () => {
  for (const message of ['今日未签到', '今天还没有签到', '尚未完成签到', 'unchecked', 'not checked']) {
    mockResponses([{ data: [message] }]);
    assert.equal((await getCheckInStatus()).checked, false, message);
  }
  for (const data of [{ data: [{ uid: 999999999, continued: 1, sum: 1 }] }, { data: ['success'] }, { data: ['连续签到 1 天'] }, { data: {} }, null]) {
    mockResponses([data]);
    assert.equal((await getCheckInStatus()).checked, null);
  }
});

test('check-in compatibility headers are limited to NGA check-in endpoints', () => {
  for (const host of ['bbs.nga.cn', 'ngabbs.com', 'nga.178.com']) {
    assert.deepEqual(getNgaRequestHeaders(`https://${host}/nuke.php?__lib=check_in&__act=check_in`), { 'X-User-Agent': 'Nga_Official' });
  }
  for (const url of ['https://bbs.nga.cn/thread.php?__lib=check_in', 'https://bbs.nga.cn/nuke.php?__lib=mission',
    'https://example.com/nuke.php?__lib=check_in', 'http://bbs.nga.cn/nuke.php?__lib=check_in']) {
    assert.deepEqual(getNgaRequestHeaders(url), {});
  }
});
