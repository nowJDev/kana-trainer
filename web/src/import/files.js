// 이전 파일과 웹 백업을 검증한 뒤 저장 전 미리보기로 변환한다.
import content from '../data/content.json' with { type: 'json' };
import { legacyTime, requireValid, validateSnapshot } from '../storage/records.js';
import { validateCourse } from '../storage/course-records.js';

import { validatePaths } from '../paths/records.js';

const pathTables = ['pathRuns','pathAnswers'];
const itemIds = new Set(content.items.map(row => row.item_id));
const partLimit = 16 * 1024 * 1024;
const basicTables = ['sessions', 'attempts', 'legacyWrong'];
const courseTables = ['runs', 'answers'];

export function exportBackup({ sessions, attempts, legacyWrong, wrongClearedAttemptId }) {
  return JSON.stringify({
    format: 'kana-trainer', schemaVersion: 1, contentVersion: content.version,
    exportedAt: new Date().toISOString(), sessions, attempts, legacyWrong, wrongClearedAttemptId,
  });
}

export function exportCourseBackup(snapshot, course, paths) {
  requireValid(snapshot.generation === course.generation && snapshot.revision === course.revision,
    '내보내는 동안 기록이 변경되었습니다. 다시 시도하세요.');
  validateSnapshot(snapshot);
  validateCourse(course);
  const { sessions, attempts, legacyWrong, wrongClearedAttemptId } = snapshot;
  const { runs, answers, admission, cleared } = course;
  const header = { format: 'kana-trainer', schemaVersion: 2, contentVersion: content.version,
    exportedAt: new Date().toISOString(), wrongClearedAttemptId, courseVersion: '1' };
  const data = { ...header, sessions, attempts, legacyWrong, course: { runs, answers, admission, cleared } };
  if (paths) {
    requireValid(snapshot.generation === paths.generation && snapshot.revision === paths.revision,
      '내보내는 동안 기록이 변경되었습니다. 다시 시도하세요.');
    data.paths = { runs: paths.runs, answers: paths.answers, cleared: paths.cleared };
    Object.assign(header, { schemaVersion: 3, pathsVersion: '1', totals: totals(data) });
    Object.assign(data, header);
  }
  const encoder = new TextEncoder();
  const single = JSON.stringify(data);
  if (encoder.encode(single).length <= 2 * partLimit) return [single];

  // 파일 순서와 관계없이 원래 행 순서를 복원한다. 조각의 공통 필드만큼 여유를 둔다.
  const bundleId = crypto.randomUUID(), parts = [];
  let rows = [], size = 0;
  function flush() {
    parts.push({ rowCount: rows.length, body: rows.join(',') });
    rows = [];
    size = 0;
  }
  function add(name, row) {
    const line = JSON.stringify([name, row]);
    const bytes = encoder.encode(line).length + 1;
    if (bytes > partLimit - 1024) {
      // 구형 기본 기록은 한 행도 조각보다 클 수 있다. 이스케이프 후에도 한 조각에 들어가게 한다.
      const step = 2 * 1024 * 1024;
      for (let i = 0; i < line.length; i += step) {
        add(i + step < line.length ? 'fragment' : 'last', line.slice(i, i + step));
      }
      return;
    }
    if (size + bytes > partLimit - 1024) flush();
    rows.push(line);
    size += bytes;
  }
  add('header', { ...header, admission, cleared, pathsCleared: paths?.cleared });
  for (const name of basicTables) for (const row of data[name]) add(name, row);
  for (const name of courseTables) for (const row of data.course[name]) add(name, row);
  if (paths) {
    for (const row of paths.runs) add('pathRuns',row);
    for (const row of paths.answers) add('pathAnswers',row);
  }
  flush();
  return parts.map(({ rowCount, body }, index) => {
    const part = { format: 'kana-trainer', schemaVersion: header.schemaVersion, bundleId, part: index + 1, total: parts.length, rowCount };
    return JSON.stringify(part).slice(0, -1) + ',"rows":[' + body + ']}';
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

function totals(data) {
  return [...basicTables.map(k=>data[k]?.length),data.course?.runs.length,data.course?.answers.length,
    data.paths?.runs.length,data.paths?.answers.length];
}

function backupSnapshot(data, warnings) {
  requireValid(data.format === 'kana-trainer' && !('bundleId' in data)
    && (data.schemaVersion === 1 ? !('course' in data) : [2,3].includes(data.schemaVersion) && data.courseVersion === '1')
    && (data.schemaVersion === 3 ? data.paths && data.pathsVersion === '1' : !('paths' in data)),
    '지원하지 않는 웹 백업 형식입니다.');
  if (data.schemaVersion >= 2) validateCourse(data.course);
  requireValid(typeof data.contentVersion === 'string' && typeof data.exportedAt === 'string'
    && Number.isFinite(Date.parse(data.exportedAt)) && new Date(data.exportedAt).toISOString() === data.exportedAt);
  if (data.contentVersion !== content.version) warnings.push('백업을 만든 학습 자료의 버전이 다릅니다.');
  const { sessions, attempts, legacyWrong, wrongClearedAttemptId } = data;
  return { sessions, attempts, legacyWrong, wrongClearedAttemptId };
}

async function identifyBundle(files) {
  const error = '분할 백업이 누락되었거나 다른 묶음 또는 중복된 파일이 있습니다.';
  requireValid(files.length >= 2 && files.every(file => file.size <= partLimit), error);
  const parts = new Map(), hashes = [];
  let bundleId, version;
  for (const file of files) {
    const { data, hash } = await identify(file);
    requireValid(data?.format === 'kana-trainer' && [2,3].includes(data.schemaVersion)
      && (version === undefined || version === data.schemaVersion)
      && typeof data.bundleId === 'string' && /^[a-f0-9-]{36}$/.test(data.bundleId)
      && (bundleId === undefined || data.bundleId === bundleId)
      && data.total === files.length && Number.isInteger(data.part) && data.part >= 1 && data.part <= files.length
      && !parts.has(data.part) && Array.isArray(data.rows) && data.rows.length > 0 && data.rows.length === data.rowCount, error);
    bundleId = data.bundleId;
    version = data.schemaVersion;
    parts.set(data.part, data.rows);
    hashes.push(hash);
  }
  const data = { attempts: [], sessions: [], legacyWrong: [], course: { runs: [], answers: [] } };
  const fragments = [];
  for (let i = 1; i <= files.length; i++) {
    const rows = parts.get(i);
    for (let [index, entry] of rows.entries()) {
      requireValid(Array.isArray(entry) && entry.length === 2, error);
      if (entry[0] === 'fragment' || entry[0] === 'last') {
        requireValid(typeof entry[1] === 'string' && (i !== 1 || index !== 0), error);
        fragments.push(entry[1]);
        if (entry[0] === 'fragment') continue;
        try { entry = JSON.parse(fragments.join('')); }
        catch { throw new Error(error); }
        fragments.length = 0;
        requireValid(Array.isArray(entry) && entry.length === 2, error);
      }
      requireValid(!fragments.length, error);
      const [name, row] = entry;
      if (i === 1 && index === 0) {
        requireValid(name === 'header' && row?.schemaVersion === version, error);
        if (version === 3) {
          data.pathsVersion = row.pathsVersion;
          data.paths = { runs: [], answers: [], cleared: row.pathsCleared };
          data.totals = row.totals;
        }
        for (const key of ['format', 'schemaVersion', 'contentVersion', 'courseVersion', 'exportedAt', 'wrongClearedAttemptId']) {
          data[key] = row[key];
        }
        data.course.admission = row.admission;
        data.course.cleared = row.cleared;
      } else if (basicTables.includes(name)) data[name].push(row);
      else if (courseTables.includes(name)) data.course[name].push(row);
      else if (version === 3 && pathTables.includes(name)) data.paths[name === 'pathRuns'?'runs':'answers'].push(row);
      else requireValid(false, error);
    }
    parts.delete(i);
  }
  requireValid(!fragments.length, error);
  return [{ type: 'backup', data, hash: hashes.sort().join('|') }];
}

async function identifyRegular(files) {
  requireValid(files.length === 1 || files.length === 2, '학습 DB, 웹 백업 또는 구형 JSON 한 묶음을 선택하세요.');
  requireValid(files.reduce((sum, file) => sum + file.size, 0) <= 2 * partLimit, '파일 합계가 32 MiB를 초과합니다.');
  return Promise.all(files.map(identify));
}

export async function parseFiles(files, { split = false } = {}) {
  const parts = split ? await identifyBundle(files) : await identifyRegular(files);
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
  const extension = kind === 'backup' && data.schemaVersion >= 2 ? { course: data.course } : {};
  if (kind === 'backup' && data.schemaVersion === 3) {
    extension.paths = await validatePaths(data.paths,data.course);
    requireValid(JSON.stringify(data.totals)===JSON.stringify(totals(data)),'백업 영역별 행 수를 확인하세요.');
    if (data.paths.runs.some(r=>r.archive)) warnings.push('검증할 수 없는 버전과 그 후속 단원은 열람 전용으로 보존됩니다.');
  }
  return { snapshot: { ...snapshot, generation: 0, revision: 0 }, fingerprint, kind, partial, warnings, ...extension };
}
