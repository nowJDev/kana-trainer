// 고유 회화의 배정 수, 전체 대본과 제출 전후 공개 범위를 확인한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { dialogueQuestions } from '../web/src/course/dialogue.js';
import { extraDialogue as scenes } from '../web/src/course/life/dialogue.js';

const normalize = line => line.normalize('NFKC').replace(/[\s\p{P}]/gu, '');

test('중복 회화는 한 번만 세고 주제, 난이도, 대표 유형별 할당을 지킨다', () => {
  const all = dialogueQuestions.concat(scenes);
  assert.equal(new Set(all.map(q => q.group)).size, 500);
  assert.equal(new Set(all.map(q => q.id)).size, 502);
  assert.equal(new Set(all.map(q => q.goal)).size, 502);
  assert.deepEqual(['D01', 'D02', 'D03'].map(type => scenes.filter(q => q.type === type).length), [140, 182, 128]);
  const slots = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (const q of scenes) slots[q.topic][q.band]++;
  assert.deepEqual(slots, [
    [10, 18, 12], [13, 18, 12], [13, 14, 10], [16, 22, 14], [16, 20, 13],
    [21, 23, 16], [18, 20, 13], [15, 16, 11], [13, 13, 8], [15, 16, 11],
  ]);
});

test('장면마다 원문, 역할, 번역, 근거가 있고 정답이나 해설이 미리 보이지 않는다', () => {
  const scripts = new Set();
  for (const q of scenes) {
    const turns = [...q.explain.matchAll(/([AB])\(([^)]+)\)「([^」]+)」 ([^\n]+)/g)];
    assert.ok(turns.length >= 2 && turns.length <= 2 + q.band, q.id);
    const lines = turns.map(([, speaker, role, jp, ko], i) => {
      assert.equal(speaker, i % 2 ? 'B' : 'A', q.id);
      assert.match(role, /[가-힣]/, q.id);
      assert.match(jp, /^[ぁ-ゖァ-ヶー、？！。]+[？！。]$/u, q.id);
      assert.match(ko, /[가-힣].*[.?!]$/, q.id);
      assert.ok(!q.text.includes(ko), q.id);
      return jp;
    });
    const key = normalize(lines.join(''));
    assert.ok(!scripts.has(key), q.id);
    scripts.add(key);
    assert.match(q.explain, /근거.*「.+」.*[가-힣]/, q.id);
    const evidence = q.explain.split('\n').at(-1);
    for (const [, quote] of evidence.matchAll(/「([^」]+)」/g)) {
      assert.ok(lines.some(line => line.includes(quote)), q.id);
    }
    assert.equal(q.options.length, 4, q.id);
    assert.equal(new Set(q.options.map(normalize)).size, 4, q.id);
    assert.equal(q.options.filter(o => o === q.answer).length, 1, q.id);
    assert.ok(!q.hint.includes(q.answer), q.id);
    assert.ok(!q.prompt.includes(q.answer), q.id);
    assert.ok(!q.text.includes(q.answer), q.id);
    if (q.type === 'D03') {
      for (const line of lines) assert.ok(q.text.includes(line), q.id);
      assert.match(q.prompt, /\?$/, q.id);
      assert.ok(q.explain.includes(q.answer), q.id);
    } else {
      assert.equal(q.answer, lines[q.type === 'D01' ? 0 : 1], q.id);
      if (q.type === 'D01') assert.doesNotMatch(q.text, /[ぁ-ゖァ-ヶ]/, q.id);
      if (q.type === 'D02') assert.ok(q.text.includes(lines[0]) && q.text.includes('…'), q.id);
      if (lines[2]) assert.ok(!q.text.includes(lines[2]), q.id);
    }
  }
  assert.equal(scripts.size, 450);
});
