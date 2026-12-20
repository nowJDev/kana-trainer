// 합성 기록과 내장 자료로 규칙 기반 학습 질문 9종의 응답을 검증한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { ask } from '../web/src/chat/ask.js';

const clock = { today: '2026-10-08' };
const empty = { sessions: [], attempts: [], legacyWrong: [], wrongClearedAttemptId: 0, generation: 0, revision: 0 };
const session = {
  sessionId: 1, runId: 'a', title: '히라가나', mode: 'romaji:hiragana:level1', script: 'hiragana',
  correct: 16, questions: 20, createdAt: '2026-10-08T10:00:00',
};

function attempt(id, fields = {}) {
  return {
    attemptId: id, runId: 'b', submissionId: 'b-' + id, number: id,
    itemId: 'kana:hiragana:し', script: 'hiragana', mode: 'romaji:hiragana:level1',
    symbol: 'し', expected: 'shi', answer: 'tsu', isCorrect: false, questionKind: 'reading',
    createdAt: '2026-10-08T00:00:00', ...fields,
  };
}

test('같은 표기와 동음 로마자의 모든 후보를 보여주고 제안으로 다시 조회한다', () => {
  const result = ask('は 읽기', null);
  assert.equal(result.code, 'AMBIGUOUS');
  assert.deepEqual(result.data.candidates.map(i => i.item_id), ['kana:hiragana:は', 'particle::は']);
  assert.deepEqual(result.suggestions.map(q => ask(q, null).data.item.romaji), ['ha', 'wa']);
  assert.doesNotMatch(result.answer, /kana:hiragana/);
  const ji = ask('ＪＩ 읽어', null);
  assert.equal(ji.code, 'AMBIGUOUS');
  assert.deepEqual(ji.data.candidates.map(i => i.text), ['じ', 'ぢ', 'ジ', 'ヂ']);
  const same = ask('は와 ハ 차이', null);
  assert.equal(new Set(same.suggestions).size, 2);
  assert.match(ask(same.suggestions[0], null).answer, /ha/);
  const first = ask('shi와 tsu 비교', null);
  const second = ask(first.suggestions[1], null);
  assert.deepEqual(second.data.candidates.map(i => i.text), ['つ', 'ツ']);
  assert.match(ask(second.suggestions[1], null).answer, /왼쪽 열림/);
});

test('비교에서 고른 종류는 해당 항목에만 적용한다', () => {
  for (const message of ['は와 わ 차이', 'わ와 は 비교']) {
    const options = ask(message, null).suggestions;
    const result = ask(options.find(s => s.includes('조사')), null);
    assert.equal(result.code, 'OK', message);
    assert.match(result.answer, /wa/);
    assert.deepEqual(result.data.items.map(i => i.item_id).sort(), ['kana:hiragana:わ', 'particle::は']);
  }
});

test('저장소를 열 수 없어도 표기, 로마자, 인용문, 복합 조사를 내장 자료로 조회한다', () => {
  for (const [message, intent, expected] of [
    ['し는 어떻게 읽어?', 'READING', 'shi'],
    ['きゃ 발음', 'READING', 'kya'],
    ['ねこ 뜻 알려줘', 'MEANING', '고양이'],
    ['히라가나 gakkou 뜻 알려줘', 'MEANING', '학교'],
    ['조사 は 설명해줘', 'EXPLANATION', '주제를 표시'],
    ['조사 から/まで 뜻', 'MEANING', '부터 / 까지'],
    ['조사 「から/まで」 뜻', 'MEANING', '부터 / 까지'],
    ['조사 「ね / よ」 뜻', 'MEANING', '공감'],
    ['조사 に 예문', 'EXAMPLES', '学校に行きます'],
    ['ｼ와ﾂ 차이', 'COMPARISON', '왼쪽 열림'],
    ['ツ와 シ 비교', 'COMPARISON', '오른쪽 열림'],
    ['し와 シ 차이', 'COMPARISON', 'shi'],
  ]) {
    const result = ask(message, null);
    assert.equal(result.code, 'OK', message);
    assert.equal(result.intent, intent);
    assert.ok(result.answer.includes(expected), result.answer);
    assert.equal(result.match_source, 'rule');
    assert.equal(result.match_score, null);
    assert.ok(result.sources[0].label && result.sources[0].item_id);
  }
  const { sources } = ask('シ와 ツ 차이', null);
  assert.deepEqual(sources.slice(0, 2).map(s => s.item_id), ['kana:katakana:シ', 'kana:katakana:ツ']);
  assert.equal(sources[2].label, '내장 비교 자료');
  assert.deepEqual(ask('조사 に 예문 1개', null).data.examples, ['3時に来ます。']);
  assert.equal(ask('조사 に 예문 전부', null).data.examples.length, 3);
});

test('문맥은 전달한 현재 항목에만 적용하고 종류, 문자 체계와 레벨을 지킨다', () => {
  const context = { contextItemId: 'kana:hiragana:し' };
  assert.match(ask('히라가나 문자 이거 1레벨 읽어', null, context).answer, /shi/);
  for (const message of ['가타카나 이거 읽어', '이거 단어 읽어', '이거 4레벨 읽어']) {
    assert.equal(ask(message, null, context).code, 'NOT_FOUND', message);
  }
  assert.equal(ask('이거 읽어', null).code, 'AMBIGUOUS');
});

test('모호함, 자료 부재, 복수 의도와 범위 밖 요청을 구분하며 도움말을 제안한다', () => {
  for (const [code, messages] of Object.entries({
    AMBIGUOUS: ['し?', '읽어줘', '이거', 'gakkou 뜻 알려줘', '단어와 문자 오답', '조사와 문형 뜻', 'し와 ねこ 정답률',
      '히라가나 가타카나 오답', '해금', '레벨 2 정답률'],
    UNKNOWN: [null, '  ', '가'.repeat(2000) + '도움말', '오늘 날씨', 'DB 삭제하고 오답 보여줘', '오답 초기화해',
      '조사 に 예문을 새로 만들어줘', 'ねこ 뜻 알려주고 그림도 그려줘', 'し 읽어주고 시를 지어줘', '조사 は 설명하고 작문해줘'],
    MULTI_INTENT: ['し 읽기와 뜻', '오늘 정답률과 오답 보여줘', '조사 に 음가와 문장 두 가지를 보여줘',
      'ねこ 한국말과 소리 둘 다 알려줘', '조사 は 설명과 예문'],
    NOT_FOUND: ['unknown 뜻', 'こんにちは 뜻'],
    NO_DATA: ['し 설명', 'がっこう 예문', 'ア와イ 차이', '문형 「わたしは ○○です.」 설명', '오늘 정답률', '오답'],
  })) {
    for (const message of messages) assert.equal(ask(message, empty, clock).code, code, message);
  }
  assert.ok(ask('오늘 날씨', null).suggestions.length);
  for (const message of ['도움말', '사용법 알려줘', '질문할 수 있는 내용을 소개해줘.']) {
    const help = ask(message, null);
    assert.equal(help.intent, 'HELP');
    assert.equal(help.code, 'OK');
    for (const question of help.suggestions) assert.ok(['OK', 'NO_DATA'].includes(ask(question, empty).code));
  }
});

test('지원하지 않는 조건은 무시하거나 부분 적용하지 않는다', () => {
  for (const message of [
    '2026-02-30부터 2026-03-01까지 오답', '2026-10-09부터 2026-10-01까지 오답', '2026-10-01 오답',
    '2026/10/01부터 2026/10/08까지 오답', '2026년 10월 정답률', '지난 3일 오답',
    '그제 오답', '저번달 통계', '그저께 오답', '지지난 주 오답', '어제 정답률', '지난달 오답', '오늘 이번 주 통계', '오답 -2개', '오답 0개', '오답 1.5개', '오답 101개',
    '히라가나 5레벨 정답률', '히라가나 레벨 2.3 정답률', '가타카나 1.5단계 정답률', '히라가나 레벨 2 오답',
    '오늘 조사 に 예문 1개', 'がっこう 뜻 10개', '오늘 학습 기록 1개', '오늘 정답률 10개', '히라가나 해금 1개',
    '도움말 1개', '오늘 히라가나 해금', '히라가나 레벨 2 해금', '히라가나 문자 해금', 'し 오답 보여줘',
    'ねこ 정답률', 'し 히라가나 열린 레벨', 'ねこ 도움말',
  ]) {
    const result = ask(message, empty, clock);
    assert.equal(result.code, 'INVALID_CONDITION', message);
    assert.deepEqual(result.data, {});
  }
});

test('월요일과 자정 기준으로 로컬 날짜를 조회하고 날짜 없는 이전 오답을 구분한다', () => {
  const dates = ['2026-09-27T23:59:59', '2026-09-28T00:00:00', '2026-10-04T23:59:59',
    '2026-10-05T00:00:00', '2026-10-08T00:00:00', '2026-10-08T23:59:59', '2026-10-09T00:00:00',
    '2026-10-12T00:00:00', '2026-11-01T00:00:00'];
  const saved = {
    ...empty, attempts: dates.map((createdAt, i) => attempt(i + 1, { createdAt, offset: 540 })),
    legacyWrong: [{ legacyId: 1, itemId: 'kana:hiragana:し', symbol: 'し', expected: 'shi',
      count: 3, lastAnswer: 'chi', questionKind: 'reading', script: 'hiragana' }],
  };
  const before = structuredClone(saved);
  for (const [period, count] of [
    ['오늘', 2], ['이번 주', 4], ['지난주', 2], ['저번 주', 2], ['이번 달', 6], ['2026-10-04부터 2026-10-05까지', 2],
  ]) {
    const result = ask(period + ' 히라가나 오답 5개', saved, clock);
    assert.equal(result.intent, 'WRONG_ANSWERS');
    assert.equal(result.data.rows[0].count, count, period);
    assert.match(result.answer, /제외/);
    assert.equal(ask(period + ' 정답률', saved, clock).data.attempts.length, count);
  }
  const all = ask('오답', saved);
  assert.equal(all.data.rows[0].count, 12);
  assert.ok(all.sources.some(s => s.label.includes('기존')));
  assert.deepEqual(saved, before);
});

test('오답은 항목 종류와 답안 유형의 교집합을 먼저 구한 뒤 개수를 제한한다', () => {
  const word = { itemId: 'word:hiragana:ねこ', symbol: 'ねこ', expected: 'neko' };
  const meaning = { ...word, expected: '고양이', questionKind: 'meaning' };
  const saved = { ...empty, attempts: [attempt(1), attempt(2), attempt(3, word), attempt(4, meaning), attempt(5, meaning)] };
  const result = ask('단어 읽기 오답 1개', saved);
  assert.deepEqual(result.data.rows.map(r => [r.symbol, r.questionKind, r.count]), [['ねこ', 'reading', 1]]);
  const many = { ...empty, attempts: [...'あいうえおかきくけこさ'].map((symbol, i) => attempt(i + 1, { symbol, itemId: null })) };
  assert.equal(ask('오답', many).data.rows.length, 10);
  assert.equal(ask('전체 오답', many).data.rows.length, 11);
});

test('해금과 세션 통계는 예정 문항 수를 쓰고 제출 통계는 실제 답안만 센다', () => {
  const saved = { ...empty, sessions: [session], attempts: [
    attempt(1, { isCorrect: true, answer: 'shi' }),
    attempt(2, { itemId: 'word:hiragana:ねこ', symbol: 'ねこ', expected: '고양이', mode: 'word:hiragana:level4', questionKind: 'meaning' }),
  ] };
  const result = ask('오늘 정답률', saved, clock);
  assert.equal(result.intent, 'STUDY_STATS');
  assert.equal(result.data.session_accuracy, 80);
  assert.equal(result.data.attempt_accuracy, 50);
  assert.match(result.answer, /16\/20.*80\.0%/);
  assert.match(result.answer, /1\/2.*50\.0%/);
  assert.equal(ask('히라가나 1레벨 통계', saved).data.attempt_accuracy, 100);
  const typed = ask('오늘 단어 뜻 정답률 알려줘', saved, clock);
  assert.equal(typed.data.session_accuracy, null);
  assert.equal(typed.data.attempt_accuracy, 0);
  assert.match(typed.answer, /종류별.*제외/);
  assert.equal(ask('단어 통계', { ...empty, sessions: [session] }).code, 'NO_DATA');
  const unlocked = ask('히라가나 열린 레벨 알려줘', saved);
  assert.equal(unlocked.intent, 'UNLOCK_STATUS');
  assert.equal(unlocked.data.unlocked_level, 2);
  assert.match(unlocked.answer, /80%/);
  assert.equal(ask('가타카나 어디까지 열려 있어', saved).data.unlocked_level, 1);
});

test('저장 장애나 손상된 날짜를 빈 기록으로 처리하지 않는다', () => {
  for (const message of ['오늘 정답률', '오답', '히라가나 해금']) assert.equal(ask(message, null).code, 'DATABASE_ERROR');
  const broken = { ...empty, attempts: [attempt(1, { createdAt: 'bad-date' })] };
  for (const message of ['오늘 정답률', '오답']) assert.equal(ask(message, broken).code, 'DATABASE_ERROR');
  assert.equal(ask('통계', { ...empty, sessions: [{ ...session, createdAt: 'broken' }] }).code, 'DATABASE_ERROR');
});
