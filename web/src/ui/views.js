// 학습 홈, 레벨, 퀴즈, 결과와 통계 화면을 생성한다.
import { scene } from './art.js';
import { icon } from './icons.js';
import { summary, unlocked, wrongRows } from '../core/stats.js';
import fan from '../../fan.svg';

export const esc = value => String(value ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export const names = {
  home: '학습', wrong: '오답 노트', history: '학습 기록', reference: '참고 자료', chat: '학습 질문',
  settings: '설정',
};
const labels = ['기본', '탁음·반탁음', '작은 글자 조합', '단어 뜻 맞히기'];
const practice = {
  matching: ['가나 매칭', '히라가나와 같은 소리의 가타카나 찾기', 20],
  choice: ['히라가나 선택', '로마자에 맞는 히라가나 고르기', 20],
  particle: ['조사 뜻 맞히기', '문장 속 조사의 쓰임 익히기', 10],
  confusing: ['헷갈리는 문자', '비슷하게 생긴 두 문자 구별하기', 10],
};
const scripts = { hiragana: '히라가나', katakana: '가타카나' };
const pct = n => n == null ? '—' : n.toFixed(1) + '%';
export const empty = (symbol, title, body) => `<div class="box empty">${icon(symbol,36)}<h2>${title}</h2><p>${body}</p>
  <a href="#home" class="primary">학습하러 가기 ${icon('arrow')}</a></div>`;

export function navigation(active) {
  const short = ['학습','오답','기록','자료','질문'];
  const link = (key,i) => `<a href="#${key}" ${active===key?'aria-current="page"':''} aria-label="${names[key]}">
    ${icon(key)}${key==='settings'?'':`<span class="wide">${names[key]}</span><span class="compact">${short[i]}</span>`}</a>`;
  return `<div class="bar"><a class="brand" href="#home" translate="no"><img src="${fan}" width="36" height="35" alt="">Kana Trainer</a>
    <nav aria-label="주 메뉴">${Object.keys(names).slice(0,-1).map(link).join('')}</nav>${link('settings')}</div>`;
}

export function home(snapshot, day, course) {
  const { attempts, sessions } = snapshot;
  const today = summary([], attempts.filter(row => row.createdAt.startsWith(day)));
  const errors = wrongRows(snapshot, { questionKind:'reading' });
  const examples = { matching:'あ ⇄ ア', choice:'<span lang="en">ka</span> → か', particle:'は · を', confusing:'シ · ツ' };
  const hint = errors.length ? `읽기 오답 ${errors.length}개` :
    wrongRows(snapshot).length ? '읽기 복습 대상은 없어요.' : '첫 오답이 생기면 여기서 복습할 수 있어요.';
  return `<div class="section-head"><h1>오늘의 학습</h1>
    <a href="#history" class="daily">${icon('today',18)} 기본 · 오늘 <b>${today.submitted}문제</b>
    ${today.submitted?`· 제출 <b>${pct(today.attemptAccuracy)}</b>`:''}</a></div>
    <section class="landscapes" aria-label="문자 학습">
      ${Object.entries(scripts).map(([key,title],i)=>{
        const level = unlocked(sessions,key);
        return `<article class="land ${key}">
          ${scene(i)}<span class="glyph" lang="ja" aria-hidden="true">${i?'ア':'あ'}</span>
          <div class="stage"><b>Lv. ${level}</b> ${labels[level-1]} · 20문제</div>
          <h2>${title}</h2>
          <div class="actions">
            <button class="primary" data-quick="${key}" data-shown="${level}" aria-label="${title} Lv.${level} 바로 시작">바로 시작 ${icon('arrow',17)}</button>
            <button class="more" data-mode="${key}" aria-label="${title} 레벨 선택">레벨 선택 ${icon('next',16)}</button>
          </div></article>`;
      }).join('')}
    </section>
    <section class="review-link box">
      <a href="#wrong"><span class="tile">${icon('wrong',24)}</span>
        <span><b>오답 노트 ${icon('next',16)}</b><small>${hint}</small></span></a>
      ${errors.length?`<span class="samples" lang="ja">${errors.slice(0,3).map(r=>esc(r.symbol)).join('　')}</span>
        <button class="primary" data-mode="review">${icon('review',18)} ${Math.min(10,errors.length)}문제 복습</button>`:''}
    </section>
    <section class="review-link box" style="margin-top:12px">
      <a href="#course"><span class="tile" style="background:var(--sky);color:var(--cool)">${icon('language')}</span>
      <span><b>일본어 확장 학습 ${icon('next',16)}</b><small>${course?.today||course?.due?
        '오늘 '+course.today+'문제 · 복습 일정 '+course.due+'건':'단어부터 회화·듣기까지 · 자유 연습'}</small></span></a>
      <a href="#course" class="outline">과정 보기</a>
    </section>
    <div class="section-head sub"><h2>유형별 연습</h2><a href="#reference">${icon('book',17)} 가나표 보기 ${icon('next',16)}</a></div>
    <section class="practices" aria-label="유형별 연습">
      ${Object.entries(practice).map(([key,[title,desc,count]])=>`
        <button data-mode="${key}" class="practice box">
          <span class="spread"><span lang="ja" aria-hidden="true">${examples[key]}</span><span class="count">${count}문제</span></span>
          <strong>${title} ${icon('next',16)}</strong><small>${desc}</small></button>`).join('')}
    </section>`;
}

export function levels(mode, sessions) {
  const high = unlocked(sessions,'hiragana');
  const low = unlocked(sessions,'katakana');
  const max = mode==='matching' ? Math.min(high,low) : mode==='katakana' ? low : high;
  const locked = i => {
    const needed = mode==='matching' ? [high<=i?'히라가나':'',low<=i?'가타카나':''].filter(Boolean).join('·')
      : mode==='choice'?'히라가나':'';
    return `${needed} Lv. ${i} 읽기 80% 필요`;
  };
  return `<section class="narrow">
    <a class="back" href="#home">${icon('back',18)} 학습으로</a>
    <h1>${scripts[mode] || practice[mode][0]}</h1>
    <p>${mode==='matching' ? '두 문자에서 모두 열린 레벨까지 매칭할 수 있어요.' :
    mode==='choice' ? '히라가나 읽기 게임에서 연 레벨을 선택할 수 있어요.' :
    '읽기에서 20문제 중 16개 이상 맞히면 다음 단계가 열려요.'}</p>
    <div class="stack">${labels.slice(0,scripts[mode]?4:3).map((label,i)=>`
      <button class="level box" data-level="${i+1}" ${i>=max?'disabled':''}>
      <b>Lv. ${i+1}</b><span><strong>${label}</strong>
      <small>${i>=max ? locked(i) :
        [ '기본 46자', '기본 포함 71자', '누적 104자', '단어 109개' ][i] + ' · 20문제' + (scripts[mode]?' · 목숨 3개':'')}</small></span>
      ${i>=max?icon('lock'):`<span class="start">시작 ${icon('arrow',16)}</span>`}</button>`).join('')}</div></section>`;
}

function feedback(last, label='이전') {
  if (!last) return '';
  return `<div class="feedback ${last.isCorrect?'good':'bad'}">${icon(last.isCorrect?'check':'miss',19)}
    <span>${label} <b lang="${last.latin?'en':'ja'}">${esc(last.prompt)}</b>
    ${last.isCorrect?'':` · 오답 <b>${esc(last.answer)}</b>`} · 정답 <b>${esc(last.correctLabel)}</b>
    ${last.after?`<small>${esc(last.after)}</small>`:''}</span></div>`;
}

export function quiz(run) {
  const q = run.questions[run.index];
  const n = run.questions.length;
  const choice = q.choices?.length;
  const latin = ['choice','confusing'].includes(run.kind);
  const question = choice ? ({matching:'같은 소리의 가타카나는?',choice:'이 소리의 히라가나는?',particle:'이 조사의 뜻은?',confusing:'이 소리에 맞는 문자는?'})[run.kind] || '이 단어의 뜻은?' : '로마자로 어떻게 읽을까요?';
  return `<section class="narrow game">
    <div class="spread"><h1>${esc(run.title)}</h1><button id="exit" class="plain">${icon('close')} 그만하기</button></div>
    <progress value="${run.index}" max="${n}" aria-label="푼 문제"></progress>
    <div class="spread"><b id="position">${run.index+1} / ${n}</b>
      ${run.lives==null?'':`<span class="hearts" role="img" aria-label="남은 목숨 ${run.lives}개"><span class="lives">${icon('heart').repeat(run.lives)}</span>${icon('heart').repeat(3-run.lives)}</span>`}
      <span>정답 ${run.correct}개</span></div>
    ${feedback(run.last) || `<div class="feedback hint">${icon('keyboard',19)} ${choice?`보기를 누르거나 숫자 1~${choice}로 선택하세요.`:'로마자를 입력하고 Enter 또는 확인을 누르세요.'}</div>`}
    <div class="box paper"><p>${question}</p>
      <div id="prompt" lang="${latin?'en':'ja'}" class="${q.prompt.length>1?'long':''}">${esc(q.prompt)}</div>
      ${q.hint?`<p>${esc(q.hint)}</p>`:''}</div>
    ${choice?`<div class="choices">${q.choices.map((c,i)=>`<button data-pick="${i+1}" class="box" aria-describedby="prompt">
      <kbd>${i+1}</kbd><span ${q.questionKind==='reading'?'lang="ja"':''}>${esc(c)}</span></button>`).join('')}</div>` :
    `<form id="answer"><label for="romaji">로마자 답안</label>
      <input id="romaji" name="romaji" placeholder="로마자 입력…" maxlength="120" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" lang="en" aria-describedby="prompt notice">
      <button class="primary">확인 ${icon('arrow',18)}</button></form>`}
    <div id="notice"></div></section>`;
}

export function result(run, nextLevel) {
  const game = run.lives!=null;
  const total = run.questions.length;
  const lost = run.lives===0;
  const heading = nextLevel ? `${scripts[run.script]} Lv.${nextLevel}가 열렸어요` :
    lost ? '목숨을 모두 썼어요.' : '연습을 마쳤어요.';
  const rate = (name,denominator)=>`<div><small>${name} 정답률</small>
    <strong>${pct(100*run.correct/denominator)}</strong><span class="ratio">${run.correct} / ${denominator}</span></div>`;
  return `<section class="narrow result box">
    <div class="seal ${lost&&!nextLevel?'bad':'good'}">${icon(lost&&!nextLevel?'review':'check',34)}</div>
    <small>${esc(run.title)}</small><h1>${heading}</h1>
    <div class="rates">${rate('회차',total)}${rate('제출',run.index)}</div>
    ${lost?`<p>${nextLevel?'목숨을 모두 썼어요. ':''}${run.index}번째 문제에서 끝났어요.</p>`:game?'<p>게임 승리!</p>':''}
    ${game||run.kind==='review'?`<small>최고 연속 정답 ${run.bestStreak}개${run.index<total?` · 남은 ${total-run.index}문제는 오답에서 제외`:''}</small>`:''}
    ${feedback(run.last,'마지막')}
    <div class="actions">
    ${nextLevel?`<button class="primary" id="next-level" data-next="${nextLevel}">Lv.${nextLevel} 시작 ${icon('arrow',17)}</button>`:''}
    <button class="${nextLevel?'outline':'primary'}" id="again">${icon('review')} 다시 풀기</button>
    ${run.levelMode?`<button class="outline" data-mode="${run.levelMode}">레벨 선택</button>`:'<a class="outline" href="#home">학습으로</a>'}</div>
    ${run.level===4&&game&&run.correct>=16?'<a href="#course" class="back">공통 과정 보기 →</a>':''}
    <a href="#wrong" class="back">오답 노트 보기 ${icon('next',16)}</a></section>`;
}

export function wrong(snapshot) {
  const rows = wrongRows(snapshot);
  const count = rows.filter(row => row.questionKind==='reading').length;
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.symbol)) groups.set(row.symbol, { symbol:row.symbol, count:0, rows:[] });
    const group = groups.get(row.symbol);
    group.count += row.count;
    group.rows.push(row);
  }
  const kinds = {reading:'읽기',meaning:'뜻',particle:'조사',unknown:'이전 오답'};
  const answer = r=>`<div class="wrong-row">
    <span>${kinds[r.questionKind]} · ${r.count}회</span>
    <span>${r.questionKind==='reading'?'읽기':'정답'}<b>${esc(r.expected)}</b></span>
    <span>마지막 답<b>${esc(r.lastAnswer)}</b></span></div>`;
  return `<section class="narrow"><h1>오답 노트</h1><div class="tabs"><a href="#wrong" aria-current="page">기본 학습</a><a href="#wrong/course">확장 학습</a></div>
    ${!rows.length?empty('check','아직 오답이 없어요.','연습에서 틀린 문제가 여기에 쌓입니다.'):`
    <div class="box review-link"><div><b>읽기 오답 ${count}개</b>
      <small>${count?'한 번에 최대 10문제':'읽기 복습 대상은 없어요.'}</small></div>
      ${count?`<button class="primary" data-mode="review">${icon('review',17)} ${Math.min(count,10)}문제 복습</button>`:''}</div>
    <h2>자주 틀린 순</h2>
    <div class="box list">${[...groups.values()].sort((a,b)=>b.count-a.count).map(g=>
      g.rows.length===1 ? `<div class="wrong-item"><b lang="ja">${esc(g.symbol)}</b>${answer(g.rows[0])}</div>` :
      `<details><summary><strong lang="ja">${esc(g.symbol)}</strong> · ${g.count}회</summary>
      ${g.rows.map(answer).join('')}</details>`).join('')}</div>
    <p>읽기 오답만 복습에 나와요. 복습 후에도 기록은 남아요.</p>
    <button id="clear" class="plain">${icon('clear',17)} 오답 초기화</button>`}</section>`;
}

export function history(snapshot) {
  const { sessions, attempts } = snapshot;
  const s = summary(sessions,attempts);
  const groups = new Map();
  for (const record of sessions) {
    if (!groups.has(record.title)) groups.set(record.title, []);
    groups.get(record.title).push(record);
  }
  const metric = (name,value,total) => `<div><span>${name}</span><strong>${value}</strong><small>${total}</small></div>`;
  const row = (title,info,sum) => `<div class="row"><span><b>${esc(title)}</b><small>${esc(info)}</small></span>
    <span>${sum.correct} / ${sum.questions}</span><b>${pct(sum.sessionAccuracy)}</b></div>`;
  return `<section class="narrow"><div class="section-head"><h1>학습 기록</h1><a href="#chat">기간별 질문 ${icon('next',16)}</a></div>
    <div class="tabs"><a href="#history" aria-current="page">기본 학습</a><a href="#history/course">확장 학습</a></div>
    ${sessions.length || attempts.length ? `<section class="box metrics">
      ${metric('완료 횟수',sessions.length+'회','종료한 게임과 연습')}
      ${metric('회차 정답률',pct(s.sessionAccuracy),`${s.correct} / ${s.questions}문제`)}
      ${metric('제출 정답률',pct(s.attemptAccuracy),`${s.submittedCorrect} / ${s.submitted}답안`)}</section>
      <p>회차 기준에는 목숨을 다 써서 풀지 못한 문제도 포함돼요. 제출 기준에는 중단 전 답안도 포함돼요. ${!sessions.length||!attempts.length?'—는 계산할 기록이 없다는 뜻이에요.':''}</p>
      ${sessions.length ? `<h2>모드별 정답률</h2><div class="box list">${[...groups].map(([key,rows])=>row(key,rows.length+'회',summary(rows,[]))).join('')}</div>
      <h2>최근 학습</h2><div class="box list">${sessions.slice(-5).reverse().map(r=>row(r.title,r.createdAt.replace('T',' ').slice(0,16),summary([r],[]))).join('')}</div>`:'<p>아직 끝까지 진행한 학습은 없습니다.</p>'}`:
      empty('history','첫 학습을 시작해 보세요.','문제를 풀면 정답률과 최근 기록을 볼 수 있어요.')}</section>`;
}
