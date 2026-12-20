// 생활 범위의 전환과 답안 노출, 결과 재도전, 다른 탭 변경 및 화면 너비를 검사한다.
import assert from 'node:assert/strict';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import { beginner } from '../web/src/course/paths.js';

const server=process.env.CHECK_URL?null:await preview({preview:{port:4198,strictPort:true}});
const url=process.env.CHECK_URL||server.resolvedUrls.local[0];
const channel=process.env.CHROME_CHANNEL||'chrome';
const engine={firefox,webkit}[channel]||chromium;
const browser=await engine.launch(engine===chromium?{channel}:{});
try {
  const context=await browser.newContext({viewport:{width:390,height:844},colorScheme:'dark'});
  const page=await context.newPage(), errors=[], audio=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(req.url().endsWith('.mp3'))audio.push(req.url());});
  const click=s=>page.locator(s).first().click();
  const set=(key,value)=>page.selectOption('#course-'+key,value);
  const show=s=>page.locator(s).first().waitFor();
  async function layout(){
    await page.evaluate(()=>document.fonts.ready);
    for(const width of [320,390,768,1280]){
      await page.setViewportSize({width,height:844});
      for(const size of [12,72]){
        const overflow=await page.evaluate(size=>{
          document.documentElement.style.setProperty('--size',size+'px');
          return document.documentElement.scrollWidth-innerWidth;
        },size);
        assert.equal(overflow,0,width+'px · '+size);
      }
    }
    await page.setViewportSize({width:390,height:844});
    await page.evaluate(()=>document.documentElement.style.setProperty('--size','24px'));
  }
  // 기본 홈에는 추가 자료를 요청하지 않고, 일시적인 다운로드 실패 뒤 돌아올 수 있다.
  const probe=await context.newPage();
  const pattern=/\/assets\/app-[^/]+\.js$/;
  let requests=0;
  await probe.route(pattern,route=>{requests++;return route.abort();});
  await probe.goto(url+'#home');
  await probe.waitForSelector('a[href="#course"]',{timeout:8000});
  assert.equal(requests,0);
  await probe.locator('a[href="#course"]').first().click();
  await probe.waitForSelector('#retry',{timeout:8000});
  assert.ok(requests>0);
  assert.ok(await probe.isVisible('main a[href="#home"]'));
  await probe.unroute(pattern);
  await probe.click('#retry');
  await probe.waitForSelector('[data-activity=custom]',{timeout:5000});
  await probe.close();
  await page.goto(url+'#course');
  await click('[data-activity=custom]');
  assert.equal(await page.locator('#course-band').count(),1);
  assert.equal(await page.inputValue('#course-band'),'0');
  await set('topic','5');
  await set('band','1');
  await layout();
  assert.ok(await page.isDisabled('#course-sound'));
  await set('domain','K');
  assert.equal(await page.locator('#course-topic').count(),0);
  await set('domain','D');
  assert.equal(await page.inputValue('#course-topic'),'5');
  assert.equal(await page.inputValue('#course-band'),'1');
  await set('script','katakana');
  assert.ok(await page.isDisabled('[data-b=begin]'));
  await click('[data-widen=script]');
  await set('count','50');
  assert.match(await page.innerText('[data-b=begin]'),/23문제/);
  await set('count','5');
  const other=await context.newPage();
  await other.goto(url+'#course');
  await other.click('[data-domain=K]');
  await other.selectOption('#course-type','K01');
  await other.click('[data-b=begin]');
  await other.fill('#course-input','zzz');
  await other.press('#course-input','Enter');
  await other.waitForSelector('.course-mark');
  await other.close();
  await click('[data-b=begin]');
  await show('.course-form [role=alert]');
  await click('[data-b=begin]');
  const current=async()=>{
    await show('[data-question]');
    const id=await page.getAttribute('[data-question]','data-question');
    const q=beginner.byId.get(id);
    assert.equal(q.topic,5);
    assert.equal(q.band,1);
    assert.ok(q.type.startsWith('D'));
    return q;
  };
  const missed=new Set();
  for(let i=0;i<5;i++){
    const q=await current();
    if(!i)await layout();
    const main=page.locator('main');
    const source=await main.innerHTML();
    const accessible=await main.ariaSnapshot();
    for (const line of q.explain.split('\n').filter(x=>/^(근거|[AB]\(.+?\)「)/.test(x))){
      const hidden=line.split('」 ').at(-1);
      assert.ok(!source.includes(hidden) && !accessible.includes(hidden),q.id);
    }
    if(i===4)missed.add(q.goal);
    const index=q.options.findIndex(x=>i===4?x!==q.answer:x===q.answer);
    await click('[data-answer="'+index+'"]');
    await show('.course-mark');
    assert.match(await page.innerText('.course-mark'),/A\(.+?\)「.+」/);
    if(i===0)await layout();
    await click('[data-b=next]');
  }
  await show('.course-result');
  await click('[data-b=mistakes]');
  const retry=await current();
  assert.ok(missed.has(retry.goal));
  const status=await page.locator('#status').textContent();
  assert.ok(!status.includes(retry.answer) && !status.includes('근거 · '),status);
  await click('[data-b=exit]');
  await click('#leave-course');
  await page.emulateMedia({colorScheme:'light'});
  await click('[data-domain=W]');
  await set('topic','3');
  await set('band','2');
  await set('type','W01');
  await click('[data-b=begin]');
  await show('[data-question]');
  const word=beginner.byId.get(await page.getAttribute('[data-question]','data-question'));
  assert.equal(word.topic,3);
  assert.equal(word.band,2);
  await layout();
  assert.deepEqual(errors,[]);
  assert.deepEqual(audio,[]);
  console.log(channel,'생활 주제·난이도·개수·두 탭·오답·대화·화면 검사 통과');
}finally{
  await browser.close();
  await server?.close();
}
