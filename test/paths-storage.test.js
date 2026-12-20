// 단원 평가의 원자성, 순서 재검증, 버전별 복원 범위와 중단을 확인한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import {IDBFactory, IDBKeyRange, IDBObjectStore} from 'fake-indexeddb';
import {openStore} from '../web/src/storage/db.js';
import {createCourse} from '../web/src/storage/course-db.js';
import {exportCourseBackup,parseFiles} from '../web/src/import/files.js';
import {paths,progress,assessment,loadUnit} from '../web/src/paths/model.js';
import {makeRun,reply,learning} from '../web/src/paths/records.js';

test.beforeEach(()=>{
  globalThis.indexedDB=new IDBFactory();
  globalThis.IDBKeyRange=IDBKeyRange;
});
const date='2026-12-20T23:59:59';
const file=s=>new File([s],'backup.json');

test('v3 입문 저장소와 세대를 보존하고 v4 저장소만 만든다',async()=>{
  await new Promise((resolve,reject)=>{
    const r=indexedDB.open('kana-trainer',3);
    r.onupgradeneeded=()=>{
      const db=r.result;
      for(const name of ['sessions','attempts','legacyWrong','archive']) db.createObjectStore(name);
      db.createObjectStore('meta').add({generation:5,revision:6,wrongClearedAttemptId:0},'state');
      createCourse(db);
    };
    r.onsuccess=()=>{r.result.close();resolve();};
    r.onerror=()=>reject(r.error);
  });
  const store=await openStore();
  assert.equal((await store.course()).revision,6);
  assert.equal((await store.paths()).generation,5);
  store.close();
});

for(const p of paths) test(p.name+' 중단·경쟁·마지막 저장 취소·멱등성·재채점',async t=>{
  const store=await openStore();
  async function start(n=0,replace=false) {
    const hist=await store.paths();
    const unit=progress(p,hist.runs)[n];
    const pool=await loadUnit(p.id,unit.id);
    const items=assessment(p,pool,unit.form,47);
    const row=makeRun(p,unit.id,unit.form,47,items,{},date);
    const run=await store.startPath(row,hist,replace);
    await assert.rejects(store.startPath({...row,runId:crypto.randomUUID()},hist));
    return {run,items};
  }
  async function play({run,items},correct,limit=20) {
    for(let i=0;i<limit;i++){
      const q=items[i];
      const a=reply(run,q,i,i<correct?q.answer:q.options.find(o=>o!==q.answer)??'あああ',false,500,date);
      if (i===19&&correct===16) {
        const add=IDBObjectStore.prototype.add;
        const mock=t.mock.method(IDBObjectStore.prototype,'add',function(...args){
          const req=add.apply(this,args);
          if(this.name==='pathAnswers') this.transaction.abort();
          return req;
        });
        await assert.rejects(store.submitPath(a,0));
        mock.mock.restore();
        assert.equal((await store.paths()).runs.at(-1).submitted,19);
      }
      await Promise.all([store.submitPath(a,0),store.submitPath(a,0)]);
      await assert.rejects(store.submitPath({...a,elapsed:501},0));
    }
  }
  await assert.rejects(start(1));
  const one=await start();
  await play(one,19,19);
  await assert.rejects(start());
  await assert.rejects(start(1));
  const two=await start(0,true);
  assert.equal(two.run.form,'B');
  assert.equal((await store.paths()).runs[0].reason,'stop');
  await play(two,15);
  await assert.rejects(start(1));
  await play(await start(),16);
  await play(await start(),5);
  await start(1);
  const [base,course,hist]=await Promise.all([store.snapshot(),store.course(),store.paths()]);
  assert.equal(hist.answers.length,79);
  const [json]=exportCourseBackup(base,course,hist);
  const parsed=await parseFiles([file(json)]);
  assert.equal(parsed.paths.answers.length,79);
  for(const mutate of [h=>h.runs[2].correct++,h=>h.answers[5].isCorrect=false,
    h=>h.answers[4].order.reverse().push('다른 보기'),h=>h.runs[2].ids.reverse(),
    h=>h.answers.push(h.answers[0]),h=>h.runs.reverse()]) {
    const data=JSON.parse(json);
    mutate(data.paths);
    await assert.rejects(parseFiles([file(JSON.stringify(data))]));
  }
  await store.restore(parsed,0,hist.revision);
  await assert.rejects(store.startPath(one.run,hist));
  const [old]=exportCourseBackup(base,course);
  const before=await store.paths();
  await store.restore(await parseFiles([file(old)]),1,before.revision);
  assert.deepEqual((await store.paths()).runs,before.runs);
  store.close();
});

async function session(store,p) {
  const unit=p.units[0],pool=await loadUnit(p.id,unit.id);
  const set=assessment(p,pool,'A',9);
  const row=makeRun(p,unit.id,'A',9,set,{},date);
  await store.startPath(row,await store.paths());
  return row;
}
async function copy(store) {
  const [json]=exportCourseBackup(await store.snapshot(),await store.course(),await store.paths());
  return (await parseFiles([file(json)]));
}

test('검증할 수 없는 진행 중 평가를 보존한 뒤 새 평가와 함께 다시 복원한다',async()=>{
  const store=await openStore();
  await session(store,paths[0]);
  const prev=await copy(store);
  prev.paths.runs[0].packVersion='0';
  await assert.rejects(store.restore(prev,0,1));
  await store.restore(prev,0,1,{confirmArchive:true});
  await session(store,paths[0]);
  assert.ok((await copy(store)).paths.runs[0].archive);
  store.close();
});

test('전체 회차 수가 같아도 다른 과정의 기록이 비면 추가 확인이 필요하다',async()=>{
  const store=await openStore();
  await session(store,paths[0]);
  const prev=await copy(store);
  await session(store,paths[2]);
  await assert.rejects(store.restore(prev,0,2),/별도 확인/);
  store.close();
});

test('같은 입문 목표의 도움 정답은 오답을 유지하고 단원 전용 초기화와 구별한다',async()=>{
  const store=await openStore(),p=paths[1],node=p.units[0].id;
  const q=(await loadUnit(p.id,node)).find(x=>x.type==='W01');
  async function play(value,helped=false) {
    const r=makeRun(p,node,'P',4,[q],{},date);
    await store.startPath(r,await store.paths());
    await store.submitPath(reply(r,q,0,value,helped,10,date),0);
  }
  const target=async()=>learning(await store.paths(),await store.course(),'2026-12-21').targets.get(q.goal);
  await play(q.options.find(v=>v!==q.answer));
  await play(q.answer,true);
  assert.ok((await target()).open);
  await store.clearPaths(p.id,await store.paths());
  assert.ok((await target()).open);
  assert.equal((await store.courseSummary('2026-12-21')).today,0);
  assert.equal((await store.courseSummary('2026-12-21')).due,1);
  await play(q.answer);
  assert.ok(!(await target()).open);
  await store.clearPaths('shared',await store.paths());
  assert.equal((await target()).errors,0);
  assert.equal((await copy(store)).paths.answers.length,3);
  store.close();
});

test('도움 없는 다른 문맥의 연습은 평가 오답만 해결하고 진도를 바꾸지 않는다',async()=>{
  const store=await openStore();
  for (const p of paths) {
    const r=await session(store,p),pool=await loadUnit(p.id,r.nodeId);
    const items=assessment(p,pool,'A',9);
    for(const [i,q] of items.entries()){
      const v=i<15?q.answer:q.options.find(x=>x!==q.answer)??'ほほほ';
      await store.submitPath(reply(r,q,i,v,false,50,date),0);
    }
    const failed=items.at(-1);
    const target=async()=>learning(await store.paths(),await store.course(),date.slice(0,10)).targets.get(failed.goal);
    assert.equal((await target()).open,true);
    const q=pool.find(x=>x.goal===failed.goal&&x.form==='P');
    for(const helped of [true,false]) {
      const trial=makeRun(p,r.nodeId,'P',7,[q],{},date);
      await store.startPath(trial,await store.paths());
      await store.submitPath(reply(trial,q,0,q.answer,helped,70,date),0);
      assert.equal((await target()).open,helped);
      assert.equal(progress(p,(await store.paths()).runs)[1].open,false);
    }
  }
  store.close();
});

test('자정을 되돌아가도 다른 공유 단어의 적용일은 따라가지 않는다',async()=>{
  const p=paths[1],node=p.units[0].id,store=await openStore();
  const items=(await loadUnit(p.id,node)).filter(q=>q.type==='W01');
  for(const [i,q] of items.entries()) {
    const now=i?date:'2026-12-21T00:01:00';
    const run=makeRun(p,node,'P',3,[q],{},now);
    await store.startPath(run,await store.paths());
    await store.submitPath(reply(run,q,0,q.answer,false,50,now),0);
  }
  const expected='2026-12-21',parsed=await copy(store);
  const target=learning(parsed.paths,parsed.course,expected).targets.get(items[1].goal);
  assert.equal(target.next,expected);
  assert.equal((await store.courseSummary(expected)).due,1);
  await store.restore(parsed,0,(await store.paths()).revision);
  assert.equal((await store.courseSummary(expected)).due,1);
  store.close();
});

test('평가 중단과 완료 순서를 바꿔 후속 평가를 먼저 연 파일은 거부한다',async()=>{
  const p=paths[1],store=await openStore();
  const one=await session(store,p);
  const rows=assessment(p,await loadUnit(p.id,one.nodeId),'A',9);
  for(const [i,q] of rows.entries()) await store.submitPath(reply(one,q,i,q.answer,false,500,date),0);
  const id=p.units[1].id,items=assessment(p,await loadUnit(p.id,id),'A',8);
  await store.startPath(makeRun(p,id,'A',8,items,{},date),await store.paths());
  const parsed=await copy(store),before=await store.paths();
  [parsed.paths.runs[1].start,parsed.paths.answers[0].answerId]=[parsed.paths.answers[0].answerId,parsed.paths.runs[1].start];
  await assert.rejects(store.restore(parsed,0,before.revision));
  assert.deepEqual(await store.paths(),before);
  store.close();
});
