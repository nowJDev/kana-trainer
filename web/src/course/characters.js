// 가나 대응표에서 표기·발음·모양을 구별하는 문제를 구성한다.
import content from '../data/content.json' with { type: 'json' };

export const characterQuestions = [];
const kana = content.items.filter(item => item.kind === 'kana');
const lookup = new Map(kana.map(item => [item.text, item]));
const aliases = new Map([['shi', 'si'], ['chi', 'ti'], ['tsu', 'tu'], ['fu', 'hu'], ['wo', 'o']]);
const labels = { hiragana: '히라가나', katakana: '가타카나' };

function character(type, target, prompt, text, options, answer, explain, extra = {}) {
  const { item_id: group, script, romaji } = lookup.get(target);
  characterQuestions.push({
    id: `${type}:${target}`, type, group, goal: `${group}:${romaji}:${type}`,
    prompt, text, options, answer, explain, kind: 'choice', script, level: 5, ...extra,
  });
}

function choices(target) {
  const { script } = lookup.get(target);
  const peers = kana.filter(item => item.script === script && item.text.length === target.length);
  const start = peers.findIndex(item => item.text === target);
  const options = [];
  const used = new Set();
  for (let i = 0; i < peers.length && options.length < 4; i++) {
    const { text, romaji } = peers[(start + i) % peers.length];
    const sound = romaji === 'wo' ? 'o' : romaji;
    if (used.has(sound)) continue;
    used.add(sound);
    options.push(text);
  }
  return options;
}

const hangul = {
  か: '카', き: '키', く: '쿠', け: '케', こ: '코', きゃ: '캬', きゅ: '큐', きょ: '쿄',
  な: '나', に: '니', ぬ: '누', ね: '네', の: '노', ま: '마', み: '미', む: '무', め: '메', も: '모',
  ら: '라', り: '리', る: '루', れ: '레', ろ: '로', りゃ: '랴', りゅ: '류', りょ: '료',
};
const hira = kana.filter(item => item.script === 'hiragana');
const kata = kana.filter(item => item.script === 'katakana');

for (const [i, { text, romaji, script }] of kana.entries()) {
  const alias = aliases.get(romaji);
  const read = `${text}의 로마자 표기는 ${romaji}입니다.`;
  character('K01', text, '로마자로 읽어 보세요.', text, [], romaji,
    alias ? `${read} ${alias}도 인정해요.` : read,
    { kind: 'input', aliases: alias ? [alias] : [], hint: `기본 표기는 영문 ${romaji.length}자예요.` });

  const options = choices(text);
  const correct = i % 2 === 0;
  const other = lookup.get(options[1]).romaji;
  character('K09', text, '문자와 로마자가 맞게 연결됐나요?', `${text} = ${correct ? romaji : other}`,
    ['참', '거짓'], correct ? '참' : '거짓', read);

  if (script === 'katakana') {
    // 로마자가 같은 じ·ぢ, ず·づ도 문자 대응은 각각 다르다.
    const target = hira[kata.indexOf(lookup.get(text))].text;
    character('K02', text, '대응하는 히라가나를 고르세요.', text, choices(target), target,
      `가타카나 ${text}에 대응하는 히라가나는 ${target}입니다.`, { script: 'mixed' });
    if (!['ji', 'zu', 'o', 'wo'].includes(romaji)) {
      character('K03', text, '로마자에 맞는 가타카나를 고르세요.', romaji, options, text, read);
    }
  }
  if (hangul[text]) {
    const peers = Object.keys(hangul).filter(key => key.length === text.length);
    const answers = Array.from({ length: 4 }, (_, i) => hangul[peers[(peers.indexOf(text) + i) % peers.length]]);
    character('K04', text, '가장 가까운 한글 학습 표기를 고르세요.', text, answers,
      hangul[text], `${text}(${romaji})의 참고 표기는 ‘${hangul[text]}’입니다. 실제 발음과는 차이가 있어요.`);
  }
  if (text.length === 2) {
    const [base, small] = text;
    const large = String.fromCharCode(small.charCodeAt(0) + 1);
    const smalls = script === 'hiragana' ? 'ゃゅょ' : 'ャュョ';
    character('K06', text, '작은 글자를 붙여 요음을 만드세요.', `${base} ＋ ${small}`,
      [...smalls].map(s => base + s).concat(base + large), text,
      `${text}(${romaji})는 한 박이에요. 큰 ${large}를 쓰면 ${base + large}로 두 박이 됩니다.`,
      { slot: 'yoon', hint: '뒤의 글자가 작아야 한 박으로 읽어요.' });
  }
  const [base, mark] = text.normalize('NFD');
  if (text.length === 1 && mark) {
    const sign = mark === '\u3099' ? '탁점(゛)' : '반탁점(゜)';
    character('K05', text, `${sign}을 붙인 글자를 고르세요.`, base,
      [text, base, ...options.slice(1, 3)], text, `${base}에 ${sign}을 붙이면 ${text}(${romaji})가 됩니다.`,
      { slot: 'voice', hint: mark === '\u3099' ? '오른쪽 위의 짧은 두 획을 찾아보세요.' : '오른쪽 위의 작은 원을 찾아보세요.' });
  }
}

for (const script of ['hiragana', 'katakana']) {
  const basic = kana.filter(item => item.script === script && item.level === 1);
  const rows = [0, 5, 10, 15, 20, 25, 30, 38].map(start => basic.slice(start, start + 5).map(item => item.text));
  for (const [i, row] of rows.entries()) {
    for (const [column, target] of row.entries()) {
      const options = [0, 1, 2, 3].map(n => rows[(i + n) % rows.length][column]);
      character('K07', target, `${labels[script]} 오십음도에서 빈칸을 채우세요.`,
        row.map(c => c === target ? '□' : c).join(' '), options, target,
        `이 행의 순서는 ${row.join(' · ')}입니다.`, { hint: '모음 순서는 a, i, u, e, o예요.' });
    }
  }
}

const pairs = [
  ...content.relations.map(r => [r.left_text, r.right_text]),
  ['あ', 'お'], ['は', 'ほ'], ['る', 'ろ'], ['さ', 'き'], ['い', 'り'], ['た', 'な'],
  ['ク', 'ワ'], ['フ', 'ワ'], ['ナ', 'チ'], ['ケ', 'ク'], ['コ', 'ユ'], ['ロ', 'ヨ'],
];
const positions = ['첫 번째', '두 번째', '세 번째', '네 번째'];
pairs.forEach(([a, b], i) => {
  for (const [target, other] of [[a, b], [b, a]]) {
    const { romaji } = lookup.get(target);
    const explain = `${target}는 ${romaji}, ${other}는 ${lookup.get(other).romaji}로 읽어요.`;
    character('K10', target, '로마자와 맞는 글자를 고르세요.', romaji,
      [target, other], target, explain, { id: `K10:${target}:${other}` });
    const index = (i + (target === a ? 2 : 1)) % 4;
    const row = positions.map((_, n) => n === index ? target : other);
    character('K08', target, '왼쪽부터 세어 다른 글자의 위치를 고르세요.', row.join(' '),
      positions, positions[index], `${positions[index]}에만 ${target}가 있어요. ${explain}`,
      { id: `K08:${target}:${other}` });
  }
});
