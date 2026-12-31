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
  const context = await browser.newContext({ locale: 'zh-CN', viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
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
  let failJump = false;
  let failSearch = false;
  const thread = (index, tid = 100 + index) => ({ tid, fid: 843, subject: `${heading} ${index}`, author: '测试作者', replies: 100, postdate: 1770000000 });
  const post = (floor, owner) => ({ pid: floor, tid: 100, lou: floor, authorid: owner ? 42 : 7, content: `${owner ? '楼主内容' : '其他读者内容'} ${floor}<br/>段落内容。`.repeat(5), postdate: '2026-09-30 10:00', score: 0 });
  await context.route('**/api/nga', async route => {
    const request = route.request().postDataJSON();
    const url = new URL(request.url);
    requests.push(request);
    const query = url.searchParams;
    const currentPage = Number(query.get('page') || request.postData?.page || 1);
    let result;
    if (url.pathname.endsWith('/bbs_index_data.js')) {
      result = { all: {
        other: { name: '网事杂谈', content: [{ content: [{ fid: -7, name: '网事杂谈' }] }] },
        wow: { name: '魔兽世界', content: [{ name: '职业区', content: [{ fid: 432, name: '圣骑士' }] }] },
      } };
    } else if (query.get('__lib') === 'noti') {
      result = { data: [{ 0: [{ 2: '测试作者', 5: '回复内容', 6: 100, 7: 42, 9: 1770000000, 10: 3 }] }] };
    } else if (query.get('__lib') === 'message') {
      result = query.get('action') === 'list' ? { data: { 0: [{ mid: 12, subject: '历史私信', time: 1770000000 }] } }
        : { data: [{ subject: '历史私信', content: '已打开会话', author: '测试作者' }] };
    } else if (query.get('__lib') === 'check_in') {
      result = { data: [{ uid: 1, last_day: 99, now_day: 99, continued: 1, sum: 19 }] };
    } else if (url.pathname === '/post.php') {
      result = { error: ['模拟发送失败'] };
    } else if (query.get('__lib') === 'user_option' && query.get('__act') === 'set') {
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
      else if (query.get('tid') === '777') {
        const content = [
          '[h][b]技能安排[/b][/h]',
          '[quote][tid=100]Topic[/tid] [b]Post by [uid=7]团长[/uid] (今天):[/b] 注意站位[/quote]',
          '[table][tr th][td]阶段[td]技能[td]时间[td]目标[td]处理[td]备注[tr][td]P1[td]分担[td]15秒[td]全团[td]集合[td]开盾[/table]',
          '[collapse=详细步骤][list][*]先集合[*]再分散[/list][img50]./demo.png[/img][/collapse]',
          '[tid=100]查看原帖[/tid]',
        ].join('<br/>');
        result = { data: {
          __T: { subject: '副本攻略', authorid: 42, replies: 1 }, __U: { 42: { username: '楼主' }, 7: { username: '团长' } },
          __R: [{ ...post(0, true), tid: 777, content }, { ...post(1, false), tid: 777, content: '[font=Arial]范围 20m[sup]2[/sup][/font]' }],
          __ROWS: 2, __R__ROWS_PAGE: 20,
        } };
      } else if (failJump && currentPage === 3) result = { error: ['模拟跳页失败'] };
      else if (query.has('authorid')) {
        if (failAuthor) result = { error: ['楼主内容暂不可用'] };
        else result = { data: { __T: { subject: heading, authorid: 42, replies: 100 }, __U: { 42: { username: '楼主' } }, __R: currentPage === 1 ? [post(0, true), post(40, true)] : [post(99, true)], __ROWS: 3, __R__ROWS_PAGE: 2 } };
      } else {
        if (slowNextPage && currentPage === 2) await sleep(650);
        result = { data: { __T: { subject: heading, authorid: 42, replies: 100 }, __U: { 42: { username: '楼主' }, 7: { username: '其他读者' } }, __R: Array.from({ length: 20 }, (_, index) => post((currentPage - 1) * 20 + index, index === 0 && currentPage === 1)), __ROWS: 101, __R__ROWS_PAGE: 20 } };
      }
    } else if (url.pathname === '/thread.php' && failSearch && currentPage === 2 && request.postData?.key) {
      result = { error: ['模拟翻页失败'] };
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
    await page.getByText('魔兽世界', { exact: true }).waitFor();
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
    await page.getByRole('button', { name: '编辑热门板块' }).click();
    await page.getByRole('button', { name: '编辑：国际新闻' }).click();
    const editor = page.getByRole('dialog', { name: '编辑热门板块' });
    await editor.getByRole('textbox', { name: '描述' }).fill('未保存');
    await page.goBack();
    await editor.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: '编辑：国际新闻' }).click();
    assert.notEqual(await editor.getByRole('textbox', { name: '描述' }).inputValue(), '未保存');
    await page.setViewportSize({ width: 320, height: 360 });
    await editor.getByRole('textbox', { name: '描述' }).fill('自定义描述');
    await editor.getByRole('button', { name: '保存', exact: true }).click();
    await page.setViewportSize({ width: 393, height: 852 });
    await page.getByRole('button', { name: '完成编辑热门板块' }).click();
    await page.getByText('自定义描述').waitFor();
    await page.getByRole('tab', { name: '魔兽世界' }).click();
    await page.getByRole('button', { name: /职业区/ }).click();
    await page.getByRole('button', { name: '添加到首页热门：圣骑士' }).click();
    await page.getByRole('tab', { name: '收藏/热门' }).click();
    await page.locator('a[href="/board/432"]').waitFor();
    await page.reload();
    await page.getByText('自定义描述').waitFor();
    await page.locator('a[href="/board/432"]').waitFor();
    console.log('Mobile editor and custom hot boards passed');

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
    await page.goto(`${base}/search`);
    const searchBox = page.getByRole('searchbox', { name: '搜索板块或帖子' });
    const submitSearch = page.getByRole('button', { name: '搜索', exact: true });
    const searchRequests = () => requests.filter(row => row.postData?.key).map(row => row.postData);
    const history = () => page.evaluate(() => JSON.parse(localStorage.getItem('nreader_search_history') || '[]'));
    await searchBox.fill('   ');
    assert.ok(await submitSearch.isDisabled());
    await searchBox.fill('魔');
    await sleep(550);
    assert.equal(await page.getByText('搜索帖子至少需要两个字').count(), 0);
    await searchBox.fill('魔兽');
    await sleep(650);
    assert.deepEqual(searchRequests(), []);
    assert.deepEqual(await history(), []);
    assert.equal(new URL(page.url()).search, '');
    await searchBox.dispatchEvent('compositionstart');
    await searchBox.press('Enter');
    await searchBox.dispatchEvent('compositionend');
    await sleep(100);
    assert.deepEqual(searchRequests(), []);
    await page.screenshot({ path: screenshotDir + '/search-draft.png' });
    await submitSearch.click();
    await page.locator('a[href="/thread/100"] h2').waitFor();
    assert.deepEqual(searchRequests().map(row => row.key), ['魔兽']);
    assert.deepEqual(await history(), ['魔兽']);
    assert.equal(new URL(page.url()).searchParams.get('q'), '魔兽');
    assert.equal(await page.locator('a[href="/thread/100"] h2').evaluate(el => getComputedStyle(el).fontSize), '18px');
    await page.locator('a[href="/thread/103"]').click();
    await page.locator('#post-0').waitFor();
    await page.getByRole('button', { name: '返回', exact: true }).click();
    await page.getByPlaceholder('搜索板块或帖子...').waitFor();
    assert.equal(await page.getByPlaceholder('搜索板块或帖子...').inputValue(), '魔兽');
    await page.locator('a[href="/thread/103"]').waitFor();
    failSearch = true;
    await page.locator('.reader-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await page.getByText('模拟翻页失败').waitFor();
    assert.equal(await page.locator('a[href="/thread/103"]').count(), 1);
    failSearch = false;
    await page.getByRole('button', { name: '重试' }).click();
    await page.locator('a[href="/thread/200"]').waitFor();
    assert.deepEqual(searchRequests().map(row => row.page), [1, 2, 2]);
    await searchBox.fill('新词');
    await sleep(600);
    assert.equal(searchRequests().length, 3);
    assert.equal(await page.locator('a[href="/thread/200"]').count(), 1);
    assert.deepEqual(await history(), ['魔兽']);
    await page.getByRole('button', { name: '清空搜索' }).click();
    await page.getByRole('button', { name: '魔兽', exact: true }).click();
    assert.equal(await searchBox.inputValue(), '魔兽');
    await sleep(550);
    assert.equal(searchRequests().length, 3);
    await searchBox.fill('  魔兽世界  ');
    await searchBox.press('Enter');
    await page.locator('a[href="/thread/100"]').waitFor();
    assert.deepEqual(searchRequests().slice(3).map(row => row.key), ['魔兽世界']);
    assert.deepEqual(await history(), ['魔兽世界', '魔兽']);
    const nextSearch = page.waitForResponse(response => response.url().endsWith('/api/nga')
      && response.request().postDataJSON()?.postData?.key === '魔兽世界');
    await submitSearch.click();
    await nextSearch;
    await page.locator('a[href="/thread/100"]').waitFor();
    assert.deepEqual(searchRequests().slice(3).map(row => row.key), ['魔兽世界', '魔兽世界']);
    assert.deepEqual(await history(), ['魔兽世界', '魔兽']);
    await page.setViewportSize({ width: 320, height: 690 });
    assert.ok(await submitSearch.isVisible());
    await page.screenshot({ path: screenshotDir + '/search-320.png' });
    await page.setViewportSize({ width: 393, height: 852 });
    console.log('Explicit search submit, IME, history and recovery passed');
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
    await page.reload();
    await page.locator('#post-19').waitFor();
    await page.getByRole('checkbox', { name: '仅看楼主' }).check();
    await page.getByText(/楼主内容暂不可用/).waitFor();
    assert.equal(new URL(page.url()).pathname, '/thread/100');
    await page.getByRole('checkbox', { name: '仅看楼主' }).uncheck();
    await page.locator('#post-19').waitFor();

    await page.goto(base + '/thread/100');
    await page.locator('#post-8').evaluate(el => el.scrollIntoView());
    const floorBefore = await page.locator('#post-8').evaluate(el => el.getBoundingClientRect().top);
    await page.getByRole('checkbox', { name: '仅看楼主' }).check();
    await page.getByText('楼主内容暂不可用').waitFor();
    await page.getByRole('checkbox', { name: '仅看楼主' }).uncheck();
    await page.locator('#post-8').waitFor();
    assert.ok(Math.abs(await page.locator('#post-8').evaluate(el => el.getBoundingClientRect().top) - floorBefore) < 3);
    failJump = true;
    await page.getByRole('button', { name: '跳转页码' }).click();
    await page.getByRole('textbox', { name: '页码' }).fill('3');
    await page.getByRole('button', { name: '跳转', exact: true }).click();
    await page.getByText('模拟跳页失败').waitFor();
    assert.equal(await page.locator('#post-8').count(), 1);
    failJump = false;
    await page.getByRole('button', { name: '重试' }).click();
    await page.locator('#post-40').waitFor();
    assert.equal(await page.locator('#post-8').count(), 0);
    const composer = page.getByRole('textbox', { name: '回复内容' });
    await page.getByRole('button', { name: '说点什么...' }).click();
    await composer.fill('未发送的草稿');
    await page.goBack();
    await composer.waitFor({ state: 'hidden' });
    await page.locator('#post-40').getByRole('button', { name: '回复', exact: true }).click();
    assert.equal(await composer.inputValue(), '');
    await composer.fill('给第 40 楼的回复');
    await page.getByRole('button', { name: '发送', exact: true }).click();
    await page.getByText('模拟发送失败').waitFor();
    assert.equal(await composer.inputValue(), '给第 40 楼的回复');
    assert.equal(requests.filter(req => req.url.includes('/post.php')).length, 1);
    await page.goBack();
    await page.getByRole('button', { name: /草稿：未发送/ }).click();
    assert.equal(await composer.inputValue(), '未发送的草稿');
    await page.screenshot({ path: screenshotDir + '/reply-393.png' });
    await page.goBack();
    await composer.waitFor({ state: 'hidden' });
    console.log('Reader navigation, jump recovery, drafts and reply failure passed');

    await page.goto(base + '/messages');
    await page.getByText('回复：回复内容').click();
    await page.waitForURL('**/thread/100?page=3&pid=42');
    await page.locator('#post-42').waitFor();
    await page.goBack();
    await page.getByRole('button', { name: '短消息' }).click();
    await page.getByText('历史私信').click();
    await page.getByText('已打开会话').waitFor();
    await page.goBack();
    await page.getByRole('dialog').waitFor({ state: 'hidden' });
    assert.equal(await page.getByRole('button', { name: '短消息' }).getAttribute('aria-pressed'), 'true');
    console.log('Inbox and linked reply passed');

    await page.route('https://img.nga.cn/attachments/demo.png', route => route.fulfill({
      path: 'android/app/src/main/res/mipmap-xxxhdpi/n_reader_logo.png', contentType: 'image/png',
    }));
    for (const width of [320, 430]) {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: width === 430 ? 'dark' : 'light' });
      await page.goto(base + '/thread/777');
      const root = page.locator('#post-0');
      await root.getByRole('button', { name: '详细步骤' }).click();
      assert.equal(await root.locator('th').count(), 6);
      assert.equal(await root.locator('li').count(), 2);
      assert.match(await root.locator('blockquote').innerText(), /@团长/);
      assert.equal(await page.locator('#post-1 sup').innerText(), '2');
      assert.doesNotMatch(await root.innerText(), /\[\/?(?:td|tr|table|img|h|quote|pid|tid|uid|list|collapse)/i);
      assert.ok(await root.evaluate(el => el.scrollWidth <= el.clientWidth && el.clientWidth <= window.innerWidth));
      if (width === 320) assert.ok(await root.locator('table').evaluate(table => {
        const scroller = table.parentElement;
        scroller.scrollLeft = 60;
        const moved = scroller.scrollLeft > 0;
        scroller.scrollLeft = 0;
        return moved;
      }), 'wide tables scroll independently');
      const preview = root.getByRole('button', { name: '查看大图' });
      await preview.locator('img').evaluate(img => img.decode());
      await page.screenshot({ path: screenshotDir + '/markup-' + width + '.png' });
      await preview.click();
      const viewer = page.getByRole('dialog');
      await viewer.getByTitle('放大', { exact: true }).click();
      await viewer.getByText('175%').waitFor();
      await viewer.getByTitle('关闭', { exact: true }).click();
      await viewer.waitFor({ state: 'hidden' });
      await root.getByRole('link', { name: '查看原帖' }).click();
      await page.waitForURL('**/thread/100');
    }
    console.log('Mixed post formatting, table overflow, zoom and linked thread passed');

    for (const width of [320, 430, 1280]) {
      await page.emulateMedia({ colorScheme: width === 430 ? 'dark' : 'light' });
      await page.setViewportSize({ width, height: 900 });
      for (const path of ['/', '/profile', '/messages', '/board/843', '/board/843/info', '/thread/100']) {
        await page.goto(base + path);
        await page.locator('.reader-scroll').waitFor();
        await sleep(150);
        const overflow = await page.evaluate(() => Array.from(document.querySelectorAll('main, .reader-scroll, header')).filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.className));
        assert.deepEqual(overflow, [], `${width}px overflow at ${path}`);
        if (path === '/profile') await page.screenshot({ path: screenshotDir + '/profile-' + width + '.png' });
      }
      const reply = page.getByRole('button', { name: '回复', exact: true }).first();
      assert.ok(await reply.evaluate(el => {
        const range = document.createRange();
        range.selectNodeContents(el.lastChild);
        return range.getClientRects().length === 1 && el.clientWidth >= el.scrollWidth;
      }), 'reply stays on one line at ' + width);
      await page.screenshot({ path: `${screenshotDir}/thread-${width}.png` });
    }
    await page.setViewportSize({ width: 320, height: 780 });
    await page.goto(base + '/profile');
    const choice = (name, label) => page.getByRole('group', { name, exact: true })
      .getByRole('button', { name: label, exact: true });
    const display = async (lang, dark) => {
      await page.waitForFunction(([lang, dark]) => document.documentElement.lang === lang &&
        document.documentElement.classList.contains('dark') === dark, [lang, dark]);
      assert.equal(await page.locator('html').evaluate(el => getComputedStyle(el).colorScheme), dark ? 'dark' : 'light');
      const [r, g, b] = await page.locator('.reader-page').evaluate(el => {
        // Normalize both RGB and Tailwind OKLCH colors to rendered sRGB channels.
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.fillStyle = getComputedStyle(el).backgroundColor;
        ctx.fillRect(0, 0, 1, 1);
        return Array.from(ctx.getImageData(0, 0, 1, 1).data);
      });
      if (dark) assert.ok(Math.max(r, g, b) < 35);
      else assert.deepEqual([r, g, b], [255, 253, 246]);
    };
    const setSystemLanguage = language => page.evaluate(value => {
      Object.defineProperty(navigator, 'language', { value, configurable: true });
      window.dispatchEvent(new Event('languagechange'));
    }, language);
    await choice('外观', '跟随系统').waitFor();
    await display('zh-CN', false);
    await page.emulateMedia({ colorScheme: 'dark' });
    await display('zh-CN', true);
    await choice('外观', '浅色').click();
    await setSystemLanguage('zh-Hant-TW');
    await display('zh-CN', false);
    await setSystemLanguage('fr-FR');
    await display('en', false);
    await choice('Language', 'English').click();
    await choice('Appearance', 'Dark').click();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.reload();
    await choice('Language', 'English').waitFor();
    await display('en', true);
    assert.equal(await choice('Appearance', 'Dark').getAttribute('aria-pressed'), 'true');
    assert.equal(await choice('Language', 'English').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await page.locator('[role=group] button').evaluateAll(nodes =>
      nodes.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent)), []);
    await page.screenshot({ path: screenshotDir + '/settings-en-dark.png' });
    await page.goto(base + '/messages');
    await page.getByText('Reply: 回复内容', { exact: true }).waitFor();
    await page.getByText('测试作者 replied to you', { exact: true }).waitFor();
    await page.goto(base + '/thread/100');
    await page.getByRole('heading', { name: heading }).waitFor();
    await page.getByRole('button', { name: 'Reply', exact: true }).first().click();
    await page.getByRole('textbox', { name: 'Reply text' }).waitFor();
    await page.screenshot({ path: screenshotDir + '/reply-en-dark.png' });
    await page.goto(base + '/profile');
    await choice('Appearance', 'System').click();
    await display('en', false);
    await choice('Language', 'System').click();
    await display('zh-CN', false);
    await choice('界面语言', '简体中文').click();
    await setSystemLanguage('ja-JP');
    await display('zh-CN', false);
    await choice('界面语言', '跟随系统').click();
    await display('en', false);
    await page.screenshot({ path: screenshotDir + '/settings-en-light.png' });
    console.log('System changes, overrides, persistence, English UI and original content passed');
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
