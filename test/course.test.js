// 확장 학습의 일정, 단계, 시드별 조합과 입력 판정을 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { select, analyze, grade, unlocked, quotas, pass, optionsFor } from '../web/src/course/engine.js';
import { parse } from '../web/src/chat/parse.js';

const sample = (id, type='W01',level=6) => ({
  id, group:id, goal:id+':meaning', type, level, kind:'choice', options:['학교','시장','가게','자전거'], answer:'학교',
});
const pool = Array.from({length:80},(_,i)=>sample(String(i),['W01','W02','W05','W06'][i%4]));
const answer = (id,date,correct,helped=false) => ({
  runId:String(id), answerId:id, scheduled:true, createdAt:date+'T12:00:00', group:'school', helped,
  effects:[{goal:'school:1:spelling',isCorrect:correct}],
});
test('공통 과정은 완료한 한 문자 체계만 필요하고 다른 활동으로 열리지 않는다',()=>{
  const old={mode:'word:katakana:level4',questions:20,correct:16};
  const done={mode:'level',level:5,reason:'complete',submitted:20,correct:16,questions:20};
  assert.equal(pass(15),false);
  assert.equal(pass(16),true);
  assert.equal(unlocked([{...old,correct:15}],{runs:[]}),4);
  assert.equal(unlocked([old],{runs:[{...done,mode:'free'}]}),5);
  assert.equal(unlocked([],{admission:{},runs:[done]}),6);
  assert.equal(unlocked([old],{runs:[{...done,submitted:19}]}),5);
  assert.match(parse('확장 학습 오답').error,/확장/);
});
test('자력 정답만 해결 처리하고 초기화 후 일정과 과정 간 같은 목표를 보존한다',()=>{
  const rows=[answer(1,'2026-12-30',false),answer(2,'2026-12-30',true,true)];
  const calc=(cleared=0)=>analyze({answers:rows,cleared},'2026-12-31');
  const goal='school:1:spelling';
  assert.equal(calc().targets.get(goal).open,true);
  assert.equal(calc().due,1);
  rows.push(answer(3,'2026-12-31',true));
  assert.equal(calc().targets.get(goal).open,false);
  assert.equal(calc().targets.get(goal).next,'2027-01-01');
  rows.push(answer(4,'2027-01-01',true),answer(5,'2027-01-02',true));
  assert.equal(calc().targets.get(goal).next,'2027-01-04');
  rows.push(answer(6,'2027-01-03',false));
  assert.equal(calc().targets.get(goal).open,true);
  assert.equal(calc(6).targets.get(goal).errors,0);
  assert.equal(calc(6).targets.get(goal).next,'2027-01-04');
  const extra={...sample('学校'),goal,courseId:'jlpt.n5'};
  const fresh={...sample('学校.n4'),goal:'school:1:kanji',courseId:'jlpt.n4'};
  assert.deepEqual(select([extra,fresh],{mode:'weak',seed:1},calc()).map(x=>x.id),['学校']);
  assert.equal(calc().targets.has(fresh.goal),false);
});
test('복습일은 기기 날짜 기준 1·3·7·14·30일이며 도전 통계로 달라지지 않는다',()=>{
  const rows=[];
  for(const [i,d] of ['2026-01-01','2026-01-02','2026-01-05','2026-01-12','2026-01-26'].entries())
    rows.push(answer(i+1,d,true));
  rows.push({...answer(6,'2026-01-27',false),scheduled:false});
  assert.equal(analyze({answers:rows},'2026-01-27').targets.values().next().value.next,'2026-02-25');
});
test('1천 시드에서 고정 칸·중복 방지·재현성·개인화 비율과 후보 부족을 확인한다',()=>{
  assert.deepEqual(quotas(5),[2,1,1,1]);
  const answers=pool.slice(0,45).map((q,i)=>({...answer(i+1,i<30?'2026-06-01':'2026-05-01',i>=15),effects:[{goal:q.goal,isCorrect:i>=15}]}));
  const state=analyze({answers},'2026-06-01');
  for(let seed=1;seed<=1000;seed++){
    const opts={mode:'level',level:6,seed};
    const picked=select(pool,opts,state);
    assert.equal(new Set(picked.map(q=>q.group)).size,20);
    assert.deepEqual(['W01','W02','W05','W06'].map(t=>picked.filter(q=>q.type===t).length),[6,6,4,4]);
    const free=select(pool,{mode:'free',seed},state);
    assert.deepEqual([0,1,2,3].map(i=>free.filter(q=>(state.targets.get(q.goal)?.bucket??1)===i).length),[6,6,4,4]);
    assert.deepEqual(select(pool,opts,state),picked);
  }
  assert.equal(select([pool[0],pool[0]],{mode:'free',seed:1},state).length,1);
  assert.equal(select([pool[0]],{mode:'level',level:6,seed:1},state).length,0);
});
test('문자·단어·반복 토큰·일대일 연결과 미완성 입력을 구분한다',()=>{
  const q={kind:'input',answer:'shi',aliases:['si']};
  assert.ok(grade(q,' SI ').isCorrect);
  assert.throws(()=>grade(q,' '));
  assert.equal(grade({...q,answer:'gakkou',aliases:[]},'gakou').isCorrect,false);
  const tiles={kind:'order',options:['な','な','ば'],answer:'ばなな'};
  assert.ok(grade(tiles,[2,1,0]).isCorrect);
  assert.throws(()=>grade(tiles,[2,0,0]));
  const pairs={kind:'pairs',options:['あ','い','う'],matches:['a','i','u'],goals:['A','I','U']};
  assert.deepEqual(grade(pairs,['a','u','i']).effects.map(e=>e.isCorrect),[true,false,false]);
  assert.deepEqual(new Set(optionsFor(tiles,3)),new Set([0,1,2]));
});

import { catalog } from '../web/src/course/catalog.js';
import { listening } from '../web/src/course/listening.js';

test('정답과 허용 어순으로 시작하지 않고 위치 문제는 왼쪽부터 번호 순이다',()=>{
  for (const q of catalog) {
    if (q.kind==='order') for (const seed of [1,10752,99999,74497])
      assert.equal(grade(q,optionsFor(q,seed)).isCorrect,false,q.id);
    if (q.type==='K08') assert.deepEqual(optionsFor(q,3),[0,1,2,3]);
  }
});

test('실제 문항 33유형은 음성이 없어도 공통 단계 두 회분과 평가를 구성한다',()=>{
  const all=[...catalog,...listening];
  assert.equal(new Set(all.map(q=>q.type)).size,33);
  for (const level of [5,6,7,8,9,10,0]) {
    const opts={level,mode:level?'level':'exam',seed:193};
    const items=select(all,opts);
    const distinct=new Set(items.map(q=>q.group));
    assert.equal(distinct.size,level?20:50);
    assert.ok(items.every(q=>!q.audio));
    const second=select(all.filter(q=>!distinct.has(q.group)),opts);
    assert.equal(second.length,items.length);
  }
});

test('짝짓기와 듣기 필터가 답을 미리 주거나 범위를 벗어나지 않는다',()=>{
  const q=catalog.find(q=>q.type==='W07');
  assert.notDeepEqual(optionsFor(q,110605),[0,1,2,3]);
  assert.equal(listening.find(q=>q.id==='L05:041').script,'hiragana');
  assert.equal(listening.find(q=>q.id==='L05:045').script,'mixed');
});

test('같은 조사 쓰임이 여러 문장에 나와도 한 목표면 약점 복습은 한 문제다',()=>{
  const q=catalog.find(x=>x.type==='G01');
  const state=analyze({answers:[{...answer(1,'2026-12-20',false),group:q.group,
    effects:[{goal:q.goal,isCorrect:false}]}]},'2026-12-20');
  assert.equal(select(catalog,{mode:'weak',seed:10},state).length,1);
});

test('확장 연습 통계가 기본 통계로 응답되지 않는다',()=>{
  for (const text of ['종합 평가 정답률','생존 정답률','시간 도전 통계','듣기 성적','공통 도전 오답','오늘의 문제 성적']) {
    assert.match(parse(text).error,/확장/,text);
  }
});

test('짝짓기의 단어도 직전 두 묶음의 중복에서 보호한다',()=>{
  const q=catalog.find(x=>x.kind==='pairs');
  const state=analyze({answers:[{...answer(1,'2026-12-20',true),group:q.group,type:q.type,
    effects:q.goals.map(goal=>({goal,isCorrect:true}))}]},'2026-12-20');
  assert.ok(q.groups.every(id=>state.recent[0].has(id)));
});

test('독해가 듣기의 질문과 정답을 반복하지 않는다',()=>{
  for (const q of listening) assert.ok(!catalog.some(a=>a.prompt===q.prompt && a.answer===q.answer),q.id);
});
