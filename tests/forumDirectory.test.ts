import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import ForumBoardRow from '../src/components/ForumBoardRow';
import ForumCategoryDrawer from '../src/components/ForumCategoryDrawer';
import ForumDirectory from '../src/pages/ForumDirectory';
import { SettingsProvider } from '../src/contexts/SettingsContext';

const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const sessionDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
const stored = new Map<string, string>();
before(() => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  } });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: { getItem: () => null } });
});
after(() => {
  if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor); else Reflect.deleteProperty(globalThis, 'localStorage');
  if (sessionDescriptor) Object.defineProperty(globalThis, 'sessionStorage', sessionDescriptor); else Reflect.deleteProperty(globalThis, 'sessionStorage');
});

const board = { id: 't123', name: 'Long Forum Name', icon: 'https://img4.nga.cn/ngabbs/nga_classic/f/app/7.png' };
const render = (favorited = false, pinned = false, pending = false, favoriteDisabled = false) => renderToStaticMarkup(
  React.createElement(MemoryRouter, null, React.createElement(ForumBoardRow, {
    board, favorited, pinned, pending, favoriteDisabled, onFavorite: () => {}, onPin: () => {}, onNavigate: () => {},
  })),
);

test('catalog rows use the official icon and separate navigation from favorite and hot controls', () => {
  const html = render();
  assert.match(html, /href="\/board\/t123"/);
  assert.match(html, /src="https:\/\/img4\.nga\.cn\/ngabbs\/nga_classic\/f\/app\/7\.png"/);
  assert.match(html, /aria-label="收藏论坛：Long Forum Name"/);
  assert.match(html, /aria-label="添加到首页热门：Long Forum Name"/);
  assert.ok(html.indexOf('</a>') < html.indexOf('<button'));
  assert.equal(html.match(/<button/g)?.length, 2);
  assert.doesNotMatch(html, /grid-cols/);
});

test('category drawers expose disclosure state and defer collapsed board rows', () => {
  const draw = (expanded: boolean) => renderToStaticMarkup(React.createElement(ForumCategoryDrawer, {
    name: 'WoW', count: 38, expanded, onToggle: () => {}, children: React.createElement('span', null, 'Inner Forum'),
  }));
  const closed = draw(false);
  assert.match(closed, /aria-label="展开WoW"[^>]*aria-expanded="false"/);
  assert.match(closed, /role="region"[^>]*hidden=""/);
  assert.doesNotMatch(closed, /Inner Forum|grid-cols/);
  const open = draw(true);
  assert.match(open, /aria-label="收起WoW"[^>]*aria-expanded="true"/);
  assert.match(open, /Inner Forum/);
  assert.doesNotMatch(open, /hidden=""/);
});

test('favorite and home-hot states are independent and pending favorite work is disabled', () => {
  const html = render(true, false, true);
  assert.match(html, /aria-label="取消论坛收藏：Long Forum Name"[^>]*aria-pressed="true"[^>]*disabled=""/);
  assert.match(html, /aria-label="添加到首页热门：Long Forum Name"[^>]*aria-pressed="false"/);
  const hot = render(false, true, false, true);
  assert.match(hot, /aria-label="收藏论坛：Long Forum Name"[^>]*disabled=""/);
  assert.match(hot, /aria-label="移出首页热门：Long Forum Name"[^>]*aria-pressed="true"/);
});

const catalog = { updatedAt: Date.now(), categories: [
  { id: 'other', name: '网事杂谈', sections: [{ id: 'other:0', name: '网事杂谈', boards: [{ id: '-7', name: 'Chat', aliases: [] }] }] },
  { id: 'wow', name: '魔兽世界', sections: [
    { id: 'wow:0', name: '魔兽世界', boards: [{ id: '7', name: 'Azeroth', aliases: [] }] },
    { id: 'wow:1', name: '职业讨论区', boards: [{ id: '184', name: 'Paladin', aliases: [] }] },
  ] },
] };
const renderPage = (entry: string) => {
  stored.set('nreader_forum_catalog_v1', JSON.stringify(catalog));
  stored.set('nreader_hot_boards', JSON.stringify([{ id: '900', name: 'Existing Custom Hot Board' }]));
  return renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: [entry] },
    React.createElement(SettingsProvider, null, React.createElement(ForumDirectory)),
  ));
};

test('the first tab reuses the original favorites and hot-board page followed by official category tabs', () => {
  const html = renderPage('/forums?category=all');
  assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>收藏\/热门<\/button>/);
  assert.ok(html.indexOf('>收藏/热门</button>') < html.indexOf('>网事杂谈</button>'));
  assert.ok(html.indexOf('>网事杂谈</button>') < html.indexOf('>魔兽世界</button>'));
  assert.match(html, />我的收藏<\/h2>/);
  assert.match(html, />热门板块<\/h2>/);
  assert.match(html, /Existing Custom Hot Board/);
  assert.match(html, /href="\/forums\?category=other"/);
});

test('category tabs show list rows and collapsible subgroups rather than a board grid', () => {
  for (const path of ['/forums?category=wow', '/?category=wow']) {
    const html = renderPage(path);
    assert.match(html, /role="tab"[^>]*aria-selected="true"[^>]*>魔兽世界<\/button>/);
    assert.match(html, /data-forum-id="7"/);
    assert.match(html, /aria-label="展开职业讨论区"[^>]*aria-expanded="false"/);
    assert.doesNotMatch(html, /grid-cols|data-forum-id="184"|Existing Custom Hot Board/);
  }
});
