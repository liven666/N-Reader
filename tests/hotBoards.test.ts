import assert from 'node:assert/strict';
import { after, afterEach, test } from 'node:test';
import { readHotBoards, saveHotBoards, setHotBoardPinned } from '../src/services/hotBoards';

const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const storage = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
} });
afterEach(() => storage.clear());
after(() => {
  if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
  else Reflect.deleteProperty(globalThis, 'localStorage');
});

test('existing defaults, custom order and a deliberately empty hot list remain intact', () => {
  assert.ok(readHotBoards().length > 0);
  saveHotBoards([{ id: '123', name: 'Custom' }, { id: '-7', name: 'Chat' }]);
  assert.deepEqual(readHotBoards().map(board => board.id), ['123', '-7']);
  saveHotBoards([]);
  assert.deepEqual(readHotBoards(), []);
});

test('catalog additions persist, deduplicate and keep forum collections separate from parent forums', () => {
  saveHotBoards([{ id: '-7', name: 'Chat' }]);
  const collection = { id: 't123', name: 'Exam', icon: 'https://img4.nga.cn/icon.png' };
  setHotBoardPinned(collection, true);
  setHotBoardPinned(collection, true);
  assert.deepEqual(readHotBoards().map(board => board.id), ['-7', 't123']);
  assert.equal(readHotBoards()[1].icon, collection.icon);
  setHotBoardPinned(collection, false);
  assert.deepEqual(readHotBoards().map(board => board.id), ['-7']);
});

test('invalid old storage recovers without changing login credentials or other preferences', () => {
  storage.set('nreader_uid', 'test-uid');
  storage.set('nreader_hot_boards', 'broken');
  assert.ok(readHotBoards().length > 0);
  setHotBoardPinned({ id: '510999', name: 'New Board' }, true);
  assert.equal(storage.get('nreader_uid'), 'test-uid');
  assert.throws(() => setHotBoardPinned({ id: 'invalid', name: 'Broken' }, true), /信息不完整/);
});
