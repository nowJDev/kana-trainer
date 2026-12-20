// N5의 유형별 배정과 평가·재학습 문항의 고유성 및 연결을 확인한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir } from 'node:fs/promises';

const dir=new URL('../web/src/paths/content/n5/',import.meta.url);
const files=(await readdir(dir)).filter(file=>/^u\d\d\.js$/.test(file)).sort();
const units=await Promise.all(files.map(async file=>(await import(new URL(file,dir))).default));
const quota={H01:3,H03:2,J01:3,J02:2,J03:4,J04:2,J05:3,J06:1};
const normalized=text=>text.normalize('NFKC').replace(/\{([^|]+)\|[^}]+\}/gu,'$1').replace(/[\s【】]/gu,'');

test('N5 열 단원에 중복 없는 문자 평가와 연습 800개가 있다',()=>{
  const all=units.flat();
  assert.equal(all.length,800);
  assert.equal(units.length,10);
  for (const key of ['id','text']) {
    const seen=new Map();
    for (const q of all) {
      const value=normalized(q[key]);
      assert.ok(!seen.has(value),q.id+' / '+seen.get(value)+' / '+value);
      seen.set(value,q.id);
    }
  }
  assert.equal(new Set(all.map(q=>q.goal)).size,400);
});

for (const [i,questions] of units.entries()) test('N5 '+files[i]+'의 배정, 답, 별도 연습을 검증한다',()=>{
  assert.equal(questions.length,80);
  for (const form of ['A','B','P']) {
    const items=questions.filter(q=>q.form===form);
    const factor=form==='P'?2:1;
    assert.equal(new Set(items.map(q=>q.group)).size,20*factor);
    for (const spelling of items.filter(q=>q.type==='H03')) {
      const leaks=items.filter(q=>q.text.includes(spelling.answer) ||
        (q!==spelling && q.options.some(option=>option.includes(spelling.answer))));
      assert.deepEqual(leaks.map(q=>q.id),[],spelling.id+' '+spelling.answer);
    }
    for (const [type,count] of Object.entries(quota)) {
      assert.equal(items.filter(q=>q.type===type).length,count*factor,form+' '+type);
    }
  }
  for (const q of questions) {
    assert.match(q.id,/^n5\.[a-zA-Z0-9.-]+$/);
    assert.match(q.goal,/^n5:.+/);
    assert.ok(Number.isInteger(q.topic) && q.topic>=0 && q.topic<=9);
    assert.match(q.prompt,/[가-힣]/);
    assert.match(q.explain,/[가-힣]/);
    assert.doesNotMatch(q.text,/[*@]/);
    assert.equal(q.options.length,4,q.id);
    assert.equal(new Set(q.options.map(normalized)).size,4,q.id);
    assert.ok(q.options.every(o=>o.trim()) && q.options.includes(q.answer),q.id);
    for (const option of q.options) assert.doesNotMatch(option,/undefined|[\[\]_*]/);
    if (q.type.startsWith('H')) {
      assert.match(q.text,/【[^】]+】/);
      assert.ok(!q.text.includes(q.answer),q.id);
    }
    if (['J05','J06'].includes(q.type)) assert.ok(normalized(q.text).length>=20,q.id);
    if (q.form==='P') continue;
    const paired=questions.filter(p=>p.goal===q.goal && p.form==='P');
    assert.equal(paired.length,1,q.goal);
    assert.equal(paired[0].type,q.type);
    assert.equal(paired[0].group,q.group);
    assert.notDeepEqual([...q.options].sort(),[...paired[0].options].sort(),q.id);
  }
});
