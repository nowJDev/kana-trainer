// 원고 버전과 제출 순서를 대조해 단원 진도와 복습 사건을 다시 계산한다.
import {requireValid as check} from '../storage/records.js';
import {assessment,mark,orderFor,pathById,poolFor,progress,sharedGoals} from './model.js';
import {analyze} from '../course/engine.js';

const integer=v=>Number.isSafeInteger(v)&&v>=0&&v<Number.MAX_SAFE_INTEGER;
const text=v=>typeof v==='string'&&!!v.trim();
const time=v=>text(v)&&v.length===19&&Number.isFinite(Date.parse(v+'Z'))&&new Date(v+'Z').toISOString().slice(0,19)===v;
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const offset=v=>Number.isInteger(v)&&Math.abs(v)<=840;
export const supported=run=>run.packVersion==='1'&&run.ruleVersion==='1';

export function makeRun(p,nodeId,form,seed,items,filters,createdAt) {
  const unit=p.units.find(u=>u.id===nodeId);
  return {runId:crypto.randomUUID(),courseId:p.id,nodeId,form,seed,filters,
    title:p.name+' · '+(unit?unit.no+' '+unit.label:'전체 단원'),mode:form==='P'?'practice':'assessment',
    createdAt,offset:-new Date().getTimezoneOffset(),packVersion:'1',ruleVersion:'1',
    ids:items.map(q=>q.id),submitted:0,correct:0,helped:0};
}

export function reply(run,q,i,answer,helped,elapsed,createdAt) {
  return {runId:run.runId,submissionId:run.runId+':'+(i+1),number:i+1,qid:q.id,
    type:q.type,goal:q.goal,group:q.group,text:q.transcript??q.text,prompt:q.prompt,
    order:orderFor(q,run.seed,i),expected:q.answer,explain:q.explain,
    answer,isCorrect:mark(q,answer),helped,createdAt,elapsed,offset:-new Date().getTimezoneOffset()};
}

export async function questions(run,cache=new Map()) {
  const p=pathById(run.courseId),exam=run.mode==='assessment';
  check(p&&text(run.runId)&&text(run.title)&&time(run.createdAt)&&offset(run.offset)&&integer(run.seed)&&run.seed<=0xffffffff
    &&(exam?['A','B'].includes(run.form):run.mode==='practice'&&run.form==='P')
    &&(p.units.some(u=>u.id===run.nodeId)||(!exam&&run.nodeId==='all'))
    &&Array.isArray(run.ids)&&run.ids.every(text)&&new Set(run.ids).size===run.ids.length
    &&(exam?run.ids.length===20:run.ids.length>0&&run.ids.length<=50)&&text(run.packVersion)&&text(run.ruleVersion));
  if(!supported(run)) return null;
  const key=p.id+'/'+run.nodeId;
  if(!cache.has(key)) {
    const pool=await poolFor(p,run.nodeId);
    cache.set(key,{pool,byId:new Map(pool.map(q=>[q.id,q]))});
  }
  const {pool,byId}=cache.get(key);
  if(exam) {
    const items=assessment(p,pool,run.form,run.seed);
    check(equal(run.ids,items.map(q=>q.id)),'평가 문항과 순서가 원본과 다릅니다.');
    return items;
  }
  const items=run.ids.map(id=>byId.get(id));
  check(items.every(q=>q?.form==='P')&&new Set(items.map(q=>q.group)).size===items.length);
  return items;
}

export function checkReply(a,run,items) {
  check(a&&a.runId===run.runId&&integer(a.number)&&a.number>0&&a.submissionId===run.runId+':'+a.number
    &&run.ids[a.number-1]===a.qid&&time(a.createdAt)&&offset(a.offset)&&integer(a.elapsed)
    &&typeof a.isCorrect==='boolean'&&typeof a.helped==='boolean'&&(!a.helped||run.mode==='practice')
    &&[a.type,a.goal,a.group,a.prompt,a.text,a.answer,a.expected,a.explain].every(text)&&Array.isArray(a.order)&&a.order.every(text));
  if(!items) return;
  const expected=reply(run,items[a.number-1],a.number-1,a.answer,a.helped,a.elapsed,a.createdAt);
  check(Object.keys(expected).every(k=>k==='offset'||equal(expected[k],a[k])),'답안과 원본 문항의 판정이 다릅니다.');
}

export function checkEntry(run,prior) {
  if(run.mode!=='assessment'||run.archive) return;
  const u=progress(pathById(run.courseId),prior).find(x=>x.id===run.nodeId);
  check(u.open&&u.form===run.form&&!u.active,'이전 단원 통과 여부와 진행 중인 평가를 확인하세요.');
}

// 세 영역의 변경 번호와 별개로 시작·제출·중단의 상대 순서를 보존한다.
export async function validatePaths(hist,course) {
  check(hist&&Array.isArray(hist.runs)&&Array.isArray(hist.answers)&&hist.cleared&&typeof hist.cleared==='object');
  const cache=new Map(),runs=new Map(),sequence=new Set(),prior=[];
  const keys=new Set([0,...course.answers.map(a=>a.answerId)]);
  function claim(id) {
    check(integer(id)&&id&&!sequence.has(id));
    sequence.add(id);
  }
  let last=0;
  for(const r of hist.runs) {
    claim(r.start);
    check(r.start>last&&!runs.has(r.runId));
    last=r.start;
    const items=await questions(r,cache);
    const exam=r.mode==='assessment';
    check(integer(r.submitted)&&integer(r.correct)&&integer(r.helped)&&r.submitted<=r.ids.length&&
      (r.reason==='complete'?r.submitted===r.ids.length:r.submitted<r.ids.length&&(r.reason==='stop'||!r.reason)));
    if(r.reason) {
      check(time(r.endedAt)&&integer(r.end)&&r.end>r.start);
      if(r.reason==='stop') claim(r.end);
    } else check(r.end===undefined&&r.endedAt===undefined);
    delete r.archive;
    if(!items) r.archive=true;
    if(exam&&!r.archive) {
      const past=prior.filter(a=>a.courseId===r.courseId&&a.mode==='assessment');
      check(!past.some(a=>!a.archive&&a.nodeId===r.nodeId&&(!a.end||a.end>r.start)));
      const before=past.filter(a=>a.end<r.start);
      const unit=progress(pathById(r.courseId),before).find(u=>u.id===r.nodeId);
      if(!unit.open&&before.some(a=>a.archive)) r.archive=true;
      else if(before.some(a=>a.archive&&a.nodeId===r.nodeId)&&unit.form!==r.form) r.archive=true;
      else checkEntry(r,before);
    }
    runs.set(r.runId,{run:r,items,count:0,correct:0,helped:0});
    prior.push(r);
  }
  last=0;
  let anchor=0;
  for(const a of hist.answers) {
    claim(a.answerId);
    const entry=runs.get(a.runId);
    check(entry&&a.answerId>last&&a.answerId>entry.run.start&&a.number===++entry.count);
    last=a.answerId;
    const {run,items}=entry;
    checkReply(a,run,items);
    check(!run.end||last<run.end||run.reason==='complete'&&last===run.end);
    if(a.number===run.submitted&&run.reason==='complete') check(last===run.end&&a.createdAt===run.endedAt);
    if(sharedGoals.includes(a.goal)&&items) {
      check(keys.has(a.bAfter)&&a.bAfter>=anchor);
      anchor=a.bAfter;
    }
    if(a.isCorrect) entry.correct++;
    if(a.helped) entry.helped++;
  }
  for(const {run,count,correct,helped} of runs.values()) check(count===run.submitted&&correct===run.correct&&helped===run.helped);
  for(const [key,id] of Object.entries(hist.cleared))
    if(key==='beginner') check(keys.has(id));
    else check((pathById(key)||key==='shared')&&(id===0||sequence.has(id)));
  return hist;
}

export function effectsFor({runs,answers}) {
  const index=new Map(runs.map(r=>[r.runId,r])),events=[];
  for(const a of answers) {
    const r=index.get(a.runId),exam=r.mode==='assessment';
    if(r.archive||exam&&r.reason!=='complete') continue;
    events.push({answerId:a.answerId,applied:exam?r.end:a.answerId,courseId:r.courseId,
      createdAt:exam?r.endedAt:a.createdAt,goal:a.goal,isCorrect:a.isCorrect,helped:a.helped});
  }
  return events.sort((a,b)=>a.applied-b.applied||a.answerId-b.answerId);
}

// 마지막으로 사용한 입문 답안 키를 기준으로 두 저장소의 공유 사건을 한 번씩만 합친다.
export function learning(hist,course,day,byId) {
  const rows=[],byAnswer=new Map(hist.answers.map(a=>[a.answerId,a]));
  const events=effectsFor(hist),shared=events.filter(e=>sharedGoals.includes(e.goal));
  let i=0;
  function append(a,visible,effects) {
    rows.push({...a,scheduled:true,answerId:visible?1:0,effects});
  }
  function addC(e) {
    const a=byAnswer.get(e.answerId);
    const boundary=hist.cleared[sharedGoals.includes(e.goal)?'shared':e.courseId]??0;
    append({...a,createdAt:e.createdAt,source:e.courseId},e.applied>boundary,[{goal:e.goal,isCorrect:e.isCorrect}]);
  }
  for(const a of course.answers) {
    while(i<shared.length&&byAnswer.get(shared[i].answerId).bAfter<a.answerId) addC(shared[i++]);
    if(!a.scheduled) continue;
    const effects=a.effects.filter(e=>sharedGoals.includes(e.goal));
    if(effects.length) append(a,a.answerId>Math.max(course.cleared,hist.cleared.beginner??0),effects);
  }
  while(i<shared.length) addC(shared[i++]);
  const state=analyze({answers:rows},day,byId);
  if(byId) return state;
  const own=events.filter(e=>!sharedGoals.includes(e.goal)).map(e=>{
    const a=byAnswer.get(e.answerId);
    return {...a,source:e.courseId,answerId:e.applied>(hist.cleared[e.courseId]??0)?1:0,createdAt:e.createdAt,
      scheduled:true,effects:[{goal:e.goal,isCorrect:e.isCorrect}]};
  });
  const rest=analyze({answers:own},day);
  for(const [goal,t] of state.targets) rest.targets.set(goal,t);
  return rest;
}
