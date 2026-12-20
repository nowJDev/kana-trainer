// 확장 학습 기록과 전체 백업의 무결성·호환성을 검사한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory, IDBKeyRange, IDBObjectStore } from 'fake-indexeddb';
import { openStore } from '../web/src/storage/db.js';
import * as files from '../web/src/import/files.js';

test.beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  globalThis.IDBKeyRange = IDBKeyRange;
});

const createdAt = '2026-12-20T12:00:00';
const base = { attempts: [], sessions: [], legacyWrong: [], wrongClearedAttemptId: 0 };
const initial = { runs: [], answers: [], admission: null, cleared: 0 };
const session = {
  runId: 'base', title: '히라가나', mode: 'word:hiragana:level4', script: 'hiragana',
  correct: 16, questions: 20, createdAt, sessionId: 1,
};
const basicBackup = (row = session) => ({ kind: 'backup', snapshot: { ...base, sessions: [row] } });
const json = data => new File([typeof data === 'string' ? data : JSON.stringify(data)], 'copy.json');

function run(runId = 'a', mode = 'free', questions = 1, level = 0) {
  const ids = Array.from({ length: questions }, (_, i) => 'q' + i);
  return { runId, mode, questions, level, ids, seed: 123, createdAt, day: '2026-12-20',
    version: '1', title: '확장 학습', repeat: false };
}

function answer({ runId, ids, mode }, number = 1, isCorrect = true) {
  return {
    runId, number, submissionId: runId + ':' + number, createdAt, offset: 540, qid: ids[number - 1],
    type: 'W01', group: 'word', goal: 'meaning', prompt: '뜻', text: 'ねこ',
    answer: isCorrect ? '고양이' : '개', expected: '고양이', explain: '고양이입니다.',
    isCorrect, helped: false, elapsed: 1000, replays: 0, order: ['개', '고양이'],
    effects: [{ goal: 'meaning', isCorrect }], scheduled: !['timer', 'survival'].includes(mode),
  };
}

function final(row, submitted = row.questions, correct = submitted, reason = 'complete') {
  return { ...row, submitted, correct, helped: 0, reason, finishedAt: createdAt };
}

test('v2에서 업그레이드한 기존 세션과 변경 번호를 유지하고 확장 기록은 비어 있다', async () => {
  const prior = { attemptId: 1, submissionId: 'base:1', runId: 'base', number: 1, createdAt,
    itemId: null, script: 'hiragana', mode: session.mode, symbol: 'ねこ', expected: '고양이',
    answer: '개', isCorrect: false, questionKind: 'meaning' };
  await new Promise((resolve, reject) => {
    const req = indexedDB.open('kana-trainer', 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('attempts', { keyPath: 'attemptId', autoIncrement: true }).add(prior);
      db.createObjectStore('sessions', { keyPath: 'sessionId', autoIncrement: true }).add(session);
      db.createObjectStore('legacyWrong', { keyPath: 'legacyId' });
      db.createObjectStore('archive', { keyPath: ['name', 'first'] }).createIndex('lookup', 'keys', { multiEntry: true, unique: true });
      db.createObjectStore('meta').add({ revision: 7, generation: 1, wrongClearedAttemptId: 0 }, 'state');
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
  const store = await openStore();
  const version = { generation: 1, revision: 7 };
  assert.deepEqual(await store.snapshot(), { ...base, ...version, sessions: [session], attempts: [prior] });
  assert.equal(typeof store.course, 'function');
  assert.deepEqual(await store.course(), { ...initial, ...version });
  store.close();
});

test('공통 도전만 입장권을 만들고 기본만 교체한 뒤에도 유지한다', async () => {
  const store = await openStore();
  const level = run('lv5', 'level', 20, 5);
  await store.startCourse(run(), 0);
  assert.equal((await store.course()).admission, null);
  await assert.rejects(store.startCourse(level, 0));
  await store.restore(basicBackup({ ...session, correct: 15 }), 0, 1);
  await assert.rejects(store.startCourse(level, 1));
  const passing = basicBackup();
  passing.snapshot.sessions.push({ ...session, runId: 'other', sessionId: 2, correct: 0 });
  await store.restore(passing, 1, 2);
  await assert.rejects(store.startCourse(run('lv6', 'level', 20, 6), 2));
  assert.equal((await store.course()).admission, null);
  await store.startCourse(level, 2);
  const { admission } = await store.course();
  assert.equal(admission.correct, 16);
  assert.equal(admission.runId, session.runId);
  await store.restore(basicBackup({ ...session, correct: 0 }), 2, 4);
  assert.deepEqual((await store.course()).admission, admission);
  await store.startCourse({ ...level, runId: 'retry' }, 3);
  for (let i = 1; i <= 20; i++) {
    await store.submitCourse(answer(level, i, i <= 16), i === 20 ? final(level, 20, 16) : null, 3);
  }
  await store.startCourse(run('lv6', 'level', 20, 6), 3);
  const [copy] = await files.exportCourseBackup(await store.snapshot(), await store.course());
  const parsed = await files.parseFiles([json(copy)]);
  assert.deepEqual(parsed.course.admission, admission);
  const { generation, revision } = await store.snapshot();
  await store.restore(parsed, generation, revision);
  assert.deepEqual((await store.course()).admission, admission);
  assert.equal((await store.submitCourse(answer(level, 1), null, 4)).answerId, 1);
  await assert.rejects(store.submitCourse(answer(level, 1, false), null, 4));
  assert.equal((await store.course()).revision, revision + 1);
  const damaged = JSON.parse(copy);
  damaged.course.admission.correct = 15;
  await assert.rejects(files.parseFiles([json(damaged)]));
  store.close();
});

test('두 탭 제출은 한 번만 반영하며 충돌·중단·오답 경계를 서로 구분한다', async t => {
  const store = await openStore(), other = await openStore();
  const row = run(), first = answer(row), done = final(row);
  await store.startCourse(row, 0);
  const before = await store.course();
  const put = IDBObjectStore.prototype.put;
  const failure = t.mock.method(IDBObjectStore.prototype, 'put', function (...args) {
    const result = put.apply(this, args);
    if (this.name === 'meta') this.transaction.abort();
    return result;
  });
  await assert.rejects(store.submitCourse(first, done, 0));
  assert.deepEqual(await store.course(), before);
  failure.mock.restore();
  await assert.rejects(store.submitCourse(first, null, 0));
  await assert.rejects(store.submitCourse(first, { ...done, correct: 0 }, 0));
  const saved = await Promise.all([store, other].map(db => db.submitCourse(first, done, 0)));
  assert.deepEqual(saved[0], { ...first, answerId: 1 });
  assert.deepEqual(saved[1], saved[0]);
  await assert.rejects(store.submitCourse({ ...first, answer: '다름' }, done, 0));
  await assert.rejects(store.submitCourse({ ...first, submissionId: '다름' }, done, 0));
  await assert.rejects(store.clearCourse(0, 1), { code: 'CONFLICT' });
  await store.clearCourse(0, 2);
  await store.clearWrong(0, 3);
  assert.deepEqual(await store.course(), { ...initial, runs: [done], answers: [saved[0]], cleared: 1, generation: 0, revision: 4 });
  await store.restore(basicBackup(), 0, 4);
  await assert.rejects(other.submitCourse(first, done, 0), { code: 'CONFLICT' });
  store.close();
  other.close();
});

test('시간 종료·중복 종료·미제출·대체 문항을 처리한다', async () => {
  const store = await openStore();
  const row = run('clock', 'timer', 2);
  await store.startCourse(row, 0);
  await store.endCourse(final(row, 0, 0, 'time'), 0);
  await store.endCourse(final(row, 0, 0, 'time'), 0);
  assert.equal((await store.course()).runs.length, 0);
  assert.equal((await store.course()).revision, 2);
  await store.startCourse(row, 0);
  await store.submitCourse(answer(row), null, 0);
  const done = final(row, 1, 1, 'time');
  await Promise.all([store.endCourse(done, 0), store.endCourse(done, 0)]);
  assert.deepEqual((await store.course()).runs, [done]);
  await assert.rejects(store.submitCourse(answer(row, 2), final(row), 0));
  const free = run();
  await store.startCourse(free, 0);
  await store.replaceCourseQuestion(free.runId, 1, 'text', 0);
  await assert.rejects(store.submitCourse(answer(free), final(free), 0));
  free.ids[0] = 'text';
  await store.submitCourse(answer(free), final(free), 0);
  assert.equal((await store.course()).answers.at(-1).qid, 'text');
  store.close();
});

test('v2 전체 백업은 필드·참조·카운트를 검사하고 실패하면 두 영역을 보존한다', async t => {
  const store = await openStore();
  const row = run();
  await store.startCourse(row, 0);
  await store.submitCourse(answer(row), final(row), 0);
  const [copy] = await files.exportCourseBackup(await store.snapshot(), await store.course());
  const parsed = await files.parseFiles([json(copy)]);
  assert.equal(parsed.course.answers[0].answerId, 1);
  for (const damage of [
    c => c.answers.push(c.answers[0]), c => c.runs.splice(0), c => { c.runs[0].correct = 0; },
    c => { c.answers[0].qid = 'x'; }, c => { c.answers[0].createdAt = '2026-02-30T01:02:03'; },
    c => { c.answers[0].scheduled = false; }, c => { c.cleared = 2; }, c => { c.answers[0].text = 'x'.repeat(20000); },
    c => { c.answers[0].type = 'W07'; },
  ]) {
    const damaged = JSON.parse(copy);
    damage(damaged.course);
    await assert.rejects(files.parseFiles([json(damaged)]));
  }
  await store.restore(basicBackup(), 0, 2);
  await assert.rejects(store.restore(parsed, 1, 3));
  const [empty] = await files.exportCourseBackup(base, initial);
  await assert.rejects(store.restore(await files.parseFiles([json(empty)]), 1, 3, { confirmEmpty: true }));
  const before = [await store.snapshot(), await store.course()];
  const add = IDBObjectStore.prototype.add;
  const failure = t.mock.method(IDBObjectStore.prototype, 'add', function (...args) {
    const result = add.apply(this, args);
    if (this.name === 'courseRuns') this.transaction.abort();
    return result;
  });
  await assert.rejects(store.restore(parsed, 1, 3, { confirmEmpty: true }));
  assert.deepEqual([await store.snapshot(), await store.course()], before);
  failure.mock.restore();
  await store.restore(parsed, 1, 3, { confirmEmpty: true });
  assert.deepEqual((await store.snapshot()).sessions, []);
  assert.deepEqual((await store.course()).answers, parsed.course.answers);
  store.close();
});

test('32 MiB를 넘는 2만 건은 16 MiB 이하로 분할하고 전용 복원에서 누락·중복·혼합을 거부한다', async () => {
  const rows = Array.from({ length: 20000 }, (_, i) => ({ ...session, sessionId: i + 1, runId: 'run' + i, title: '연습'.repeat(130) }));
  // 이전 백업은 개별 행 길이 제한이 없어 한 행이 분할 파일보다 클 수 있다.
  rows[0].title = '日'.repeat(6 * 1024 * 1024);
  const parts = (await files.exportCourseBackup({ ...base, sessions: rows }, initial)).map(json);
  assert.ok(parts.length >= 3 && parts.every(file => file.size <= 16 * 1024 * 1024));
  await assert.rejects(files.parseFiles(parts));
  const split = { split: true };
  await assert.rejects(files.parseFiles(parts.slice(1), split));
  await assert.rejects(files.parseFiles([parts[0], parts[0], ...parts.slice(2)], split));
  const mixed = JSON.parse(await parts[0].text());
  mixed.bundleId = crypto.randomUUID();
  await assert.rejects(files.parseFiles([json(mixed), ...parts.slice(1)], split));
  const parsed = await files.parseFiles(parts.reverse(), split);
  const store = await openStore();
  await store.restore(parsed, 0, 0);
  assert.deepEqual((await store.snapshot()).sessions, rows);
  store.close();
});

test('같은 날 첫 시작에서 고정한 오늘의 문제와 복습 예정 집계가 전체 복원 뒤에도 남는다', async () => {
  const store = await openStore();
  const row = run('first', 'daily', 10);
  await store.startCourse(row, 0);
  await store.submitCourse(answer(row), null, 0);
  const second = { ...row, runId: 'second' };
  await assert.rejects(store.startCourse(second, 0));
  second.repeat = true;
  await assert.rejects(store.startCourse({ ...second, seed: 999 }, 0));
  await store.startCourse(second, 0);
  await assert.rejects(store.submitCourse(answer(second), null, 0));
  await store.submitCourse({ ...answer(second), scheduled: false }, null, 0);
  const [copy] = await files.exportCourseBackup(await store.snapshot(), await store.course());
  for (const rev of [4, 5]) {
    const summary = await store.courseSummary('2026-12-20');
    assert.equal(summary.today, 2);
    assert.equal(summary.due, 0);
    assert.equal((await store.courseSummary('2026-12-21')).due, 1);
    await store.restore(await files.parseFiles([json(copy)]), rev - 4, rev);
  }
  store.close();
});
