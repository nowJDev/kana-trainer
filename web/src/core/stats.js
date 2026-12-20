// 학습 세션 해금과 성적, 오답을 집계한다.
function accuracy(correct, total) {
  if (!total) return null;
  const percent = correct / total * 100;
  // Python round(x, 1)은 정확한 중간값 6.25 등을 짝수 쪽으로 반올림한다.
  if (percent % 1 === 0.25) return Math.floor(percent * 10) / 10;
  return Number(percent.toFixed(1));
}

export function unlocked(sessions, script) {
  for (let level = 3; level >= 1; level--) {
    const mode = `romaji:${script}:level${level}`;
    if (sessions.some(s => s.mode === mode && accuracy(s.correct, s.questions) >= 80)) {
      return level + 1;
    }
  }
  return 1;
}

export function summary(sessions, attempts) {
  const correct = sessions.reduce((sum, s) => sum + s.correct, 0);
  const questions = sessions.reduce((sum, s) => sum + s.questions, 0);
  const submittedCorrect = attempts.reduce((sum, a) => sum + Number(a.isCorrect), 0);
  return {
    correct, questions, submittedCorrect, submitted: attempts.length,
    sessionAccuracy: accuracy(correct, questions),
    attemptAccuracy: accuracy(submittedCorrect, attempts.length),
  };
}

export function wrongRows(
  { attempts = [], legacyWrong = [], wrongClearedAttemptId = 0 },
  { script, kind, questionKind, start, end, limit } = {},
) {
  const groups = new Map();
  function add(row, legacy) {
    const { symbol, expected, itemId } = row;
    if (script && row.script !== script) return;
    if (kind && kind !== row.questionKind && !itemId?.startsWith(`${kind}:`)) return;
    if (questionKind && questionKind !== row.questionKind) return;

    const key = JSON.stringify([symbol, expected, row.questionKind]);
    if (!groups.has(key)) {
      groups.set(key, {
        symbol, expected, itemId, script: row.script, questionKind: row.questionKind,
        count: 0, legacyCount: 0, firstSeen: groups.size,
      });
    }
    const group = groups.get(key);
    group.count += legacy ? row.count : 1;
    group.legacyCount += legacy ? row.count : 0;
    group.lastAnswer = legacy ? row.lastAnswer : row.answer;
  }

  if (!start && !end) {
    for (const row of [...legacyWrong].sort((a, b) => a.legacyId - b.legacyId)) {
      if (row.count > 0) add(row, true);
    }
  }
  for (const row of [...attempts].sort((a, b) => a.attemptId - b.attemptId)) {
    if (row.isCorrect || row.attemptId <= wrongClearedAttemptId) continue;
    if ((start && row.createdAt < start) || (end && row.createdAt >= end)) continue;
    add(row, false);
  }
  const rows = [...groups.values()].sort((a, b) => b.count - a.count);
  return limit == null ? rows : rows.slice(0, limit);
}
