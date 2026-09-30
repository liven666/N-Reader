import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseBBCode } from '../src/utils/bbcodeParser';

const render = (content: string) => renderToStaticMarkup(
  React.createElement(React.Fragment, null, parseBBCode(content)),
);

test('post text decodes quotes and multiply escaped list bullets', () => {
  const html = render('Goals: &quot;DKP&quot;<br/>&amp;#61623; BOSS');
  assert.match(html, /Goals: &quot;DKP&quot;/);
  assert.ok(html.includes('\u2022 BOSS'));
  assert.doesNotMatch(html, /&amp;(?:quot|amp|#61623);/);
});

test('numeric entities and named whitespace survive inline formatting', () => {
  const html = render('[b]&#x4E2D;&#25991;[/b]&nbsp;&emsp;[i]&amp;quot;quoted&amp;quot;[/i]');
  assert.match(html, /<strong[^>]*>\u4e2d\u6587<\/strong>/);
  assert.ok(html.includes('\u00a0\u2003'));
  assert.match(html, /<em[^>]*>&quot;quoted&quot;<\/em>/);
});

test('quotes, collapse titles and dice rolls also decode display text', () => {
  const html = render('[quote]&quot;quoted&quot;[/quote][collapse=More &amp;quot;details&amp;quot;]hidden[/collapse][dices]&lt;10[/dices]');
  assert.match(html, /<blockquote[^>]*>.*&quot;quoted&quot;/);
  assert.match(html, /More &quot;details&quot;/);
  assert.match(html, /&lt;10/);
  assert.doesNotMatch(html, /&amp;(?:quot|amp|lt);/);
});

test('links, image query strings and NGA smiles remain renderable', () => {
  const html = render('[url=https://bbs.nga.cn/read.php?tid=1&amp;page=2]A &amp; B[/url][img]https://img.nga.cn/attachments/test.png?x=1&amp;amp;y=2[/img][s:ac:\u54ed\u7b11]');
  assert.match(html, /href="https:\/\/bbs\.nga\.cn\/read\.php\?tid=1&amp;page=2"/);
  assert.match(html, />A &amp; B<\/a>/);
  assert.match(html, /src="https:\/\/img\.nga\.cn\/attachments\/test\.png\?x=1&amp;y=2"/);
  assert.match(html, /src="https:\/\/img4\.nga\.cn\/ngabbs\/post\/smile\/[^\"]+"/);
});

test('decoded HTML stays text instead of becoming active markup', () => {
  const html = render('&lt;img src=x onerror=alert(1)&gt;&amp;lt;script&amp;gt;alert(1)&amp;lt;/script&amp;gt;');
  assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /<(?:img|script)\b/);
});

test('escaped HTML line breaks remain literal while NGA line breaks still split paragraphs', () => {
  const html = render('literal &lt;br&gt;<br/>next\nlast');
  assert.match(html, /literal &lt;br&gt;<\/p>/);
  assert.equal(html.match(/<p /g)?.length, 3);
});
