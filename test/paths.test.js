// 세 과정의 입력 판정과 세트 재현, 선행 단원과 연습의 경계를 검증한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { paths, loadUnit, assessment, choose, mark, progress, normalize, orderFor } from '../web/src/paths/model.js';

test('가나 입력은 표기 폭과 결합만 맞추고 작은 글자와 장음을 보존한다',()=>{
  const q={type:'H04',answer:'がっこう'};
  for(const v of ['がっこう','ガッコウ',' ｶﾞｯｺｳ ','か\u3099っこう']) assert.equal(mark(q,v),true);
  for(const v of ['がこう','がっこお','かっこう','がっこー']) assert.equal(mark(q,v),false);
  for(const v of ['학교','gakkou','学','が こう','。','','々','ーa','㌔']) assert.throws(()=>normalize(v));
  assert.equal(mark({...q,answer:'よむ'},'よ'),false);
});

test('15점과 미완료는 잠금, 16점 통과는 같은 과정에서 유지된다',()=>{
  for (const path of paths) {
    const [unit,next]=path.units;
    const r={courseId:path.id,nodeId:unit.id,mode:'assessment',reason:'complete',submitted:20,correct:15,endedAt:'2026-12-21'};
    const rows=[r,{...r,submitted:19,correct:19,reason:'stop'}];
    assert.equal(progress(path,rows)[1].open,false);
    rows.push({...r,correct:16},r);
    const status=progress(path,rows);
    assert.equal(status[1].id,next.id);
    assert.equal(status[1].open,true);
    assert.equal(status[0].latest,15);
    assert.equal(status[0].best,16);
    assert.equal(status[2].open,false);
    assert.equal(progress(paths.find(p=>p!==path),rows)[1].open,false);
  }
});

test('모든 평가 70세트의 별도 문맥과 연습 및 보기 재현',async()=>{
  const all=[],ids=new Set();
  for(const path of paths) for(const unit of path.units) {
    const pool=await loadUnit(path.id,unit.id);
    for(const form of ['A','B']) {
      const items=assessment(path,pool,form,53);
      assert.equal(items.length,20);
      assert.deepEqual(items,assessment(path,pool,form,53));
      assert.throws(()=>assessment(path,pool.filter(q=>q!==items[0]),form,53));
      assert.equal(new Set(items.map(q=>q.group)).size,20);
      for(const [i,q] of items.entries()) {
        const practice=choose(pool,{goals:[q.goal],count:10},5);
        assert.equal(practice.length,1);
        assert.notEqual(practice[0].text,q.text);
        assert.deepEqual(orderFor(q,3,i),orderFor(q,3,i));
        assert.ok(mark(q,q.answer));
        assert.ok(!ids.has(q.id));
        ids.add(q.id);
      }
    }
    const practice=choose(pool,{count:50},2);
    assert.ok(practice.every(q=>q.form==='P'));
    assert.equal(new Set(practice.map(q=>q.group)).size,practice.length);
    all.push(...pool.filter(q=>q.type!=='W01'&&q.type!=='J07'));
  }
  assert.equal(ids.size,1400);
  assert.equal(new Set(all.map(q=>q.id)).size,4600);
});
