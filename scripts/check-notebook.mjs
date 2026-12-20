// 학습 노트의 테마, 탐색, 해금과 복습을 분리된 브라우저에서 검사한다.
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import data from '../web/src/data/content.json' with { type:'json' };

const server = process.env.CHECK_URL ? null : await preview({preview:{port:4176,strictPort:true}});
const url = process.env.CHECK_URL || server.resolvedUrls.local[0];
const channel = process.env.CHROME_CHANNEL || 'chrome';
const engine = { firefox, webkit }[channel] || chromium;
let browser;
try {
  browser = await engine.launch(engine===chromium ? {channel} : {});
  const context = await browser.newContext({colorScheme:'dark',viewport:{width:360,height:640}});
  const errors = [];
  context.on('page', p => p.on('pageerror', error => errors.push(error.message)));
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const click = s => page.locator(s).first().click();
  const theme = (p,t) => p.waitForSelector('html[data-theme="'+t+'"]',{timeout:3000});
  const nav = key => click('header a[href="#'+key+'"]');
  const exit = async () => { await click('#exit'); await click('#leave'); };
  const scenarios = {
    async theme() {
      await page.goto(url);
      await theme(page,'dark');
      await page.emulateMedia({colorScheme:'light'});
      await theme(page,'light');
      await nav('settings');
      await click('input[value=dark]');
      await page.reload();
      await theme(page,'dark');
      await page.locator('input[value=dark]:checked').waitFor();
      const other = await context.newPage();
      await other.goto(url+'#settings');
      await other.click('input[value=light]');
      await theme(page,'light');
      await other.click('input[value=system]');
      await page.locator('input[value=system]:checked').waitFor();
      await other.close();
      const isolated = await browser.newPage({colorScheme:'light'});
      await isolated.addInitScript(() => Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}}));
      await isolated.goto(url+'#settings');
      await isolated.click('input[value=dark]');
      await theme(isolated,'dark');
      await isolated.locator('#theme-warning:not(:empty)').waitFor({timeout:3000});
      await isolated.close();
    },
    async study() {
      await page.goto(url);
      await page.waitForSelector('.landscapes');
      assert.equal(await page.locator('[data-mode=review]').count(),0);
      await click('[data-quick=hiragana]');
      await page.waitForSelector('#romaji');
      assert.ok(!await page.isVisible('header'));
      await page.fill('#romaji','shi');
      await page.emulateMedia({colorScheme:'dark'});
      await theme(page,'dark');
      assert.equal(await page.inputValue('#romaji'),'shi');
      await page.emulateMedia({colorScheme:'light'});
      await theme(page,'light');
      await page.keyboard.press('Escape');
      await click('dialog .outline');
      assert.equal(await page.inputValue('#romaji'),'shi');
      assert.ok(await page.locator('#romaji').evaluate(el => el===document.activeElement));
      const input = await page.locator('#romaji').elementHandle();
      for (let n=1; n<=19; n++) {
        const prompt = await page.innerText('#prompt');
        const answer = data.items.find(i=>i.kind==='kana' && i.text===prompt).romaji;
        await input.fill(n<=16 ? answer : 'xxx');
        await input.press('Enter');
        await page.waitForFunction(n => document.querySelector('#position')?.textContent !== n+' / 20',n);
      }
      await page.waitForSelector('.result');
      for (const s of ['Lv.2','80.0%','84.2%','19','xxx']) assert.ok((await page.innerText('.result')).includes(s),s);
      await click('#next-level');
      await exit();
      await page.waitForSelector('.landscapes');
      const review = page.locator('[data-mode=review]');
      assert.match(await review.innerText(),/3문제/);
      assert.ok(await review.evaluate(el=>el.getBoundingClientRect().bottom <= document.querySelector('nav').getBoundingClientRect().top));
      await review.click();
      await page.getByText('1 / 3',{exact:true}).waitFor();
      await exit();
      await click('[data-mode=hiragana]');
      await click('[data-level="1"]');
      await exit();
      await page.waitForSelector('[data-level="1"]:focus');
    },
    async conflicts() {
      // 미리보기 뒤 다른 탭에서 추가로 제출하면 최신 비교와 재백업을 요구한다.
      const home = await context.newPage();
      home.setDefaultTimeout(5000);
      await home.goto(url);
      await home.click('[data-quick=katakana]');
      const submitWrong = async n => {
        await home.fill('#romaji','xxx');
        await home.press('#romaji','Enter');
        await home.getByText(n+' / 20',{exact:true}).waitFor();
      };
      await submitWrong(2);
      await page.goto(url+'#settings');
      const download = page.waitForEvent('download');
      await click('#backup');
      await page.setInputFiles('#files',{
        name:'copy.json',mimeType:'application/json',buffer:await readFile(await (await download).path()),
      });
      await click('#before-restore');
      await submitWrong(3);
      await click('#restore');
      await click('#confirm-restore');
      await page.waitForSelector('[role=alert]');
      assert.ok(await page.isDisabled('#restore'),'새 비교표에서 다시 백업해야 합니다.');
      const counts = await page.locator('tbody tr:nth-child(2) td').allTextContents();
      assert.equal(Number(counts[0]),Number(counts[1])+1);
      await home.close();
    },
    async navigation() {
      await page.goto(url);
      await click('[data-quick=katakana]');
      await page.waitForSelector('#romaji');
      const length = await page.evaluate(()=>history.length);
      for(let n=1;n<=3;n++) {
        await page.fill('#romaji','xx');
        await page.press('#romaji','Enter');
        await page.waitForFunction(n => document.querySelector('#position')?.textContent!==n+' / 20',n);
      }
      await click('#again');
      await page.waitForSelector('#romaji');
      assert.equal(await page.evaluate(()=>history.length),length);
      await page.goBack();
      await click('dialog .outline');
      await exit();
      await click('[data-mode=review]');
      await page.waitForSelector('#romaji');
      const other = await context.newPage();
      await other.goto(url+'#wrong');
      await other.click('#clear');
      await other.click('#confirm-clear');
      await other.waitForSelector('.empty');
      await other.close();
      await exit();
      await page.waitForSelector('main h1:focus');
    },
    async reference() {
      await page.goto(url+'#reference/katakana/basic');
      await page.waitForSelector('[data-tab=katakana][aria-current]');
      await page.selectOption('#jump','combo');
      await page.waitForURL('**/#reference/katakana/combo');
      await page.goBack();
      await page.waitForSelector('#jump');
      await page.waitForFunction(()=>document.querySelector('#jump')?.value==='basic');
      assert.equal(await page.locator('.kana-grid b').count(),104);
      await nav('chat');
      await page.waitForSelector('#question');
      assert.equal(await page.locator('[data-ask]').count(),9);
    },
  };
  for(const [name,check] of Object.entries(scenarios)) {
    if (process.argv[2] && name!==process.argv[2]) continue;
    await check();
    console.log(channel,name,'통과');
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser?.close();
  await server?.close();
}
