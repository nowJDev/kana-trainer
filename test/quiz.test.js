// 출제·채점과 저장된 학습 결과의 집계 규칙을 검증한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { grade, prepare, progress } from '../web/src/core/quiz.js';
import data from '../web/src/data/content.json' with { type: 'json' };
import { summary, unlocked, wrongRows } from '../web/src/core/stats.js';

const hira = 'hiragana';
const kata = 'katakana';
const cleared = { mode: 'romaji:hiragana:level1', correct: 16, questions: 20 };

test('해금은 문자별 로마자 단계의 최고 성적을 보고 80% 경계를 포함한다', () => {
  assert.equal(unlocked([cleared], hira), 2);
  assert.equal(unlocked([cleared], kata), 1);
  const failed = { ...cleared, correct: 15 };
  const other = ['romaji', 'choice:hiragana:level2', 'matching:level3', 'romaji:hiragana:level4'];
  assert.equal(unlocked([failed, ...other.map(mode => ({ ...cleared, mode }))], hira), 1);
  assert.equal(unlocked([{ ...cleared, mode: 'romaji:hiragana:level3' }, failed], hira), 4);
  assert.equal(unlocked([{ ...cleared, correct: 3999, questions: 5000 }], hira), 2);
});

test('목숨 소진과 중단이 있어도 예정 문항과 제출 건수는 별도 분모로 합산한다', () => {
  const attempts = Array.from({ length: 19 }, (_, i) => ({ isCorrect: i < 16 }));
  assert.deepEqual(summary([cleared], attempts), {
    correct: 16, questions: 20, sessionAccuracy: 80,
    submittedCorrect: 16, submitted: 19, attemptAccuracy: 84.2,
  });
  assert.equal(summary([cleared, { correct: 0, questions: 5 }], []).sessionAccuracy, 64);
  assert.equal(summary([], attempts).sessionAccuracy, null);
  assert.equal(summary([cleared], []).attemptAccuracy, null);
  assert.equal(summary([{ correct: 1, questions: 16 }], []).sessionAccuracy, 6.2);
});

const reading = {
  itemId: 'kana:hiragana:は', symbol: 'は', expected: 'ha', questionKind: 'reading', script: hira,
};
const misses = {
  wrongClearedAttemptId: 1,
  legacyWrong: [
    { ...reading, legacyId: 1, count: 2, lastAnswer: '2' },
    { ...reading, legacyId: 2, count: 1, lastAnswer: 'x', itemId: 'kana:hiragana:し', symbol: 'し', expected: 'shi' },
  ],
  attempts: [
    { ...reading, attemptId: 1, isCorrect: false, answer: 'x', createdAt: '2026-12-19T00:00:00' },
    { ...reading, attemptId: 2, isCorrect: false, answer: 'wa', createdAt: '2026-12-19T00:00:00' },
    { ...reading, attemptId: 3, isCorrect: true, answer: 'ha', createdAt: '2026-12-19T12:00:00' },
    { ...reading, attemptId: 4, isCorrect: false, answer: 'ba', createdAt: '2026-12-20T00:00:00' },
    { ...reading, attemptId: 5, isCorrect: false, answer: '의', createdAt: '2026-12-19T23:59:59',
      itemId: 'particle::は', questionKind: 'particle', expected: '은/는' },
  ],
};

test('오답은 초기화 경계 이후의 오답과 구 기록을 유형별로 합산하고 동률에는 최초 순서를 유지한다', () => {
  const rows = wrongRows(misses);
  assert.deepEqual(rows.map(r => [r.symbol, r.expected, r.count, r.legacyCount, r.lastAnswer]), [
    ['は', 'ha', 4, 2, 'ba'], ['し', 'shi', 1, 1, 'x'], ['は', '은/는', 1, 0, '의'],
  ]);
  assert.equal(wrongRows(misses, { kind: 'kana', limit: 1 }).length, 1);
  assert.equal(wrongRows(misses, { kind: 'kana', questionKind: 'particle' }).length, 0);
  assert.equal(wrongRows(misses, { script: kata }).length, 0);
});

test('날짜 조건에는 이전 누적 오답과 종료일 자정이 포함되지 않는다', () => {
  const rows = wrongRows(misses, { start: '2026-12-19', end: '2026-12-20' });
  assert.deepEqual(rows.map(r => [r.count, r.legacyCount, r.lastAnswer]), [[1, 0, 'wa'], [1, 0, '의']]);
});

const available = {
  sessions: [hira, kata].map(script => ({ ...cleared, mode: `romaji:${script}:level3` })),
};
const examples = data.items.filter(i => i.payload.reading_example || i.payload.sokuon_example);

test('학습 자료는 두 문자 체계의 누적 단계와 예문 분류를 보존한다', () => {
  assert.equal(data.items.length, 442);
  assert.equal(new Set(data.items.map(i => i.item_id)).size, 442);
  assert.equal(data.relations.length, 10);
  assert.equal(examples.length, 18);
  for (const script of [hira, kata]) {
    const items = data.items.filter(i => i.script === script);
    const counts = [1, 2, 3].map(n => items.filter(i => i.kind === 'kana' && i.level <= n).length);
    assert.deepEqual(counts, [46, 71, 104]);
    assert.equal(items.filter(i => i.kind === 'word').length, 109);
  }
});

test('매칭은 낮은 쪽 해금 단계, 문자 선택은 히라가나 해금 단계를 적용하고 둘 다 3단계까지 허용한다', () => {
  const partial = { sessions: [cleared] };
  assert.equal(prepare('matching', '', 1, partial).script, hira);
  assert.throws(() => prepare('matching', '', 2, partial), RangeError);
  assert.throws(() => prepare('romaji', kata, 2, partial), RangeError);
  assert.equal(prepare('choice', '', 2, partial).mode, 'choice:hiragana:level2');
  assert.throws(() => prepare('choice', '', 4, available), RangeError);
  assert.throws(() => prepare('matching', '', 4, available), RangeError);
});

test('로마자 입력은 표기를 중복 없이 뽑고 ji와 zu의 표기 네 개를 모두 출제한다', () => {
  const seen = new Set();
  for (let i = 0; i < 100; i++) {
    const run = prepare('romaji', hira, 2, available, () => i / 100);
    assert.equal(run.mode, 'romaji:hiragana:level2');
    assert.equal(run.lives, 3);
    assert.equal(run.questions.length, 20);
    assert.equal(new Set(run.questions.map(q => q.symbol)).size, 20);
    for (const q of run.questions) {
      assert.equal(q.choices, null);
      assert.equal(q.prompt, q.symbol);
      seen.add(q.symbol);
    }
  }
  assert.equal(seen.size, 71);
  assert.ok([...'じずぢづ'].every(s => seen.has(s)));
});

test('허용 표기는 대소문자와 양끝 공백을 무시하며 wo와 o는 방향을 구별한다', () => {
  for (const [expected, alias] of [['shi', 'si'], ['chi', 'ti'], ['tsu', 'tu'], ['fu', 'hu'], ['wo', 'o']]) {
    const q = { expected, choices: null };
    assert.equal(grade(q, ' ' + alias.toUpperCase() + ' ').isCorrect, true);
    assert.equal(grade(q, expected).correctLabel, expected);
    assert.equal(grade(q, 'x').isCorrect, false);
  }
  assert.equal(grade({ expected: 'o', choices: null }, 'wo').isCorrect, false);
  assert.throws(() => grade({ expected: 'o', choices: null }, '  '), RangeError);
});

function checkChoices(q, expected, count) {
  assert.equal(q.choices.length, count);
  assert.equal(new Set(q.choices).size, count);
  assert.ok(q.choices.includes(expected));
  q.choices.forEach((answer, i) => {
    assert.deepEqual(grade(q, String(i + 1)), { answer, isCorrect: answer === expected, correctLabel: expected });
  });
}

test('문자 선택과 매칭은 동음 대표 표기를 구별하고 허용 입력이 겹치는 보기를 제외한다', () => {
  for (const kind of ['choice', 'matching']) {
    const matching = kind === 'matching';
    const seen = new Map();
    for (let i = 0; i < 100; i++) {
      const run = prepare(kind, '', 2, available, () => i / 100);
      assert.equal(run.lives, null);
      assert.equal(run.questions.length, 20);
      assert.equal(new Set(run.questions.map(q => q.expected)).size, 20);
      for (const q of run.questions) {
        checkChoices(q, q.symbol, 4);
        assert.equal(q.script, matching ? kata : hira);
        assert.equal(q.itemId, `kana:${q.script}:${q.symbol}`);
        assert.ok(q.choices.filter(s => 'おをオヲ'.includes(s)).length <= 1);
        seen.set(q.expected, [q.prompt, q.symbol]);
      }
    }
    assert.equal(seen.size, 69);
    assert.deepEqual(seen.get('ji'), matching ? ['ぢ', 'ヂ'] : ['ji', 'じ']);
    assert.deepEqual(seen.get('zu'), matching ? ['づ', 'ヅ'] : ['zu', 'ず']);
  }
});

test('단어는 한 회차의 뜻으로 보기를 구성하고 조사와 단어는 고른 뜻 자체를 저장한다', () => {
  for (const script of [hira, kata, '']) {
    const run = prepare(script ? 'romaji' : 'particle', script, script ? 4 : 1, available, () => 0);
    const count = script ? 20 : 10;
    assert.equal(run.mode, script ? `word:${script}:level4` : 'particle');
    assert.equal(run.lives, script ? 3 : null);
    assert.equal(run.questions.length, count);
    assert.equal(new Set(run.questions.map(q => q.symbol)).size, count);
    for (const q of run.questions) {
      const item = data.items.find(i => i.item_id === q.itemId);
      assert.equal(q.questionKind, script ? 'meaning' : 'particle');
      assert.equal(q.expected, item.meaning);
      assert.ok(q.hint.includes(item.romaji) && q.hint.includes(item.reading));
      checkChoices(q, item.meaning, 4);
      if (script) assert.ok(q.choices.every(c => run.questions.some(r => r.expected === c)));
      for (const invalid of ['0', '5', '1.5', '1x']) assert.throws(() => grade(q, invalid), RangeError);
    }
  }
});

test('혼동 문제는 방향을 가진 쌍을 추출하고 구분 힌트를 채점 뒤에 보여 준다', () => {
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    const { questions } = prepare('confusing', '', 1, available, () => i / 30);
    const pairs = new Set();
    assert.equal(questions.length, 10);
    for (const q of questions) {
      assert.equal(q.prompt, q.expected);
      assert.ok(q.after && !q.hint.includes(q.after));
      checkChoices(q, q.symbol, 2);
      pairs.add(q.symbol + q.choices.find(s => s !== q.symbol));
    }
    assert.equal(pairs.size, 10);
    for (const pair of pairs) seen.add(pair);
  }
  assert.equal(seen.size, 20);
});

test('예문은 읽기·촉음 항목만, 오답 복습은 중복을 제거한 읽기만 출제한다', () => {
  const example = prepare('example', '', 1, available, () => 0);
  assert.equal(example.questions.length, 10);
  assert.ok(example.questions.every(q => examples.some(i => i.item_id === q.itemId && i.romaji === q.expected)));
  const review = prepare('review', '', 1, misses, () => 0);
  assert.equal(review.mode, 'romaji');
  assert.equal(review.lives, null);
  assert.deepEqual(review.questions.map(q => q.expected).sort(), ['ha', 'shi']);
  assert.ok(review.questions.every(q => q.choices === null && q.questionKind === 'reading'));
});

test('세 번째 오답이 마지막 문제여도 목숨이 소진되고 연속 정답은 끊긴다', () => {
  const start = Object.freeze({ correct: 0, streak: 0, bestStreak: 0, lives: 3 });
  let state = start;
  for (let i = 1; i <= 20; i++) state = progress(state, ![1, 2, 20].includes(i));
  assert.deepEqual(state, { correct: 17, streak: 0, bestStreak: 17, lives: 0 });
  assert.equal(progress({ ...start, lives: null }, false).lives, null);
});
