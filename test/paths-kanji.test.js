// 생활 한자의 단원 구성, 평가와 연습의 연결, 표기·읽기·보기의 정합성을 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';

const root=new URL('../web/src/paths/content/kanji/',import.meta.url);
const files=readdirSync(root).filter(name=>/^u\d\d\.js$/.test(name)).sort();
const units=await Promise.all(files.map(async name=>(await import(new URL(name,root))).default));
const all=units.flat();
const unique=(rows,key)=>new Set(rows.map(row=>row[key])).size;
const types=['H01','H02','H03','H04'];
const choices=q=>[...q.options].sort().join('|');
const target=q=>q.text.match(/【([^【】]+)】/u)?.[1];

test('한자 300자·600단어에 연습 2,400문제와 독립 평가 600문제를 배정한다',()=>{
  assert.equal(all.length,3000);
  assert.equal(units.length,15);
  assert.equal(unique(all,'focus'),300);
  assert.equal(unique(all,'group'),600);
  assert.equal(unique(all,'id'),3000);
  assert.equal(unique(all,'goal'),2400);
  const words=all.filter(q=>q.type==='H03'&&q.form==='P');
  assert.equal(unique(words,'answer'),600);
  assert.equal(all.filter(q=>q.form==='P').length,2400);
  assert.equal(new Set(all.map(q=>q.type+q.text)).size,3000);
});

test('각 평가의 20자와 유형 비율을 지키고 문맥과 보기 조합을 연습과 분리한다',()=>{
  const practice=all.filter(q=>q.form==='P');
  const texts=new Set(practice.map(q=>q.text));
  const options=new Set(practice.map(choices));
  for (const unit of units) {
    assert.equal(unit.length,200);
    assert.equal(unique(unit,'focus'),20);
    assert.equal(unique(unit,'group'),40);
    assert.equal(unique(unit.filter(q=>q.form!=='P'),'group'),40);
    for (const form of ['A','B']) {
      const exam=unit.filter(q=>q.form===form);
      assert.equal(exam.length,20);
      assert.equal(unique(exam,'focus'),20);
      for (const type of types) assert.equal(exam.filter(q=>q.type===type).length,5);
      for (const q of exam) {
        const matches=unit.filter(p=>p.form==='P'&&p.goal===q.goal);
        assert.equal(matches.length,1,q.id);
        const [p]=matches;
        for (const key of ['type','group','focus','answer']) assert.equal(p[key],q[key],q.id);
        assert.ok(!texts.has(q.text),q.id);
        texts.add(q.text);
        if (q.options.length) {
          assert.ok(!options.has(choices(q)),q.id);
          options.add(choices(q));
        }
      }
    }
  }
});

test('단어 전체의 읽기·의미·표기·입력을 일치시키고 보기와 강조 범위를 검사한다',()=>{
  const words=new Map();
  for (const q of all) {
    assert.match(q.id,/^kanji\.[\w.-]+$/);
    assert.ok(q.goal.startsWith('kanji:'));
    assert.ok(Number.isInteger(q.topic)&&q.topic>=0&&q.topic<=9);
    assert.match(q.prompt,/[가-힣]/);
    assert.match(q.explain,/[가-힣]/);
    assert.match(q.text,/^[^【】]*【[^【】]+】[^【】]*$/u);
    assert.equal(q.options.length,q.type==='H04'?0:4,q.id);
    assert.equal(new Set(q.options).size,q.options.length,q.id);
    if (q.options.length) assert.ok(q.options.includes(q.answer),q.id);
    if (!words.has(q.group)) words.set(q.group,[]);
    words.get(q.group).push(q);
  }
  for (const rows of words.values()) {
    const [read,meaning,write,input]=types.map(type=>rows.find(q=>q.type===type&&q.form==='P'));
    assert.match(input.answer,/^[ぁ-ゖー]+$/u);
    assert.equal(read.answer,input.answer);
    assert.equal(target(write),input.answer);
    assert.match(meaning.answer,/[가-힣]/);
    assert.ok(write.answer.includes(write.focus));
    assert.equal(rows.length,5);
    for (const q of rows) {
      assert.equal(target(q),q.type==='H03'?input.answer:write.answer,q.id);
      assert.ok(!q.text.includes(q.type==='H03'?write.answer:input.answer)||input.answer.length===1,q.id);
      assert.ok(q.explain.includes(write.answer)&&q.explain.includes(read.answer),q.id);
    }
  }
});

test('뜻 보기에서 정답과 겹치는 유의어나 상위 개념을 제외한다',()=>{
  const conflicts=new Map([['勤勉','성실함'],['歩道橋','다리(교량)'],['牛乳','음료']]);
  for (const q of all.filter(q=>q.type==='H02'&&conflicts.has(target(q)))) {
    assert.ok(!q.options.includes(conflicts.get(target(q))),q.id);
  }
});

test('동음이의어와 촉음·장음·오쿠리가나의 입력 목표를 구별한다',()=>{
  const input=all.filter(q=>q.type==='H04'&&q.form==='P');
  for (const [kana,expected] of Object.entries({
    'きる':['切る','着る'],'はやい':['早い','速い'],'かえる':['帰る','変える'],
    'せん':['千','線'],'がっこう':['学校'],'うまれる':['生まれる'],'よむ':['読む'],
  })) {
    const rows=input.filter(q=>q.answer===kana);
    assert.deepEqual(rows.map(target).sort(),expected.sort());
    assert.equal(unique(rows,'goal'),expected.length);
  }
});
