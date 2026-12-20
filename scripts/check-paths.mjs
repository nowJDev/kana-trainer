// 별도 프로필에서 단원 진입, 평가 중 비공개, 오답 연습과 백업을 검사한다.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,firefox,webkit} from 'playwright-core';
import {preview} from 'vite';
import {paths,loadUnit} from '../web/src/paths/model.js';

const server=process.env.CHECK_URL?null:await preview({preview:{port:4216,strictPort:true}});
const url=process.env.CHECK_URL||server.resolvedUrls.local[0];
const channel=process.env.CHROME_CHANNEL||'chrome',engine={firefox,webkit}[channel]||chromium;
const browser=await engine.launch(engine===chromium?{channel}:{});
try {
  const context=await browser.newContext();
  const page=await context.newPage();
  page.setDefaultTimeout(6000);
  const errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>requests.push(r.url()));
  const $=s=>page.locator(s).first(),click=s=>$(s).click(),show=s=>$(s).waitFor();
  const go=async route=>{await page.goto(url+'#'+route);};
  const fit=async()=>{
    await page.evaluate(()=>document.fonts.ready);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),page.viewportSize().width);
  };
  if(channel==='chrome'&&!process.env.CHECK_URL) {
    await page.route('**/u01-*.js',r=>r.abort());
    await go('paths/kanji/k01');
    await show('#retry');
    await page.unroute('**/u01-*.js');
    await click('#retry');
    await show('#path-unit');
    await page.route('**/voices-*.js',r=>r.abort());
    await go('paths/n4/n401');
    await show('#path-unit');
    await page.waitForFunction(()=>document.body.textContent.includes('검수 음원 준비 중'));
    assert.equal(await page.locator('#path-type option[value=J07]').count(),0);
    await page.unroute('**/voices-*.js');
    await page.goto('about:blank');
    requests.length=0;
  }
  await go('course');
  await show('[data-domain]');
  assert.equal(requests.filter(r=>/\/u\d\d-|\.mp3/.test(r)).length,0);
  await click('a[href="#paths"]');
  await show('.path-list');
  for(const p of paths) {
    await go('paths/'+p.slug);
    await show('.path-unit a[href="#paths/'+p.slug+'/'+p.units[0].id+'"]');
    assert.equal(await page.locator('.path-unit').count(),p.units.length);
    assert.equal(await page.locator('.path-unit [data-c=exam]:enabled').count(),1);
  }
  const c=name=>'[data-c="'+name+'"]';
  const qid=()=>$('.paths[data-question]').getAttribute('data-question');
  const input='#course-input';
  const enter=async value=>{
    await page.fill(input,value);
    // Firefox 자동 입력은 조합 종료를 함께 보낸다. 별도 제출은 확정 보호 시간 후 누른다.
    await page.waitForTimeout(120);
    await $(input).press('Enter');
  };
  const start=async()=>{await click(c('exam'));await click('#start-exam');await show('[data-question]');};
  const leave=async()=>{await click(c('exit'));await click('#leave-path');};
  for(const [i,width] of [320,390,768,1280].entries()) {
    await page.setViewportSize({width,height:830});
    await page.evaluate(i=>{
      document.documentElement.dataset.theme=i%2?'light':'dark';
      document.documentElement.style.setProperty('--size',i%2?'12px':'72px');
    },i);
    await go('paths');
    await show('.path-list');
    await fit();
    await go('paths/kanji/k04');
    await show('#path-topic');
    await fit();
    assert.ok(await $(c('exam')).count()===0);
    await page.selectOption('#path-type','H04');
    await click(c('practice'));
    await show(input);
    await click('.kana-pad summary');
    await fit();
    await click('[data-kana="が"]');
    await click('[data-kana="っ"]');
    assert.equal(await $(input).inputValue(),'がっ');
    await click(c('erase'));
    assert.equal(await $(input).inputValue(),'が');
    await click(c('clear'));
    await enter('abc');
    await show('#notice [role=alert]');
    await page.fill(input,'ア');
    await page.evaluate(()=>{
      const el=document.querySelector('#course-input');
      for(const key of ['Escape','1','Enter']) el.dispatchEvent(new KeyboardEvent('keydown',{key,isComposing:true,bubbles:true}));
      el.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));
      el.form.requestSubmit();
    });
    assert.equal(await page.locator('dialog[open],.course-mark').count(),0);
    await click(c('hint'));
    await click('#course-answer button');
    await show('.course-mark');
    await click(c('next'));
    await show(input);
    assert.equal(await $(input).inputValue(),'');
    await page.goBack();
    await click('#leave-path');
    await show('#path-type');
  }
  for(const p of paths) {
    const unit=p.units[0];
    await go('paths/'+p.slug+'/'+unit.id);
    await show('#path-unit');
    const pool=await loadUnit(p.id,unit.id);
    await start();
    const ordered=[];
    for(let i=0;i<20;i++) {
      await show('[data-question]');
      const id=await qid(),q=pool.find(row=>row.id===id);
      assert.equal(q.form,'A');
      assert.equal(await page.locator('header:visible,[data-c=hint],.course-mark').count(),0);
      assert.equal(await $('#status').textContent(),'');
      if(q.type==='H04') {
        await enter(i?q.answer:'あああ');
      } else {
        const label=i?q.answer:q.options.find(x=>x!==q.answer);
        const n=(await page.locator('[data-option] span').allTextContents()).indexOf(label);
        assert.ok(n>=0);
        await page.keyboard.press(String(n+1));
      }
      ordered.push(q);
      await page.waitForFunction(id=>document.querySelector('[data-question]')?.dataset.question!==id,id);
      if(i===0) {
        const other=await page.context().newPage();
        await other.goto(url+'#paths/history/'+p.slug);
        await other.locator('.paths details').filter({hasText:'평가 · 미완료'}).first().waitFor();
        assert.equal(await other.locator('.paths details').filter({hasText:'평가 · 미완료'}).locator('.course-mark').count(),0);
        await other.close();
        await page.bringToFront();
      }
    }
    await show('.course-total');
    assert.match(await $('.course-total').textContent(),/19 \/ 20/);
    await fit();
    await click(c('missed'));
    const id=await qid(),q=pool.find(x=>x.id===id);
    assert.equal(q.goal,ordered[0].goal);
    assert.notEqual(q.text,ordered[0].text);
    assert.equal(q.form,'P');
    if(q.type==='H04') await enter(q.answer);
    else await click('[data-option="'+(await page.locator('[data-option] span').allTextContents()).indexOf(q.answer)+'"]');
    await show('.course-mark.good');
    await click(c('next'));
    await show('.course-total');
    await go('paths/'+p.slug);
    await show('.path-unit');
    assert.equal(await page.locator('.path-unit [data-c=exam]').count(),2);
    await start();
    const second=await qid();
    assert.equal(pool.find(x=>x.id===second).form,'B');
    await leave();
    await show('.path-unit');
  }
  await go('paths/n5/n501');
  await show('#path-type');
  assert.equal(requests.filter(r=>r.endsWith('.mp3')).length,0);
  await page.selectOption('#path-type','J07');
  await click(c('practice'));
  await show('#course-controls[inert]');
  await page.keyboard.press('1');
  assert.equal(await page.locator('.course-mark').count(),0);
  await click('[data-b=play]');
  await $('#course-controls:not([inert])').waitFor({timeout:16000});
  await click(c('script'));
  await page.keyboard.press('2');
  assert.equal(await page.locator('.course-mark').count(),0);
  await click(c('replace'));
  await show('[data-option]');
  assert.doesNotMatch(await qid(),/talk/);
  await leave();
  await show('#path-type');
  if(channel==='webkit') await page.evaluate(()=>{
    const meta=document.createElement('meta');
    meta.httpEquiv='Content-Security-Policy';
    meta.content="media-src 'none'";
    document.head.append(meta);
  });
  else await page.route('**/*.mp3',route=>route.abort());
  await page.selectOption('#path-type','J07');
  await click(c('practice'));
  await click('[data-b=play]');
  await $('.course-audio [role=alert]').waitFor({timeout:13000});
  await click(c('replace'));
  await show('[data-question]:not([data-question*="talk"]) [data-option]');
  await leave();
  await show('#path-type');
  await go('settings');
  const [dl]=await Promise.all([page.waitForEvent('download'),click('#backup-all')]);
  const data=await readFile(await dl.path()),saved=JSON.parse(data);
  assert.equal(saved.schemaVersion,3);
  assert.equal(saved.paths.answers.length,67);
  assert.equal(saved.paths.answers.some(a=>a.type==='J07'),false);
  await page.setInputFiles('#files',{name:'copy.json',mimeType:'application/json',buffer:data});
  await click('#before-restore');
  await click('#restore');
  await click('#confirm-restore');
  await show('a[href="#history/course"]');
  await go('paths/history');
  await show('.paths details');
  assert.deepEqual(errors,[]);
  console.log(channel,'단원 검증 통과');
} finally {
  await browser.close();
  await server?.close();
}
