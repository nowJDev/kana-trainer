// 별도 프로필에서 확장 연습·답안 중복·듣기 대체·전체 복원 경로를 검사한다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import { catalog } from '../web/src/course/catalog.js';
import { listening } from '../web/src/course/listening.js';

const server = process.env.CHECK_URL ? null : await preview({preview:{port:4192,strictPort:true}});
const url=process.env.CHECK_URL || server.resolvedUrls.local[0];
const channel=process.env.CHROME_CHANNEL || 'chrome';
const engine={firefox,webkit}[channel] || chromium;
const browser=await engine.launch(engine===chromium ? {channel} : {});
try {
  const page=await browser.newPage();
  const errors=[],media=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().endsWith('.mp3')) media.push(r.url());});
  page.setDefaultTimeout(6000);
  const click=s=>page.locator(s).first().click();
  const show=s=>page.locator(s).first().waitFor();
  const go=async path=>{await page.goto(url+'#'+path);};
  const check=async()=>{
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),page.viewportSize().width);
  };
  await page.goto(url);
  await show('.landscapes');
  await click('a[href="#course"]');
  await show('[data-domain="K"]');
  assert.equal(await page.locator('[data-stage="5"]').isDisabled(),true);
  for (const width of [320,390,768,1280]) {
    await page.setViewportSize({width,height:844});
    await check();
  }
  assert.equal(media.length,0);
  await click('[data-domain="K"]');
  await page.selectOption('#course-type','K01');
  await click('[data-b="begin"]');
  await page.fill('#course-input','zzz');
  await page.keyboard.press('Enter');
  await show('[data-b="next"]');
  await click('[data-b="next"]');
  await page.keyboard.press('Escape');
  await click('#leave-course');
  await show('[data-domain="K"]');
  await go('wrong/course');
  await show('[data-b="retry-wrong"]');
  await click('[data-b="retry-wrong"]');
  await show('.course-question');
  await check();
  await click('[data-b="exit"]');
  await click('#leave-course');
  await show('[data-b="retry-wrong"]');
  await click('a[href="#course"]');
  await click('[data-domain="W"]');
  await page.selectOption('#course-type','W05');
  await click('[data-b="begin"]');
  await show('[data-tile]');
  await click('[data-tile]');
  await click('[data-b="undo"]');
  assert.equal(await page.locator('[data-tile]:disabled').count(),0);
  await click('[data-b="exit"]');
  await click('#leave-course');
  await show('[data-domain="W"]');
  await click('[data-activity="daily"]');
  await show('[data-question]');
  for (let i=0;i<10;i++) {
    const id=await page.locator('[data-question]').getAttribute('data-question');
    const q=catalog.find(x=>x.id===id);
    assert.ok(q,id);
    if(q.kind==='input'){
      await page.fill('#course-input',q.answer);
      await page.keyboard.press('Enter');
    } else if(q.kind==='order'){
      const left=new Set(q.options.map((_,j)=>j));
      let rest=q.answer;
      while (left.size) {
        const n=[...left].find(j=>rest.startsWith(q.options[j]));
        assert.ok(n!==undefined);
        left.delete(n);
        rest=rest.slice(q.options[n].length);
        await click('[data-tile="'+n+'"]');
      }
      await click('[data-b="assemble"]');
    } else await click('[data-answer="'+q.options.indexOf(q.answer)+'"]');
    await show('.course-mark.good');
    await click('[data-b="next"]');
  }
  await show('.course-result');
  await go('settings');
  const [dl]=await Promise.all([page.waitForEvent('download'),click('#backup-all')]);
  const data=await readFile(await dl.path());
  const saved=JSON.parse(data);
  assert.equal(saved.schemaVersion,2);
  assert.equal(saved.course.answers.length,11);
  await page.setInputFiles('#files',{name:'full.json',mimeType:'application/json',buffer:data});
  await click('#before-restore');
  await click('#restore');
  await click('#confirm-restore');
  await show('a[href="#history/course"]');
  await click('a[href="#history/course"]');
  await show('[data-run-log]');
  await go('course');
  await show('[data-domain="L"]:enabled');
  await click('[data-domain="L"]');
  await page.selectOption('#course-type','L03');
  await click('[data-b="begin"]');
  await show('#course-controls[inert]');
  const audioId=await page.locator('[data-question]').getAttribute('data-question');
  const word=listening.find(q=>q.id===audioId);
  assert.ok(word);
  await click('[data-b=play]');
  await show('#course-controls:not([inert])');
  await page.fill('#course-input',word.answer);
  await page.keyboard.press('Enter');
  await show('.course-mark.good');
  await click('[data-b=exit]');
  await click('#leave-course');
  await show('[data-domain="L"]:enabled');
  media.length=0;
  {
    // WebKit의 미디어 재생은 네트워크 가로채기를 우회하므로 실제 미디어 차단 정책으로 검사한다.
    if (channel==='webkit') await page.evaluate(()=>{
      const policy=document.createElement('meta');
      policy.httpEquiv='Content-Security-Policy';
      policy.content="media-src 'none'";
      document.head.append(policy);
    });
    else await page.route('**/*.mp3',route=>route.abort());
    await click('[data-domain="L"]');
    await page.selectOption('#course-type','L05');
    await click('[data-b="begin"]');
    await click('[data-b="play"]');
    await page.locator('.course-audio [role=alert]').waitFor({timeout:13000});
    await click('[data-b="script"]');
    await click('[data-b="exit"]');
    await click('dialog .outline');
    await show('[data-b="replace"]');
    await click('[data-b="replace"]');
    await show('[data-question]:not([data-question^=L])');
    if(channel!=='webkit') assert.equal(media.length,1);
  }
  assert.deepEqual(errors,[]);
  console.log(channel,'확장 학습 검증 통과');
} finally {
  await browser.close();
  await server?.close();
}
