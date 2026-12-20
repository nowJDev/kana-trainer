// 브라우저의 학습 기록 저장과 파일 복원의 원자성을 검증한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { IDBFactory, IDBKeyRange, IDBObjectStore } from 'fake-indexeddb';
import initSqlJs from 'sql.js';
import { openStore } from '../web/src/storage/db.js';
import { parseFiles, exportBackup } from '../web/src/import/files.js';
import { readSqlite } from '../web/src/import/sqlite.worker.js';

const attempt = {
  submissionId: 'a:1', runId: 'a', number: 1, itemId: 'kana:hiragana:し',
  symbol: 'し', expected: 'shi', answer: 'chi', isCorrect: false, questionKind: 'reading',
  script: 'hiragana', mode: 'romaji:hiragana:level1', createdAt: '2026-10-01T00:10:00', offset: 540,
};
const session = {
  runId: 'a', title: '히라가나', mode: attempt.mode, script: 'hiragana',
  correct: 0, questions: 20, createdAt: attempt.createdAt,
};
const json = value => new File([JSON.stringify(value)], 'copy.json');
const history = json({ sessions: [{
  title: '가타카나', mode: attempt.mode, correct: 16, questions: 20, created_at: attempt.createdAt,
}] });
const wrong = json({
  'し': { romaji: 'shi', count: 2, last_answer: 'chi' },
  'ねこ': { romaji: '고양이', count: 3, last_answer: '개' },
  'しらない': { romaji: '기타', count: 1, last_answer: 'x' },
});

test.beforeEach(() => { globalThis.indexedDB = new IDBFactory(); globalThis.IDBKeyRange = IDBKeyRange; });

test('두 탭의 중복 제출은 한 번만 반영되고 중단 후에도 답안만 남는다', async () => {
  const store = await openStore();
  const other = await openStore();
  const { generation, revision } = await store.snapshot();
  await Promise.all([store, other].map(db => db.submit(attempt, null, generation)));
  assert.equal((await store.snapshot()).attempts.length, 1);
  await assert.rejects(other.submit({ ...attempt, answer: 'x' }, null, generation));
  store.close();
  other.close();
  const reopened = await openStore();
  const saved = await reopened.snapshot();
  assert.deepEqual(saved.attempts, [{ ...attempt, attemptId: 1 }]);
  assert.equal(saved.sessions.length, 0);
  assert.equal(saved.revision, revision + 1);
  reopened.close();
});

test('종료 세션 쓰기가 중단되면 마지막 답도 취소되고 같은 번호로 재시도한다', async t => {
  const store = await openStore();
  const before = await store.snapshot();
  const add = IDBObjectStore.prototype.add;
  const failure = t.mock.method(IDBObjectStore.prototype, 'add', function (row) {
    const request = add.call(this, row);
    if (this.name === 'sessions') this.transaction.abort();
    return request;
  });
  await assert.rejects(store.submit(attempt, session, before.generation));
  assert.deepEqual(await store.snapshot(), before);
  failure.mock.restore();
  await store.submit(attempt, session, before.generation);
  await store.submit(attempt, session, before.generation);
  const after = await store.snapshot();
  assert.equal(after.sessions.length, 1);
  assert.equal(after.attempts.length, 1);
  store.close();
});

test('구형 두 파일의 순서와 이름에 관계없이 중복을 막고 뜻과 미확인 오답을 보존한다', async () => {
  const parsed = await parseFiles([history, wrong]);
  const reversed = await parseFiles([wrong, history]);
  assert.equal(parsed.fingerprint, reversed.fingerprint);
  assert.equal(parsed.partial, false);
  assert.equal(parsed.snapshot.sessions[0].script, 'hiragana');
  assert.equal(parsed.snapshot.attempts.length, 0);
  assert.deepEqual(parsed.snapshot.legacyWrong.map(row => [row.questionKind, row.itemId]), [
    ['reading', 'kana:hiragana:し'], ['meaning', 'word:hiragana:ねこ'], ['unknown', null],
  ]);
  assert.ok(parsed.warnings.length);
  const store = await openStore();
  const before = await store.snapshot();
  await store.restore(parsed, before.generation, before.revision);
  const saved = await store.snapshot();
  await assert.rejects(store.restore(reversed, saved.generation, saved.revision));
  assert.deepEqual(await store.snapshot(), saved);
  store.close();
});

test('SQLite의 순번과 오답 경계를 유지하고 연결이 끊긴 제출은 각각 분리한다', async () => {
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    db.run(`
      CREATE TABLE learning_items(item_id TEXT PRIMARY KEY);
      CREATE TABLE item_relations(relation_id INTEGER PRIMARY KEY);
      CREATE TABLE app_metadata(key TEXT PRIMARY KEY, value TEXT);
      CREATE TABLE study_sessions(session_id INTEGER PRIMARY KEY, title, mode, script, correct, questions, created_at);
      CREATE TABLE answer_attempts(attempt_id INTEGER PRIMARY KEY, item_id, session_id, symbol, expected, answer, is_correct, question_kind, script, mode, created_at);
      CREATE TABLE legacy_wrong_answers(legacy_id INTEGER PRIMARY KEY, item_id, symbol, expected, count, last_answer, question_kind, script, source);
      INSERT INTO app_metadata VALUES ('wrong_cleared_attempt_id', '5');
      INSERT INTO learning_items VALUES ('kana:hiragana:し');
      INSERT INTO study_sessions VALUES (9,'연습','romaji','hiragana',0,20,'2026-10-01T00:10:00');
      INSERT INTO answer_attempts VALUES
        (5,'kana:hiragana:し',9,'し','shi','2',0,'reading','hiragana','romaji','2026-10-01T00:10:00'),
        (7,NULL,NULL,'し','shi','shi',1,'reading','hiragana','','2026-10-01T00:10:00'),
        (8,NULL,NULL,'し','shi','si',1,'reading','hiragana','','2026-10-01T00:10:00');
      INSERT INTO legacy_wrong_answers VALUES (4,'kana:hiragana:し','し','shi',7,'chi','reading','hiragana','old.json');
    `);
    const bytes = db.export();
    const parsed = await readSqlite(bytes);
    assert.equal(parsed.sessions[0].sessionId, 9);
    assert.equal(parsed.attempts[0].runId, parsed.sessions[0].runId);
    assert.equal(new Set(parsed.attempts.map(row => row.runId)).size, 3);
    assert.deepEqual(parsed.attempts.map(row => row.attemptId), [5, 7, 8]);
    assert.equal(parsed.attempts[0].answer, '2');
    assert.equal(parsed.attempts[0].isCorrect, false);
    assert.equal(parsed.legacyWrong[0].count, 7);
    assert.equal(parsed.wrongClearedAttemptId, 5);
    await assert.rejects(readSqlite(bytes.slice(0, -100)));
    await assert.rejects(parseFiles([new File([bytes], 'learning.db'), history]));
    db.run('UPDATE answer_attempts SET session_id=70 WHERE attempt_id=5');
    await assert.rejects(readSqlite(db.export()));
    db.run('UPDATE answer_attempts SET session_id=9 WHERE attempt_id=5; PRAGMA user_version=2');
    await assert.rejects(readSqlite(db.export()));
    db.run('PRAGMA user_version=0; DROP TABLE legacy_wrong_answers');
    await assert.rejects(readSqlite(db.export()));
  } finally {
    db.close();
  }
});

test('복원 도중 쓰기를 중단하면 답안과 변경 번호가 모두 복구된다', async t => {
  const store = await openStore();
  const initial = await store.snapshot();
  await store.submit(attempt, session, initial.generation);
  const saved = await store.snapshot();
  const parsed = await parseFiles([history, wrong]);
  const add = IDBObjectStore.prototype.add;
  t.mock.method(IDBObjectStore.prototype, 'add', function (row) {
    const request = add.call(this, row);
    if (this.name === 'legacyWrong') this.transaction.abort();
    return request;
  });
  await assert.rejects(store.restore(parsed, saved.generation, saved.revision));
  assert.deepEqual(await store.snapshot(), saved);
  store.close();
});

test('구형 단일 파일은 빈 저장소에서만 허용하고 빈 묶음은 기존 기록을 대체하지 못한다', async () => {
  const store = await openStore();
  const before = await store.snapshot();
  const partial = await parseFiles([history]);
  assert.equal(partial.partial, true);
  await store.restore(partial, before.generation, before.revision);
  const saved = await store.snapshot();
  for (const files of [[wrong], [json({ sessions: [] }), json({})]]) {
    const parsed = await parseFiles(files);
    await assert.rejects(store.restore(parsed, saved.generation, saved.revision));
    assert.deepEqual(await store.snapshot(), saved);
  }
  store.close();
});

test('다른 탭이 제출하면 이전 미리보기는 무효이고 복원 뒤 이전 세대 제출도 거절한다', async () => {
  const store = await openStore();
  const other = await openStore();
  const before = await store.snapshot();
  const parsed = await parseFiles([history, wrong]);
  await other.submit(attempt, null, before.generation);
  await assert.rejects(store.restore(parsed, before.generation, before.revision), { code: 'CONFLICT' });
  await assert.rejects(store.clearWrong(before.generation, before.revision), { code: 'CONFLICT' });
  await assert.rejects(store.clearWrong(before.generation, null), { code: 'CONFLICT' });
  await assert.rejects(store.restore(parsed, before.generation, null), { code: 'CONFLICT' });
  const fresh = await store.snapshot();
  await store.restore(parsed, fresh.generation, fresh.revision);
  await assert.rejects(other.submit(attempt, null, fresh.generation), { code: 'CONFLICT' });
  assert.equal((await store.snapshot()).attempts.length, 0);
  store.close();
  other.close();
});

test('오답 경계와 이전 세션을 백업하고 재복원할 수 있다', async () => {
  const store = await openStore();
  const before = await store.snapshot();
  await store.restore(await parseFiles([history, wrong]), before.generation, before.revision);
  const loaded = await store.snapshot();
  await store.submit(attempt, session, loaded.generation);
  const submitted = await store.snapshot();
  await store.clearWrong(submitted.generation, submitted.revision);
  let state = await store.snapshot();
  assert.equal(state.sessions.length, 2);
  assert.equal(state.legacyWrong.length, 0);
  assert.equal(state.wrongClearedAttemptId, state.attempts[0].attemptId);
  const value = JSON.parse(exportBackup(state));
  assert.equal(value.format, 'kana-trainer');
  assert.equal(value.schemaVersion, 1);
  assert.ok(!('generation' in value || 'revision' in value));
  const parsed = await parseFiles([json(value)]);
  assert.equal(parsed.kind, 'backup');
  for (let i = 0; i < 2; i++) {
    await store.restore(parsed, state.generation, state.revision);
    const restored = await store.snapshot();
    assert.deepEqual(restored, { ...state, generation: state.generation + 1, revision: state.revision + 1 });
    state = restored;
  }
  store.close();
});

test('중복 ID, 손상된 날짜와 유형, 범위 오류, 부분 백업과 미래 버전을 거부한다', async () => {
  const store = await openStore();
  const initial = await store.snapshot();
  await store.submit(attempt, session, initial.generation);
  const saved = await store.snapshot();
  const backup = JSON.parse(exportBackup(saved));
  for (const change of [
    { schemaVersion: 2 }, { legacyWrong: undefined }, { wrongClearedAttemptId: 2 },
    { attempts: [...saved.attempts, ...saved.attempts] },
    { attempts: [{ ...saved.attempts[0], questionKind: 'broken' }] },
    { attempts: [{ ...saved.attempts[0], isCorrect: 1 }] },
    { sessions: [{ ...saved.sessions[0], correct: 21 }] },
    { sessions: [{ ...saved.sessions[0], createdAt: '2026-02-30T01:02:03' }] },
  ]) await assert.rejects(parseFiles([json({ ...backup, ...change })]));
  for (const files of [[history, history], [wrong, wrong], [history, json(backup)],
    [json({ 'し': { romaji: 'shi', count: -1, last_answer: 'x' } })],
    [new File(['{'], 'broken.json')], [json([])]]) await assert.rejects(parseFiles(files));
  assert.deepEqual(await store.snapshot(), saved);
  store.close();
});

test('이전 앱의 날짜 표기를 정규화하면서 자정 부근의 현지 시각을 보존한다', async () => {
  const source = JSON.parse(await history.text()).sessions[0];
  const parsed = await parseFiles([json({ sessions: [
    { ...source, created_at: '2026-10-01 00:05:12.123456+09:00' },
    { ...source, created_at: '2026-10-02' },
  ] })]);
  assert.deepEqual(parsed.snapshot.sessions.map(row => row.createdAt), ['2026-10-01T00:05:12', '2026-10-02T00:00:00']);
  await assert.rejects(parseFiles([json({ sessions: [{ ...source, created_at: '2026-10-01T24:05:12' }] })]));
});

test('파일이 사라지거나 권한이 없으면 한국어로 안내한다', async () => {
  const denied = { size: 1, arrayBuffer: async () => { throw new DOMException('file not found', 'NotFoundError'); } };
  await assert.rejects(parseFiles([denied]), /파일/);
});

test('기존 1판 저장소를 열면 답안과 변경 번호를 그대로 유지한다', async () => {
  await new Promise((resolve, reject) => {
    const req = indexedDB.open('kana-trainer', 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      const answers = db.createObjectStore('attempts', { keyPath: 'attemptId', autoIncrement: true });
      answers.createIndex('submissionId', 'submissionId', {unique:true});
      answers.createIndex('question', ['runId','number'], {unique:true});
      answers.add(attempt);
      db.createObjectStore('sessions', {keyPath:'sessionId',autoIncrement:true}).createIndex('runId','runId',{unique:true});
      db.createObjectStore('legacyWrong', {keyPath:'legacyId'});
      db.createObjectStore('meta').add({revision:7,generation:0,wrongClearedAttemptId:0},'state');
    };
    req.onsuccess = () => { req.result.close(); resolve(); };
    req.onerror = () => reject(req.error);
  });
  const store = await openStore();
  const saved = await store.snapshot();
  assert.equal(saved.revision,7);
  assert.deepEqual(saved.attempts,[{...attempt,attemptId:1}]);
  await store.submit(attempt,null,0);
  assert.deepEqual(await store.snapshot(),saved);
  store.close();
});

function manyRows() {
  const sessions = [], attempts = [], legacyWrong = [];
  for (let i=1; i<=503; i++) {
    const runId = 'test:'+i;
    sessions.push({...session,sessionId:2*i,runId});
    attempts.push({...attempt,attemptId:3*i,runId,submissionId:runId+':1'});
    legacyWrong.push({legacyId:i,itemId:null,symbol:'し',expected:'shi',script:'hiragana',
      questionKind:'reading',count:i,lastAnswer:'x'});
  }
  return {sessions,attempts,legacyWrong,wrongClearedAttemptId:6};
}

test('대량 복원 요청을 묶고 재시작·재제출·오답 초기화·재복원에서 순번을 보존한다', async t => {
  const rows = manyRows();
  const parsed = await parseFiles([json(JSON.parse(exportBackup(rows)))]);
  parsed.snapshot.attempts.reverse();
  const store = await openStore();
  const add = t.mock.method(IDBObjectStore.prototype,'add');
  await store.restore(parsed,0,0);
  assert.ok(add.mock.callCount()<=12,'복원 중 개별 행 쓰기 요청이 너무 많습니다.');
  store.close();
  const other = await openStore();
  const saved = await other.snapshot();
  assert.deepEqual(saved,{...rows,generation:1,revision:1});
  const first = {...attempt,runId:'test:1',submissionId:'test:1:1'};
  await other.submit(first,{...session,runId:first.runId},1);
  await assert.rejects(other.submit({...first,answer:'wrong'},null,1));
  await assert.rejects(other.submit({...first,submissionId:'other',number:2},null,1));
  assert.deepEqual(await other.snapshot(),saved);
  await other.clearWrong(1,1);
  await other.submit(attempt,session,1);
  const after = await other.snapshot();
  assert.equal(after.attempts.at(-1).attemptId,1510);
  assert.equal(after.sessions.at(-1).sessionId,1007);
  assert.equal(after.wrongClearedAttemptId,1509);
  assert.deepEqual(after.legacyWrong,[]);
  await other.restore(parsed,1,3);
  assert.deepEqual(await other.snapshot(),{...saved,generation:2,revision:4});
  other.close();
});

test('묶음으로 저장한 미완료 답안도 같은 회차·문항 번호로 두 번 쓸 수 없다', async () => {
  const rows = manyRows();
  rows.sessions = [];
  const store = await openStore();
  await store.restore({kind:'backup',snapshot:rows},0,0);
  await assert.rejects(store.submit({...attempt,runId:'test:1'},null,1));
  assert.equal((await store.snapshot()).revision,1);
  store.close();
});

test('묶음 교체 중 취소되면 이전 묶음과 새 답안까지 함께 보존한다', async t => {
  const store = await openStore();
  const parsed = {kind:'backup',snapshot:manyRows()};
  await store.restore(parsed,0,0);
  await store.submit(attempt,session,1);
  const before = await store.snapshot();
  const add = IDBObjectStore.prototype.add;
  t.mock.method(IDBObjectStore.prototype,'add',function (...args) {
    const request = add.apply(this,args);
    if (this.name==='archive') this.transaction.abort();
    return request;
  });
  await assert.rejects(store.restore(parsed,1,2));
  assert.deepEqual(await store.snapshot(),before);
  store.close();
});

test('높은 버전의 기록이 이미 있으면 새 저장소를 만들지 않는다', async () => {
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('kana-trainer', 3);
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  });
  await assert.rejects(openStore(), /버전/);
});
