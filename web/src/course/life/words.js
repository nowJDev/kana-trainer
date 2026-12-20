// 생활 어휘 원고에서 뜻·역방향·읽기 문항과 짝짓기를 구성한다.
import people from './word-people.js';
import time from './word-time.js';
import home from './word-home.js';
import food from './word-food.js';
import shop from './word-shop.js';
import travel from './word-travel.js';
import school from './word-school.js';
import leisure from './word-leisure.js';
import health from './word-health.js';
import contact from './word-contact.js';

const topics = [people, time, home, food, shop, travel, school, leisure, health, contact];
const parts = { n: '명사', v: '동사', i: 'い형용사', a: 'な형용사', d: '부사', x: '기타' };

function entry(line) {
  const [id, part, text, gloss, romaji, ...aliases] = line.split(' ');
  const meaning = gloss.replaceAll('_', ' ');
  const group = 'word:' + id;
  return { id, pos: parts[part], text, meaning, romaji, aliases, group, goal: group + ':1:meaning' };
}

// 첫 줄은 난이도와 세트 번호다. 첫 네 단어를 짝짓기로 묶고 나머지는 단독으로 낸다.
function questions(topic, block) {
  const [header, ...lines] = block.split('\n');
  const [band, set] = header.split(' ');
  const words = lines.map(entry);
  const script = /^[ァ-ヶ]/u.test(words[0].text) ? 'katakana' : 'hiragana';
  const label = script === 'hiragana' ? '히라가나' : '가타카나';
  const base = { topic, band: Number(band), level: 6, script };
  const pairs = words.slice(0, 4);
  const items = [{
    ...base, type: 'W07', kind: 'pairs', id: 'W07:' + set,
    group: 'set:' + set, goal: 'set:' + set + ':1:meaning',
    groups: pairs.map(w => w.group), goals: pairs.map(w => w.goal),
    prompt: '각 단어와 뜻을 짝지으세요.', text: label + ' 네 단어',
    options: pairs.map(w => w.text), matches: pairs.map(w => w.meaning),
    answer: pairs.map(w => w.text + ' · ' + w.meaning).join(' / '),
    explain: '틀린 연결은 단어별로 복습할 수 있어요.',
  }];
  for (const [index, word] of words.entries()) {
    const { id, pos, group, goal, text, meaning, romaji, aliases } = word;
    const choices = words.slice(Math.max(0, index - 3), Math.max(4, index + 1));
    const common = { ...base, group, kind: 'choice', explain: `${text} · ${romaji} · ${meaning} (${pos}).` };
    items.push(
      { ...common, type: 'W01', id: 'W01:' + id, goal, pos,
        prompt: '알맞은 뜻을 고르세요.', text, options: choices.map(w => w.meaning), answer: meaning },
      { ...common, type: 'W02', id: 'W02:' + id, goal: group + ':1:recall:' + script,
        prompt: `뜻에 맞는 ${label} 단어를 고르세요.`, text: meaning, options: choices.map(w => w.text), answer: text },
      { ...common, type: 'W03', id: 'W03:' + id, goal: group + ':1:read:' + script,
        prompt: '가나 철자대로 로마자를 입력하세요. ー는 앞 모음을 한 번 더 써요.',
        text, kind: 'input', options: [], answer: romaji, aliases },
    );
  }
  return items;
}

export const extraWords = topics.flatMap((source, topic) =>
  source.trim().split(/\n\n/).flatMap(block => questions(topic, block)));
