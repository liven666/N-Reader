import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { clearNgaRuntimeCache } from '../src/services/ngaApi';
import { filterForumCatalog, getCachedForumCatalog, getForumCatalog, parseForumCatalog } from '../src/services/forumCatalog';

const storage = new Map<string, string>();
const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const originalFetch = globalThis.fetch;
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
} });
afterEach(() => { storage.clear(); globalThis.fetch = originalFetch; clearNgaRuntimeCache(); });
after(() => {
  if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

const fixture = { data: { 0: {
  single: { 0: { 0: 'fast', 1: 'other', 2: 'wow' } },
  all: {
    wow: { name: 'WoW', content: { 0: { content: {
      0: { fid: 7, name: 'Hall', info: 'World of Warcraft', nameS: 'Azeroth' },
      1: { fid: 510569, name: 'WoW: Infinite', info: 36 },
    } } } },
    other: { name: 'Discussion', content: {
      0: { content: {
        0: { fid: -7, name: 'Chat &amp; Life' },
        1: { fid: -7, stid: 123, name: 'Exam Collection', icon: 436 },
        2: { fid: 'bad', name: 'Invalid' },
      } },
      1: { name: 'Devices', content: {
        0: { fid: 436, name: 'Consumer Electronics', info: 'Phones', nameS: 'IT' },
        1: { fid: 436, name: 'Hardware', infoL: 'Computers' },
      } },
    } },
    new: { name: 'New Boards', content: { 0: { content: { 0: { fid: 510999, name: 'New Game' } } } } },
    fast: { name: 'Favorites', content: {} },
    broken: { content: { 0: { content: { 0: { fid: 999, name: 'Hidden' } } } } },
  },
} } };

test('official directory object preserves category order, full names, icons and collection identities', () => {
  const categories = parseForumCatalog(fixture);
  assert.deepEqual(categories.map(category => category.id), ['other', 'wow', 'new']);
  const boards = categories[0].sections.flatMap(section => section.boards);
  assert.deepEqual(boards.map(board => board.id), ['-7', 't123', '436']);
  assert.equal(boards[0].name, 'Chat & Life');
  assert.equal(boards[1].icon, 'https://img4.nga.cn/ngabbs/nga_classic/f/app/436.png');
  assert.ok(boards[2].aliases.includes('Hardware'));
  assert.ok(boards[2].aliases.includes('Computers'));
});

test('search covers the whole catalog, aliases, descriptions, IDs and newly added boards', () => {
  const categories = parseForumCatalog(fixture);
  for (const query of ['hardware', 'PHONES', '436', 'Computers']) {
    assert.deepEqual(filterForumCatalog(categories, query, 'wow').flatMap(section => section.boards.map(board => board.id)), ['436']);
  }
  assert.equal(filterForumCatalog(categories, 'new game')[0].boards[0].id, '510999');
  assert.deepEqual(filterForumCatalog(categories, 'missing'), []);
  assert.equal(filterForumCatalog(categories, '  Exam  Collection ')[0].boards[0].id, 't123');
});

test('category and favorite filters do not duplicate boards across sections', () => {
  const categories = parseForumCatalog(fixture);
  const repeated = [...categories, { ...categories[0], id: 'duplicate' }];
  assert.equal(filterForumCatalog(repeated, '').flatMap(section => section.boards).length, 6);
  assert.equal(filterForumCatalog(categories, '', 'wow').flatMap(section => section.boards).length, 2);
  assert.deepEqual(filterForumCatalog(categories, '', 'favorites', new Set(['t123', '436'])).flatMap(section => section.boards.map(board => board.id)), ['t123', '436']);
});

test('directory requests are public, cache valid data, and refresh fetches new upstream boards', async () => {
  storage.set('nreader_uid', '123');
  storage.set('nreader_cid', 'test-only');
  let calls = 0;
  globalThis.fetch = async (_url, init) => {
    calls++;
    const request = JSON.parse(String(init?.body));
    const url = new URL(request.url);
    assert.equal(url.host, 'img4.nga.cn');
    assert.equal(url.pathname, '/proxy/cache_attach/bbs_index_data.js');
    assert.equal(request.uid, null);
    assert.equal(request.cid, null);
    return Response.json(fixture);
  };
  const first = await getForumCatalog();
  assert.equal(first.categories.length, 3);
  assert.deepEqual(getCachedForumCatalog(), first);
  await getForumCatalog();
  assert.equal(calls, 1);
  await getForumCatalog(true);
  assert.equal(calls, 2);
});

test('failed refreshes retain the previous cache instead of replacing it with an empty catalog', async () => {
  globalThis.fetch = async () => Response.json(fixture);
  const previous = await getForumCatalog();
  globalThis.fetch = async () => Response.json({ data: {} });
  await assert.rejects(getForumCatalog(true), /目录/);
  assert.deepEqual(getCachedForumCatalog(), previous);
  assert.throws(() => parseForumCatalog({ data: { 0: { all: {} } } }), /空的论坛目录/);
  storage.set('nreader_forum_catalog_v1', '{broken');
  assert.equal(getCachedForumCatalog(), null);
});
