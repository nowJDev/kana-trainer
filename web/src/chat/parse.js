// 한국어 질문에서 하나의 조회 의도와 대상, 날짜, 유형 및 개수 조건을 추출한다.
const rules = {
  READING: /읽|발음|독음|로마자/,
  MEANING: /뜻|의미|번역/,
  EXPLANATION: /설명|(?<!사)용법|쓰임|문법/,
  EXAMPLES: /예문|예시|용례/,
  COMPARISON: /차이|비교|구별|구분/,
  WRONG_ANSWERS: /오답|틀린|틀렸|틀리|실수한/,
  STUDY_STATS: /정답률|통계|학습\s*기록|학습량|성적|몇\s*문제/,
  UNLOCK_STATUS: /해금|열렸|열려|열린|잠금|레벨.*(?:가능|어디|단계)|단계.*(?:열|가능)/,
  HELP: /도움말|도와줘|사용법|무엇을.*물|질문.*(?:가능|할\s*수)/,
};

export const kindLabels = { kana: '문자', word: '단어', particle: '조사', pattern: '문형' };
export const scriptLabels = { hiragana: '히라가나', katakana: '가타카나' };

function findTargets(text) {
  const quoted = [...text.matchAll(/["'「](.*?)["'」]/g)].map(m => m[1].trim());
  if (quoted.length) {
    return quoted.map(word => /^(?:から\s*\/\s*まで|ね\s*\/\s*よ|[a-z]+\s*\/\s*[a-z]+)$/.test(word)
      ? word.replace(/\s*\/\s*/g, ' / ') : word);
  }
  const japanese = text.match(/から\s*\/\s*まで|ね\s*\/\s*よ|[\u3040-\u30ff\u3400-\u9fff○]+/g);
  const latin = text.match(/[a-z]+(?:\s*\/\s*[a-z]+)?/g) ?? [];
  const words = japanese ?? latin.filter(word => !['hiragana', 'katakana', 'db', 'sql'].includes(word));
  return [...new Set(words.map(word => word.replace(/\s*\/\s*/g, ' / ')))];
}

function multipleRequests(text) {
  const meaning = /뜻|의미|한국말|우리말|한국어/.test(text);
  const reading = /읽|발음|소리|음가/.test(text);
  const examples = /문장|예문|예시/.test(text);
  return (meaning && reading && /함께|하고|와|과/.test(text)) ||
    (Number(meaning) + Number(reading) + Number(examples) >= 2 && /둘\s*다|두\s*가지|모두/.test(text));
}

function localToday() {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('-');
}

// UTC 연산은 날짜 경계 계산에만 사용한다. 저장된 제출 시각은 현지 날짜 그대로 비교한다.
export function validDate(value) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && !value.startsWith('0000') &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value);
}

function shift(date, days) {
  const day = new Date(date);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function period(text, today) {
  if (/어제|그제|그저께|내일|모레|지지난|(?:지난|저번)\s*(?:달|월)|올해|작년|최근|이번\s*년|다음\s*(?:주|달)|\d\s*(?:년|월|일|주)|\d{4}[./]\d/.test(text)) {
    return { error: '오늘, 이번 주, 지난주, 이번 달 또는 날짜 범위를 지정해 주세요.' };
  }
  const periods = [/오늘/, /이번\s*주/, /(?:지난|저번)\s*주/, /이번\s*(?:달|월)/].map(p => p.test(text));
  const dates = text.match(/\d{4}-\d{1,2}-\d{1,2}/g) ?? [];
  if (dates.length) {
    const [start, last] = dates;
    if (dates.length !== 2 || !/\d{4}-\d\d-\d\d\s*부터.*\d{4}-\d\d-\d\d\s*까지/.test(text) || periods.some(Boolean)) {
      return { error: '날짜는 YYYY-MM-DD부터 YYYY-MM-DD까지 형식으로 지정해 주세요.' };
    }
    if (!validDate(start) || !validDate(last) || last < start || last === '9999-12-31') {
      return { error: '유효한 날짜와 날짜 순서를 확인해 주세요.' };
    }
    return { start, end: shift(last, 1) };
  }
  if (!periods.some(Boolean)) return {};
  if (periods.filter(Boolean).length > 1) return { error: '조회 기간은 하나만 지정해 주세요.' };
  today ??= localToday();
  if (!validDate(today)) return { error: '기준 날짜를 확인해 주세요.' };
  const [day, thisWeek, lastWeek] = periods;
  if (day) return { start: today, end: shift(today, 1) };
  if (thisWeek || lastWeek) {
    const weekday = (new Date(today).getUTCDay() + 6) % 7;
    const start = shift(today, -weekday - (lastWeek ? 7 : 0));
    return { start, end: shift(start, 7) };
  }
  const start = today.slice(0, 8) + '01';
  return { start, end: shift(start, 31).slice(0, 8) + '01' };
}

function conditions(text, today) {
  const dates = period(text, today);
  if (dates.error) return dates;
  const counts = [...text.matchAll(/(-?\d+(?:\.\d+)?)\s*(?:개|건)/g)].map(m => m[1]);
  const all = /전부|모든|전체\s*(?:오답|예문)|(?:오답|예문)\s*전체/.test(text);
  if (counts.length && (all || counts.length !== 1 || !/^\d+$/.test(counts[0]) || +counts[0] < 1 || +counts[0] > 100)) {
    return { error: '조회 개수는 1부터 100까지의 정수로 지정해 주세요.' };
  }
  const levels = [...text.matchAll(/레벨\s*(-?\d+(?:\.\d+)?)|(-?\d+(?:\.\d+)?)\s*(?:레벨|단계)/g)].map(m => m[1] ?? m[2]);
  if (levels.length && (levels.length !== 1 || !/^[1-4]$/.test(levels[0]))) {
    return { error: '레벨은 1부터 4까지 지정해 주세요.' };
  }
  return {
    ...dates, level: levels.length ? Number(levels[0]) : null,
    limit: all ? null : Number(counts[0] ?? 10), countSpecified: all || counts.length > 0,
  };
}

export function parse(message, today) {
  if (typeof message !== 'string' || !message.trim() || [...message].length > 2000) {
    return { code: 'UNKNOWN', error: '1~2,000자로 학습 질문을 입력해 주세요.' };
  }
  const text = message.normalize('NFKC').trim().toLowerCase();
  if (/삭제|지워|초기화|수정|저장해|실행해|다운로드|설치해|만들어|지어|그려|작문|생성|주식|환율|날씨|기온|맛집|뉴스|여행\s*추천|코드\s*작성|sql/.test(text)) {
    return { code: 'UNKNOWN', error: '등록된 학습 자료와 내 학습 기록만 조회할 수 있습니다.' };
  }
  if (/확장|공통\s*(?:과정|도전)|종합\s*평가|생존|자유\s*연습|오늘의\s*문제|시간\s*도전|약점\s*복습|맞춤\s*연습|(?:lv\.?|레벨)\s*(?:[5-9]|10)\b|(?:[5-9]|10)\s*(?:레벨|단계)|(?:듣기|회화|독해).*(?:오답|통계|기록|정답률|성적|점수|학습량|몇\s*문제)/.test(text)) {
    return { code:'INVALID_CONDITION', error:'확장 학습은 학습 기록과 오답 노트의 ‘확장 학습’ 탭에서 확인해 주세요.' };
  }
  const scripts = Object.keys(scriptLabels).filter(s => text.includes(s) || text.includes(scriptLabels[s]));
  if (scripts.length > 1) return { code: 'AMBIGUOUS', error: '히라가나와 가타카나 중 하나를 지정해 주세요.' };
  // 비교의 후보 버튼은 항목마다 종류를 따로 표시한다. 예: 「조사 は」와 「わ」.
  const comparison = rules.COMPARISON.test(text);
  const scope = comparison ? text.replace(/「(?:문자|단어|조사|문형) /g, '「') : text;
  const kinds = Object.keys(kindLabels).filter(k => scope.includes(kindLabels[k]));
  if (kinds.length > 1) return { code: 'AMBIGUOUS', error: '문자, 단어, 조사, 문형 중 한 가지 종류를 지정해 주세요.' };

  const intents = Object.keys(rules).filter(key => rules[key].test(text));
  let questionKind;
  if (intents.length === 2 && ['WRONG_ANSWERS', 'STUDY_STATS'].includes(intents[1]) &&
      /(?:읽기|뜻|의미|로마자)\s*(?:오답|정답률|통계)/.test(text)) {
    questionKind = intents.shift() === 'READING' ? 'reading' : 'meaning';
  }
  if (intents.length > 1 || multipleRequests(text)) {
    return { code: 'MULTI_INTENT', error: '읽기, 뜻, 예문, 오답 등 한 가지씩 질문해 주세요.' };
  }
  const filters = conditions(text, today);
  if (filters.error) return { code: 'INVALID_CONDITION', error: filters.error };
  const targets = findTargets(text);
  const targetKinds = comparison ? targets.map((target, i) => {
    const kind = Object.keys(kindLabels).find(k => target.startsWith(kindLabels[k] + ' '));
    if (kind) targets[i] = target.slice(kindLabels[kind].length + 1);
    return kind ?? kinds[0];
  }) : [];
  const usesContext = /이거|이것|현재\s*(?:문자|단어|문제)/.test(text);
  const query = { ...filters, targets, targetKinds, script: scripts[0], kind: kinds[0], questionKind, usesContext };
  if (intents.length) return { ...query, intent: intents[0] };
  if ((targets.length && text.replace(/\?+$/, '').trim() === targets.join('')) || /^(이거|이것)$/.test(text)) {
    return { ...query, code: 'AMBIGUOUS', error: '이 항목의 읽기, 뜻, 설명, 예문 중 무엇을 조회할까요?' };
  }
  return { code: 'UNKNOWN', error: '질문을 이해하지 못했습니다. 아래 예시처럼 질문해 주세요.' };
}
