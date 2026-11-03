import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appendBoardThreads, groupBoardThreads } from '../src/utils/boardThreadGroups';
import type { Thread } from '../src/services/ngaApi';

const post = (id: string, boardId = '100'): Thread => ({
  id, boardId, title: id, author: 'test', replyCount: 0, createdAt: '2026-09-30T00:00:00Z',
});
const help = { ...post('help'), targetBoardId: '200' };
const guide = { ...post('guide'), targetBoardId: '300' };
const child1 = post('child1', '200');
const child2 = post('child2', '200');
const main = post('main');
const flattenIds = (threads: Thread[]) => groupBoardThreads(threads, '100')
  .flatMap(group => [group.thread.id, ...group.children.map(thread => thread.id)]);

test('groups only the original adjacent subboard posts, preserving their order', () => {
  const source = [post('top'), help, child1, child2, main, guide, post('guide1', '300'), post('end')];
  const groups = groupBoardThreads(source, '100');
  assert.deepEqual(groups.map(group => group.thread.id), ['top', 'help', 'main', 'guide', 'end']);
  assert.deepEqual(groups[1].children.map(thread => thread.id), ['child1', 'child2']);
  assert.deepEqual(groups[3].children.map(thread => thread.id), ['guide1']);
  assert.deepEqual(flattenIds(source), source.map(thread => thread.id));
});

test('a main-board row ends the group, even when another subboard post follows', () => {
  const groups = groupBoardThreads([help, child1, main, child2], '100');
  assert.deepEqual(groups[0].children.map(thread => thread.id), ['child1']);
  assert.deepEqual(groups.map(group => group.thread.id), ['help', 'main', 'child2']);
});

test('rows from another forum or with unknown membership are not hidden by the shortcut', () => {
  const unknown = { ...post('unknown'), boardId: undefined };
  const groups = groupBoardThreads([help, post('other', '300'), unknown, main], '100');
  assert.equal(groups[0].children.length, 0);
  assert.equal(groups.length, 4);
});

test('duplicate posts and shortcuts are rendered only once', () => {
  const source = [help, child1, child1, main, help, child1, child2];
  const groups = groupBoardThreads(source, '100');
  assert.deepEqual(groups.map(group => group.thread.id), ['help', 'main']);
  assert.deepEqual(groups[0].children.map(thread => thread.id), ['child1', 'child2']);
  assert.equal(new Set(flattenIds(source)).size, flattenIds(source).length);
});

test('next-page shortcut markers preserve grouping without duplicating UI rows', () => {
  const previous = [help, child1, main];
  const merged = appendBoardThreads(previous, [help, child1, child2, post('main2')]);
  assert.equal(merged.hasNew, true);
  assert.deepEqual(groupBoardThreads(merged.threads, '100')[0].children.map(thread => thread.id), ['child1', 'child2']);
  assert.deepEqual(flattenIds(merged.threads), ['help', 'child1', 'child2', 'main', 'main2']);
  assert.deepEqual(previous, [help, child1, main]);
});

test('a page containing only duplicates does not keep pagination alive', () => {
  const previous = [help, child1, main];
  const merged = appendBoardThreads(previous, [help, child1, main]);
  assert.equal(merged.hasNew, false);
  assert.equal(merged.threads, previous);
});

test('a group can continue across a page boundary without a repeated shortcut', () => {
  const merged = appendBoardThreads([help, child1], [child1, child2, main, main]);
  assert.deepEqual(flattenIds(merged.threads), ['help', 'child1', 'child2', 'main']);
});

test('an entry pointing at the current board does not group its own posts', () => {
  const self = { ...help, targetBoardId: '100' };
  assert.deepEqual(groupBoardThreads([self, main], '100').map(group => group.children.length), [0, 0]);
});

test('collections group their own adjacent previews even when fid remains the parent forum', () => {
  const collection = { ...post('123'), targetBoardId: 't123' };
  const first = { ...post('collection1'), collectionId: 't123' };
  const second = { ...post('collection2'), collectionId: 't123' };
  const other = { ...post('otherCollection'), collectionId: 't456' };
  const groups = groupBoardThreads([collection, first, second, main, other], '100');
  assert.deepEqual(groups[0].children.map(thread => thread.id), ['collection1', 'collection2']);
  assert.deepEqual(groups.map(group => group.thread.id), ['123', 'main', 'otherCollection']);
});

test('collection previews retain their grouping and deduplication across pages', () => {
  const collection = { ...post('123'), targetBoardId: 't123' };
  const first = { ...post('collection1'), collectionId: 't123' };
  const second = { ...post('collection2'), collectionId: 't123' };
  const merged = appendBoardThreads([collection, first], [collection, first, second, main]);
  const groups = groupBoardThreads(merged.threads, '100');
  assert.deepEqual(groups[0].children.map(thread => thread.id), ['collection1', 'collection2']);
  assert.deepEqual(flattenIds(merged.threads), ['123', 'collection1', 'collection2', 'main']);
});

test('another collection or a main-board post ends a collection preview group', () => {
  const collection = { ...post('123'), targetBoardId: 't123' };
  const first = { ...post('collection1'), collectionId: 't123' };
  const later = { ...post('collection2'), collectionId: 't123' };
  for (const boundary of [main, { ...post('other'), collectionId: 't456' }, post('unknown')]) {
    const groups = groupBoardThreads([collection, first, boundary, later], '100');
    assert.deepEqual(groups[0].children.map(thread => thread.id), ['collection1']);
    assert.deepEqual(groups.map(group => group.thread.id), ['123', boundary.id, 'collection2']);
  }
});
