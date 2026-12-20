// 확장 회차·답안·입장 근거를 저장과 복원에 같은 기준으로 검증한다.
import { requireValid } from './records.js';
import { sizes, titles, unlocked } from '../course/engine.js';

const count = (n, min = 0, max = Number.MAX_SAFE_INTEGER - 1) => Number.isSafeInteger(n) && n >= min && n <= max;
const text = (s, max = 256) => typeof s === 'string' && s.length <= max && s.trim().length > 0;
const practice = mode => ['weak', 'free', 'custom'].includes(mode);
const fields = (row, names) => row && typeof row === 'object' && !Array.isArray(row)
  && Object.keys(row).every(key => names.includes(key));

function stamp(s) {
  if (!text(s, 19) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(s)) return false;
  const date = new Date(s + 'Z');
  return date.getUTCFullYear() > 0 && date.toISOString().slice(0, 19) === s;
}

export function admissionFrom(sessions) {
  const session = sessions.find(s => /^word:(hiragana|katakana):level4$/.test(s.mode)
    && s.questions === 20 && s.correct >= 16);
  if (!session) return null;
  const { runId, sessionId, mode, correct, questions, createdAt } = session;
  return { runId, sessionId, mode, script: mode.split(':')[1], correct, questions, createdAt, version: '1' };
}

function checkAdmission(a) {
  requireValid(fields(a, ['runId', 'sessionId', 'mode', 'script', 'correct', 'questions', 'createdAt', 'version'])
    && text(a.runId, 1024) && count(a.sessionId, 1) && ['hiragana', 'katakana'].includes(a.script)
    && a.mode === 'word:' + a.script + ':level4' && a.questions === 20 && count(a.correct, 16, 20)
    && stamp(a.createdAt) && a.version === '1', '공통 과정의 입장 기록이 올바르지 않습니다.');
}

const runFields = ['runId', 'title', 'mode', 'level', 'seed', 'createdAt', 'day', 'questions', 'ids', 'version', 'repeat'];
const progress = ['submitted', 'correct', 'helped'];
const endFields = ['reason', 'finishedAt'];

export function validateRun(run, saved = false) {
  requireValid(fields(run, saved ? [...runFields, ...progress, ...endFields] : runFields));
  const { runId, title, mode, level, seed, createdAt, day, questions, ids, version, repeat } = run;
  requireValid(text(runId) && text(title) && text(mode) && Object.hasOwn(sizes, mode)
    && (mode === 'level' ? count(level, 5, 10) : level === 0)
    && Number.isSafeInteger(seed) && stamp(createdAt) && day === createdAt.slice(0, 10)
    && count(questions, 1, mode === 'custom' ? 50 : sizes[mode])
    && (!['daily', 'exam', 'level'].includes(mode) || questions === sizes[mode])
    && Array.isArray(ids) && ids.length === questions && ids.every(id => text(id))
    && new Set(ids).size === questions && version === '1' && typeof repeat === 'boolean'
    && (mode === 'daily' || !repeat), '확장 회차의 구성이나 버전이 올바르지 않습니다.');
}

export function validateEntry(run, history, admission) {
  if (run.mode === 'level') {
    checkAdmission(admission);
    requireValid(unlocked([], { runs: history, admission }) >= run.level, '이전 공통 단계를 먼저 통과해 주세요.');
  }
  if (run.mode === 'daily') {
    const first = history.find(r => r.mode === 'daily' && r.day === run.day);
    requireValid(Boolean(first) === run.repeat && (!first || first.seed === run.seed
      && first.ids.every((id, i) => id === run.ids[i])), '오늘의 문제가 변경되었습니다. 새로고침하세요.');
  }
}

export function validateAnswer(a, run, saved = false) {
  requireValid(fields(a, ['answerId', 'runId', 'number', 'submissionId', 'createdAt', 'offset', 'qid',
    'type', 'group', 'goal', 'prompt', 'text', 'answer', 'expected', 'explain', 'isCorrect', 'helped',
    'elapsed', 'replays', 'order', 'effects', 'scheduled']));
  requireValid((saved ? count(a.answerId, 1) : !('answerId' in a))
    && run && a.runId === run.runId && count(a.number, 1, run.questions) && a.qid === run.ids[a.number - 1]
    && text(a.submissionId) && stamp(a.createdAt) && count(a.offset, -840, 840)
    && text(a.type, 3) && /^[KWGRDL]\d\d$/.test(a.type) && count(Number(a.type.slice(1)), 1, titles[a.type[0]].length)
    && text(a.group) && text(a.goal) && text(a.prompt, 4096) && typeof a.text === 'string' && a.text.length <= 8192
    && text(a.answer, 4096) && text(a.expected, 4096) && text(a.explain, 8192)
    && typeof a.isCorrect === 'boolean' && typeof a.helped === 'boolean'
    && (practice(run.mode) || !(a.helped || a.type.startsWith('L') || ['W07', 'W08', 'K09'].includes(a.type)))
    && Number.isFinite(a.elapsed) && a.elapsed >= 0 && count(a.replays)
    && Array.isArray(a.order) && a.order.length <= 100 && a.order.every(v => text(v, 1024) || count(v, 0, a.order.length - 1))
    && Array.isArray(a.effects) && (a.type === 'W07'
      ? count(a.effects.length, 2, 20) && a.effects.length === a.order.length
      : a.effects.length === 1)
    && a.effects.every(e => fields(e, ['goal', 'isCorrect']) && text(e.goal) && typeof e.isCorrect === 'boolean')
    && new Set(a.effects.map(e => e.goal)).size === a.effects.length
    && (a.type === 'W07' || a.effects[0].goal === a.goal) && a.effects.every(e => e.isCorrect) === a.isCorrect
    && a.scheduled === (!['timer', 'survival'].includes(run.mode) && !run.repeat),
    '확장 답안의 문항, 제출 정보 또는 목표가 올바르지 않습니다.');
}

export function tally(row, answer) {
  row.submitted++;
  row.correct += Number(answer.isCorrect);
  row.helped += Number(answer.isCorrect && answer.helped);
}

export function checkResult(run, actual) {
  const { mode, submitted, correct, reason, questions } = run;
  requireValid(progress.every(key => run[key] === actual[key]), '확장 회차와 답안의 집계가 일치하지 않습니다.');
  if (mode === 'survival') requireValid(submitted - correct <= 3);
  if (!('reason' in run)) {
    requireValid(!('finishedAt' in run) && submitted < questions && (mode !== 'survival' || submitted - correct < 3));
    return;
  }
  requireValid(stamp(run.finishedAt) && (reason === 'complete' ? submitted === questions
    : reason === 'time' ? mode === 'timer' && submitted < questions
    : reason === 'lives' ? mode === 'survival' && submitted - correct === 3
    : reason === 'short' ? practice(mode)
    : reason === 'quit' && submitted < questions), '확장 회차의 종료 정보가 올바르지 않습니다.');
}

export function finishRun(run, final) {
  validateRun(final, true);
  requireValid(runFields.every(key => key === 'ids' ? run.ids.every((id, i) => id === final.ids[i])
    : run[key] === final[key]) && final.reason, '시작한 회차와 종료 정보가 다릅니다.');
  checkResult(final, run);
}

export function validateCourse(course) {
  requireValid(fields(course, ['runs', 'answers', 'cleared', 'admission', 'generation', 'revision']));
  const { runs, answers, cleared, admission } = course;
  requireValid(Array.isArray(runs) && Array.isArray(answers));
  if (admission !== null) {
    checkAdmission(admission);
    requireValid(runs.some(run => run?.mode === 'level'));
  }
  const byId = new Map(), prior = [], submissions = new Set();
  for (const run of runs) {
    validateRun(run, true);
    requireValid(!byId.has(run.runId), '확장 회차가 중복됩니다.');
    validateEntry(run, prior, admission);
    byId.set(run.runId, { run, submitted: 0, correct: 0, helped: 0 });
    prior.push(run);
  }
  let last = 0;
  for (const answer of answers) {
    const entry = byId.get(answer?.runId);
    validateAnswer(answer, entry?.run, true);
    requireValid(answer.answerId > last && !submissions.has(answer.submissionId)
      && answer.number === entry.submitted + 1, '확장 답안의 번호가 중복되거나 순서가 올바르지 않습니다.');
    last = answer.answerId;
    submissions.add(answer.submissionId);
    tally(entry, answer);
  }
  for (const entry of byId.values()) checkResult(entry.run, entry);
  requireValid(cleared === 0 || answers.some(row => row.answerId === cleared), '확장 오답 초기화 기준을 찾지 못했습니다.');
}
