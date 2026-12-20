// B안의 단어·원본 표기와 추후 과정별 독음 및 단계 참조가 독립적인지 검사한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { beginner, buildPath } from '../web/src/course/paths.js';
import { analyze, select } from '../web/src/course/engine.js';

test('한자 표기와 두 경로를 연결해도 원본 뜻만 공유하고 통과 이력은 섞이지 않는다',()=>{
  const meaning=beginner.byId.get('W01:がっこう');
  assert.deepEqual(meaning.sourceIds,['word:hiragana:がっこう','word:katakana:ガッコウ']);
  const symbol={...meaning,id:'kanji:school:reading',text:'学校',answer:'がっこう',script:'kanji',
    goal:meaning.group+':1:kanji-reading',options:['がっこう','がこう','がっこ','かっこう']};
  const pack={id:'test.kanji',version:'1',approved:true,items:[symbol]};
  const path=id=>buildPath({id,nodes:[{id:'first',requires:[],types:['W01']}]},[...beginner.packs,pack]);
  const n5=path('test.n5'), n4=path('test.n4');
  const state=analyze({answers:[{answerId:1,runId:'1',group:meaning.group,createdAt:'2026-12-01T12:00:00',
    scheduled:true,effects:[{goal:meaning.goal,isCorrect:false}]}]},'2026-12-02');
  for (const p of [n5,n4]) {
    const items=p.items.filter(q=>q.group===meaning.group);
    assert.deepEqual(select(items,{mode:'weak',seed:1},state).map(q=>q.id),[meaning.id]);
    assert.equal(p.byId.get(symbol.id).group,meaning.group);
  }
  assert.ok(!n4.available([{courseId:n5.id,nodeId:'first',passed:true}])[0].passed);
  assert.equal(n5.available([{courseId:n5.id,nodeId:'first',passed:true}])[0].passed,true);
  assert.ok(!beginner.byId.has(symbol.id));
  assert.equal(beginner.nodes.length,6);
});

test('같은 질문 ID·미승인 묶음·순환 선행 조건은 연결 전에 거절한다',()=>{
  const node={id:'A',requires:[],types:['W01']};
  const path={id:'test',nodes:[node]};
  assert.throws(()=>buildPath(path,[...beginner.packs,{...beginner.packs[0],id:'dup'}]),/문항/);
  assert.throws(()=>buildPath(path,[{...beginner.packs[0],approved:false}]),/승인/);
  assert.throws(()=>buildPath({...path,nodes:[{...node,requires:['A']}]},beginner.packs),/선행/);
});
