// 확장 학습 자료의 출제 가능 수량, 정답과 목표 연결을 점검한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { catalog } from '../web/src/course/catalog.js';

const ofType = type => catalog.filter(q => q.type === type);
const groups = questions => new Set(questions.map(q => q.group)).size;

test('문자부터 회화까지 28유형과 각 도전 두 회분의 고유 대상을 제공한다', () => {
  assert.equal(new Set(catalog.map(q => q.type)).size, 28);
  for (const [slot, n] of Object.entries({ sokuon: 12, long: 12, yoon: 8, voice: 8 })) {
    assert.ok(groups(catalog.filter(q => q.level === 5 && q.slot === slot)) >= n, slot);
  }
  const counts = {
    K01: 208, K02: 104, K03: 98, K04: 10, K05: 25, K06: 33, K07: 10, K08: 10, K09: 10, K10: 20,
    W01: 300, W02: 300, W03: 300, W04: 12, W05: 8, W06: 12, W07: 4, W08: 8,
    G01: 16, G02: 8, G03: 20, G04: 8, R01: 12, R02: 12, R03: 20, D01: 16, D02: 16, D03: 8,
  };
  for (const [type, n] of Object.entries(counts)) assert.ok(groups(ofType(type)) >= n, type);
  assert.ok(groups(catalog.filter(q => q.level === 6 && ['W04', 'W06'].includes(q.type))) >= 8);
  assert.ok(groups(catalog.filter(q => ['G01', 'G02', 'G04'].includes(q.type))) >= 60);
  assert.ok(groups(catalog.filter(q => q.level === 9)) >= 50);
  assert.ok(new Set(ofType('K10').map(q => [...q.options].sort().join())).size >= 20);
});

test('문항 ID와 단일 선택지가 유일하며 배열과 짝짓기는 모든 재료를 사용한다', () => {
  assert.equal(new Set(catalog.map(q => q.id)).size, catalog.length);
  for (const q of catalog) {
    for (const field of ['id', 'group', 'goal', 'text', 'prompt', 'answer', 'explain']) {
      assert.ok(q[field]?.trim(), q.id + ' ' + field);
    }
    assert.ok(['hiragana', 'katakana', 'mixed'].includes(q.script), q.id);
    assert.ok(['choice', 'input', 'order', 'pairs'].includes(q.kind), q.id);
    if (q.kind === 'order') {
      assert.ok(q.options.length >= 2, q.id);
      for (const answer of [q.answer, ...(q.aliases ?? [])]) {
        assert.deepEqual([...q.options.join('')].sort(), [...answer].sort(), q.id);
      }
      continue;
    }
    assert.equal(new Set(q.options).size, q.options.length, q.id);
    if (q.kind === 'choice') {
      assert.ok([2, 4].includes(q.options.length), q.id);
      assert.ok(q.options.includes(q.answer), q.id);
    } else if (q.kind === 'pairs') {
      for (const field of ['matches', 'groups', 'goals']) {
        assert.equal(new Set(q[field]).size, q.options.length, q.id);
      }
      q.options.forEach((text, i) => {
        const word = ofType('W01').find(w => w.text === text);
        assert.equal(q.matches[i], word.answer);
        assert.equal(q.groups[i], word.group);
        assert.equal(q.goals[i], word.goal);
      });
    } else {
      assert.deepEqual(q.options, []);
      assert.match(q.answer, /^[a-z]+$/);
    }
  }
});

test('동음 문자와 허용 별칭을 구별하고 위치와 그림에 전용 단서를 둔다', () => {
  assert.equal(ofType('K03').some(q => ['ji', 'zu', 'o', 'wo'].includes(q.text)), false);
  for (const [text, alias] of [['し', 'si'], ['ち', 'ti'], ['つ', 'tu'], ['ふ', 'hu'], ['を', 'o']]) {
    assert.ok(ofType('K01').find(q => q.text === text).aliases.includes(alias));
  }
  for (const q of ofType('K08')) {
    const symbols = q.text.split(' ');
    assert.equal(symbols.length, 4);
    const chosen = symbols[q.options.indexOf(q.answer)];
    assert.equal(symbols.filter(s => s === chosen).length, 1, q.id);
  }
  assert.ok(ofType('W08').every(q => q.picture && /\p{Extended_Pictographic}/u.test(q.text)));
});

test('학교 철자 목표를 공유하되 뜻과 분리하고 요음과 반복 타일을 보존한다', () => {
  const school = ofType('W01').find(q => q.text === 'がっこう');
  assert.equal(school.answer, '학교');
  const blank = ofType('W04').find(q => q.group === school.group);
  assert.equal(blank.answer, 'っ');
  assert.equal(blank.goal, ofType('W06').find(q => q.group === school.group).goal);
  assert.notEqual(blank.goal, school.goal);
  assert.equal(ofType('W03').find(q => q.group === school.group).answer, 'gakkou');
  assert.ok(ofType('W05').find(q => q.answer === 'しゃしん').options.includes('しゃ'));
  assert.equal(ofType('W05').find(q => q.answer === 'バナナ').options.filter(x => x === 'ナ').length, 2);
  assert.ok(ofType('R01').some(q => q.aliases?.length));
});

test('오십음도에서 보이는 문자만 지워 정답을 찾을 수 없고 역매칭은 정확한 쌍을 쓴다', () => {
  for (const q of ofType('K07')) assert.ok(q.options.every(c => !q.text.includes(c)), q.id);
  for (const [text, answer] of [['ジ', 'じ'], ['ヂ', 'ぢ'], ['ヅ', 'づ'], ['ヲ', 'を'], ['キョ', 'きょ']]) {
    assert.equal(ofType('K02').find(q => q.text === text).answer, answer);
  }
});

test('빈칸 완성 후의 표기와 정답 근거가 원문과 일치한다', () => {
  for (const q of ofType('W04')) {
    const word = ofType('W06').find(w => w.group === q.group);
    assert.equal(q.text.replace('□', q.answer), word.answer, q.id);
    assert.equal(word.goal, q.goal, q.id);
  }
  for (const q of [...ofType('R03'), ...ofType('D03')]) {
    const evidence = q.explain.match(/「(.+?)」/u)?.[1];
    assert.ok(evidence && q.text.includes(evidence), q.id);
  }
  for (const q of ofType('W08')) {
    const meaning = ofType('W01').find(w => w.group === q.group).answer;
    assert.ok(q.hint.includes(meaning), q.id);
    assert.ok(!q.hint.includes('‘개’을'), q.id);
  }
});

test('단어 읽기는 듣기와 같은 로마자 별칭을 허용하고 촉음과 장음은 보존한다', () => {
  const byWord = text => ofType('W03').find(w => w.text === text);
  for (const [word, alias] of [['くつ', 'kutu'], ['でんしゃ', 'densya'], ['しゃしん', 'syasin']]) {
    assert.ok(byWord(word).aliases?.includes(alias), word);
  }
  for (const wrong of ['gakou', 'gakko', 'gako']) assert.ok(!byWord('がっこう').aliases?.includes(wrong));
  for (const q of ofType('W03')) {
    for (const alias of q.aliases ?? []) assert.match(alias, /^[a-z]+$/, q.id);
  }
});

test('조사는 문맥상 가능한 다른 답이 보기에 섞이지 않는다', () => {
  for (const q of ofType('G01')) {
    if (q.text.startsWith('かぞく□')) assert.ok(!q.options.includes('で'), q.id);
  }
  for (const q of ofType('G03')) {
    if (q.text.endsWith('です□。') && q.answer === 'か') assert.ok(!q.options.includes('の'), q.id);
  }
});

test('조사와 문형을 완성한 예문이 다른 단원의 정답이나 낭독 원문과 겹치지 않는다', async () => {
  const { listening } = await import('../web/src/course/listening.js');
  const normalize = text => text.replace(/[。？、]/gu, '');
  const seen = new Set([
    ...ofType('R01').map(q => q.answer),
    ...ofType('R02').map(q => q.text),
    ...ofType('D01').map(q => q.answer),
    ...listening.filter(q => q.type === 'L05').map(q => q.transcript),
  ].map(normalize));
  for (const q of catalog.filter(q => q.level === 7)) {
    const text = q.type === 'G02' ? q.text.replace(/[【】]/gu, '') : q.text.replace(/□|【.】/u, q.answer);
    assert.ok(!seen.has(normalize(text)), q.id);
    seen.add(normalize(text));
  }
});

test('상황의 정답이 응답의 대사인 경우 한 회차에서 같은 대화를 두 번 내지 않는다', () => {
  for (const situation of ofType('D01')) {
    for (const response of ofType('D02')) {
      if (!response.text.includes(situation.answer)) continue;
      assert.equal(situation.group, response.group, situation.id);
      assert.notEqual(situation.goal, response.goal);
    }
  }
});
