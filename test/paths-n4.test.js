// N4 단원의 영역별 배정과 복습 연결 및 문맥 중복을 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';

const units = [];
for (let n=1; n<=10; n++) {
  const url = new URL('../web/src/paths/content/n4/u'+String(n).padStart(2,'0')+'.js', import.meta.url);
  units.push(existsSync(url) ? (await import(url)).default : []);
}

test('N4 원고는 서로 다른 본문과 ID를 가진 800문항이다', () => {
  const all=units.flat();
  assert.equal(all.length,800);
  assert.equal(new Set(all.map(q=>q.id)).size,800);
  assert.equal(new Set(all.map(q=>q.goal)).size,400);
  const seen=new Map();
  for(const q of all) {
    const key=q.text.normalize('NFKC').replace(/[\s【】。、]/gu,'');
    assert.ok(!seen.has(key), q.id+' '+seen.get(key));
    seen.set(key,q.id);
  }
});

units.forEach((unit,index)=>test('N4 단원 '+(index+1)+' 평가 배정과 연습 연결',()=>{
  assert.equal(unit.length,80);
  const quota={H01:2,H03:2,J01:2,J02:2,J03:3,J04:3,J05:2,J06:4};
  for(const form of ['A','B','P']) {
    const items=unit.filter(q=>q.form===form);
    const k=form==='P'?2:1;
    assert.equal(items.length,20*k);
    assert.equal(new Set(items.map(q=>q.group)).size,20*k);
    for(const [type,count] of Object.entries(quota)) {
      assert.equal(items.filter(q=>q.type===type).length,count*k,type);
    }
  }
  for (const q of unit) {
    assert.match(q.id,/^n4[.][\w.-]+$/);
    assert.match(q.goal,/^n4:/);
    assert.ok(Number.isInteger(q.topic) && q.topic>=0 && q.topic<10);
    assert.match(q.prompt,/[가-힣]/u);
    assert.match(q.explain,/[가-힣].+\.$/u);
    assert.doesNotMatch(q.text,/[#~@＊*]/u);
    assert.equal(q.options.length,4,q.id);
    assert.equal(new Set(q.options).size,4,q.id);
    assert.ok(q.options.every(x=>x && x.trim()===x) && q.options.includes(q.answer),q.id);
    if(q.type.startsWith('H')) {
      assert.match(q.text,/【[^】]+】/u);
      assert.ok(!q.text.includes(q.answer),q.id);
    }
    if(q.type==='J04') assert.ok(q.options.every(x=>x.endsWith('。')),q.id);
    if(q.form==='P') continue;
    const pair=unit.filter(p=>p.form==='P' && p.goal===q.goal && p.type===q.type);
    assert.equal(pair.length,1,q.id);
    const [practice]=pair;
    assert.notEqual(practice.text,q.text);
    assert.notDeepEqual([...practice.options].sort(),[...q.options].sort(),q.id);
    if(q.type.startsWith('H')) assert.equal(practice.answer,q.answer);
  }
}));
