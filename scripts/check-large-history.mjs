// 대용량 복원과 결과 직후의 첫 클릭을 실제 브라우저에서 검사한다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import data from '../web/src/data/content.json' with { type: 'json' };

function fixture(count) {
  const shared = {mode:'romaji:hiragana:level1', script:'hiragana', createdAt:'2026-12-01T12:00:00'};
  return {
    format:'kana-trainer', schemaVersion:1, contentVersion:data.version, exportedAt:new Date().toISOString(),
    wrongClearedAttemptId:0, legacyWrong:[],
    sessions:Array.from({length:count/20}, (_,i) => ({
      ...shared, sessionId:i+1, runId:'test-'+i, title:'히라가나 Lv.1 기본', correct:20, questions:20,
    })),
    attempts:Array.from({length:count}, (_,i) => ({
      ...shared, attemptId:i+1, runId:'test-'+Math.floor(i/20), submissionId:'row-'+i, number:i%20+1,
      itemId:'kana:hiragana:し', symbol:'し', expected:'shi', answer:'shi', isCorrect:true, questionKind:'reading',
    })),
  };
}

async function check(page, url, count) {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const backup = fixture(count);
  await page.goto(url);
  await page.click('header [href="#settings"]');
  await page.setInputFiles('#files', {
    name:'simulation.json', mimeType:'application/json', buffer:Buffer.from(JSON.stringify(backup)),
  });
  await page.click('#restore');
  const start = performance.now();
  await page.click('#confirm-restore');
  await page.locator('.metrics').waitFor({timeout:30000});
  const restoreMs = Math.round(performance.now()-start);
  assert.ok(restoreMs <= 30000, '확인 클릭부터 기록 표시까지 30초를 초과했습니다.');
  await page.reload();
  assert.equal(await page.locator('.metrics strong').first().textContent(), count/20+'회');
  await page.click('header [href="#home"]');
  await page.click('[data-mode=hiragana]');
  await page.click('[data-level="1"]');
  for (let i=1; i<=2; i++) {
    await page.getByText(i+' / 20',{exact:true}).waitFor();
    await page.fill('#romaji','zzz');
    await page.press('#romaji','Enter');
  }
  await page.getByText('3 / 20',{exact:true}).waitFor();
  // 결과를 그린 시점부터 측정해야 저장 완료를 기다리는 검사에서 놓친 클릭 누락을 잡는다.
  await page.exposeFunction('clickHistory', (x,y) => page.mouse.click(x,y));
  await page.evaluate(() => {
    const link = document.querySelector('header [href="#history"]');
    const times = window.timings = {};
    const observer = new MutationObserver(() => {
      if (!document.querySelector('#again')) return;
      observer.disconnect();
      const shown = performance.now();
      link.addEventListener('click', event => {
        times.click = performance.now()-shown;
        times.trusted = event.isTrusted;
        setTimeout(() => { times.accepted = location.hash==='#history'; },0);
      }, {once:true});
      setTimeout(() => {
        const rect = link.getBoundingClientRect();
        window.clickHistory(rect.x+rect.width/2,rect.y+rect.height/2);
      },150);
      times.ready = document.querySelector('#status').textContent.includes('학습 종료');
    });
    observer.observe(document.body,{subtree:true,childList:true});
  });
  await page.fill('#romaji','zzz');
  await page.press('#romaji','Enter');
  await page.waitForFunction(() => window.timings.accepted!==undefined);
  const times = await page.evaluate(() => window.timings);
  console.log({count,restoreMs,...times});
  assert.ok(times.trusted && times.accepted, '결과 화면에서 첫 클릭이 무시됐습니다.');
  assert.ok(times.ready, '결과 표시 이후에 전체 기록을 다시 기다립니다.');
  await page.locator('.metrics').waitFor();
  assert.equal(await page.locator('.metrics strong').first().textContent(), (count/20+1)+'회');
  assert.equal(await page.locator('.metrics small').last().textContent(), count+' / '+(count+3)+'답안');
  await page.click('header [href="#settings"]');
  const [download] = await Promise.all([page.waitForEvent('download'),page.click('#backup')]);
  const saved = JSON.parse(await readFile(await download.path(),'utf8'));
  assert.deepEqual(saved.attempts.slice(0,count),backup.attempts);
  assert.deepEqual(saved.sessions.slice(0,count/20),backup.sessions);
  assert.equal(saved.attempts.length,count+3);
  assert.equal(saved.sessions.length,count/20+1);
  assert.deepEqual(errors,[]);
}

const channel = process.env.CHROME_CHANNEL || 'chrome';
const engine = { firefox, webkit }[channel] || chromium;
const server = process.env.CHECK_URL ? null : await preview({preview:{port:4175,strictPort:true}});
let browser;
try {
  browser = await engine.launch(engine===chromium ? {channel} : {});
  for (const count of [4000,20000]) {
    const page = await browser.newPage({viewport:{width:390,height:850}});
    try { await check(page, process.env.CHECK_URL || server.resolvedUrls.local[0], count); }
    finally { await page.close(); }
  }
} finally {
  await browser?.close();
  await server?.close();
}
