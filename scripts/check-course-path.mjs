// 공개 빌드에서 한쪽 Lv.4 복원부터 공통 전 과정과 도전 모드까지 실제 입력으로 확인한다.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit } from 'playwright-core';
import { preview } from 'vite';
import { beginner } from '../web/src/course/paths.js';
import { exportBackup } from '../web/src/import/files.js';

const server=process.env.CHECK_URL?null:await preview({preview:{port:4196,strictPort:true}});
const url=process.env.CHECK_URL||server.resolvedUrls.local[0];
const channel=process.env.CHROME_CHANNEL||'chrome';
const engine={firefox,webkit}[channel]||chromium;
const browser=await engine.launch(engine===chromium?{channel}:{});
const dataset=Object.fromEntries(beginner.byId);
const fixture=exportBackup({sessions:[{sessionId:1,runId:'prior',mode:'word:katakana:level4',title:'가타카나 Lv.4',
  script:'katakana',questions:20,correct:16,createdAt:'2026-01-01T11:00:00'}],attempts:[],legacyWrong:[],wrongClearedAttemptId:0});
try {
  const p=await browser.newPage({viewport:{width:390,height:844},colorScheme:'dark'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  const show=s=>p.locator(s).first().waitFor();
  const click=s=>p.locator(s).first().click();
  await p.goto(url+'#settings');
  await p.setInputFiles('#files',{name:'base.json',mimeType:'application/json',buffer:Buffer.from(fixture)});
  await click('#restore');
  await click('#confirm-restore');
  await show('a[href="#history/course"]');
  await p.goto(url+'#course');
  await show('[data-stage="5"]:enabled');

  // 실제 화면의 버튼과 폼으로 제출한다. 문항 ID는 공개된 문제 자료와만 대조한다.
  async function solve(n,mode) {
    let prior='';
    for(let i=0;i<n;i++) {
      await p.waitForFunction(id=>document.querySelector('[data-question]')?.dataset.question &&
        document.querySelector('[data-question]').dataset.question!==id,prior);
      const id=await p.locator('[data-question]').getAttribute('data-question');
      const q=dataset[id];
      assert.ok(q,id);
      prior=id;
      if (q.type.startsWith('D') && ['level','exam'].includes(mode)) {
        const source=await p.locator('body').innerHTML();
        const accessible=await p.locator('body').ariaSnapshot();
        for (const line of q.explain.split('\n').slice(0,2)){
          const translation=line.split('」 ').at(-1);
          assert.ok(!source.includes(line) && !accessible.includes(line),q.id);
          assert.ok(!(await p.locator('#status').textContent()).includes(translation),q.id);
        }
      }
      const wrong=mode==='survival';
      const overflow=await p.evaluate(async ({q,wrong})=>{
        const $=s=>document.querySelector(s);
        const width=document.documentElement.scrollWidth-innerWidth;
        if (q.kind==='choice') {
          const index=wrong?q.options.findIndex(x=>x!==q.answer):q.options.indexOf(q.answer);
          $('[data-answer="'+index+'"]').click();
        } else if (q.kind==='input') {
          $('#course-input').value=wrong?'xxx':q.answer;
          $('#course-answer').requestSubmit();
        } else {
          const left=new Set(q.options.map((_,i)=>i));
          let rest=q.answer;
          while(left.size){
            const i=q.kind==='pairs'?q.options.length-left.size:[...left].find(j=>rest.startsWith(q.options[j]));
            if(i===undefined) throw Error(q.id);
            $('[data-tile="'+i+'"]').click();
            await new Promise(resolve=>setTimeout(resolve,0));
            left.delete(i);
            rest=rest.slice(q.options[i].length);
          }
          if(wrong) {
            $('[data-b=reset]').click();
            await new Promise(resolve=>setTimeout(resolve,0));
            for (const b of document.querySelectorAll('[data-tile]')) { b.click(); await new Promise(resolve=>setTimeout(resolve,0)); }
          }
          $('[data-b=assemble]').click();
        }
        return width;
      },{q,wrong});
      assert.equal(overflow,0,id);
      if(mode!=='exam'&&mode!=='timer'){
        await show(wrong?'.course-mark.bad':'.course-mark.good').catch(async error=>{
          console.error(q.id,await p.locator('main').innerText());
          throw error;
        });
        await p.locator('[data-b=next]').evaluate(b=>b.click());
      }
    }
    if(mode!=='timer') await show('.course-result');
  }
  for(let level=5;level<=10;level++){
    await click('[data-stage="'+level+'"]');
    await solve(20,'level');
    assert.match(await p.locator('.course-total').innerText(),/20 \/ 20/);
    if (level===10) assert.match(await p.locator('.course-result h1').innerText(),/입문 과정 완료/);
    await click('a[href="#course"]');
    await show('[data-domain]');
  }
  for(const [mode,n] of [['exam',50],['survival',3],['custom',5]]) {
    await click('[data-activity="'+mode+'"]');
    if(mode==='custom'){
      await p.selectOption('#course-domain','W');
      await p.selectOption('#course-type','W07');
      await p.selectOption('#course-count','5');
      await click('[data-b=begin]');
    }
    await solve(n,mode);
    if (mode==='exam') {
      const parts=await p.locator('.course-result p').first().innerText();
      assert.equal(parts.match(/10\/10/g)?.length,5,parts);
    }
    assert.match(await p.locator('.course-total').innerText(),new RegExp((mode==='survival'?0:n)+' / '+n));
    await click('a[href="#course"]');
    await show('[data-domain]');
  }
  await p.clock.install();
  await click('[data-activity=timer]');
  await solve(1,'timer');
  await p.waitForFunction(()=>document.querySelector('.game progress')?.value===1);
  await p.clock.fastForward(61000);
  await show('.course-result');
  await click('header [href="#settings"]');
  const [dl]=await Promise.all([p.waitForEvent('download'),click('#backup-all')]);
  const saved=JSON.parse(await readFile(await dl.path(),'utf8'));
  assert.equal(saved.course.admission.script,'katakana');
  assert.equal(saved.course.answers.length,179);
  assert.equal(saved.course.runs.at(-1).reason,'time');
  assert.deepEqual(errors,[]);
  console.log(channel,'공통 단계 6개·종합·생존·맞춤·시간 도전과 179개 답안 대조 통과');
} finally {
  await browser.close();
  await server?.close();
}
