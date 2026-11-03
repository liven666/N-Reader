import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import WebsiteLoginNotice from '../src/components/WebsiteLoginNotice';

const render = (nativeApp: boolean) => renderToStaticMarkup(React.createElement(WebsiteLoginNotice, {
  nativeApp, onClose: () => {}, onManualLogin: () => {},
}));

test('web login explains the actual limitation and offers an enabled manual login action', () => {
  const html = render(false);
  assert.match(html, /<dialog[^>]*aria-labelledby="[^"]+"[^>]*aria-describedby="[^"]+"[^>]*aria-modal="true"/);
  assert.match(html, /当前是网页预览/);
  assert.match(html, /当前网页无法读取 NGA 官网的登录凭证/);
  assert.match(html, /使用 UID\/CID 登录/);
  assert.match(html, /aria-label="关闭登录提示"/);
  assert.doesNotMatch(html, /disabled|<iframe|安装版需要更新/);
});

test('an older native app receives an update notice instead of a misleading browser error', () => {
  const html = render(true);
  assert.match(html, /安装版需要更新/);
  assert.match(html, /当前安装包尚未包含官网登录模块/);
  assert.match(html, /使用 UID\/CID 登录/);
  assert.doesNotMatch(html, /当前是网页预览|当前网页无法读取/);
});
