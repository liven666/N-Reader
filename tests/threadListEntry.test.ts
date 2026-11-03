import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import ThreadListEntry from '../src/components/ThreadListEntry';
import { SettingsProvider } from '../src/contexts/SettingsContext';
import type { Thread } from '../src/services/ngaApi';
import ThreadList from '../src/pages/ThreadList';

const storageDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
before(() => Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: { getItem: (key: string) => key === 'nreader_titleFontSize' ? 'large' : null, setItem: () => {}, removeItem: () => {} },
}));
after(() => {
  if (storageDescriptor) Object.defineProperty(globalThis, 'localStorage', storageDescriptor);
  else delete globalThis.localStorage;
});

const shortcut: Thread = {
  id: '10', boardId: '100', targetBoardId: '200', title: '提问求助',
  author: 'admin', createdAt: '2026-09-30T00:00:00Z', replyCount: 0,
};
const child: Thread = { ...shortcut, id: '20', boardId: '200', targetBoardId: undefined, title: '子板块帖子' };
const renderEntry = (thread = shortcut, groupedThreads?: Thread[], expanded = true) => renderToStaticMarkup(
  React.createElement(MemoryRouter, null,
    React.createElement(SettingsProvider, null,
      React.createElement(ThreadListEntry, {
        thread, groupedThreads, expanded, onToggle: () => {}, onNavigate: () => {},
      }),
    ),
  ),
);

test('regular threads remain links without a disclosure button', () => {
  const html = renderEntry(child);
  assert.match(html, /<a[^>]*id="thread-20"[^>]*href="\/thread\/20"/);
  assert.match(html, /class="text-lg font-medium/);
  assert.doesNotMatch(html, /<button|role="region"/);
});

test('cached thread titles decode entities at render time', () => {
  const html = renderEntry({ ...child, title: 'News &#39;title&#39; &amp;quot;update&amp;quot;' });
  assert.match(html, /News &#x27;title&#x27; &quot;update&quot;/);
  assert.doesNotMatch(html, /&amp;(?:#39|amp|quot);/);
});

test('the disclosure button is separate from the subboard navigation link', () => {
  const html = renderEntry(shortcut, [child]);
  assert.match(html, /aria-label="收起提问求助"[^>]*aria-expanded="true"/);
  assert.match(html, /href="\/board\/200"/);
  assert.match(html, /role="region"/);
  assert.ok(html.indexOf('</button>') < html.indexOf('<a '));
});

test('expanded groups render the original rows without child pagination', () => {
  const html = renderEntry(shortcut, [child]);
  assert.match(html, /aria-label="收起提问求助"[^>]*aria-expanded="true"/);
  assert.match(html, /id="thread-20"[^>]*href="\/thread\/20"/);
  assert.doesNotMatch(html, /加载更多|正在加载/);
  assert.doesNotMatch(html, /hidden=""/);
});

test('shortcuts without original previews remain links without a misleading empty disclosure', () => {
  const html = renderEntry(shortcut, []);
  assert.match(html, /id="thread-10"[^>]*href="\/board\/200"/);
  assert.doesNotMatch(html, /<button|role="region"|暂无帖子|加载更多/);
});

test('collapsed groups hide the original rows without duplicating them', () => {
  const html = renderEntry(shortcut, [child], false);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /role="region"[^>]*hidden=""/);
  assert.equal(html.match(/id="thread-20"/g)?.length, 1);
});

test('collection disclosures link to stid and hide same-forum previews', () => {
  const collection = { ...shortcut, targetBoardId: 't10' };
  const preview = { ...child, boardId: '100', collectionId: 't10' };
  const html = renderEntry(collection, [preview], false);
  assert.match(html, /href="\/board\/t10"/);
  assert.match(html, /aria-expanded="false"/);
  assert.match(html, /role="region"[^>]*hidden=""/);
  assert.equal(html.match(/id="thread-20"/g)?.length, 1);
});

test('child links do not recursively fetch or expand other forums', () => {
  const loop = { ...child, id: '30', targetBoardId: '100', title: '返回上级板块' };
  const html = renderEntry(shortcut, [loop]);
  assert.match(html, /href="\/board\/100"/);
  assert.equal(html.match(/<button/g)?.length, 1);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
});

test('the board page renders unconfigured groups and normal posts without duplicate links', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: { getItem: () => JSON.stringify({
      data: { threads: [shortcut, child, child, { ...child, id: '40', boardId: '100', title: '主板块帖子' }], board: { id: '100', name: '测试板块' }, subBoards: [], hasMore: false },
      page: 1, scrollTop: 0, updatedAt: Date.now(),
    }) },
  });
  try {
    const html = renderToStaticMarkup(React.createElement(MemoryRouter, { initialEntries: ['/board/100'] },
      React.createElement(SettingsProvider, null,
        React.createElement(Routes, null,
          React.createElement(Route, { path: '/board/:id', element: React.createElement(ThreadList) }),
        ),
      ),
    ));
    assert.match(html, /aria-label="收起提问求助"[^>]*aria-expanded="true"/);
    assert.equal(html.match(/href="\/thread\/20"/g)?.length, 1);
    assert.match(html, /主板块帖子/);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'sessionStorage', descriptor);
    else delete globalThis.sessionStorage;
  }
});
