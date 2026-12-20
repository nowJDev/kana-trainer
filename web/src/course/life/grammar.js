// 생활 문법의 고정 편집 번호와 복습 목표를 앱의 객관식 문항으로 변환한다.
import { usages, readings } from './grammar-particles.js';
import { basic } from './grammar-basic.js';
import { daily } from './grammar-daily.js';
import { applied } from './grammar-applied.js';

export const extraGrammar = [];

function add(type, goal, id, topic, band, text, prompt, choices, explain, hint) {
  const options = choices.split(' ');
  extraGrammar.push({
    id: `${type}:${id}`, type, group: 'sentence:' + id, goal, topic, band, text, prompt,
    options, answer: options[0], explain, hint, kind: 'choice', level: 7,
    script: /[ァ-ヶ]/.test(text) ? 'mixed' : 'hiragana',
  });
}

for (const [sense, choices, role, examples] of usages) {
  const answer = choices.split(' ')[0];
  for (const [id, topic, band, sentence, meaning, error] of examples) {
    const text = error ? sentence.replace('□', `【${error}】`) : sentence;
    const prompt = error ? '【 】의 조사를 바르게 고치세요.' : '빈칸에 들어갈 조사를 고르세요.';
    add(error ? 'G04' : 'G01', `particle:${answer}:${sense}:use`, id, topic, band, text,
      `${meaning} ${prompt}`, choices, `${sentence.replace('□', answer)} ‘${answer}’로 ${role}을 나타내요.`,
      `이 문장에서 ${role}을 찾아보세요.`);
  }
}

for (const [particle, choices, role, examples] of readings) {
  for (const [id, topic, band, text, meaning] of examples) {
    add('G02', `particle:${particle}:sound:read`, id, topic, band, text,
      '【 】 안의 조사를 말할 때 나는 소리를 고르세요.', choices,
      `${meaning} ${role}을 나타내는 조사 ‘${particle}’는 ${choices.split(' ')[0]}로 읽어요.`,
      '이 글자가 조사일 때의 발음을 떠올려 보세요.');
  }
}

for (const [band, patterns] of [basic, daily, applied].entries()) {
  for (const [key, topic, choices, hint, rule, examples] of patterns) {
    const answer = choices.split(' ')[0];
    for (const [id, text, meaning] of examples) {
      add('G03', `pattern:${key}:1:complete`, id, topic, band, text,
        `${meaning} 뜻에 맞게 완성하세요.`, choices, `${text.replace('□', answer)} ${rule}`, hint);
    }
  }
}
