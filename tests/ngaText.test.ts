import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeNgaText } from '../src/utils/ngaText';

test('named and numeric entities become readable text', () => {
  assert.equal(decodeNgaText('&quot;A&amp;B&quot; &apos;C&#039;'), '"A&B" \'C\'');
  assert.equal(decodeNgaText('&#x4E2D;&#25991; &#128512;'), '\u4e2d\u6587 \u{1f600}');
  assert.equal(decodeNgaText('&nbsp;&emsp;&bull;&hellip;'), '\u00a0\u2003\u2022\u2026');
});

test('multiply escaped text is decoded with a fixed depth limit', () => {
  assert.equal(decodeNgaText('&amp;quot;DKP&amp;quot;'), '"DKP"');
  assert.equal(decodeNgaText('&amp;amp;#x1F600;'), '\u{1f600}');
  assert.equal(decodeNgaText('&amp;amp;amp;amp;quot;'), '&quot;');
});

test('Symbol-font bullets become portable Unicode bullets', () => {
  for (const bullet of ['&#61623;', '&amp;#61623;', '&#xf0b7;', '\uf0b7']) {
    assert.equal(decodeNgaText(`${bullet} BOSS`), '\u2022 BOSS');
  }
  assert.equal(decodeNgaText('\ue001'), '\ue001');
});

test('ordinary text, unknown entities and unescaped URL parameters remain unchanged', () => {
  const text = 'R&D < 10 &notAnEntity; &quot https://example.com/?id=1&copy=2';
  assert.equal(decodeNgaText(text), text);
  assert.equal(decodeNgaText(null), '');
  assert.equal(decodeNgaText(undefined), '');
});

test('invalid numeric references do not crash rendering', () => {
  assert.equal(decodeNgaText('&#0; &#xD800; &#x110000;'), '\ufffd \ufffd \ufffd');
});
