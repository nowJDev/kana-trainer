// 학습 기록의 조회와 변경을 IndexedDB 트랜잭션으로 처리한다.
import content from '../data/content.json' with { type: 'json' };
import { validateAttempt, validateSession, validateSnapshot } from './records.js';

const collections = ['attempts', 'sessions', 'legacyWrong'];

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
      request = indexedDB.open('kana-trainer', 1);
    } catch {
      reject(new Error('브라우저에서 학습 기록 저장을 허용하고 다시 시도하세요.'));
      return;
    }
    let blocked = false;
    request.onupgradeneeded = () => createDatabase(request.result);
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
      tx = db.transaction([...collections, 'meta'], mode);
    } catch {
      reject(new Error('학습 기록 연결이 끊겼습니다. 페이지를 새로고침하세요.'));
      return;
    }
    const stores = Object.fromEntries([...collections, 'meta'].map(name => [name, tx.objectStore(name)]));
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
      if (await apply(stores, state) === false) return;
      state.revision++;
      stores.meta.put(state, 'state');
    });
  }

  return {
    close: () => db.close(),
    snapshot: () => transact(db, 'readonly', async (stores, state) => {
      const [attempts, sessions, legacyWrong] = await Promise.all(collections.map(name => read(stores[name].getAll())));
      const { generation, revision, wrongClearedAttemptId } = state;
      return { attempts, sessions, legacyWrong, generation, revision, wrongClearedAttemptId };
    }),

    async submit(attempt, session, generation) {
      validateAttempt(attempt);
      if (session) validateSession(session);
      if ('attemptId' in attempt || (session && ('sessionId' in session || session.runId !== attempt.runId))) {
        throw new Error('제출할 회차 정보가 올바르지 않습니다.');
      }
      return change({ generation }, async ({ attempts, sessions }) => {
        const [saved, completed] = await Promise.all([
          read(attempts.index('submissionId').get(attempt.submissionId)),
          read(sessions.index('runId').get(attempt.runId)),
        ]);
        if (saved) {
          const fields = ['runId', 'number', 'itemId', 'symbol', 'expected', 'answer', 'isCorrect', 'questionKind', 'script', 'mode'];
          if (fields.some(key => saved[key] !== attempt[key]) ||
              (session && (!completed || completed.correct !== session.correct || completed.questions !== session.questions))) {
            throw new Error('같은 번호로 이미 다른 답안이 저장되었습니다.');
          }
          return false;
        }
        if (completed) throw new Error('이미 끝난 회차입니다.');
        attempts.add(attempt);
        if (session) sessions.add(session);
      });
    },

    clearWrong: (generation, revision) => change({ generation, revision }, async ({ attempts, legacyWrong }, state) => {
      const last = await read(attempts.openKeyCursor(null, 'prev'));
      state.wrongClearedAttemptId = last?.key ?? 0;
      legacyWrong.clear();
    }),

    restore: (parsed, generation, revision) => change({ generation, revision }, async (stores, state) => {
      const { snapshot, fingerprint, kind, partial } = parsed;
      validateSnapshot(snapshot);
      if (kind !== 'backup' && fingerprint === state.fingerprint) {
        throw new Error('이미 가져온 파일입니다.');
      }
      const counts = await Promise.all(collections.map(name => read(stores[name].count())));
      if (counts.some(Boolean)) {
        if (partial) throw new Error('기존 기록을 교체하려면 구형 JSON 두 파일을 함께 선택하세요.');
        if (!collections.some(name => snapshot[name].length)) throw new Error('빈 기록으로 교체할 수 없습니다.');
      }
      for (const name of collections) {
        stores[name].clear();
        for (const row of snapshot[name]) stores[name].add(row);
      }
      state.generation++;
      state.wrongClearedAttemptId = snapshot.wrongClearedAttemptId;
      if (kind !== 'backup') state.fingerprint = fingerprint;
    }),
  };
}
