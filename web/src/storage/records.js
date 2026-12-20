// 제출과 기록 이전에 공통으로 필요한 필드와 식별자를 검사한다.
export class RecordError extends Error {}

export function requireValid(ok, message = '학습 기록의 필드 또는 값이 올바르지 않습니다.') {
  if (!ok) throw new RecordError(message);
}

const text = value => typeof value === 'string';
const nonempty = value => text(value) && value.trim().length > 0;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const id = value => integer(value) && value > 0 && value < Number.MAX_SAFE_INTEGER;
const script = value => ['hiragana', 'katakana', ''].includes(value);

function validTime(value) {
  if (!text(value) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(value)) return false;
  const date = new Date(value + 'Z');
  return date.getUTCFullYear() > 0 && date.toISOString().slice(0, 19) === value;
}

// Windows에서 기록한 현지 날짜를 유지하고 시차와 소수 초만 제거한다.
export function legacyTime(value) {
  const match = text(value) && value.match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}:\d{2})(?:\.\d+)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/);
  requireValid(match, '학습 기록의 날짜가 올바르지 않습니다.');
  return match[1] + 'T' + (match[2] ?? '00:00:00');
}

function validateItem(row) {
  requireValid((row.itemId === null || nonempty(row.itemId)) && nonempty(row.symbol)
    && nonempty(row.expected) && script(row.script)
    && ['reading', 'meaning', 'particle', 'unknown'].includes(row.questionKind));
}

export function validateAttempt(row) {
  validateItem(row);
  requireValid(nonempty(row.runId) && nonempty(row.submissionId) && id(row.number)
    && text(row.answer) && typeof row.isCorrect === 'boolean' && text(row.mode)
    && validTime(row.createdAt) && (row.offset === undefined ||
      (Number.isInteger(row.offset) && Math.abs(row.offset) <= 14 * 60)));
}

export function validateSession(row) {
  requireValid(nonempty(row.runId) && text(row.title) && text(row.mode) && script(row.script)
    && integer(row.correct) && integer(row.questions) && row.correct <= row.questions
    && validTime(row.createdAt));
}

function unique(rows, key) {
  const keys = new Set(rows.map(key));
  requireValid(keys.size === rows.length, '학습 기록의 식별자가 중복됩니다.');
}

export function validateSnapshot({ attempts, sessions, legacyWrong, wrongClearedAttemptId }) {
  for (const [rows, key] of [[attempts, 'attemptId'], [sessions, 'sessionId'], [legacyWrong, 'legacyId']]) {
    requireValid(Array.isArray(rows) && rows.every(row => row && id(row[key])));
    unique(rows, row => row[key]);
  }
  for (const row of attempts) validateAttempt(row);
  for (const row of sessions) validateSession(row);
  for (const row of legacyWrong) {
    validateItem(row);
    requireValid(integer(row.count) && text(row.lastAnswer));
  }
  unique(sessions, row => row.runId);
  unique(attempts, row => row.submissionId);
  unique(attempts, row => JSON.stringify([row.runId, row.number]));
  requireValid(wrongClearedAttemptId === 0 || attempts.some(row => row.attemptId === wrongClearedAttemptId),
    '오답 초기화 기준에 해당하는 답안이 없습니다.');
}
