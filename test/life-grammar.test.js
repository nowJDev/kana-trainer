// 생활 문법의 고유 원문, 쓰임별 배분과 문형별 복습 단위를 확인한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { grammarQuestions } from '../web/src/course/grammar.js';
import { extraGrammar } from '../web/src/course/life/grammar.js';

const all = [...grammarQuestions, ...extraGrammar];
const particles = all.filter(q => q.type !== 'G03');
const patterns = all.filter(q => q.type === 'G03');

test('조사 300문장은 20개 용법마다 빈칸 8개·교정 4개와 세 발음 각 20개다', () => {
  assert.equal(particles.length, 300);
  const uses = particles.filter(q => q.type !== 'G02');
  const goals = new Set(uses.map(q => q.goal));
  assert.equal(goals.size, 20);
  for (const goal of goals) {
    const items = uses.filter(q => q.goal === goal);
    assert.equal(items.filter(q => q.type === 'G01').length, 8, goal);
    assert.equal(items.filter(q => q.type === 'G04').length, 4, goal);
    assert.ok(items.every(q => q.answer === goal.split(':')[1]), goal);
  }
  for (const [particle, sound] of [['は', 'wa'], ['へ', 'e'], ['を', 'o']]) {
    const items = particles.filter(q => q.goal === `particle:${particle}:sound:read`);
    assert.equal(items.length, 20);
    assert.ok(items.every(q => q.type === 'G02' && q.answer === sound && q.text.includes(`【${particle}】`)));
  }
});

test('문형 100개는 세 문맥이 하나의 복습 목표와 같은 주제·난이도를 공유한다', () => {
  const goals = new Set(patterns.map(q => q.goal));
  assert.equal(goals.size, 100);
  for (const goal of goals) {
    const items = patterns.filter(q => q.goal === goal);
    assert.equal(items.length, 3, goal);
    const scoped = items.filter(q => extraGrammar.includes(q));
    assert.equal(new Set(scoped.map(q => q.topic)).size, 1, goal);
    assert.equal(new Set(scoped.map(q => q.band)).size, 1, goal);
    if (scoped.length < 3) assert.equal(scoped[0].band, 0, goal);
  }
});

test('조사·문형은 채운 원문과 출제 묶음이 고유하며 답은 보기에 한 번만 나온다', () => {
  const sentences = new Set();
  assert.equal(new Set(all.map(q => q.id)).size, all.length);
  assert.equal(new Set(all.map(q => q.group)).size, all.length);
  for (const q of all) {
    const marked = q.text.match(/□|【[^】]+】/g);
    assert.equal(marked?.length, 1, q.id);
    if (q.type === 'G04') {
      const error = marked[0].slice(1, -1);
      assert.ok(error && error !== q.answer && q.options.includes(error), q.id);
    }
    const filled = q.type === 'G02' ? q.text.replace(/[【】]/g, '') : q.text.replace(marked[0], q.answer);
    const key = filled.normalize('NFKC').replace(/[\s、。？！]/g, '');
    assert.ok(!sentences.has(key), q.id + ' ' + filled);
    sentences.add(key);
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options).size, 4, q.id);
    assert.ok(q.options.includes(q.answer), q.id);
    if (q.answer === 'へ' || q.goal === 'particle:に:destination:use') {
      assert.ok(!q.options.includes(q.answer === 'へ' ? 'に' : 'へ'), q.id);
    }
  }
  for (const q of extraGrammar) {
    assert.ok(q.hint && !q.hint.includes(q.answer), q.id);
    assert.match(q.explain, /[가-힣]/, q.id);
    assert.match(q.prompt, /[가-힣]/, q.id);
    assert.match(q.text, /^[ぁ-ゖァ-ヶー、。？！□【】]+。$/, q.id);
    assert.ok(Number.isInteger(q.topic) && q.topic >= 0 && q.topic < 10, q.id);
    assert.ok([0, 1, 2].includes(q.band), q.id);
  }
});

test('주제별 신규 조사 문장과 보강 문형 예문 수가 기초·생활·응용 배정과 맞는다', () => {
  const expected = [
    [[4, 10, 8], [8, 12, 9]], [[8, 13, 10], [8, 15, 12]], [[5, 11, 8], [8, 12, 9]],
    [[8, 12, 7], [10, 12, 6]], [[5, 10, 6], [12, 6, 3]], [[6, 14, 9], [16, 9, 6]],
    [[7, 13, 9], [8, 15, 12]], [[0, 10, 3], [18, 3, 3]], [[8, 8, 5], [6, 12, 6]],
    [[9, 9, 5], [6, 9, 9]],
  ];
  expected.forEach(([usage, examples], topic) => {
    const items = extraGrammar.filter(q => q.topic === topic);
    for (const band of [0, 1, 2]) {
      const pool = items.filter(q => q.band === band);
      assert.equal(pool.filter(q => q.type !== 'G03').length, usage[band], `조사 ${topic}/${band}`);
      assert.equal(pool.filter(q => q.type === 'G03').length, examples[band], `문형 ${topic}/${band}`);
    }
  });
});
