import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDisplay } from '../src/contexts/display';
import { translator } from '../src/i18n';

test('system language maps simplified and traditional Chinese to simplified, otherwise English', () => {
  for (const language of ['zh', 'zh-CN', 'zh-SG', 'zh-Hans-CN', 'zh-TW', 'zh-Hant', 'zh-HK', 'zh-Hant-MO', 'zh_TW']) {
    assert.equal(resolveDisplay('system', 'system', { dark: true, language }).locale, 'zh-CN', language);
  }
  for (const language of ['en-US', 'fr', 'ja-JP', 'de-CH', 'ko-KR', '']) {
    assert.equal(resolveDisplay('system', 'system', { dark: true, language }).locale, 'en', language);
  }
});

test('theme and language overrides are independent', () => {
  const device = { dark: true, language: 'zh-Hant' };
  assert.deepEqual(resolveDisplay('light', 'system', device), { dark: false, locale: 'zh-CN' });
  assert.deepEqual(resolveDisplay('system', 'en', device), { dark: true, locale: 'en' });
  assert.deepEqual(resolveDisplay('dark', 'zh-CN', { dark: false, language: 'fr' }), { dark: true, locale: 'zh-CN' });
});

test('only UI text is formatted, including messages with variable content', () => {
  const { t, feedback } = translator('en');
  assert.equal(t('回复 {0} · 第 {1} 楼', '收藏帖子 {1}', 12), 'Reply to 收藏帖子 {1} · #12');
  assert.equal(feedback('连续签到 3 天 · 累计签到 19 天'), 'Streak: 3 days · Total: 19 days');
  assert.equal(feedback('连续签到 1 天'), 'Streak: 1 day');
  assert.equal(feedback('NGA 自定义消息'), 'NGA 自定义消息');
});
