// 단원 회차, 제출, 일정과 통과 이력을 하나의 트랜잭션으로 다룬다.
import { requireValid as check } from './records.js';
import { pathById,progress,sharedGoals,poolFor } from '../paths/model.js';
import { checkEntry,checkReply,effectsFor,learning,questions,supported } from '../paths/records.js';
import { updateSchedule } from '../course/engine.js';

export const pathStores=['pathRuns','pathAnswers','pathEffects','pathProgress'];
export function createPaths(db) {
  const runs=db.createObjectStore('pathRuns',{keyPath:'runId'});
  runs.createIndex('start','start',{unique:true});
  const answers=db.createObjectStore('pathAnswers',{keyPath:'answerId'});
  answers.createIndex('submissionId','submissionId',{unique:true});
  answers.createIndex('question',['runId','number'],{unique:true});
  db.createObjectStore('pathEffects',{keyPath:'answerId'});
  db.createObjectStore('pathProgress',{keyPath:['courseId','id']});
}

export async function readPaths(read,stores,state) {
  const [runs,answers]=await Promise.all([read(stores.pathRuns.index('start').getAll()),read(stores.pathAnswers.getAll())]);
  return {runs,answers,cleared:state.pathsCleared??{},generation:state.generation,revision:state.revision};
}

function cacheProgress(stores,runs,run) {
  const p=pathById(run.courseId);
  for(const {id,best,latest,first,open} of progress(p,runs)) {
    stores.pathProgress.put({courseId:p.id,id,best,latest,first,open});
  }
}

const instant=a=>Date.parse(a.createdAt+'Z')-(a.offset??0)*60000;
export function rebase(hist,course) {
  let i=0;
  const answers=hist.answers.map(a=>{
    if(!sharedGoals.includes(a.goal)) return a;
    while(i<course.answers.length) {
      const b=course.answers[i],day=b.createdAt.slice(0,10).localeCompare(a.createdAt.slice(0,10));
      if(day>0||!day&&instant(b)>instant(a)) break;
      i++;
    }
    return {...a,bAfter:course.answers[i-1]?.answerId??0};
  });
  return {...hist,answers,cleared:{...hist.cleared,beginner:0}};
}

export function replacePaths(stores,state,hist,course) {
  for(const name of pathStores) stores[name].clear();
  state.pathsCleared=hist.cleared;
  state.pathSeq=0;
  const seen=new Set();
  for(const r of hist.runs) {
    stores.pathRuns.add(r);
    state.pathSeq=Math.max(state.pathSeq,r.start,r.end??0);
    if(!seen.has(r.courseId)) cacheProgress(stores,hist.runs,r);
    seen.add(r.courseId);
  }
  let shared=false;
  for(const a of hist.answers) {
    stores.pathAnswers.add(a);
    state.pathSeq=Math.max(state.pathSeq,a.answerId);
    if(sharedGoals.includes(a.goal)) shared=true;
  }
  for(const e of effectsFor(hist)) stores.pathEffects.add(e);
  if(shared) {
    for(const {goal,stage,next,lastDay} of learning(hist,course,'').targets.values()) {
      if(sharedGoals.includes(goal)) stores.courseGoals.put({goal,stage,next,lastDay});
    }
  }
}

const sequence=state=>state.pathSeq=(state.pathSeq??0)+1;
function stop(stores,state,r,endedAt) {
  Object.assign(r,{reason:'stop',endedAt,end:sequence(state)});
  stores.pathRuns.put(r);
}

export function pathMethods(read,query,change) {
  const prepared=new Map();
  const runById=id=>query(s=>read(s.pathRuns.get(id)));
  return {
    paths:()=>query((s,state)=>readPaths(read,s,state)),
    recentPath:()=>query(async stores=>(await read(stores.pathRuns.index('start').openCursor(null,'prev')))?.value),
    async startPath(row,{generation,revision},replace=false) {
      const run=structuredClone(row);
      check(supported(run)&&!pathById(run.courseId)?.readonly&&!run.archive&&!run.reason&&!run.end&&!run.endedAt
        &&run.submitted===0&&run.correct===0&&run.helped===0);
      const items=await questions(run);
      const result=await change({generation,revision},async(stores,state)=>{
        const prior=await read(stores.pathRuns.index('start').getAll());
        if(run.mode==='assessment'&&replace) {
          const active=prior.find(r=>r.courseId===run.courseId&&r.nodeId===run.nodeId&&r.mode===run.mode&&!r.reason&&!r.archive);
          check(active,'기존 평가가 이미 종료됐습니다.');
          stop(stores,state,active,run.createdAt);
        }
        checkEntry(run,prior);
        run.start=sequence(state);
        stores.pathRuns.add(run);
        return {value:run};
      });
      prepared.clear();
      prepared.set(run.runId,items);
      return result;
    },
    async submitPath(input,generation) {
      const a=structuredClone(input);
      check(!('answerId' in a)&&!('bAfter' in a));
      const items=prepared.get(a.runId)??await questions(await runById(a.runId));
      return change({generation},async(stores,state)=>{
        const {pathRuns,pathAnswers,pathEffects,courseAnswers,courseGoals}=stores;
        const r=await read(pathRuns.get(a.runId));
        check(r&&items&&!r.archive&&!pathById(r.courseId).readonly&&items[a.number-1]?.id===r.ids[a.number-1]);
        checkReply(a,r,items);
        const saved=await read(pathAnswers.index('submissionId').get(a.submissionId));
        if(saved) {
          const {answerId,bAfter,...rest}=saved;
          check(JSON.stringify(rest)===JSON.stringify(a),'이미 다른 답안이 저장되었습니다.');
          return {unchanged:true,value:r};
        }
        check(!r.reason&&a.number===r.submitted+1,'이미 끝났거나 제출 순서가 다른 회차입니다.');
        const shared=sharedGoals.includes(a.goal);
        if(shared) a.bAfter=(await read(courseAnswers.openKeyCursor(null,'prev')))?.key??0;
        a.answerId=sequence(state);
        pathAnswers.add(a);
        r.submitted++;
        if(a.isCorrect) r.correct++;
        if(a.helped) r.helped++;
        if(r.submitted===r.ids.length) Object.assign(r,{reason:'complete',endedAt:a.createdAt,end:a.answerId});
        pathRuns.put(r);
        if(r.mode==='practice'||r.reason) {
          const answers=r.mode==='practice'?[a]:await read(pathAnswers.index('question').getAll(IDBKeyRange.bound([r.runId,1],[r.runId,20])));
          for(const e of effectsFor({runs:[r],answers})) pathEffects.add(e);
          if(shared) {
            const target=await read(courseGoals.get(a.goal))??{goal:a.goal,next:'',stage:-1};
            updateSchedule(target,a.createdAt.slice(0,10),a.isCorrect&&!a.helped);
            courseGoals.put(target);
          }
          if(r.mode==='assessment') cacheProgress(stores,await read(pathRuns.index('start').getAll()),r);
        }
        return {value:r};
      });
    },
    async replacePathItem(id,index,qid,generation) {
      const run=await runById(id);
      check(run.mode==='practice'&&supported(run)&&!run.archive&&!pathById(run.courseId).readonly);
      const pool=await poolFor(pathById(run.courseId),run.nodeId);
      const old=pool.find(q=>q.id===run.ids[index]),q=pool.find(q=>q.id===qid);
      check(old?.audio&&q?.form==='P'&&!q.audio&&q.nodeId===old.nodeId&&q.topic===old.topic&&q.answer!==old.answer);
      run.ids[index]=qid;
      const items=await questions(run);
      await change({generation},async({pathRuns})=>{
        const current=await read(pathRuns.get(id));
        check(!current.reason&&current.submitted===index&&current.ids[index]===old.id);
        current.ids[index]=qid;
        pathRuns.put(current);
      });
      prepared.set(id,items);
    },
    endPath:(id,endedAt,generation)=>change({generation},async(stores,state)=>{
      const run=await read(stores.pathRuns.get(id));
      check(run&&!run.reason&&!run.archive);
      stop(stores,state,run,endedAt);
      return {value:run};
    }),
    clearPaths:(key,{generation,revision})=>change({generation,revision},async(stores,state)=>{
      check(pathById(key)||key==='shared');
      state.pathsCleared={...state.pathsCleared,[key]:state.pathSeq??0};
      if(key==='shared') state.pathsCleared.beginner=(await read(stores.courseAnswers.openKeyCursor(null,'prev')))?.key??0;
    }),
  };
}
