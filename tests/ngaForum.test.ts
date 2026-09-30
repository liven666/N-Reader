import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { clearNgaRuntimeCache, fetchNga, getBoardPage, getPostsByThread, parseBoardPage, setSubBoardSelected } from '../src/services/ngaApi.ts';
import { getAppRouteForNgaUrl } from '../src/utils/internalLinks.ts';
import { getBoardIconUrl } from '../src/components/BoardIcon.tsx';
import { readableBoardHeader } from '../src/components/BoardHeader.tsx';

const originalFetch = globalThis.fetch;
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
} });
afterEach(() => { globalThis.fetch = originalFetch; clearNgaRuntimeCache(); storage.clear(); });

const fixture = {
  __F: { name: 'Test Forum', info: '[b]Rules[/b]', topped_topic: 99, sub_forums: {
    '436': [436, 'Electronics', 'Devices', 0, 7],
    't123': [123, 'Collection', '', 456, 542],
    't888': [765, 'Mirror', '', 888, 558],
    't777': [777, 'Hidden collection', '', 778, 538],
    '843': [843, 'Read-only', '', 0, 0],
  } },
  __T: { 0: { tid: 456, fid: 1, subject: 'Collection entry', type: 32768, topic_misc: 1 }, 1: { tid: 22, fid: 1, subject: 'Post' }, meta: 2 },
  __ROWS: 3, __T__ROWS_PAGE: 2,
};

test('forum metadata preserves header, collection navigation and official selection flags', () => {
  const result = parseBoardPage(fixture, '1', 1);
  assert.equal(result.board.name, 'Test Forum');
  assert.equal(result.header, '[b]Rules[/b]');
  assert.equal(result.headerThreadId, '99');
  assert.equal(result.threads[0].targetBoardId, 't123');
  assert.equal(result.subBoards.find(item => item.id === '436')?.selected, true);
  assert.equal(result.subBoards.find(item => item.id === 't123')?.selected, true);
  assert.equal(result.subBoards.find(item => item.id === '765')?.filterId, '888');
  assert.equal(result.subBoards.some(item => item.id === 't765'), false);
  assert.equal(result.subBoards.find(item => item.id === 't777')?.selected, false);
  assert.equal(result.subBoards.find(item => item.id === '843')?.selectable, false);
  assert.equal(result.hasMore, true);
  assert.equal(parseBoardPage(fixture, '1', 2).hasMore, false);
  assert.deepEqual(parseBoardPage({}, '1', 1).subBoards, []);
});

test('collection requests use stid, not fid', async () => {
  globalThis.fetch = async (_input, init) => {
    const url = new URL(JSON.parse(String(init?.body)).url);
    assert.equal(url.searchParams.get('stid'), '123');
    assert.equal(url.searchParams.has('fid'), false);
    return Response.json({ data: fixture });
  };
  await getBoardPage('t123');
  assert.equal(getAppRouteForNgaUrl('https://bbs.nga.cn/thread.php?stid=123&fid=1'), '/board/t123');
});

test('subforum toggles use NGA allow/block operations in both directions', async () => {
  const requests: any[] = [];
  globalThis.fetch = async (_input, init) => {
    requests.push(JSON.parse(String(init?.body)));
    return Response.json({ data: { 0: 'ok' } });
  };
  const subs = parseBoardPage(fixture, '1', 1).subBoards;
  const union = subs.find(item => item.id === '436')!;
  const collection = subs.find(item => item.id === 't123')!;
  for (const selected of [true, false]) await setSubBoardSelected('1', union, selected);
  for (const selected of [true, false]) await setSubBoardSelected('1', collection, selected);
  assert.deepEqual(requests.map(item => item.postData), [
    { fid: '1', type: '0', info: 'add_to_allow_union_fids' },
    { fid: '1', type: '0', info: 'add_to_allow_union_fids' },
    { fid: '1', type: '1', info: 'add_to_block_tids' },
    { fid: '1', type: '1', info: 'add_to_block_tids' },
  ]);
  assert.deepEqual(requests.map(item => {
    const url = new URL(item.url);
    return [item.method, url.searchParams.get('add'), url.searchParams.get('del')];
  }), [['POST', '436', null], ['POST', null, '436'], ['POST', null, '456'], ['POST', '456', null]]);
  globalThis.fetch = async () => Response.json({ error: ['Selection rejected'] });
  await assert.rejects(setSubBoardSelected('1', union, true), /Selection rejected/);
});

test('only-author pagination uses filtered row counts, not original floor numbers', async () => {
  const calls: URL[] = [];
  globalThis.fetch = async (_input, init) => {
    const url = new URL(JSON.parse(String(init?.body)).url);
    calls.push(url);
    const page = Number(url.searchParams.get('page'));
    return Response.json({ data: {
      __T: { subject: 'Thread', authorid: 42, replies: 100 },
      __U: { 42: { username: 'Owner' } },
      __R: page > 2 ? [] : [{ pid: page, authorid: 42, lou: page === 1 ? 70 : 99, content: 'Text' }],
      __ROWS: 2, __R__ROWS_PAGE: 1,
    } });
  };
  const first = await getPostsByThread('10', 1, false, '42');
  const second = await getPostsByThread('10', 2, false, '42');
  const empty = await getPostsByThread('10', 3, false, '42');
  assert.equal(first.authorId, '42');
  assert.equal(first.posts[0].authorId, '42');
  assert.equal(first.hasMore, true);
  assert.equal(second.hasMore, false);
  assert.equal(empty.hasMore, false);
  assert.ok(calls.every(url => url.searchParams.get('authorid') === '42'));
});

test('an old in-flight request cannot repopulate cache after subforum selection', async () => {
  let finish!: (value: Response) => void;
  globalThis.fetch = () => new Promise<Response>(resolve => { finish = resolve; });
  const pending = fetchNga('https://bbs.nga.cn/thread.php?fid=1');
  clearNgaRuntimeCache();
  finish(Response.json({ data: 'old' }));
  await pending;
  globalThis.fetch = async () => Response.json({ data: 'new' });
  assert.equal((await fetchNga('https://bbs.nga.cn/thread.php?fid=1')).data, 'new');
});

test('official icons use current host and board headers preserve useful content', () => {
  assert.equal(getBoardIconUrl('843'), 'https://img4.nga.cn/ngabbs/nga_classic/f/app/843.png');
  assert.equal(getBoardIconUrl('t123'), 'https://img4.nga.cn/ngabbs/nga_classic/f/app/123.png');
  assert.equal(getBoardIconUrl('invalid'), '');
  const content = readableBoardHeader('[table][tr][td20][url=/read.php?tid=7]Rules[/url][/td][td][img]x.png[/img][/td][/tr][/table][size=0]Hidden[/size]');
  assert.ok(content.includes('[url=/read.php?tid=7]Rules[/url]'));
  assert.ok(content.includes('[img]x.png[/img]'));
  assert.ok(!content.includes('[table]') && !content.includes('Hidden'));
});
