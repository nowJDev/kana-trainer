// 합성 확장 답안 2만 건을 역순 분할 복원하고 실제 필터 조작부터 건수 갱신까지 측정한다.
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { exportCourseBackup } from '../web/src/import/files.js';
import { beginner } from '../web/src/course/paths.js';
import { mkdtemp, writeFile, unlink, rmdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const rows=beginner.items.filter(q=>q.type==='W01');
function fixture(){
  const answers=[], runs=[];
  const day='2026-11-15', createdAt=day+'T11:00:00';
  for(let i=0;i<1000;i++){
    const runId='practice'+i;
    const items=Array.from({length:20},(_,j)=>rows[(i*20+j)%rows.length]);
    runs.push({mode:'free',level:0,day,createdAt,runId,questions:20,seed:i+1,title:'연습',repeat:false,
      version:'1',ids:items.map(q=>q.id),submitted:20,correct:20,helped:0,reason:'complete',finishedAt:createdAt});
    items.forEach((q,j)=>answers.push({answerId:answers.length+1,number:j+1,submissionId:runId+':'+(j+1),runId,
      createdAt,offset:540,qid:q.id,type:q.type,goal:q.goal,group:q.group,prompt:q.prompt,text:q.text,
      answer:q.answer,expected:q.answer,explain:q.explain+' 긴 해설.'.repeat(110),isCorrect:true,helped:false,
      elapsed:650,replays:0,order:q.options,scheduled:true,effects:[{goal:q.goal,isCorrect:true}]}));
  }
  return exportCourseBackup({sessions:[],attempts:[],legacyWrong:[],wrongClearedAttemptId:0},
    {runs,answers,cleared:0,admission:null});
}

const server=await preview({preview:{port:4203,strictPort:true}});
const url=server.resolvedUrls.local[0], files=[];
const dir=await mkdtemp(join(tmpdir(),'kana-life-'));
const browser=await chromium.launch({channel:'chrome'});
try{
  const page=await browser.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for (const count of [0,20000]){
    await page.goto(url+'#course');
    await page.click('[data-activity=custom]');
    await page.selectOption('#course-count','50');
    const p95=await page.evaluate(()=>{
      const samples=[];
      for(let i=0;i<35;i++){
        const field=document.querySelector('#course-band');
        field.value=i%2?'':'0';
        const start=performance.now();
        field.dispatchEvent(new Event('change',{bubbles:true}));
        if(field.isConnected||!document.querySelector('[data-b=begin]').innerText.includes('50문제'))
          throw new Error('필터 결과를 확인할 수 없습니다.');
        samples.push(performance.now()-start);
      }
      return samples.slice(5).sort((a,b)=>a-b)[28];
    });
    console.log({count,p95});
    assert.ok(p95<=200,'생활 필터 95백분위 200ms 초과');
    if (count) break;
    for(const part of fixture()){
      const name=join(dir,'part'+files.length+'.json');
      await writeFile(name,part);
      files.push(name);
    }
    assert.ok(files.length>1);
    await page.goto(url+'#settings');
    await page.setInputFiles('#split-files',files.reverse());
    await page.click('#restore');
    await page.click('#confirm-restore');
    await page.click('a[href="#history/course"]');
    await page.getByText('답안 20000개',{exact:true}).waitFor();
    console.log('분할 파일',files.length,'개 복원 통과');
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  await server.close();
  for (const file of files) await unlink(file);
  await rmdir(dir);
}
