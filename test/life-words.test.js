// 생활 어휘의 기본형 수와 문항 간 정답·복습 목표 연결을 검증한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { wordQuestions } from '../web/src/course/words.js';
import { extraWords } from '../web/src/course/life/words.js';

const definitions = extraWords.filter(q => q.type === 'W01');
const all = [...wordQuestions, ...extraWords];
const normalize = text => text.normalize('NFKC').replace(/\s/g, '')
  .replace(/[ァ-ヶ]/gu, c => String.fromCharCode(c.charCodeAt(0) - 96));

test('어휘 기본형 1,500개는 문자 체계 차이로 중복되지 않고 배정량에 맞는다', () => {
  const forms = all.filter(q => q.type === 'W01').map(q => normalize(q.text));
  assert.equal(new Set(forms).size, 1500);
  assert.equal(forms.length, 1500);
  const counts = Array.from({ length: 10 }, () => [0, 0, 0]);
  for (const q of definitions) counts[q.topic][q.band]++;
  assert.deepEqual(counts, [
    [34, 51, 34], [29, 43, 30], [29, 50, 35], [0, 65, 40], [36, 54, 36],
    [38, 68, 46], [41, 61, 41], [7, 65, 43], [31, 40, 26], [31, 43, 29],
  ]);
});

test('각 기본형의 뜻·역방향·읽기는 같은 표기를 가리키고 허용 답은 충돌하지 않는다', () => {
  assert.equal(new Set(all.map(q => q.id)).size, all.length);
  const byId = new Map(extraWords.map(q => [q.id, q]));
  const readings = new Map();
  for (const q of all.filter(q => q.type === 'W03')) {
    for (const roman of [q.answer, ...q.aliases]) {
      assert.match(roman, /^[a-z']+$/);
      assert.ok(!readings.has(roman), roman + ' ' + q.text + ' ' + readings.get(roman));
      readings.set(roman, q.text);
    }
  }
  for (const q of definitions) {
    const id = q.id.split(':')[1];
    const recall = byId.get('W02:' + id);
    const read = byId.get('W03:' + id);
    assert.equal(q.group, 'word:' + id);
    assert.equal(q.goal, q.group + ':1:meaning');
    assert.equal(recall.goal, q.group + ':1:recall:' + q.script);
    assert.equal(read.goal, q.group + ':1:read:' + q.script);
    assert.equal(recall.text, q.answer);
    assert.equal(recall.answer, q.text);
    assert.equal(read.text, q.text);
    assert.match(q.text, q.script === 'hiragana' ? /^[ぁ-ゖ]+$/u : /^[ァ-ヶー]+$/u);
    assert.match(q.answer, /[가-힣]/);
    for (const item of [recall, read]) {
      assert.deepEqual([item.group, item.topic, item.band, item.script], [q.group, q.topic, q.band, q.script]);
    }
    for (const item of [q, recall]) {
      assert.equal(item.options.length, 4);
      assert.equal(new Set(item.options.map(normalize)).size, 4);
      assert.ok(item.options.includes(item.answer));
    }
  }
});

test('생활 짝짓기마다 네 단어의 주제·난이도·문자·정답·목표가 일치한다', () => {
  const sets = extraWords.filter(q => q.type === 'W07');
  const byGroup = new Map(definitions.map(q => [q.group, q]));
  assert.ok(sets.length > 0);
  assert.equal(new Set(sets.flatMap(q => q.groups)).size, sets.length * 4);
  for (const set of sets) {
    const words = set.groups.map(group => byGroup.get(group));
    assert.equal(new Set(set.matches).size, 4);
    assert.deepEqual(set.options, words.map(q => q.text));
    assert.deepEqual(set.matches, words.map(q => q.answer));
    assert.deepEqual(set.goals, words.map(q => q.goal));
    for (const q of words) {
      assert.deepEqual([q.topic, q.band, q.script], [set.topic, set.band, set.script]);
    }
  }
});

test('신규 어휘의 품사 분포가 기존 어휘를 보완한다', () => {
  const counts = {};
  for (const { pos } of definitions) counts[pos] = (counts[pos] ?? 0) + 1;
  assert.deepEqual(counts, { 명사: 417, 동사: 318, 'い형용사': 106, 'な형용사': 90, 부사: 95, 기타: 150 });
});

test('출장의 로마자 별칭에서도 촉음과 요음을 보존한다', () => {
  const item = extraWords.find(q => q.type === 'W03' && q.text === 'しゅっちょう');
  const forms = new Set([item.answer, ...item.aliases]);
  assert.deepEqual(forms, new Set(['shucchou', 'shutchou', 'syuttyou']));
});
