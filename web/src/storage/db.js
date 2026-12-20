// 학습 기록의 조회와 변경을 IndexedDB 트랜잭션으로 처리한다.
import content from '../data/content.json' with { type: 'json' };
import { validateAttempt, validateSession, validateSnapshot } from './records.js';
import { courseMethods, courseStores, createCourse, replaceCourse } from './course-db.js';
import { validateCourse } from './course-records.js';

import {createPaths, pathMethods, pathStores, readPaths, rebase, replacePaths} from './path-db.js';
import {comparison} from '../paths/model.js';
import {validatePaths} from '../paths/records.js';

const collections = ['attempts', 'sessions', 'legacyWrong'];
const storeNames = [...collections, 'meta', 'archive', ...courseStores, ...pathStores];
const batchSize = 500;

// 복원한 묶음에서도 기존 고유 인덱스와 같은 기준으로 중복을 검사한다.
const submissionKey = row => 'a:' + row.submissionId;
const questionKey = row => JSON.stringify([row.runId, row.number]);
const sessionKey = row => 's:' + row.runId;

function replaceRows(store, archive, source) {
  store.clear();
  if (!source.length) return;
  const id = store.keyPath;
  const sorted = [...source].sort((a, b) => a[id] - b[id]);
  // 가장 큰 키 한 건은 원래 저장소에 남겨 자동 증가, 개수 유무, 오답 경계 조회를 유지한다.
  store.add(sorted.pop());
  for (let i = 0; i < sorted.length; i += batchSize) {
    const rows = sorted.slice(i, i + batchSize);
    let keys = [];
    if (store.name === 'attempts') keys = rows.flatMap(row => [submissionKey(row), questionKey(row)]);
    if (store.name === 'sessions') keys = rows.map(sessionKey);
    archive.add({ name: store.name, first: rows[0][id], rows, keys });
  }
}

function createDatabase(db) {
  const attempts = db.createObjectStore('attempts', { keyPath: 'attemptId', autoIncrement: true });
  attempts.createIndex('submissionId', 'submissionId', { unique: true });
  attempts.createIndex('question', ['runId', 'number'], { unique: true });
  const sessions = db.createObjectStore('sessions', { keyPath: 'sessionId', autoIncrement: true });
  sessions.createIndex('runId', 'runId', { unique: true });
  db.createObjectStore('legacyWrong', { keyPath: 'legacyId' });
  db.createObjectStore('meta').add({
    contentVersion: content.version, generation: 0, revision: 0,
    wrongClearedAttemptId: 0, fingerprint: null,
  }, 'state');
}

export async function openStore() {
  return new Promise((resolve, reject) => {
    let request;
    try {
      request = indexedDB.open('kana-trainer', 4);
    } catch {
      reject(new Error('브라우저에서 학습 기록 저장을 허용하고 다시 시도하세요.'));
      return;
    }
    let blocked = false;
    request.onupgradeneeded = event => {
      const db = request.result;
      if (event.oldVersion === 0) createDatabase(db);
      if (event.oldVersion < 2) {
        const archive = db.createObjectStore('archive', { keyPath: ['name', 'first'] });
        archive.createIndex('lookup', 'keys', { multiEntry: true, unique: true });
      }
      if (event.oldVersion < 3) createCourse(db);
      if (event.oldVersion < 4) createPaths(db);
    };
    request.onblocked = () => {
      blocked = true;
      reject(new Error('다른 탭을 닫고 학습 기록을 다시 열어 주세요.'));
    };
    request.onerror = () => reject(new Error(request.error.name === 'VersionError'
      ? '이 기록은 더 새 버전의 앱에서만 열 수 있습니다.'
      : '학습 기록을 열 수 없습니다. 브라우저의 저장 권한을 확인하세요.'));
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) return db.close();
      if (storeNames.some(name => !db.objectStoreNames.contains(name))) {
        db.close();
        reject(new Error('지원하지 않는 기록 버전입니다. 기존 기록을 보존했습니다.'));
        return;
      }
      db.onversionchange = () => db.close();
      resolve(storeFor(db));
    };
  });
}

function read(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// 요청 성공 후에도 용량 부족 등으로 취소될 수 있어 트랜잭션 종료까지 기다린다.
function transact(db, mode, action) {
  return new Promise((resolve, reject) => {
    let tx;
    try {
      tx = db.transaction(storeNames, mode);
    } catch {
      reject(new Error('학습 기록 연결이 끊겼습니다. 페이지를 새로고침하세요.'));
      return;
    }
    const stores = Object.fromEntries(storeNames.map(name => [name, tx.objectStore(name)]));
    let value, failure;
    tx.oncomplete = () => resolve(value);
    tx.onabort = () => reject(failure ?? new Error(tx.error?.name === 'QuotaExceededError'
      ? '저장 공간이 부족합니다. 여유 공간을 확보하고 다시 시도하세요.'
      : '학습 기록 처리가 취소되었습니다. 다시 시도하세요.'));
    read(stores.meta.get('state')).then(state => action(stores, state)).then(result => {
      value = result;
    }).catch(error => {
      if (!(error instanceof DOMException)) failure = error;
      try { tx.abort(); } catch { /* 이미 취소된 트랜잭션 */ }
    });
  });
}

function checkVersion(state, expected) {
  if (expected.generation !== state.generation || ('revision' in expected && expected.revision !== state.revision)) {
    const error = new Error('다른 탭에서 기록이 변경되었습니다. 페이지를 새로고침하세요.');
    error.code = 'CONFLICT';
    throw error;
  }
}

function storeFor(db) {
  function change(expected, apply) {
    return transact(db, 'readwrite', async (stores, state) => {
      checkVersion(state, expected);
      const result = await apply(stores, state);
      if (result === false || result?.unchanged) return result?.value;
      state.revision++;
      stores.meta.put(state, 'state');
      return result?.value;
    });
  }

  return {
    close: () => db.close(),
    ...pathMethods(read, action => transact(db, 'readonly', action), change),
    ...courseMethods(read, action => transact(db, 'readonly', action), change),
    snapshot: () => transact(db, 'readonly', async (stores, state) => {
      const [attempts, sessions, legacyWrong, batches] = await Promise.all(
        [...collections, 'archive'].map(name => read(stores[name].getAll())));
      const rows = { attempts, sessions, legacyWrong };
      for (const name of collections) {
        const prefix = batches.filter(batch => batch.name === name).flatMap(batch => batch.rows);
        if (prefix.length) rows[name] = prefix.concat(rows[name]);
      }
      const { generation, revision, wrongClearedAttemptId } = state;
      return { ...rows, generation, revision, wrongClearedAttemptId };
    }),

    async submit(attempt, session, generation) {
      validateAttempt(attempt);
      if (session) validateSession(session);
      if ('attemptId' in attempt || (session && ('sessionId' in session || session.runId !== attempt.runId))) {
        throw new Error('제출할 회차 정보가 올바르지 않습니다.');
      }
      return change({ generation }, async ({ attempts, sessions, archive }) => {
        const lookup = archive.index('lookup');
        const [liveAnswer, liveSession, answers, results, duplicate] = await Promise.all([
          read(attempts.index('submissionId').get(attempt.submissionId)),
          read(sessions.index('runId').get(attempt.runId)),
          generation && read(lookup.get(submissionKey(attempt))),
          generation && read(lookup.get(sessionKey(attempt))),
          generation && read(lookup.getKey(questionKey(attempt))),
        ]);
        const saved = liveAnswer ?? (answers && answers.rows.find(row => row.submissionId === attempt.submissionId));
        const completed = liveSession ?? (results && results.rows.find(row => row.runId === attempt.runId));
        if (saved) {
          const fields = ['runId', 'number', 'itemId', 'symbol', 'expected', 'answer', 'isCorrect', 'questionKind', 'script', 'mode'];
          if (fields.some(key => saved[key] !== attempt[key]) ||
              (session && (!completed || completed.correct !== session.correct || completed.questions !== session.questions))) {
            throw new Error('같은 번호로 이미 다른 답안이 저장되었습니다.');
          }
          return false;
        }
        if (completed) throw new Error('이미 끝난 회차입니다.');
        if (duplicate) throw new Error('이미 답안을 제출한 문항입니다.');
        attempts.add(attempt);
        if (session) sessions.add(session);
      });
    },

    clearWrong: (generation, revision) => change({ generation, revision }, async ({ attempts, legacyWrong, archive }, state) => {
      const last = await read(attempts.openKeyCursor(null, 'prev'));
      state.wrongClearedAttemptId = last?.key ?? 0;
      legacyWrong.clear();
      archive.delete(IDBKeyRange.bound(['legacyWrong', 0], ['legacyWrong', Number.MAX_SAFE_INTEGER]));
    }),

    async restore(parsed, generation, revision, { confirmEmpty = false, confirmArchive = false } = {}) {
      if (parsed.paths) {
        parsed = structuredClone(parsed);
        await validatePaths(parsed.paths, parsed.course);
        if (!confirmArchive && parsed.paths.runs.some(r => r.archive)) throw new Error('열람 전용 보존 확인이 필요합니다.');
      }
      return change({ generation, revision }, async (stores, state) => {
        const { snapshot, fingerprint, kind, partial, course, paths } = parsed;
        validateSnapshot(snapshot);
        if (course !== undefined) validateCourse(course);
        if (kind !== 'backup' && fingerprint === state.fingerprint) {
          throw new Error('이미 가져온 파일입니다.');
        }
        const counts = await Promise.all(collections.map(name => read(stores[name].count())));
        const hasBasic = counts.some(Boolean);
        const emptyBasic = !collections.some(name => snapshot[name].length);
        if (hasBasic && partial) throw new Error('기존 기록을 교체하려면 구형 JSON 두 파일을 함께 선택하세요.');
        if (course) {
          const hasCourse = await read(stores.courseRuns.count()) > 0;
          const emptyCourse = !course.runs.length;
          const current = paths && { runs: await read(stores.pathRuns.getAll()) };
          const hasPaths = current?.runs.length;
          const lostPath = current && comparison(current, paths).some(row => row.empty);
          const emptyPaths = !paths?.runs.length;
          if ((hasBasic || hasCourse || hasPaths) && emptyBasic && emptyCourse && emptyPaths) throw new Error('빈 기록으로 교체할 수 없습니다.');
          if ((hasBasic && emptyBasic || hasCourse && emptyCourse || lostPath) && confirmEmpty !== true) {
            throw new Error('빈 영역으로 기존 기록을 지우려면 별도 확인이 필요합니다.');
          }
          const next = paths ?? rebase(await readPaths(read, stores, state), course);
          replaceCourse(stores, state, course, batchSize);
          replacePaths(stores, state, next, course);
        } else if (hasBasic && emptyBasic) {
          throw new Error('빈 기록으로 교체할 수 없습니다.');
        }
        stores.archive.clear();
        for (const name of collections) replaceRows(stores[name], stores.archive, snapshot[name]);
        state.generation++;
        state.wrongClearedAttemptId = snapshot.wrongClearedAttemptId;
        if (kind !== 'backup') state.fingerprint = fingerprint;
      });
    },
  };
}
