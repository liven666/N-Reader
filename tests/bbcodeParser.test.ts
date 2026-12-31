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

test('NGA guide headings, named fonts, color and mixed case keep their formatting', () => {
  const html = render('[攻略][h][color=royalblue][B]开场[/b][/color][/h][font Courier New][size = 125%]H[sub]2[/sub]O [sup]2[/sup][/SIZE][/font][h][/h]');
  assert.ok(html.includes('[攻略]'));
  assert.match(html, /<h[2-5]\b.*color:royalblue.*<strong[^>]*>开场<\/strong>/);
  assert.match(html, /font-family:Courier New/);
  assert.match(html, /font-size:125%/);
  assert.match(html, /H<sub>2<\/sub>O <sup>2<\/sup>/);
  assert.match(html, /<hr\b/);
  assert.doesNotMatch(html, /\[\/?(?:color|font|size|sub|sup|h|b)\b/i);
});

test('desktop tables preserve header, spans, implicit cell ends, and nested formatting', () => {
  const html = render('[table][tr th][td20]阶段[/td][td colspan=2]技能[/td][/tr]<br/>[tr][td rowspan2]转场[td][b]读条[/b][td]打断[tr][td colspan2][list][*]集合[*]分散[/list][/table]下一段');
  assert.equal(html.match(/<tr\b/g)?.length, 3);
  assert.equal(html.match(/<th\b/g)?.length, 2);
  assert.equal(html.match(/<td\b/g)?.length, 4);
  assert.match(html, /rowspan="2"/i);
  assert.equal(html.match(/colspan="2"/gi)?.length, 2);
  assert.match(html, /<strong[^>]*>读条<\/strong>/);
  assert.equal(html.match(/<li\b/g)?.length, 2);
  assert.match(html, /<\/table>.*下一段/);
  assert.doesNotMatch(html, /\[\/?(?:table|tr|td|list)/i);
});

test('NGA compact links and reply headers show human labels rather than protocol text', () => {
  const html = render('[quote][tid=123]Topic[/tid] [b]Post by [uid=42]作者[/uid] (2026-10-20 11:00):[/b] 原文[/quote][b]Reply to [pid=800,123,2]Reply[/pid] Post by [uid=7]玩家[/uid] (今天):[/b] [tid=123]原帖[/tid][pid=800,123,2]楼层[/pid][fid=-7]版面[/fid][stid=999]合集[/stid]');
  assert.match(html, /@作者/);
  assert.match(html, /@玩家/);
  assert.match(html, /read\.php\?tid=123"/);
  assert.match(html, /read\.php\?tid=123&amp;pid=800&amp;page=2"/);
  assert.match(html, /thread\.php\?fid=-7"/);
  assert.match(html, /thread\.php\?stid=999"/);
  assert.doesNotMatch(html, /Topic|Reply to|Post by|\[\/?(?:pid|fid|stid|tid)/i);
});

test('numbered images, albums, short smiles, media and attachments remain usable', () => {
  const html = render('[urlreplace][url]https://img.nga.cn/attachments[/url][/urlreplace][album=截图][img50].1/mon_202612/a.png[/img][/album][s:1][s::2][attach]./mon_202612/readme.zip[/attach][media=video]https://example.com/movie.mp4[/media]');
  assert.match(html, /src="https:\/\/img\.nga\.cn\/attachments\/mon_202612\/a\.png"/);
  assert.match(html, /width:50%/);
  assert.match(html, /smile\/smile\.gif/);
  assert.match(html, /smile\/mrgreen\.gif/);
  assert.match(html, /href="https:\/\/img\.nga\.cn\/attachments\/mon_202612\/readme.zip"/);
  assert.match(html, /href="https:\/\/example\.com\/movie\.mp4"/);
  assert.doesNotMatch(html, /\[\/?(?:img|attach|urlreplace|album|media)/i);
});

test('encoded markup and NGA layout wrappers render while code samples are untouched', () => {
  const html = render('&amp;#91;b&amp;#93;说明&#x5b;/b&#x5d;[style font 1.2 #aa3311][span aligntable][align right]右侧[/align][/span][/style][code=js][img50]demo[/img][td20]例子[/td][pid=8]Reply[/pid] Post by [uid=9]用户[/uid] (今天):[/code]');
  assert.match(html, /<strong[^>]*>说明<\/strong>/);
  assert.match(html, /text-align:right/);
  assert.match(html, /color:#aa3311/);
  assert.match(html, /<pre[^>]*>\[img50\]demo\[\/img\]\[td20\]例子\[\/td\]\[pid=8\]Reply\[\/pid\] Post by \[uid=9\]用户\[\/uid\] \(今天\):<\/pre>/);
  assert.doesNotMatch(html, /<img|\[\/?(?:style|span|align)\b/);
});

test('unsafe styles, media and links cannot inject HTML, and bracketed prose stays intact', () => {
  const html = render('[讨论]A[技能][font=x;color:red]字体[/font][style background url(https://example.org/x)]文字[/style][iframe]javascript:alert(1)[/iframe][color=bgred]标记[/color][tid=abc]附注[/tid]');
  assert.match(html, /\[讨论\]A\[技能\]/);
  assert.match(html, /background-color:red/);
  assert.ok(html.includes('文字') && html.includes('附注'));
  assert.doesNotMatch(html, /<iframe|href=|font-family:x|url\(|<script/);
});

test('a trailing code sample cannot close earlier cells or change surrounding prose', () => {
  const html = render('[table]\n[tr]\n[td]\n数据\n[/td]\n[/tr]\n[/table][code][td]例子[/td][/code][class=healer] [@玩家]');
  assert.match(html, /<table\b.*<td\b.*数据.*<\/td>.*<\/table>/);
  assert.doesNotMatch(html, /<br/);
  assert.match(html, /<pre[^>]*>\[td\]例子\[\/td\]<\/pre>/);
  assert.ok(html.includes('[class=healer]') && html.includes('@玩家'));
});

test('block boundaries consume one break, keeping intentional blank lines and text in brackets', () => {
  const html = render('[h]开场[/h]<br/>[quote]\n[I am a player] [S rank] [i]备注[/i]\n[/quote]\n\n[b]结束[/b]');
  assert.match(html, /\[I am a player\] \[S rank\] <em[^>]*>备注<\/em>/);
  assert.match(html, /<\/h3><blockquote[^>]*><p /);
  assert.equal(html.match(/<br/g)?.length, 1);
});

test('broken formatting cannot close a quote early or expose duplicate opening markers', () => {
  const html = render('[quote][size=120%]说明[/color][size=110%]第二行[/size]后文[/quote]正文[/b]');
  assert.match(html, /<blockquote\b.*说明.*110%.*第二行.*后文.*<\/blockquote>.*正文/);
  assert.doesNotMatch(html, /\[\/?(?:size|b|color|quote)\b/i);
});

test('bracketed collapse titles and linked thumbnails keep both the image and the destination', () => {
  const html = render('[collapse=[术士] 循环]说明[/collapse][url=https://bbs.nga.cn/read.php?tid=100][img50]./demo.png[/img][/url]');
  assert.match(html, /<button[^>]*>.*\[术士\] 循环/);
  assert.equal(html.match(/<a /g)?.length, 1);
  assert.match(html, /href="https:\/\/bbs.nga.cn\/read.php\?tid=100".*<img .*src="https:\/\/img.nga.cn\/attachments\/demo.png"/);
});
