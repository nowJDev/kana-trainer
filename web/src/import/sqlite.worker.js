// 전용 작업 스레드에서 Windows 앱의 SQLite 복사본만 읽는다.
import initSqlJs from 'sql.js';
import { legacyTime, RecordError, requireValid, validateSnapshot } from '../storage/records.js';

// 쿼리는 모두 앱에 고정하며 파일에 포함된 뷰나 가상 테이블은 허용하지 않는다.
function records(db) {
  const rows = sql => db.exec(sql)[0]?.values ?? [];
  db.run('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON');
  requireValid(rows('PRAGMA user_version')[0][0] === 0, '지원하지 않는 SQLite 버전입니다.');
  const tables = rows('PRAGMA table_list').filter(([schema]) => schema === 'main');
  const required = ['learning_items', 'item_relations', 'app_metadata', 'study_sessions', 'answer_attempts', 'legacy_wrong_answers'];
  requireValid(required.every(name => tables.some(([, table, type]) => table === name && type === 'table')),
    'Windows 앱의 필수 테이블이 없습니다.');
  requireValid(rows('PRAGMA quick_check')[0][0] === 'ok' && !rows('PRAGMA foreign_key_check').length,
    'SQLite 기록이 손상되었거나 참조가 잘못되었습니다.');
  const items = new Set(rows('SELECT item_id FROM learning_items').flat());
  const sessions = rows('SELECT session_id,title,mode,script,correct,questions,created_at FROM study_sessions ORDER BY session_id')
    .map(([sessionId, title, mode, script, correct, questions, createdAt]) => ({
      sessionId, title, mode, script, correct, questions, createdAt: legacyTime(createdAt), runId: 'sqlite:' + sessionId,
    }));
  const numbers = new Map(sessions.map(row => [row.sessionId, 0]));
  const attempts = rows('SELECT attempt_id,item_id,session_id,symbol,expected,answer,is_correct,question_kind,script,mode,created_at FROM answer_attempts ORDER BY attempt_id')
    .map(([attemptId, itemId, sessionId, symbol, expected, answer, correct, questionKind, script, mode, createdAt]) => {
      requireValid(correct === 0 || correct === 1);
      requireValid(sessionId === null || numbers.has(sessionId), '제출 기록에 연결된 회차가 없습니다.');
      const runId = sessionId === null ? 'unfinished:' + attemptId : 'sqlite:' + sessionId;
      const number = sessionId === null ? 1 : numbers.get(sessionId) + 1;
      if (sessionId !== null) numbers.set(sessionId, number);
      return {
        attemptId, itemId, runId, number, submissionId: runId + ':' + number,
        symbol, expected, answer, isCorrect: correct === 1, questionKind, script, mode, createdAt: legacyTime(createdAt),
      };
    });
  const legacyWrong = rows('SELECT legacy_id,item_id,symbol,expected,count,last_answer,question_kind,script FROM legacy_wrong_answers ORDER BY legacy_id')
    .map(([legacyId, itemId, symbol, expected, count, lastAnswer, questionKind, script]) => ({
      legacyId, itemId, symbol, expected, count, lastAnswer, questionKind, script,
    }));
  for (const row of [...attempts, ...legacyWrong]) {
    requireValid(row.itemId === null || items.has(row.itemId), '참조한 학습 항목이 원본 DB에 없습니다.');
  }
  const cutoff = rows("SELECT value FROM app_metadata WHERE key='wrong_cleared_attempt_id'");
  requireValid(cutoff.length === 0 || (cutoff.length === 1 && /^\d+$/.test(cutoff[0][0])));
  const snapshot = { sessions, attempts, legacyWrong, wrongClearedAttemptId: Number(cutoff[0]?.[0] ?? 0) };
  validateSnapshot(snapshot);
  return snapshot;
}

export async function readSqlite(bytes, wasmUrl) {
  const SQL = await initSqlJs(wasmUrl ? { locateFile: () => wasmUrl } : {});
  const db = new SQL.Database(bytes);
  try {
    return records(db);
  } finally {
    db.close();
  }
}

if (typeof self !== 'undefined') {
  self.onmessage = async ({ data }) => {
    try {
      self.postMessage({ snapshot: await readSqlite(data.bytes, data.wasmUrl) });
    } catch (error) {
      self.postMessage({ error: error instanceof RecordError ? error.message
        : 'SQLite 파일을 읽을 수 없습니다. Windows 앱을 종료하고 다시 복사하세요.' });
    }
  };
}
