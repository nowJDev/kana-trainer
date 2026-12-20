// 이전 공개판과 현재판에서 동일한 이력·시드의 문제, 보기 순서와 채점 효과를 대조한다.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const course = pathToFileURL(resolve(process.argv[2]||'.','web/src/course')+'/');
const { beginner } = await import(new URL('paths.js',course));
const { analyze, select, grade, optionsFor } = await import(new URL('engine.js',course));
const hash=createHash('sha256');
const answers=beginner.items.slice(0,2723).filter((q,i)=>i%23===0 && !q.goals).map((q,i)=>({
  qid:q.id,group:q.group,type:q.type,effects:[{goal:q.goal,isCorrect:i%2===0}],
  answerId:i+1,scheduled:true,createdAt:i%3?'2026-12-19':'2026-12-20',runId:'old'+Math.floor(i/20),
}));
const states=[analyze({},'2026-12-20'),analyze({answers},'2026-12-20',beginner.byId)];
const modes=['daily','timer','survival','exam',...Array(6).fill('level')];
let questions=0;
for(let seed=1;seed<=1000;seed++) {
  for(const [index,mode] of modes.entries()) {
    const opts={mode,level:mode==='level'?index+1:0,seed};
    const batch=select(beginner.items,opts,states[seed%2]);
    assert.ok(batch.length);
    const result=batch.map((q,i)=>{
      assert.ok(!q.practiceOnly);
      const order=optionsFor(q,seed+Math.imul(i+1,2654435761));
      const value=q.kind==='order'?order:q.kind==='input'?q.answer:q.options[order[0]];
      return [q.id,order,grade(q,value)];
    });
    hash.update(JSON.stringify(result));
    questions+=batch.length;
  }
}
const digest=hash.digest('hex');
console.log({runs:1000*modes.length,questions,digest});
if(!process.argv[2])assert.equal(digest,'90ac8f237f9c47b3c95000e39359a024dafc797fa2a99d50b64c940d778228e6');
