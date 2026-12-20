// 실제 브라우저에서 학습, 중단, 오답, 질문과 기록 이전을 검증한다.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import data from '../web/src/data/content.json' with { type: 'json' };

const server = process.env.CHECK_URL ? null : await preview({ preview: { port: 4174, strictPort: true } });
const url = process.env.CHECK_URL || server.resolvedUrls.local[0];
let browser;
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' });
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('response', res => { if (res.status() >= 400) errors.push(res.url()); });
  const click = selector => page.locator(selector).first().click();
  const go = name => click('[href="#' + name + '"]');
  const text = value => page.getByText(value, { exact: false }).first().waitFor();
  const start = async kind => {
    if (!await page.locator('.landscapes').isVisible()) await go('home');
    await click('[data-mode="' + kind + '"]');
    if (['hiragana','katakana','matching','choice'].includes(kind)) await click('[data-level="1"]');
    await page.locator('#prompt').waitFor();
  };
  const answer = async value => {
    const before = await page.locator('#position').textContent();
    await page.locator('#romaji').fill(value);
    await page.locator('#romaji').press('Enter');
    await page.waitForFunction(old => document.getElementById('position')?.textContent !== old, before);
  };
  assert.equal((await page.goto(url)).status(), 200);
  await page.getByRole('heading', { name: '히라가나' }).waitFor();
  for (const width of [360, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  await start('hiragana');
  await page.locator('#romaji').press('Enter');
  await text('1 / 20');
  for (let i = 0; i < 19; i++) {
    const symbol = await page.locator('#prompt').innerText();
    await answer(i < 16 ? data.items.find(x => x.kind === 'kana' && x.text === symbol).romaji : 'xxx');
  }
  await text('16 / 20');
  await page.reload();
  await go('history');
  await text('84.2%');
  await go('home');
  await click('[data-mode="hiragana"]');
  assert.equal(await page.locator('[data-level="2"]').isEnabled(), true);
  await go('wrong');
  await click('[data-mode="review"]');
  await text('1 / 3');
  await answer('xxx');
  await page.reload();
  await go('history');
  await text('80.0%');
  for (const mode of ['matching', 'choice', 'particle', 'confusing']) {
    await start(mode);
    await page.keyboard.press('1');
    await text(mode === 'choice' || mode === 'matching' ? '2 / 20' : '2 / 10');
    await page.keyboard.press('Escape');
    await click('#leave');
  }
  await go('reference');
  await text('あ');
  await click('[data-tab="original"]');
  await page.locator('pre').waitFor();
  await go('chat');
  await page.locator('#question').fill('ねこ 뜻 알려줘');
  await page.locator('#question').press('Enter');
  await text('고양이');
  await go('settings');
  const [download] = await Promise.all([page.waitForEvent('download'), click('#backup')]);
  const backup = await download.path();
  await page.locator('#files').setInputFiles({ name: 'backup.json', mimeType: 'application/json',
    buffer: await (await import('node:fs/promises')).readFile(backup) });
  await page.locator('#restore').waitFor();
  await click('#cancel-import');
  await page.locator('#files').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{')});
  await page.locator('[role="alert"]').waitFor();
  await go('history');
  await text('16 / 20');
  assert.deepEqual(errors, []);
  console.log('학습·중단·해금·오답·질문·자료·백업 검사 통과', url);
} finally {
  await browser?.close();
  await server?.close();
}
