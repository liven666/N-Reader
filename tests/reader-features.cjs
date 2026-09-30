const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('playwright');

const base = process.env.READER_URL || 'http://127.0.0.1:3000';
const screenshotDir = '/tmp/nreader-features-qa';
const longName = '魔兽世界经典怀旧服圣骑士职业交流专区';
const heading = '关于魔兽世界新版本的装备搭配与副本攻略，这是一条需要完整展示的长标题';
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

(async () => {
  fs.mkdirSync(screenshotDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, channel: 'chrome' });
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  await context.addInitScript(() => {
    localStorage.setItem('nreader_uid', '1');
    localStorage.setItem('nreader_cid', 'test-only-not-a-real-cookie');
    localStorage.setItem('nreader_auth_verified', 'true');
  });
  let unionSelected = true;
  let collectionSelected = false;
  let failSelection = false;
  let slowNextPage = false;
  let failAuthor = false;
  const thread = (index, tid = 100 + index) => ({ tid, fid: 843, subject: `${heading} ${index}`, author: '测试作者', replies: 100, postdate: 1770000000 });
  const post = (floor, owner) => ({ pid: floor, tid: 100, lou: floor, authorid: owner ? 42 : 7, content: `${owner ? '楼主内容' : '其他读者内容'} ${floor}<br/>段落内容。`.repeat(5), postdate: '2026-09-30 10:00', score: 0 });
  await context.route('**/api/nga', async route => {
    const request = route.request().postDataJSON();
    const url = new URL(request.url);
    requests.push(request);
    const query = url.searchParams;
    const currentPage = Number(query.get('page') || 1);
    let result;
    if (query.get('__lib') === 'user_option' && query.get('__act') === 'set') {
      if (failSelection) result = { error: ['保存失败，请重试'] };
      else {
        if (request.postData.info === 'add_to_allow_union_fids') unionSelected = query.has('add');
        else collectionSelected = query.has('del');
        result = { data: { 0: 'ok' } };
      }
    } else if (query.get('__lib') === 'forum_favor2') {
      result = { data: { 0: [
        { fid: 843, name: longName }, { fid: -7, name: '网事杂谈' },
        { fid: 436, name: '消费电子与数码硬件讨论' }, { fid: 414, name: '游戏综合讨论' },
      ] } };
    } else if (url.pathname === '/read.php') {
      if (query.get('tid') === '99') result = { data: { __T: { subject: '板头帖', authorid: 42 }, __R: [{ pid: 0, authorid: 42, lou: 0, content: '[table][tr][td][b]版规与攻略[/b][/td][td][url=/read.php?tid=100]职业攻略索引[/url][/td][/tr][/table]' }] } };
      else if (query.has('authorid')) {
        if (failAuthor) result = { error: ['楼主内容暂不可用'] };
        else result = { data: { __T: { subject: heading, authorid: 42, replies: 100 }, __U: { 42: { username: '楼主' } }, __R: currentPage === 1 ? [post(0, true), post(40, true)] : [post(99, true)], __ROWS: 3, __R__ROWS_PAGE: 2 } };
      } else {
        if (slowNextPage && currentPage === 2) await sleep(650);
        result = { data: { __T: { subject: heading, authorid: 42, replies: 100 }, __U: { 42: { username: '楼主' }, 7: { username: '其他读者' } }, __R: Array.from({ length: 20 }, (_, index) => post((currentPage - 1) * 20 + index, index === 0 && currentPage === 1)), __ROWS: 101, __R__ROWS_PAGE: 20 } };
      }
    } else if (url.pathname === '/thread.php') {
      const isMain = query.get('fid') === '843';
      result = { data: {
        __F: isMain ? { name: longName, info: '[b]板块公告[/b]', topped_topic: 99, sub_forums: {
          436: [436, '装备与硬件', '硬件讨论', 0, unionSelected ? 7 : 3],
          t123: [123, '职业攻略合集', '攻略汇总', 456, collectionSelected ? 542 : 538],
          414: [414, '游戏综合', '', 0, 0],
        } } : { name: query.has('stid') ? '职业攻略合集' : '其他板块' },
        __T: Array.from({ length: 20 }, (_, index) => thread(index, currentPage === 1 ? 100 + index : 200 + index)), __ROWS: 40, __T__ROWS_PAGE: 20,
      } };
    } else result = { data: {} };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(result) }).catch(() => {});
  });

  try {
    await page.goto(base);
    await page.getByRole('heading', { name: longName, exact: true }).waitFor();
    const image = page.locator('a[href="/board/843"] img').first();
    await image.waitFor();
    assert.match(await image.getAttribute('src'), /img4\.nga\.cn/);
    const titleLayout = await page.getByRole('heading', { name: longName, exact: true }).evaluate(el => ({
      whiteSpace: getComputedStyle(el).whiteSpace, height: el.clientHeight, line: parseFloat(getComputedStyle(el).lineHeight),
      clipped: el.scrollHeight > el.clientHeight + 1,
    }));
    assert.equal(titleLayout.whiteSpace, 'normal');
    assert.ok(titleLayout.height > titleLayout.line);
    assert.equal(titleLayout.clipped, false);
    await page.screenshot({ path: `${screenshotDir}/home-393.png` });
    console.log('Home passed');

    await page.getByRole('link', { name: longName, exact: true }).click();
    await page.locator('#thread-100').waitFor();
    assert.equal(await page.getByRole('button', { name: '板头与公告' }).count(), 0);
    assert.equal(await page.getByRole('button', { name: /^子板块/ }).count(), 0);
    const infoButton = await page.getByRole('link', { name: '板块信息', exact: true }).boundingBox();
    const refreshButton = await page.getByRole('button', { name: '刷新板块', exact: true }).boundingBox();
    assert.ok(infoButton.x < refreshButton.x, 'info entry is left of refresh');
    await page.getByRole('link', { name: '板块信息', exact: true }).click();
    await page.waitForURL('**/board/843/info');
    await page.getByText('版规与攻略', { exact: true }).waitFor();
    console.log('Header passed');
    assert.equal(await page.locator('#board-header-content').getByText('[table]').count(), 0);
    await page.getByRole('link', { name: '职业攻略索引' }).click();
    await page.waitForURL('**/thread/100');
    await page.locator('#post-0').waitFor();
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.waitForURL('**/board/843/info');
    assert.equal(await page.getByRole('button', { name: '板头与公告' }).getAttribute('aria-expanded'), 'true');
    await page.getByRole('checkbox', { name: '显示职业攻略合集的主题' }).check();
    await page.waitForFunction(() => document.querySelector('[aria-label="显示职业攻略合集的主题"]')?.checked);
    assert.equal(collectionSelected, true);
    await page.getByRole('checkbox', { name: '显示装备与硬件的主题' }).uncheck();
    await page.waitForFunction(() => document.querySelector('[aria-label="显示装备与硬件的主题"]')?.checked === false);
    assert.equal(unionSelected, false);
    failSelection = true;
    await page.getByRole('checkbox', { name: '显示装备与硬件的主题' }).click();
    await page.getByRole('alert').filter({ hasText: '保存失败' }).waitFor();
    assert.equal(await page.getByRole('checkbox', { name: '显示装备与硬件的主题' }).isChecked(), false);
    failSelection = false;
    await page.getByRole('link', { name: /职业攻略合集/ }).click();
    await page.waitForURL('**/board/t123');
    await page.getByRole('heading', { name: '职业攻略合集' }).waitFor();
    assert.ok(requests.some(item => item.url.includes('stid=123') && !item.url.includes('fid=')));
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.getByText('版规与攻略', { exact: true }).waitFor();
    await page.screenshot({ path: `${screenshotDir}/board-393.png` });
    console.log('Subforums passed');

    await page.locator('nav').getByRole('link', { name: '我的', exact: true }).click();
    await page.getByRole('group', { name: '帖子标题字号' }).getByRole('button', { name: '大', exact: true }).click();
    await page.reload();
    assert.equal(await page.getByRole('group', { name: '帖子标题字号' }).getByRole('button', { name: '大', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await page.evaluate(() => localStorage.getItem('nreader_fontSize')), 'medium');
    await page.getByRole('group', { name: '帖子标题字号' }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${screenshotDir}/settings-393.png` });
    const githubLink = page.getByRole('link', { name: '查看 N-Reader GitHub 项目' });
    await githubLink.scrollIntoViewIfNeeded();
    assert.equal(await githubLink.getAttribute('href'), 'https://github.com/liven666/N-Reader');
    await page.screenshot({ path: `${screenshotDir}/profile-footer-393.png` });
    console.log('Settings passed');
    await page.goto(`${base}/following`);
    await page.locator('h2').first().waitFor();
    assert.equal(await page.locator('h2').first().evaluate(el => getComputedStyle(el).fontSize), '18px');
    await page.goto(`${base}/?q=${encodeURIComponent('魔兽')}`);
    await page.locator('a[href="/thread/100"] h2').waitFor();
    assert.equal(await page.locator('a[href="/thread/100"] h2').evaluate(el => getComputedStyle(el).fontSize), '18px');
    await page.locator('a[href="/thread/103"]').click();
    await page.locator('#post-0').waitFor();
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.getByPlaceholder('搜索板块或帖子...').waitFor();
    assert.equal(await page.getByPlaceholder('搜索板块或帖子...').inputValue(), '魔兽');
    await page.locator('a[href="/thread/103"]').waitFor();
    await page.goto(`${base}/board/843`);
    await page.locator('#thread-100 h2').waitFor();
    assert.equal(await page.locator('#thread-100 h2').evaluate(el => getComputedStyle(el).fontSize), '18px');
    await page.locator('#thread-106').scrollIntoViewIfNeeded();
    const scrollBefore = await page.locator('.reader-scroll').evaluate(el => el.scrollTop);
    await page.locator('#thread-106').click();
    await page.locator('#post-0').waitFor();
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.locator('#thread-106').waitFor();
    assert.ok(Math.abs(await page.locator('.reader-scroll').evaluate(el => el.scrollTop) - scrollBefore) < 3, 'board scroll restored');
    await page.getByRole('link', { name: '板块信息', exact: true }).click();
    await page.waitForURL('**/board/843/info');
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.waitForURL('**/board/843');
    await page.locator('#thread-106').waitFor();
    assert.ok(Math.abs(await page.locator('.reader-scroll').evaluate(el => el.scrollTop) - scrollBefore) < 3, 'return from board info restores list position');

    await page.goto(`${base}/thread/100`);
    await page.locator('#post-19').waitFor();
    slowNextPage = true;
    await page.getByRole('button', { name: '加载更多', exact: true }).click();
    await page.getByRole('checkbox', { name: '仅看楼主' }).check();
    await page.locator('#post-40').waitFor();
    await sleep(800);
    assert.equal(await page.locator('#post-21').count(), 0, 'late unfiltered response discarded');
    assert.equal(await page.getByText(/其他读者内容/).count(), 0);
    assert.equal(await page.locator('#post-0 > div').nth(1).evaluate(el => getComputedStyle(el).fontSize), '16px');
    await page.getByRole('button', { name: '加载更多', exact: true }).click();
    await page.locator('#post-99').waitFor();
    assert.equal(await page.getByRole('button', { name: '加载更多', exact: true }).count(), 0);
    assert.ok(requests.some(item => item.url.includes('page=2') && item.url.includes('authorid=42')));
    await page.locator('.reader-scroll').evaluate(el => { el.scrollTop = 0; });
    await page.screenshot({ path: `${screenshotDir}/owner-393.png` });
    await page.getByRole('checkbox', { name: '仅看楼主' }).uncheck();
    await page.locator('#post-19').waitFor();
    assert.ok(await page.getByText(/其他读者内容/).count() > 0);
    failAuthor = true;
    await page.evaluate(() => import('/src/services/ngaApi.ts').then(module => module.clearNgaRuntimeCache()));
    await page.getByRole('checkbox', { name: '仅看楼主' }).check();
    await page.getByText(/楼主内容暂不可用/).waitFor();
    assert.equal(new URL(page.url()).pathname, '/thread/100');
    await page.getByRole('checkbox', { name: '仅看楼主' }).uncheck();
    await page.locator('#post-19').waitFor();

    for (const width of [320, 430, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/', '/profile', '/board/843', '/board/843/info', '/thread/100']) {
        await page.goto(base + path);
        await page.locator('.reader-scroll').waitFor();
        await sleep(150);
        const overflow = await page.evaluate(() => Array.from(document.querySelectorAll('main, .reader-scroll, header')).filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
        assert.deepEqual(overflow, [], `${width}px overflow at ${path}`);
      }
      await page.screenshot({ path: `${screenshotDir}/thread-${width}.png` });
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ passed: true, checked: ['official icons', 'wrapping names', 'board info secondary page', 'subforum selection/rollback', 'collection routing', 'title size persistence', 'body size independence', 'return scroll', 'profile GitHub link', 'owner filter pagination/race/errors', '320/393/430/1280 layout'], screenshots: screenshotDir, requests: requests.length }, null, 2));
  } catch (error) {
    console.error({ url: page.url(), errors });
    await page.screenshot({ path: `${screenshotDir}/failure.png` });
    throw error;
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
