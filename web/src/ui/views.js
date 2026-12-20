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
  const link = key => `<a href="#${key}" ${active===key?'aria-current="page"':''} aria-label="${names[key]}">
    ${icon(key)}${key==='settings'?'':names[key]}</a>`;
  return `<div class="bar"><a class="brand" href="#home"><img src="${fan}" alt="">Kana Trainer</a>
    <nav aria-label="주 메뉴">${Object.keys(names).slice(0,-1).map(link).join('')}</nav>${link('settings')}</div>`;
}

export function home(snapshot, day) {
  const { attempts, sessions } = snapshot;
  const today = summary([], attempts.filter(row => row.createdAt.startsWith(day)));
  const errors = wrongRows(snapshot, { questionKind:'reading' });
  return `<div class="section-head"><h1>가나 학습</h1>
    <a href="#history" class="daily">${icon('today',18)} 오늘 <b>${today.submitted}문제</b><i></i>정답률 <b>${pct(today.attemptAccuracy)}</b></a></div>
    <section class="landscapes" aria-label="문자 학습">
      ${Object.entries(scripts).map(([key,title],i)=>{
        const level = unlocked(sessions,key);
        return `<button class="land ${key}" data-mode="${key}">
          ${scene(i)}<span class="glyph" lang="ja" aria-hidden="true">${i?'ア':'あ'}</span>
          <span class="stage">Lv. ${level}<span>·</span>${labels[level-1]}</span>
          <h2>${title}</h2><span class="play">연습하기 ${icon('arrow',18)}</span></button>`;
      }).join('')}
    </section>
    <div class="section-head sub"><h2>유형별 연습</h2><a href="#reference">가나표 보기 ${icon('next',16)}</a></div>
    <section class="practices" aria-label="유형별 연습">
      ${Object.entries(practice).map(([key,[title,desc,count]])=>`
        <button data-mode="${key}" class="practice ${key}"><span class="tile">${icon(key,25)}</span>
        <span><strong>${title}</strong><small>${desc}</small></span>
        <span class="count">${count}문제</span>${icon('next',18)}</button>`).join('')}
    </section>
    <a class="review-link" href="#wrong">${icon('wrong',23)}<b>오답 노트</b>
      <span>${errors.length ? `다시 연습할 읽기 오답이 ${errors.length}개 있어요.` : '틀린 문제를 모아 다시 연습할 수 있어요.'}</span>
      ${icon('arrow')}</a>`;
}

export function levels(mode, sessions) {
  const high = unlocked(sessions,'hiragana');
  const low = unlocked(sessions,'katakana');
  const max = mode === 'matching' ? Math.min(high,low) : mode === 'katakana' ? low : high;
  return `<section class="narrow">
    <a class="back" href="#home">${icon('back',18)} 학습으로</a>
    <h1>${scripts[mode] || practice[mode][0]}</h1>
    <p>${mode==='matching' ? '두 문자에서 모두 열린 레벨까지 매칭할 수 있어요.' :
    mode==='choice' ? '히라가나 읽기 게임에서 연 레벨을 선택할 수 있어요.' :
    '각 레벨에서 80% 이상 맞히면 다음 레벨이 열려요.'}</p>
    <div class="stack">${labels.slice(0, scripts[mode]?4:3).map((label,i)=>`
      <button class="level box" data-level="${i+1}" ${i>=max?'disabled':''}>
      <b>Lv. ${i+1}</b><span><strong>${label}</strong>
      <small>${i>=max ? `${mode==='matching'?'두 문자 모두 ':mode==='choice'?'히라가나 ':''}Lv. ${i} 읽기 정답률 80% 필요` :
        [ '기본 46자', '기본 포함 71자', '누적 104자', '단어 109개' ][i] + ' · 20문제'}</small></span>
      ${icon(i>=max?'lock':'next')}</button>`).join('')}</div></section>`;
}

function feedback(last) {
  if (!last) return '';
  return `<div class="feedback ${last.isCorrect?'good':'bad'}">${icon(last.isCorrect?'check':'miss',18)}
    <span>${last.isCorrect?'정답':'오답'} · <b lang="ja">${esc(last.symbol)}</b> &nbsp;${esc(last.correctLabel)}
    ${last.after?`<small>${esc(last.after)}</small>`:''}</span></div>`;
}

export function quiz(run) {
  const q = run.questions[run.index];
  const n = run.questions.length;
  const choice = q.choices?.length;
  return `<section class="narrow game">
    <div class="spread"><strong>${esc(run.title)}</strong><button id="exit" class="plain">${icon('close')} 그만하기</button></div>
    <progress value="${run.index}" max="${n}" aria-label="푼 문제"></progress>
    <div class="spread"><b id="position">${run.index+1} / ${n}</b>
      ${run.lives==null?'':`<span class="lives" aria-label="남은 목숨 ${run.lives}개">${icon('heart').repeat(run.lives)}</span>`}
      <span>정답 ${run.correct}개</span></div>
    <div class="box paper"><p>${choice ? ({matching:'같은 소리의 가타카나는?',choice:'이 소리의 히라가나는?',particle:'이 조사의 뜻은?',confusing:'이 소리에 맞는 문자는?'})[run.kind] || '이 단어의 뜻은?' : '로마자로 어떻게 읽을까요?'}</p>
      <div id="prompt" lang="ja" class="${q.prompt.length>3?'long':''}">${esc(q.prompt)}</div>
      ${q.hint?`<p>${esc(q.hint)}</p>`:''}</div>
    ${choice?`<div class="choices">${q.choices.map((c,i)=>`<button data-pick="${i+1}" class="box">
      <kbd>${i+1}</kbd><span ${q.questionKind==='reading'?'lang="ja"':''}>${esc(c)}</span></button>`).join('')}</div>` :
    `<form id="answer"><input id="romaji" aria-label="로마자 답안" placeholder="로마자 입력" maxlength="120" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" lang="en">
      <button class="primary">확인 ${icon('arrow',18)}</button></form>`}
    <div id="notice"></div>${feedback(run.last)}</section>`;
}

export function result(run, nextLevel) {
  const game = run.lives !== null && run.lives !== undefined;
  return `<section class="narrow result box"><p>${esc(run.title)}</p>
    <h1>${game ? run.lives ? '게임 승리!' : '목숨을 모두 썼어요.' : '연습 완료!'}</h1>
    <strong>${run.correct} / ${run.questions.length}</strong>
    <p>정답률 ${pct(100*run.correct/run.questions.length)}${game||run.kind==='review'?` · 최고 연속 정답 ${run.bestStreak}개`:''}</p>
    ${feedback(run.last)}
    ${nextLevel ? `<p class="good">Lv. ${nextLevel} ${labels[nextLevel-1]} 단계가 열렸어요!</p>`:''}
    <div class="actions"><button class="primary" id="again">${icon('review')} 다시 풀기</button>
    ${run.levelMode?`<button class="outline" data-mode="${run.levelMode}">레벨 선택</button>`:'<a class="outline" href="#home">학습으로</a>'}</div>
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
  return `<div class="section-head"><h1>오답 노트</h1>${rows.length?'<button id="clear" class="plain">오답 초기화</button>':''}</div>
    ${!rows.length?empty('check','아직 오답이 없어요.','연습에서 틀린 문제가 여기에 쌓입니다.'):`
    <div class="spread wrong-start"><p>읽기 오답 ${count}개 중 최대 10개를 복습해요.</p>
      <button class="primary" data-mode="review" ${count?'':'disabled'}>${icon('review')} 읽기 복습</button></div>
    <div class="box list">${[...groups.values()].sort((a,b)=>b.count-a.count).map(g=>`
      <details ${g.rows.length===1?'open':''}><summary><strong lang="ja">${esc(g.symbol)}</strong> · ${g.count}회</summary>
      ${g.rows.map(r=>`<div class="row"><span>${kinds[r.questionKind]} · ${r.count}회</span><b>정답 ${esc(r.expected)}</b><span>마지막 답 ${esc(r.lastAnswer)}</span></div>`).join('')}</details>`).join('')}</div>`}`;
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
  return `<div class="section-head"><h1>학습 기록</h1><a href="#chat">기간별 질문 ${icon('next',16)}</a></div>
    ${sessions.length || attempts.length ? `<section class="box metrics">
      ${metric('학습 횟수',sessions.length+'회','종료한 게임과 연습')}
      ${metric('세션 정답률',pct(s.sessionAccuracy),`${s.correct} / ${s.questions}문제`)}
      ${metric('제출 정답률',pct(s.attemptAccuracy),`${s.submittedCorrect} / ${s.submitted}답안`)}</section>
      <p>세션은 종료한 게임의 예정 문항 수를 기준으로 해요. 제출 정답률에는 중간에 그만둔 답안도 포함됩니다.</p>
      ${sessions.length ? `<h2>모드별 정답률</h2><div class="box list">${[...groups].map(([key,rows])=>row(key,rows.length+'회',summary(rows,[]))).join('')}</div>
      <h2>최근 학습</h2><div class="box list">${sessions.slice(-5).reverse().map(r=>row(r.title,r.createdAt.replace('T',' ').slice(0,16),summary([r],[]))).join('')}</div>`:'<p>아직 끝까지 진행한 학습은 없습니다.</p>'}`:
      empty('history','첫 학습을 시작해 보세요.','문제를 풀면 정답률과 최근 기록을 볼 수 있어요.')}`;
}
