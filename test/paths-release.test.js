// 공개한 평가와 대체 연습을 다른 과정·입문·음원 전체와 대조해 버전별 승인 자료를 고정한다.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {beginner} from '../web/src/course/paths.js';
import {choose,loadUnit,paths,sharedGoals} from '../web/src/paths/model.js';

const units=[];
for(const p of paths) for(const unit of p.units) units.push(await loadUnit(p.id,unit.id));
const all=units.flat();
const corpus=all.filter(q=>q.type!=='W01');
const normal=s=>s.normalize('NFKC').replace(/\{([^|]+)\|[^}]+\}/gu,'$1').replace(/[\s【】。、!?.「」]/gu,'');

test('모든 평가 지문과 보기 조합은 입문·연습·다른 평가와 분리한다',()=>{
  const byText=new Map(),byOptions=new Map();
  for(const q of [...beginner.items,...corpus.filter(q=>q.form==='P'),...corpus.filter(q=>q.form!=='P')]) {
    const text=normal(q.text??'');
    const options=q.options?.map(normal).sort().join('|');
    if(q.form&&q.form!=='P') {
      assert.ok(!byText.has(text),q.id+' / '+byText.get(text));
      if(options)assert.ok(!byOptions.has(options),q.id+' / '+byOptions.get(options));
    }
    byText.set(text,q.id);
    if(options)byOptions.set(options,q.id);
  }
});

test('같은 단어의 가나 뜻과 한자 풀이를 한 회차의 서로 다른 답으로 노출하지 않는다',()=>{
  for(const [i,word] of ['先生','学校'].entries()) {
    const pool=units.slice(0,15).flat();
    const target=pool.find(q=>q.type==='H02'&&q.text.includes('【'+word+'】'));
    const goals=[target.goal,sharedGoals[i]];
    assert.equal(choose(pool,{count:20,goals},2).length,1);
    assert.equal(choose(pool,{count:20,goals:[goals[1]]},2)[0].id,
      beginner.items.find(q=>q.type==='W01'&&q.goal===goals[1]).id);
  }
});

test('v1 단원별 출제표와 승인 음원은 검수본과 같다',()=>{
  const stamps=['466b1a1a5e771738e5d0217d03c10db59a1ca7c487c111b18c90e50f7fbb4bb8',
    'ce20378fe3bc49101b8d7414e78e8c54fa848ad02e3623317d3d939190ab07f4',
    'ba3a7494e55c73deb8231968b167c78bfe4beda6b32bc2673de53bc4a2ee302b'];
  const registered=[];
  let index=0;
  for(const [n,p] of paths.entries()) {
    const hash=createHash('sha256');
    for(const unit of p.units) {
      const items=units[index++];
      const audio=items.filter(q=>q.type==='J07');
      assert.equal(audio.length,p.kanji?0:2);
      for(const q of items) {
        if(q.type==='W01') continue;
        hash.update(JSON.stringify(q));
        if(q.audio) {
          assert.equal(q.form,'P');
          assert.ok(q.transcript&&q.transcript.includes('\nB')&&q.explain&&q.options.includes(q.answer));
          assert.equal(new Set(q.options).size,4);
          const bytes=readFileSync('web/public/'+q.audio);
          assert.ok(bytes.includes('https://creativecommons.org/licenses/by/3.0/'));
          hash.update(bytes);
          registered.push(q.audio);
          assert.ok(items.some(x=>!x.audio&&x.form==='P'&&x.type!=='W01'&&x.topic===q.topic&&x.answer!==q.answer));
        }
      }
    }
    assert.equal(hash.digest('hex'),stamps[n]);
  }
  assert.deepEqual(registered.sort(),readdirSync('web/public/audio/paths').map(name=>'audio/paths/'+name).sort());
});
