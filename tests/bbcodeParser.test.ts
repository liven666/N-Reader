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

test('size tags still render when they wrap bold text and several lines', () => {
  const html = render('[size=130%][b]First question[/b]\nSecond line[/size]');
  assert.match(html, /font-size:130%/);
  assert.match(html, /<strong[^>]*>First question<\/strong>/);
  assert.ok(html.includes('Second line'));
  assert.doesNotMatch(html, /\[\/?(?:size|b)\b/);
});

test('NGA lists render implicit items, nested markup and paragraphs after the list', () => {
  const html = render('[list][*]Europe [b]18:00[/b]\n[*]America [size=130%]13:00[/size][*]Korea[/list]\nAfter');
  assert.match(html, /<ul\b/);
  assert.equal(html.match(/<li\b/g)?.length, 3);
  assert.match(html, /<strong[^>]*>18:00<\/strong>/);
  assert.match(html, /font-size:130%/);
  assert.ok(html.indexOf('</ul>') < html.indexOf('After'));
  assert.doesNotMatch(html, /\[(?:\/?list|\*)\]/);
});

test('ordered and nested lists stay inside their parent list items', () => {
  const html = render('[list=1][*]One[list][*]Child A[*]Child B[/list][*]Two[/list]');
  assert.equal(html.match(/<ol\b/g)?.length, 1);
  assert.equal(html.match(/<ul\b/g)?.length, 1);
  assert.equal(html.match(/<li\b/g)?.length, 4);
  assert.doesNotMatch(html, /\[\/?list|\[\*\]/);
});

test('case-insensitive tags, alignment and nested quotes render without literal BBCode', () => {
  const html = render('[QUOTE][quote][B]Inner[/B][/quote][size=130%][align=center]Outer[/align][/size][/QUOTE]');
  assert.equal(html.match(/<blockquote\b/g)?.length, 2);
  assert.match(html, /text-align:center/);
  assert.doesNotMatch(html, /\[\/?(?:quote|size|align|b)\b/i);
});

test('unclosed formatting does not swallow later text and unsafe URLs remain inert', () => {
  const html = render('[b]Unclosed\nstill visible [url=javascript:alert(1)]bad[/url]');
  assert.ok(html.includes('Unclosed') && html.includes('still visible') && html.includes('bad'));
  assert.doesNotMatch(html, /href="(?:javascript|data):/i);
});

test('code examples keep their literal BBCode and standalone list markers remain readable', () => {
  const code = render('[code][b]literal[/b]\n[url=https://example.com]example[/url][/code]');
  assert.match(code, /<pre[^>]*>\[b\]literal\[\/b\]/);
  assert.doesNotMatch(code, /<strong|<a\b/);
  assert.ok(render('[*]Loose item').includes('\u2022 '));
});
