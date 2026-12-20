// 학습 모드별 출제와 채점, 제출 후 점수 전이를 담당한다.
import data from '../data/content.json' with { type: 'json' };
import { unlocked, wrongRows } from './stats.js';

const labels = { hiragana: '히라가나', katakana: '가타카나' };
const levels = ['', '기본', '탁음·반탁음', '작은 글자 조합', '단어 뜻 맞히기'];
const aliases = new Map([['shi', 'si'], ['chi', 'ti'], ['tsu', 'tu'], ['fu', 'hu'], ['wo', 'o']]);

function readings(romaji) {
  return aliases.has(romaji) ? [romaji, aliases.get(romaji)] : [romaji];
}

// 원본 순서와 자료를 보존하면서 앞쪽 count개만 무작위로 섞는다.
function sample(pool, count, rng) {
  const items = [...pool];
  for (let i = 0; i < Math.min(count, items.length); i++) {
    const j = i + Math.floor(rng() * (items.length - i));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.slice(0, count);
}

function readingQuestion(item) {
  return {
    prompt: item.text, hint: '', after: '', choices: null,
    symbol: item.text, expected: item.romaji, questionKind: 'reading',
    itemId: item.item_id, script: item.script,
  };
}

function kana(script, level) {
  return data.items.filter(i => i.kind === 'kana' && i.script === script && i.level <= level);
}

function byRomaji(script, level, keepLast) {
  const items = new Map();
  for (const item of kana(script, level)) {
    if (keepLast || !items.has(item.romaji)) items.set(item.romaji, item);
  }
  return items;
}

function selectionQuestions(matching, level, rng) {
  // 매칭은 양쪽의 마지막 표기, 문자 선택은 첫 표기를 유지한다.
  const prompts = byRomaji('hiragana', level, matching);
  const answers = matching ? byRomaji('katakana', level, true) : prompts;
  const pool = [...answers.values()].filter(i => prompts.has(i.romaji));
  return sample(pool, 20, rng).map(item => {
    const choices = [item.text];
    const used = new Set(readings(item.romaji));
    for (const other of sample(pool, pool.length, rng)) {
      const sounds = readings(other.romaji);
      if (sounds.some(sound => used.has(sound))) continue;
      sounds.forEach(sound => used.add(sound));
      choices.push(other.text);
      if (choices.length === 4) break;
    }
    if (choices.length < 4) throw new RangeError('서로 다른 발음의 보기가 부족합니다.');
    return {
      ...readingQuestion(item),
      prompt: matching ? prompts.get(item.romaji).text : item.romaji,
      choices: sample(choices, 4, rng),
    };
  });
}

function meaningQuestions(script, rng) {
  const particle = !script;
  const pool = data.items.filter(i => i.script === script && i.kind === (particle ? 'particle' : 'word'));
  const selected = sample(pool, particle ? 10 : 20, rng);
  const meanings = new Set((particle ? pool : selected).map(i => i.meaning));
  if (meanings.size < 4) {
    for (const item of sample(pool, pool.length, rng)) {
      meanings.add(item.meaning);
      if (meanings.size === 4) break;
    }
  }
  if (meanings.size < 4) throw new RangeError('서로 다른 뜻의 보기가 부족합니다.');
  return selected.map(item => {
    const others = sample([...meanings].filter(m => m !== item.meaning), 3, rng);
    return {
      prompt: item.text, hint: particle ? item.reading : `${item.reading} · ${item.romaji}`,
      after: item.note, choices: sample([item.meaning, ...others], 4, rng),
      symbol: item.text, expected: item.meaning, questionKind: particle ? 'particle' : 'meaning',
      itemId: item.item_id, script: particle ? 'hiragana' : script,
    };
  });
}

function confusingQuestions(rng) {
  const kanaByText = new Map(data.items.filter(i => i.kind === 'kana').map(i => [i.text, i]));
  const pairs = data.relations.flatMap(({ left_text: a, right_text: b, note }) => [
    [a, b, note], [b, a, note],
  ]);
  return sample(pairs, 10, rng).map(([symbol, other, note]) => {
    const item = kanaByText.get(symbol);
    return {
      ...readingQuestion(item), prompt: item.romaji, hint: labels[item.script],
      choices: sample([symbol, other], 2, rng), after: note,
    };
  });
}

function reviewQuestions(snapshot, rng) {
  const rows = wrongRows(snapshot, { questionKind: 'reading' }).sort((a, b) => a.firstSeen - b.firstSeen);
  return sample(rows, 10, rng).map(({ symbol, expected, itemId, script }) => ({
    symbol, expected, itemId, script, questionKind: 'reading',
    prompt: symbol, choices: null, hint: '', after: '',
  }));
}

export function prepare(kind, script, level, snapshot, rng = Math.random) {
  const run = { kind, mode: kind, script, level, lives: null };
  if (kind === 'review') {
    return { ...run, mode: 'romaji', title: '오답 복습', questions: reviewQuestions(snapshot, rng) };
  }
  if (kind === 'confusing') {
    return { ...run, title: '헷갈리는 문자 선택', questions: confusingQuestions(rng) };
  }
  if (kind === 'particle') {
    return { ...run, title: '조사 뜻 맞히기', questions: meaningQuestions('', rng) };
  }
  if (kind === 'example') {
    const examples = data.items.filter(i => i.payload.reading_example || i.payload.sokuon_example);
    const questions = sample(examples, 10, rng).map(item => ({
      ...readingQuestion(item), hint: `${item.reading} · ${item.meaning}`,
    }));
    return { ...run, title: '예문 로마자 입력', questions };
  }

  const matching = kind === 'matching';
  // Windows의 매칭 회차는 출제 문자, 각 답안은 정답 문자 기준으로 집계한다.
  if (matching || kind === 'choice') run.script = 'hiragana';
  if (kind !== 'romaji' && !matching && kind !== 'choice') throw new RangeError('지원하지 않는 연습입니다.');
  if (!matching && !Object.hasOwn(labels, run.script)) throw new RangeError('문자 체계를 선택하세요.');
  const { sessions } = snapshot;
  const max = matching
    ? Math.min(3, unlocked(sessions, 'hiragana'), unlocked(sessions, 'katakana'))
    : Math.min(kind === 'choice' ? 3 : 4, unlocked(sessions, run.script));
  if (!Number.isInteger(level) || level < 1 || level > max) {
    throw new RangeError(`현재 Lv.${max}까지 연습할 수 있습니다.`);
  }

  const suffix = `Lv.${level} ${levels[level]}`;
  if (kind === 'romaji') {
    const word = level === 4;
    return {
      ...run, lives: 3, mode: `${word ? 'word' : 'romaji'}:${script}:level${level}`,
      title: `${labels[script]} ${suffix}`,
      questions: word ? meaningQuestions(script, rng) : sample(kana(script, level), 20, rng).map(readingQuestion),
    };
  }
  return {
    ...run, mode: `${matching ? 'matching' : 'choice:hiragana'}:level${level}`,
    title: `${matching ? '히라가나-가타카나 매칭' : '히라가나 4지선다'} ${suffix}`,
    questions: selectionQuestions(matching, level, rng),
  };
}

export function grade({ choices, questionKind, expected, symbol }, value) {
  const input = value.trim();
  if (choices) {
    if (!/^[1-4]$/.test(input) || Number(input) > choices.length) {
      throw new RangeError(`1부터 ${choices.length} 사이의 번호를 선택하세요.`);
    }
    const answer = choices[Number(input) - 1];
    const correctLabel = questionKind === 'reading' ? symbol : expected;
    return { answer, correctLabel, isCorrect: answer === correctLabel };
  }
  if (!input) throw new RangeError('로마자를 입력하세요.');
  return {
    answer: input, correctLabel: expected,
    isCorrect: readings(expected.trim().toLowerCase()).includes(input.toLowerCase()),
  };
}

export function progress({ correct, streak, bestStreak, lives }, isCorrect) {
  if (isCorrect) {
    return { correct: correct + 1, streak: streak + 1, bestStreak: Math.max(bestStreak, streak + 1), lives };
  }
  return { correct, streak: 0, bestStreak, lives: lives === null ? null : Math.max(0, lives - 1) };
}
