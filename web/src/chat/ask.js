// 내장 자료와 읽기 전용 학습 기록을 조회해 질문 답변, 근거, 후속 질문을 구성한다.
import content from '../data/content.json' with { type: 'json' };
import { summary, unlocked, wrongRows } from '../core/stats.js';
import { parse, kindLabels, scriptLabels, validDate } from './parse.js';

const examples = [
  'し는 어떻게 읽어?', 'がっこう 뜻 알려줘', '조사 は 설명해줘', '조사 に 예문',
  'シ와 ツ 차이', '이번 주 가타카나 오답 5개', '오늘 정답률', '히라가나 레벨 어디까지 열렸어?',
];
const labels = { READING: '읽기', MEANING: '뜻', EXPLANATION: '설명', EXAMPLES: '예문', COMPARISON: '비교' };
const sessionSource = { label: '내 학습 기록', source: 'IndexedDB:sessions' };
const attemptSource = { label: '내 제출 답안', source: 'IndexedDB:attempts' };
const itemKinds = new Map(content.items.map(item => [item.item_id, item.kind]));

function response(query, code, answer, data = {}, sources = [], suggestions = []) {
  return {
    code, answer, intent: query.intent ?? null, data, sources, suggestions,
    match_score: null, match_source: 'rule',
  };
}

function itemSources(items) {
  return items.map(({ source, item_id }) => ({ label: '내장 학습자료', source, item_id }));
}

function candidates(query, target, contextItemId) {
  return content.items.filter(item =>
    (!query.kind || item.kind === query.kind) &&
    (!query.script || item.script === query.script) &&
    (!query.level || item.level === query.level) &&
    (contextItemId ? item.item_id === contextItemId : item.text === target || (target && item.romaji === target)));
}

function clarify(query, items, index) {
  const lines = ['여러 항목이 있습니다. 원하는 항목을 골라 주세요.'];
  const suggestions = items.map(item => {
    const name = kindLabels[item.kind] + ' ' + item.text;
    lines.push(name + ' (' + item.romaji + ')');
    if (query.intent === 'COMPARISON') {
      const pair = query.targets.map((t, i) => {
        const kind = query.targetKinds[i];
        const other = kind ? kindLabels[kind] + ' ' + t : t;
        return '「' + (i === index ? name : other) + '」';
      });
      return [scriptLabels[query.script], query.level && query.level + '레벨', pair.join('와 '), '비교'].filter(Boolean).join(' ');
    }
    const count = query.countSpecified ? (query.limit ? ' ' + query.limit + '개' : ' 전부') : '';
    return name + ' ' + labels[query.intent] + count;
  });
  return response(query, 'AMBIGUOUS', lines.join('\n'), { candidates: items }, itemSources(items), suggestions);
}

function compare(query, items, sources) {
  const [left, right] = items;
  const relation = content.relations.find(r =>
    (r.left_text === left.text && r.right_text === right.text) ||
    (r.left_text === right.text && r.right_text === left.text));
  if (relation) {
    sources.push({
      label: '내장 비교 자료', source: relation.source, left_item_id: left.item_id, right_item_id: right.item_id,
    });
    return response(query, 'OK', relation.note + '.', { items, relation }, sources);
  }
  if (left.romaji && left.romaji === right.romaji) {
    return response(query, 'OK', left.text + '와 ' + right.text + '의 등록 로마자 읽기는 모두 ' + left.romaji +
      '입니다. 별도 비교 설명은 등록되어 있지 않습니다.', { items }, sources);
  }
  return response(query, 'NO_DATA', '두 항목의 비교 설명이 등록되어 있지 않습니다.', { items }, sources);
}

function lookup(query, contextItemId) {
  const { intent, targets, usesContext, limit } = query;
  const comparison = intent === 'COMPARISON';
  const contextOnly = !targets.length && usesContext && contextItemId && !comparison;
  if (!contextOnly && targets.length !== (comparison ? 2 : 1)) {
    const prompt = comparison ? '비교할 두 항목을 정확히 지정해 주세요.' : '조회할 문자나 단어를 정확히 지정해 주세요.';
    return response(query, 'AMBIGUOUS', prompt, {}, [], examples.slice(0, 5));
  }
  const selected = [];
  for (const [index, target] of (contextOnly ? [null] : targets).entries()) {
    const filter = comparison ? { ...query, kind: query.targetKinds[index] } : query;
    const items = candidates(filter, target, contextOnly ? contextItemId : null);
    if (!items.length) return response(query, 'NOT_FOUND', (target || '현재 항목') + '에 맞는 등록 자료가 없습니다.');
    if (items.length > 1) return clarify(query, items, index);
    selected.push(items[0]);
  }
  const sources = itemSources(selected);
  if (comparison) return compare(query, selected, sources);
  const [item] = selected;
  const data = { item };
  let value = item[{ READING: 'romaji', MEANING: 'meaning', EXPLANATION: 'note', EXAMPLES: 'examples' }[intent]];
  if (intent === 'EXAMPLES') {
    data.examples = value.slice(0, limit ?? value.length);
    value = data.examples.join('\n');
  }
  if (!value) return response(query, 'NO_DATA', item.text + '의 ' + labels[intent] + ' 자료가 없습니다.', data, sources);
  if (intent === 'READING' && item.reading && item.reading !== value) value += ' (' + item.reading + ')';
  if (!/[.。？！!?]$/.test(value)) value += '.';
  return response(query, 'OK', item.text + ' ' + labels[intent] + (intent === 'EXAMPLES' ? '\n' : ' · ') + value, data, sources);
}

function wrongAnswers(query, snapshot) {
  const rows = wrongRows(snapshot, query);
  const note = query.start ? '날짜 없는 기존 누적 오답은 이 기간 조회에서 제외했습니다.' : '날짜 없는 기존 누적 오답도 포함합니다.';
  const lines = rows.map(row => row.symbol + ' · 정답 ' + row.expected + ', ' + row.count + '회, 마지막 답 ' + row.lastAnswer + '.');
  const sources = [];
  if (rows.some(row => row.count > row.legacyCount)) sources.push(attemptSource);
  if (rows.some(row => row.legacyCount)) sources.push({ label: '기존 오답 기록', source: 'IndexedDB:legacyWrong' });
  if (!rows.length) lines.push('조회 조건에 해당하는 오답이 없습니다.');
  return response(query, rows.length ? 'OK' : 'NO_DATA', [...lines, note].join('\n'), { rows }, sources);
}

function statistics(query, snapshot) {
  const { script, start, end, level, kind, questionKind } = query;
  const inScope = row => (!script || row.script === script) && (!start || row.createdAt >= start) &&
    (!end || row.createdAt < end) && (!level || row.mode.split(':').slice(1).join(':') === script + ':level' + level);
  const typed = kind || questionKind;
  const sessions = typed ? [] : snapshot.sessions.filter(inScope);
  const attempts = snapshot.attempts.filter(a => inScope(a) &&
    (!kind || itemKinds.get(a.itemId) === kind) && (!questionKind || a.questionKind === questionKind));
  const lines = [];
  if (typed) lines.push('종류별 통계는 개별 제출 답안만 집계합니다. 세션에는 종류별 예정 문항 수가 없어 세션 정답률에서 제외했습니다.');
  if (!sessions.length && !attempts.length) {
    return response(query, 'NO_DATA', ['조회 조건에 해당하는 학습 기록이 없습니다.', ...lines].join('\n'));
  }
  const totals = summary(sessions, attempts);
  const { correct, questions, submittedCorrect, submitted, sessionAccuracy, attemptAccuracy } = totals;
  if (!typed) {
    lines.push('학습 세션 ' + sessions.length + '회.');
    lines.push(questions ? '세션 정답률 ' + correct + '/' + questions + ' (' + sessionAccuracy.toFixed(1) + '%).' :
      '세션 정답률을 계산할 문항이 없습니다.');
  }
  lines.push(submitted ? '제출 답안 정답률 ' + submittedCorrect + '/' + submitted + ' (' + attemptAccuracy.toFixed(1) + '%).' :
    '기존 세션에는 개별 제출 답안 기록이 없습니다.');
  const sources = [];
  if (sessions.length) sources.push(sessionSource);
  if (attempts.length) sources.push(attemptSource);
  return response(query, 'OK', lines.join('\n'), {
    sessions, attempts, session_accuracy: sessionAccuracy, attempt_accuracy: attemptAccuracy,
  }, sources);
}

function validTimes(rows) {
  return Array.isArray(rows) && rows.every(row =>
    /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(row?.createdAt) && validDate(row.createdAt.slice(0, 10)));
}

export function ask(message, snapshot, { today, contextItemId } = {}) {
  const query = parse(message, today);
  const { code, intent, targets, start, level, script, kind, questionKind } = query;
  if (code) {
    if (code === 'AMBIGUOUS' && targets?.length) {
      const items = candidates(query, targets[0]);
      const suggestions = Object.values(labels).slice(0, 4).map(label => targets[0] + ' ' + label);
      return response(query, code, query.error, { candidates: items }, itemSources(items), suggestions);
    }
    return response(query, code, query.error, {}, [], examples);
  }

  const invalid = answer => response(query, 'INVALID_CONDITION', answer);
  const ambiguous = answer => response(query, 'AMBIGUOUS', answer, {}, [], examples);
  if (!labels[intent] && targets.length) {
    if (targets.length > 1) return ambiguous('여러 항목이 지정되어 있습니다. 항목명을 빼고 다시 질문해 주세요.');
    return invalid('개별 항목을 지정해 조회할 수 없습니다. 항목명을 빼고 다시 질문해 주세요.');
  }
  if (query.countSpecified && !['WRONG_ANSWERS', 'EXAMPLES'].includes(intent)) {
    return invalid('조회 개수는 오답과 예문에만 지정할 수 있습니다.');
  }
  if (intent === 'HELP') {
    if (script || kind || level || start) return invalid('도움말에는 조회 조건을 지정할 수 없습니다.');
    return response(query, 'OK', '등록된 자료와 내 기록을 한 번에 한 가지씩 물어보세요.', {}, [], examples);
  }
  if (labels[intent]) {
    if (start) return invalid('자료 조회에는 기간을 사용할 수 없습니다.');
    return lookup(query, contextItemId);
  }
  if (intent === 'UNLOCK_STATUS') {
    if (!script) return ambiguous('히라가나 또는 가타카나를 지정해 주세요.');
    if (start || kind || questionKind || level) return invalid('해금 상태는 문자 체계별 전체 기록을 기준으로 조회합니다. 기간, 종류, 레벨 조건을 빼 주세요.');
  }
  if (intent === 'WRONG_ANSWERS' && level) return invalid('오답 기록에는 레벨이 없어 레벨별로 조회할 수 없습니다.');
  if (intent === 'STUDY_STATS' && level && !script) return ambiguous('레벨별 통계는 히라가나 또는 가타카나를 지정해 주세요.');

  if (!snapshot || (intent !== 'WRONG_ANSWERS' && !validTimes(snapshot.sessions)) ||
      (intent !== 'UNLOCK_STATUS' && !validTimes(snapshot.attempts)) ||
      (intent === 'WRONG_ANSWERS' && !Array.isArray(snapshot.legacyWrong))) {
    return response(query, 'DATABASE_ERROR', '학습 기록을 읽을 수 없습니다. 저장소 상태를 확인한 뒤 다시 시도해 주세요.');
  }
  if (intent === 'WRONG_ANSWERS') return wrongAnswers(query, snapshot);
  if (intent === 'STUDY_STATS') return statistics(query, snapshot);
  const opened = unlocked(snapshot.sessions, script);
  const note = opened < 4 ? '다음 단계 해금 기준은 해당 레벨 읽기 세션 정답률 80%입니다.' : '모든 단계를 열었습니다.';
  return response(query, 'OK', scriptLabels[script] + '는 레벨 ' + opened + '까지 열렸습니다. ' + note,
    { unlocked_level: opened }, [sessionSource]);
}
