// 생활 연습 원고의 분류, 기존 과정 호환과 좁은 조건에서의 출제 동작을 검증한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { beginner } from '../web/src/course/paths.js';
import { select, grade, groups, analyze } from '../web/src/course/engine.js';
import { catalog } from '../web/src/course/catalog.js';
import { listening } from '../web/src/course/listening.js';

const { items, byId } = beginner;
const original = [...catalog, ...listening];
const ids = rows=>rows.map(q=>q.id);
const digest = items=>createHash('sha256').update(JSON.stringify(items.map(q=>[q.id,q.group,q.goal,q.goals,q.groups,q.level,q.slot,q.kind,q.type,q.script,q.text,q.prompt,q.options,q.matches,q.answer,q.aliases,q.audio]))).digest('hex');
test('기존 단계와 당일 문제의 ID, 정답, 표기, 보기 및 81개 짝짓기를 유지한다',()=>{
  assert.equal(digest(items.slice(0,2723)),'fd5c6655f2502a3e9d584ce61f2f7ff0f10c68a3b34ad61c662afe3e0d5b1ca0');
  for(const seed of [1,23,20261220]){
    for (const [index,mode] of ['daily','timer','survival','exam',...Array(6).fill('level')].entries()){
      const opts={mode,level:mode==='level'?index+1:0,seed};
      assert.deepEqual(ids(select(items,opts)),ids(select(original,opts)));
    }
  }
});
test('기존 회화 52문항은 두 화자의 원문과 한국어를 해설에만 포함한다',()=>{
  for(const q of items.filter(q=>q.type.startsWith('D'))){
    assert.match(q.explain,/A\([가-힣 ]+\)「[^」]+」 [^\n]*[가-힣]/,q.id);
    assert.match(q.explain,/B\([가-힣 ]+\)「[^」]+」 [^\n]*[가-힣]/,q.id);
    assert.ok(!q.text.includes(q.explain) && !q.hint?.includes(q.answer),q.id);
  }
  for(const q of items.filter(q=>q.type==='G03')) assert.ok(!q.hint?.includes(q.answer),q.id);
});
test('주제·난이도 120칸에서 같은 목표를 한 번만 세고 모든 문장을 출제할 수 있다',async()=>{
  const {practicePool}=await import('../web/src/course/life/scope.js');
  const counts=[
    [[55,51,34],[10,10,8],[3,4,3],[20,18,12]],
    [[47,43,30],[13,13,10],[3,5,4],[20,18,12]],
    [[55,50,35],[11,11,8],[3,4,3],[16,14,10]],
    [[75,65,40],[13,12,7],[4,4,2],[24,22,14]],
    [[60,54,36],[10,10,6],[5,2,1],[22,20,13]],
    [[76,68,46],[15,14,9],[7,3,2],[26,23,16]],
    [[68,61,41],[14,13,9],[3,5,4],[22,20,13]],
    [[72,65,43],[15,10,3],[8,1,1],[18,16,11]],
    [[44,40,26],[9,8,5],[2,4,2],[14,13,8]],
    [[48,43,29],[10,9,5],[2,3,3],[18,16,11]],
  ];
  for(const [topic,row] of counts.entries())for(const band of [0,1,2]){
    const list=practicePool(items,{topic:String(topic),band:String(band)});
    const unit=(type,key)=>new Set(list.filter(q=>type.test(q.type)).map(q=>q[key])).size;
    assert.deepEqual([unit(/^W01$/,'group'),unit(/^G0[124]$/,'group'),unit(/^G03$/,'goal'),unit(/^D/,'group')],
      row.map(col=>col[band]),topic+' / '+band);
    assert.ok(list.every(q=>q.topic===topic && q.band===band));
    for(const q of list.filter(x=>x.groups))for(const key of q.groups)
      assert.ok(list.some(x=>x.type==='W01' && x.group===key),q.id);
    const batch=select(list,{mode:'custom',count:20,seed:62});
    assert.deepEqual([...new Set(batch.map(q=>q.type[0]))].sort(),['D','G','W']);
    const used=batch.flatMap(groups);
    assert.equal(new Set(used).size,used.length);
  }
});
test('불가능한 교집합은 비우고 비대상 분야는 제한을 해제한다',async()=>{
  const {practicePool}=await import('../web/src/course/life/scope.js');
  const f={topic:'2',band:'2',domain:'D',script:'katakana'};
  assert.equal(practicePool(items,f).length,0);
  assert.equal(practicePool(items,{...f,script:'',domain:'L'}).length,50);
  assert.equal(practicePool(items,{...f,script:'',domain:'',type:'K01'}).length,208);
  assert.ok(!practicePool(items,{topic:'',band:'1',sound:true}).some(q=>q.audio));
  assert.ok(practicePool(items,{topic:'',band:'0',sound:true}).some(q=>q.audio));
  assert.equal(practicePool(items,{topic:'',band:'',domain:'W',type:'W01'}).length,1500);
});
test('짝짓기 세트가 네 개별 단어를 차지해도 가능한 문제 수를 줄이지 않는다',()=>{
  const pair=items.find(q=>q.type==='W07');
  const pool=[pair,...pair.groups.map(k=>items.find(q=>q.group===k && q.type==='W01'))];
  for(const seed of [1,62,3204])assert.equal(select(pool,{mode:'free',count:4,seed}).length,4);
});
test('복습은 이전에 푼 기초 조사보다 어려운 예문으로 바뀌지 않는다',()=>{
  const q=byId.get('G01:apple');
  const wrong={answerId:1,runId:'old',qid:q.id,group:q.group,scheduled:true,
    createdAt:'2026-12-20T10:00:00',effects:[{goal:q.goal,isCorrect:false}]};
  const state=analyze({answers:[wrong]},'2026-12-20');
  const harder={...q,band:2,id:'G01:new',group:'other'};
  assert.equal(select([harder],{mode:'weak',seed:17},state).length,0);
  assert.deepEqual(ids(select([q,harder],{mode:'weak',seed:2},state)),[q.id]);
});
test('확장 전체에서 모든 정답이 채점 가능하고 ID와 보기가 고유하다',()=>{
  assert.equal(new Set(ids(items)).size,items.length);
  const rows=items.filter(q=>q.type==='G03');
  assert.equal(new Set(rows.map(q=>q.goal)).size,100);
  for(const goal of new Set(rows.map(q=>q.goal)))assert.equal(rows.filter(q=>q.goal===goal).length,3,goal);
  for(const q of items){
    assert.ok(q.id.length<=256 && q.group.length<=256 && q.goal.length<=256 && q.explain.length<=8192,q.id);
    if(q.kind==='choice')assert.equal(new Set(q.options).size,q.options.length,q.id);
    const ans=q.kind==='pairs'?q.matches:q.kind==='order'?q.options.map((_,i)=>i):q.answer;
    assert.ok(grade(q,ans).isCorrect,q.id);
  }
});

test('다른 탭이 연습 목록 확인 뒤 제출하면 이전 버전의 회차는 저장되지 않는다',async()=>{
  const { IDBFactory, IDBKeyRange }=await import('fake-indexeddb');
  const { openStore }=await import('../web/src/storage/db.js');
  globalThis.indexedDB=new IDBFactory();
  globalThis.IDBKeyRange=IDBKeyRange;
  const store=await openStore();
  try {
    const previous=await store.course();
    const run={mode:'custom',level:0,title:'연습',day:'2026-12-20',createdAt:'2026-12-20T00:00:00',
      seed:90,runId:'r1',questions:1,ids:['D01:morning'],version:'1',repeat:false};
    await store.startCourse(run,previous.generation,previous.revision);
    await assert.rejects(store.startCourse({...run,runId:'r2'},previous.generation,previous.revision),{code:'CONFLICT'});
    assert.equal((await store.course()).runs.length,1);
  }finally{store.close();}
});

test('철회된 목표의 과거 오답은 보존하고 풀 수 있는 복습 수에서 제외한다',()=>{
  const goal='retired:old';
  const wrong={answerId:1,runId:'old',qid:'W01:old',group:'retired',scheduled:true,
    createdAt:'2026-12-20T10:00:00',effects:[{goal,isCorrect:false}]};
  const state=analyze({answers:[wrong]},'2026-12-21',byId);
  assert.equal(state.targets.get(goal).open,true);
  assert.equal(state.targets.get(goal).unavailable,true);
  assert.equal(state.due,0);
  assert.equal(state.weak,0);
});

test('오답 한 단어만 복습할 때 다른 단어의 복습 일정을 건드리지 않는다',()=>{
  const q=items.find(x=>x.type==='W07' && x.practiceOnly);
  const single=items.find(x=>x.type==='W01' && x.goal===q.goals[0]);
  for(let seed=1;seed<=20000;seed+=1500) {
    const opts={mode:'weak',seed,goals:new Set([single.goal])};
    assert.deepEqual(ids(select([q,single],opts)),[single.id]);
    assert.deepEqual(ids(select([q],opts)),[q.id]);
  }
});

test('한 문제부터 50문제까지 가능한 수량만 내고 다음 묶음에서도 조건을 지킨다',async()=>{
  const {practicePool}=await import('../web/src/course/life/scope.js');
  const rows=practicePool(items,{domain:'W',topic:'5',band:'1',type:'W01'});
  for(const n of [0,1,4,5,20,50]) for(const seed of [1,2]){
    const batch=select(rows.slice(0,n),{mode:'custom',count:50,seed});
    assert.equal(batch.length,n);
    assert.equal(new Set(batch.map(q=>q.group)).size,n);
    assert.ok(batch.every(q=>q.topic===5 && q.band===1 && q.type==='W01'));
  }
});

test('전역 복습의 문자 대체는 기초, 주제를 고른 연습은 정해진 범위만 허용한다',async()=>{
  const {replacementPool}=await import('../web/src/course/life/scope.js');
  const fallback=replacementPool(items);
  assert.ok(fallback.length && fallback.every(q=>!q.audio && !q.band));
  const scoped=replacementPool(items,{domain:'W',topic:'2',band:'2',level:'6'});
  assert.ok(scoped.length && scoped.every(q=>q.topic===2 && q.band===2 && q.level===6));
});

test('맞춤 분야 순환보다 부족한 배정량을 기한 복습에서 보충하는 규칙이 우선한다',async()=>{
  const {practicePool}=await import('../web/src/course/life/scope.js');
  const list=practicePool(items,{band:'0'});
  const answers=list.filter(q=>q.type==='D01').slice(0,20).map((q,i)=>({
    qid:q.id,group:q.group,type:q.type,answerId:i+1,runId:'earlier',
    scheduled:true,createdAt:'2026-12-18',effects:[{goal:q.goal,isCorrect:true}],
  }));
  const state=analyze({answers},'2026-12-20',byId);
  const batch=select(list,{mode:'custom',count:20,seed:3},state);
  assert.equal(batch.filter(q=>state.targets.get(q.goal)?.bucket===2).length,14);
});

test('기한이 지난 한 발음이 서로 다른 예문으로 한 회차를 채우지 않는다',async()=>{
  const {practicePool}=await import('../web/src/course/life/scope.js');
  const q=items.find(x=>x.type==='G02');
  const state=analyze({answers:[{qid:q.id,group:q.group,type:q.type,answerId:1,runId:'yesterday',
    scheduled:true,createdAt:'2026-12-18',effects:[{goal:q.goal,isCorrect:true}]}]},'2026-12-20',byId);
  const batch=select(practicePool(items,{}),{mode:'custom',count:20,seed:3},state);
  assert.equal(batch.filter(x=>x.goal===q.goal).length,1);
});

test('독립 풀이와 교차 검토를 거친 자료만 승인본으로 배포한다',()=>{
  const approved=items.filter(q=>'WGD'.includes(q.type[0]));
  const hash=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  // 보기·힌트·해설이 바뀌면 docs/reviews/2026-12-20-life.md의 재검토 절차를 먼저 따른다.
  const revision='7ae7e2b09cbeff5abd090f6f16c15a2ce66326b7ec0365b8fc1e06f2995cb788';
  assert.equal(hash(approved),revision);
  const q=approved.find(x=>x.type==='D01');
  for(const change of [{explain:'A(친구)「こんにちは。」 안녕.'},{options:[q.answer,q.answer]}, {goal:'unknown'}]){
    assert.notEqual(hash(approved.map(row=>row===q?{...q,...change}:row)),revision);
  }
});

test('기존 인사와 보조 문항을 포함해 고유한 두 사람 대본만 장면으로 집계한다',()=>{
  const scripts=new Map();
  for (const q of items.filter(x=>x.type[0]==='D')){
    const key=[...q.explain.matchAll(/[AB]\([^)]+\)「([^」]+)」/gu)].map(m=>m[1]).join('')
      .normalize('NFKC').replace(/[\s\p{P}]/gu,'');
    if(scripts.has(key))assert.equal(scripts.get(key),q.group);
    scripts.set(key,q.group);
  }
  assert.equal(scripts.size,500);
});
