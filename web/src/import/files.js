// 이전 파일과 웹 백업을 검증한 뒤 저장 전 미리보기로 변환한다.
import content from '../data/content.json' with { type: 'json' };
import { legacyTime, requireValid, validateSnapshot } from '../storage/records.js';

const itemIds = new Set(content.items.map(row => row.item_id));

export function exportBackup({ sessions, attempts, legacyWrong, wrongClearedAttemptId }) {
  return JSON.stringify({
    format: 'kana-trainer', schemaVersion: 1, contentVersion: content.version,
    exportedAt: new Date().toISOString(), sessions, attempts, legacyWrong, wrongClearedAttemptId,
  });
}

async function sqliteInWorker(bytes) {
  let wasmUrl, worker;
  try {
    wasmUrl = (await import('sql.js/dist/sql-wasm-browser.wasm?url')).default;
    worker = new Worker(new URL('./sqlite.worker.js', import.meta.url), { type: 'module' });
  } catch {
    throw new Error('SQLite 읽기 모듈을 불러올 수 없습니다. 네트워크 연결을 확인하세요.');
  }
  let timer;
  try {
    return await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(new Error('SQLite 파일을 읽는 시간이 초과되었습니다.')), 30000);
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data.snapshot);
      worker.onerror = worker.onmessageerror = () => reject(new Error('SQLite 읽기 모듈을 실행할 수 없습니다.'));
      worker.postMessage({ bytes, wasmUrl }, [bytes.buffer]);
    });
  } finally {
    clearTimeout(timer);
    worker.terminate();
  }
}

async function identify(file) {
  let bytes, digest;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
    digest = await crypto.subtle.digest('SHA-256', bytes);
  } catch {
    throw new Error('파일을 읽거나 확인할 수 없습니다. 파일을 다시 선택하세요.');
  }
  const hash = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  if (new TextDecoder().decode(bytes.subarray(0, 16)) === 'SQLite format 3\0') {
    return { type: 'sqlite', hash, bytes };
  }
  let data;
  try {
    data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw new Error('읽을 수 없는 파일입니다. 학습 DB 또는 UTF-8 JSON을 선택하세요.');
  }
  requireValid(data && typeof data === 'object' && !Array.isArray(data));
  if ('format' in data || 'schemaVersion' in data || 'attempts' in data || 'legacyWrong' in data) {
    return { type: 'backup', hash, data };
  }
  if ('sessions' in data) {
    requireValid(Object.keys(data).length === 1 && Array.isArray(data.sessions));
    return { type: 'history', hash, data };
  }
  return { type: 'wrong', hash, data };
}

function legacySession(entry, index) {
  requireValid(entry && typeof entry.title === 'string' && typeof entry.mode === 'string');
  const { title, mode, correct, questions } = entry;
  const createdAt = legacyTime(entry.created_at);
  const script = ['hiragana', 'katakana'].find(value => mode.split(':').includes(value))
    ?? (title.includes('히라가나') ? 'hiragana' : title.includes('가타카나') ? 'katakana' : '');
  const sessionId = index + 1;
  return { sessionId, runId: 'legacy:' + sessionId, title, mode, script, correct, questions, createdAt };
}

function legacyEntry([symbol, entry], index) {
  requireValid(entry && typeof entry === 'object');
  const { romaji: expected, count, last_answer: lastAnswer } = entry;
  const matches = content.items.filter(row => row.text === symbol);
  const meaning = matches.find(row => row.meaning && row.meaning === expected);
  const item = meaning ?? matches.find(row => row.romaji === expected);
  const custom = !matches.length && /^[a-z]+$/i.test(expected);
  const questionKind = meaning ? 'meaning' : item || custom ? 'reading' : 'unknown';
  const script = /[\u3041-\u309f]/.test(symbol) ? 'hiragana' : /[\u30a1-\u30ff]/.test(symbol) ? 'katakana' : '';
  return { legacyId: index + 1, itemId: item?.item_id ?? null, symbol, expected, count, lastAnswer, questionKind, script };
}

function backupSnapshot(data, warnings) {
  requireValid(data.format === 'kana-trainer' && data.schemaVersion === 1, '지원하지 않는 웹 백업 형식입니다.');
  requireValid(typeof data.contentVersion === 'string' && typeof data.exportedAt === 'string'
    && Number.isFinite(Date.parse(data.exportedAt)) && new Date(data.exportedAt).toISOString() === data.exportedAt);
  if (data.contentVersion !== content.version) warnings.push('백업을 만든 학습 자료의 버전이 다릅니다.');
  const { sessions, attempts, legacyWrong, wrongClearedAttemptId } = data;
  return { sessions, attempts, legacyWrong, wrongClearedAttemptId };
}

export async function parseFiles(files) {
  requireValid(files.length === 1 || files.length === 2, '학습 DB, 웹 백업 또는 구형 JSON 한 묶음을 선택하세요.');
  requireValid(files.reduce((sum, file) => sum + file.size, 0) <= 32 * 1024 * 1024, '파일 합계가 32 MiB를 초과합니다.');
  const parts = await Promise.all(files.map(identify));
  const { type, bytes, data } = parts[0];
  const fingerprint = parts.map(part => part.type + ':' + part.hash).sort().join('|');
  if (parts.length === 2) {
    requireValid(parts.some(part => part.type === 'history') && parts.some(part => part.type === 'wrong'),
      '구형 기록과 오답 JSON만 한 파일씩 함께 가져올 수 있습니다.');
  }
  const warnings = [];
  let kind, snapshot;
  if (type === 'sqlite') {
    kind = 'sqlite';
    snapshot = await sqliteInWorker(bytes);
  } else if (type === 'backup') {
    kind = 'backup';
    snapshot = backupSnapshot(data, warnings);
  } else {
    kind = 'legacy';
    const history = parts.find(part => part.type === 'history')?.data;
    const wrong = parts.find(part => part.type === 'wrong')?.data;
    snapshot = {
      sessions: (history?.sessions ?? []).map(legacySession), attempts: [],
      legacyWrong: Object.entries(wrong ?? {}).map(legacyEntry), wrongClearedAttemptId: 0,
    };
  }
  validateSnapshot(snapshot);
  const unknown = [...snapshot.attempts, ...snapshot.legacyWrong].filter(row => !itemIds.has(row.itemId));
  if (unknown.length) warnings.push('학습 자료와 연결되지 않은 기록 ' + unknown.length + '건을 원문으로 보존합니다.');
  const partial = kind === 'legacy' && parts.length === 1;
  return { snapshot: { ...snapshot, generation: 0, revision: 0 }, fingerprint, kind, partial, warnings };
}
