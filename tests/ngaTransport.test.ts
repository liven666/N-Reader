import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { clearNgaRuntimeCache, fetchNga, getCachedFavorThreads, getFavorThreads, getPostsByThread, getPrivateMessageList, mergeMessages, replyPost } from '../src/services/ngaApi';
import { getForumCatalog, clearForumCatalog, getCachedForumCatalog } from '../src/services/forumCatalog';

const original = globalThis.fetch;
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
  removeItem: (key: string) => store.delete(key),
} });
afterEach(() => { globalThis.fetch = original; clearNgaRuntimeCache(); clearForumCatalog(); store.clear(); });

const read = 'https://bbs.nga.cn/read.php?tid=1&page=1';

test('parallel reads share one request and an older response cannot undo a forced refresh', async () => {
  const requests: ((response: Response) => void)[] = [];
  globalThis.fetch = () => new Promise<Response>(resolve => requests.push(resolve));
  const one = fetchNga(read);
  const two = fetchNga(read);
  const fresh = fetchNga(read, 'GET', undefined, false, true);
  assert.equal(requests.length, 2);
  requests[1](Response.json({ data: 'fresh' }));
  await fresh;
  requests[0](Response.json({ data: 'old' }));
  assert.deepEqual(await one, await two);
  assert.equal((await fetchNga(read)).data, 'fresh');
  assert.equal(requests.length, 2);
});

test('the read cache is bounded and does not reuse guest or failed responses', async () => {
  let calls = 0;
  globalThis.fetch = async () => Response.json(++calls === 1 ? { error: ['retry'] } : { data: calls });
  await fetchNga(read);
  assert.equal((await fetchNga(read)).data, 2);
  assert.equal((await fetchNga(read, 'GET', undefined, true)).data, 3);
  assert.equal((await fetchNga(read)).data, 2);
  for (let i = 0; i < 32; i++) await fetchNga(read + '&other=' + i);
  assert.equal((await fetchNga(read)).data, 36);
});

test('GET mutations are never cached and a lost post acknowledgement does not cause a second submission', async () => {
  const url = 'https://bbs.nga.cn/nuke.php?__lib=forum_favor2&action=add&fid=123';
  let writes = 0;
  globalThis.fetch = async (_, init) => {
    writes++;
    if (JSON.parse(String(init?.body)).method === 'POST') throw new Error('timeout');
    return Response.json({ data: 'ok' });
  };
  await fetchNga(url);
  await fetchNga(url);
  await assert.rejects(replyPost('1', 'Example'), /timeout/);
  assert.equal(writes, 3);
});

test('account change invalidates pending bookmark reads', async () => {
  let finish!: (response: Response) => void;
  globalThis.fetch = () => new Promise<Response>(resolve => { finish = resolve; });
  const pending = getFavorThreads();
  clearNgaRuntimeCache();
  finish(Response.json({ data: { __T: [{ tid: 101 }] } }));
  await pending;
  assert.equal(getCachedFavorThreads(), null);
});

test('shared public directory requests omit credentials and cannot write after a cache clear', async () => {
  store.set('nreader_uid', '5');
  store.set('nreader_cid', 'test-value');
  let finish!: (response: Response) => void;
  let calls = 0;
  globalThis.fetch = (_, init) => new Promise<Response>(resolve => {
    calls++;
    const { uid, cid } = JSON.parse(String(init?.body));
    assert.equal(uid, null);
    assert.equal(cid, null);
    finish = resolve;
  });
  const first = getForumCatalog();
  const second = getForumCatalog();
  assert.equal(calls, 1);
  clearForumCatalog();
  finish(Response.json({ all: { games: { name: 'Games', content: [{ content: [{ fid: 1, name: 'A' }] }] } } }));
  assert.deepEqual(await first, await second);
  assert.equal(getCachedForumCatalog(), null);
});

test('page count includes the original post but never uses an unfiltered count for the author feed', async () => {
  globalThis.fetch = async () => Response.json({ data: { __T: { replies: 40 }, __R: [{ pid: 0, lou: 0 }] } });
  assert.equal((await getPostsByThread('1')).totalPages, 3);
  assert.equal((await getPostsByThread('1', 1, false, '42')).totalPages, null);
});

test('private history accepts list and wrapped responses, merging recent reminders by conversation id', async () => {
  const rows = [{ mid: 11, subject: 'A', time: 10 }, { mid: 12, subject: 'B', time: 20 }];
  for (const data of [rows, [rows], { 0: rows }, { 0: rows[0], 1: rows[1] }]) {
    globalThis.fetch = async () => Response.json({ data });
    const inbox = await getPrivateMessageList(1);
    assert.equal(inbox.length, 2);
    const result = mergeMessages(inbox, [{ ...inbox[1], id: 'different', title: 'recent' }]);
    assert.deepEqual(result.map(row => row.title), ['B', 'A']);
  }
});
