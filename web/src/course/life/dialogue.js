// 생활 주제별 회화 장면을 상황, 응답, 정보 찾기 문항으로 묶는다.
import people from './dialogue-people.js';
import plans from './dialogue-plans.js';
import home from './dialogue-home.js';
import food from './dialogue-food.js';
import shopping from './dialogue-shopping.js';
import travel from './dialogue-travel.js';
import work from './dialogue-work.js';
import hobbies from './dialogue-hobbies.js';
import health from './dialogue-health.js';
import media from './dialogue-media.js';

// 문항별로 의도와 근거를 작성하고 같은 장면의 원문에서 정답과 해설을 꺼낸다.
function question(topic, [id, band, type, setting, a, b, task, choices, evidence, c]) {
  const [place, first, second] = setting.split('|');
  const group = 'dialogue:' + id;
  const roles = place + ' · A(' + first + ') · B(' + second + ')';
  const lines = c ? [a, b, c] : [a, b];
  const scriptLines = lines.map((line, i) => {
    const speaker = i === 1 ? 'B(' + second + ')' : 'A(' + first + ')';
    return speaker + '「' + line[0] + '」 ' + line[1];
  });
  const explain = [roles, ...scriptLines, '근거 · ' + evidence].join('\n');
  let prompt, text, options, hint;
  if (type === 'D01') {
    prompt = 'A의 의도에 맞는 표현을 고르세요.';
    text = roles + '\n' + task;
    options = [a[0], ...choices];
    hint = '누구에게 어떤 말을 건네는지 생각해 보세요.';
  } else if (type === 'D02') {
    prompt = 'B의 의도에 맞는 답을 고르세요. ' + task;
    text = roles + '\nA「' + a[0] + '」\nB「…」';
    options = [b[0], ...choices];
    hint = '상대가 한 말과 내가 전할 내용을 짝지어 보세요.';
  } else {
    prompt = task;
    text = [roles, ...lines.map(([line], i) => (i === 1 ? 'B' : 'A') + '「' + line + '」')].join('\n');
    options = choices;
    hint = '누가 말한 내용인지 구별하며 질문에 해당하는 대사를 찾으세요.';
  }
  const script = /[ァ-ヶ]/.test(text + options.join('')) ? 'mixed' : 'hiragana';
  return {
    id: type + ':' + id, type, group, goal: group + ':1:' + type, prompt, text,
    options, answer: options[0], explain, hint, kind: 'choice', level: 9, script, topic, band,
  };
}

export const extraDialogue = [
  ...people.map(scene => question(0, scene)),
  ...plans.map(scene => question(1, scene)),
  ...home.map(scene => question(2, scene)),
  ...food.map(scene => question(3, scene)),
  ...shopping.map(scene => question(4, scene)),
  ...travel.map(scene => question(5, scene)),
  ...work.map(scene => question(6, scene)),
  ...hobbies.map(scene => question(7, scene)),
  ...health.map(scene => question(8, scene)),
  ...media.map(scene => question(9, scene)),
];
