import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { appendPosts, draftKey, readPosition, type ReaderPage } from '../src/services/readerState';
import { boardKeys, clearReaderViews, readView, saveView } from '../src/services/viewState';
import { resolveHotBoards } from '../src/services/hotBoards';
import { activeNgaUser } from '../src/services/ngaCredentials';

function storage() {
  return {
    getItem(key: string) { return this[key] ?? null; },
    setItem(key: string, value: string) { this[key] = value; },
    removeItem(key: string) { delete this[key]; },
  } as unknown as Storage;
}
const reset = () => {
  for (const key of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(globalThis, key, { configurable: true, value: storage() });
  }
};
reset();
afterEach(reset);

function page(number: number, ids: number[]): ReaderPage {
  const posts = ids.map(floor => ({
    id: String(floor), threadId: '1', floor, author: 'user', authorId: '2', content: '', createdAt: '', likes: 0,
  }));
  return { page: number, posts, hasMore: true, totalPages: 5, authorId: '2', threadTitle: 'test', replyCount: 90 };
}

test('deduplicates overlapping floors and stops paging when the server repeats its last page', () => {
  const first = page(1, [0, 1, 2]);
  const pages = appendPosts([first], page(2, [2, 3, 3, 4]));
  assert.equal(pages[0], first);
  assert.deepEqual(pages[1].posts.map(post => post.id), ['3', '4']);
  const repeated = appendPosts(pages, page(3, [3, 4]));
  assert.equal(repeated.length, 2);
  assert.equal(repeated[1].hasMore, false);
  assert.equal(pages[1].hasMore, true);
});

test('positions expire and reject malformed data without saving post text', () => {
  const pos = { pid: '0', page: 1, owner: '', offset: -14, time: Date.now() };
  saveView('position', pos);
  assert.deepEqual(readPosition('position'), pos);
  for (const invalid of [{ page: 0 }, { page: 3.4 }, { pid: 'NaN' }, { owner: 'broken' }, { offset: Infinity }, { time: 1 }]) {
    saveView('position', { ...pos, ...invalid });
    assert.equal(readPosition('position'), null);
  }
  sessionStorage.setItem('position', 'invalid json');
  assert.equal(readPosition('position'), null);
});

test('drafts are scoped by user, thread and floor and survive cache cleanup but not account changes', () => {
  const drafts = [draftKey('1', '1'), draftKey('2', '1'), draftKey('1', '2'), draftKey('1', '1', { id: '0' })];
  drafts.forEach((key, index) => saveView(key, 'draft' + index));
  const keys = boardKeys('1', '843');
  const views = [keys.info, keys.list, 'board_state_v2_1_843', 'nreader_search_state_1', 'nreader_thread_view_1_1_default', 'nreader_following_1'];
  for (const key of views) saveView(key, 1);
  saveView('unrelated', true);
  clearReaderViews();
  for (const key of views) assert.equal(readView(key), null);
  drafts.forEach((key, index) => assert.equal(readView(key), 'draft' + index));
  clearReaderViews({ includeDrafts: true });
  drafts.forEach(key => assert.equal(readView(key), null));
  assert.equal(readView('unrelated'), true);
});

test('storage failures do not stop navigation', () => {
  sessionStorage.setItem = () => { throw new Error('quota exceeded'); };
  assert.doesNotThrow(() => saveView('position', {}));
  assert.equal(readView('position'), null);
});

test('a UID or an unverified pair alone is never an active login', () => {
  localStorage.setItem('nreader_uid', '123');
  localStorage.setItem('nreader_cid', 'fixture');
  assert.equal(activeNgaUser(), '');
  localStorage.setItem('nreader_auth_verified', 'true');
  assert.equal(activeNgaUser(), '123');
  localStorage.removeItem('nreader_cid');
  assert.equal(activeNgaUser(), '');
});

test('migrates legacy default labels and keeps custom names and order', () => {
  const boards = [{ id: '436', name: 'My tech' }, { id: '843', name: '国际区/国新区' }];
  const official = new Map([['843', { id: '843', name: '国际新闻' }], ['436', { id: '436', name: '消费电子' }]]);
  assert.deepEqual(resolveHotBoards(boards, official).map(b => b.name), ['My tech', '国际新闻']);
});
