// 합성 기록을 같은 출처의 정상판과 복구판에서 열고 분할 복원과 필터 응답 시간을 검사한다.
import assert from 'node:assert/strict';
import {chromium} from 'playwright-core';
import {build,preview} from 'vite';
import {mkdtemp,writeFile,readFile,readdir,unlink,rmdir} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {exportCourseBackup,parseFiles} from '../web/src/import/files.js';
import {loadUnit,assessment,paths} from '../web/src/paths/model.js';
import {makeRun,reply} from '../web/src/paths/records.js';
import {beginner} from '../web/src/course/paths.js';

const work=await mkdtemp(join(tmpdir(),'kana-recovery-'));
const dir=join(work,'recovery');
const port=4233;
const launch=async outDir=>preview({build:{outDir},preview:{port,strictPort:true}});
const day='2026-11-21',createdAt=day+'T15:22:00';
const p=paths[0],pool=await loadUnit(p.id,'k01');
const set=assessment(p,pool,'A',50);
const row=makeRun(p,'k01','A',50,set,{},createdAt);
const hist={runs:[{...row,start:1,submitted:20,correct:20,reason:'complete',endedAt:createdAt,end:21}],
  answers:set.map((q,i)=>({...reply(row,q,i,q.answer,false,60,createdAt),answerId:i+2})),cleared:{}};
const basic={attempts:[],sessions:[{runId:'base',sessionId:1,mode:'word:hiragana:level4',
  title:'기본',createdAt,script:'hiragana',correct:16,questions:20}],legacyWrong:[],wrongClearedAttemptId:0};
function sample() {
  const rows=beginner.items.filter(q=>q.type==='W01'),answers=[],runs=[];
  for(let n=0;n<1000;n++) {
    const runId='b'+n,items=Array.from({length:20},(_,i)=>rows[(20*n+i)%rows.length]);
    runs.push({mode:'free',level:0,day,createdAt,runId,questions:20,seed:n+1,title:'연습',repeat:false,
      version:'1',ids:items.map(q=>q.id),submitted:20,correct:20,helped:0,reason:'complete',finishedAt:createdAt});
    for(const [i,q] of items.entries()) answers.push({answerId:answers.length+1,number:i+1,
      submissionId:runId+':'+(i+1),runId,createdAt,offset:540,qid:q.id,type:q.type,goal:q.goal,group:q.group,
      prompt:q.prompt,text:q.text,answer:q.answer,expected:q.answer,explain:q.explain+' 합성 해설.'.repeat(105),
      isCorrect:true,helped:false,elapsed:100,replays:0,order:q.options,scheduled:true,effects:[{goal:q.goal,isCorrect:true}]});
  }
  return exportCourseBackup(basic,{runs,answers,cleared:0,admission:null},hist);
}

const browser=await chromium.launch({channel:'chrome'});
let server;
try {
  server=await launch('dist');
  const url=server.resolvedUrls.local[0],page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  for(const count of [0,20000]) {
    await page.goto(url+'#paths/kanji/all');
    await page.selectOption('#path-count','50');
    const p95=await page.evaluate(()=>{
      const samples=[];
      for(let i=0;i<35;i++) {
        const select=document.querySelector('#path-type');
        select.value=i%2?'':'H04';
        const start=performance.now();
        select.dispatchEvent(new Event('change',{bubbles:true}));
        if(select.isConnected||!document.querySelector('[data-c=practice]').textContent.includes('50문제')) throw Error('필터 갱신 실패');
        samples.push(performance.now()-start);
      }
      return samples.slice(5).sort((a,b)=>a-b)[28];
    });
    console.log({count,p95});
    assert.ok(p95<=200);
    if(count) break;
    const parts=sample();
    assert.ok(parts.length>1);
    console.log('v3 분할',parts.length);
    const files=[];
    for(const [i,json] of parts.entries()) {
      assert.ok(Buffer.byteLength(json)<=16*1024*1024);
      files.push(join(work,i+'.json'));
      await writeFile(files.at(-1),json);
    }
    const bad=parts.map(s=>new File([s],'test.json'));
    await assert.rejects(parseFiles([bad[0],bad[0]],{split:true}));
    await assert.rejects(parseFiles(bad.slice(1),{split:true}));
    await page.goto(url+'#settings');
    await page.setInputFiles('#split-files',files.reverse());
    await page.click('#restore');
    await page.click('#confirm-restore');
    await page.waitForSelector('a[href="#history/course"]');
  }
  await page.goto(url+'#paths/kanji');
  await page.waitForSelector('[data-unit=k02]');
  await page.goto('about:blank');
  await server.close();
  server=null;
  process.env.VITE_PATHS_READONLY='1';
  await build({build:{outDir:dir},logLevel:'warn'});
  server=await launch(dir);
  await page.goto(url+'#paths/kanji/k01');
  await page.waitForSelector('.path-list');
  assert.equal(await page.locator('[data-c=practice],[data-c=exam]').count(),0);
  await page.goto(url+'#paths/history/kanji');
  await page.waitForSelector('.paths details');
  await page.goto(url+'#course');
  await page.waitForSelector('[data-stage="5"]:enabled');
  await page.goto(url+'#settings');
  await page.click('#backup-all');
  await page.waitForSelector('#parts button');
  const saved=[];
  for(const button of await page.locator('#parts button').all()){
    const [download]=await Promise.all([page.waitForEvent('download'),button.click()]);
    saved.push(new File([await readFile(await download.path())],'part.json'));
  }
  const copy=await parseFiles(saved.reverse(),{split:true});
  assert.equal(copy.course.answers.length,20000);
  assert.deepEqual(copy.paths,hist);
  assert.deepEqual(copy.snapshot.sessions,basic.sessions);
  console.log('복구 빌드에서 기존 세 영역 열람·재내보내기 통과');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  await server?.close();
  async function clean(folder) {
    for(const item of await readdir(folder,{withFileTypes:true})) {
      const name=join(folder,item.name);
      if(item.isDirectory()) await clean(name);
      else await unlink(name);
    }
    await rmdir(folder);
  }
  await clean(work);
}
