// 확장 과정 선택, 연습 설정과 학습 기록을 학습 노트 스타일로 표시한다.
import { topics, bands, usesScope, limited, widerOptions } from './life/scope.js';
import { esc } from '../ui/views.js';
import { icon } from '../ui/icons.js';
import { domains, levels, modes, typeLabel, pass } from './engine.js';

const badges = { K:'あ', W:'猫', G:'を', R:'文', D:'話', L:'音' };
const examples = { K:'역매칭·조합', W:'어휘 1,500개', G:'조사 300문장 · 문형 100개', R:'어순·정보 찾기', D:'생활 대화 500장면', L:'소리·받아쓰기' };
const activities = [
  ['daily','today','매일 같은 10문제'],['timer','time','60초 동안 빠르게'],
  ['survival','fire','목숨 3개 · 최대 50문제'],['exam','list','5개 영역 · 50문제'],
];
const focus = ['촉음 6 · 장음 6 · 요음 4 · 탁음 4','뜻 6 · 역방향 6 · 철자 4 · 배열 4',
  '빈칸 8 · 읽기 4 · 문형 4 · 수정 4','어순 6 · 문장 뜻 6 · 정보 8','상황 8 · 응답 8 · 대화 정보 4','Lv.5~9에서 각 4문제'];

export function hub(limit, facts, listening, daily, recent) {
  const review = facts.weak+facts.due;
  const eligible = limit>=5;
  return `<section class="course">
    <a href="#home" class="back">${icon('back',17)} 기본 학습</a>
    <div class="section-head"><h1>일본어 확장 학습</h1>
      <a href="#history/course">오늘 ${facts.today}문제 · 확장 기록 ${icon('next',16)}</a></div>
    <div class="path-banner"><a href="#paths">${icon('book',19)} 한자 · N5 · N4 과정 보기 ${icon('next',16)}</a>
      ${recent?`<a href="${esc(recent.url)}">이어하기 · ${esc(recent.title)}</a>`:'<small>자유 연습과 첫 단원 평가가 열려 있어요.</small>'}</div>
    <div class="course-panel">
      <div><h2>자유 연습</h2><p>단어·문법·회화는 생활 주제와 난이도를 골라 연습할 수 있어요.</p></div>
      <button class="outline" data-activity="custom">${icon('settings',17)} 맞춤 연습</button>
    </div>
    <div class="subjects">${Object.entries(domains).map(([id,label])=>`
      <button class="box subject" data-domain="${id}" ${id==='L'&&!listening?'disabled':''}>
        <span lang="ja">${badges[id]}</span><span><strong>${label}</strong>
        <small>${id==='L'?listening?'검수 음원 '+listening+'개':'음원 준비 중':examples[id]}</small></span>${icon('next',17)}</button>`).join('')}
    </div>
    <div class="review-link box"><a href="#wrong/course"><span class="tile">${icon('review')}</span>
      <span><b>약점 복습</b><small>${review?'복습 예정 '+facts.due+'개 · 취약 '+facts.weak+'개':'오답과 복습할 항목이 생기면 여기에 표시돼요.'}</small></span></a>
      ${review?`<button class="primary" data-activity="weak">최대 ${Math.min(review,10)}문제</button>`:''}</div>
    <div class="course-columns"><section><h2>공통 과정</h2>
      <p>${!eligible?'히라가나 또는 가타카나 Lv.4에서 20문제 중 16개를 맞히면 시작할 수 있어요.':
      limit>10?'입문 과정을 마쳤어요. 원하는 단계를 다시 풀 수 있어요.':'단계마다 20문제 중 16개를 맞히면 통과해요. 시간과 목숨 제한은 없어요.'}</p>
      <div class="stack">${levels.map((name,i)=>`<button class="level box" data-stage="${i+5}" ${i+5>limit?'disabled':''}>
        <b>Lv. ${i+5}</b><span><strong>${name}</strong><small>${focus[i]}</small></span>
        ${i+5===limit?`<span class="start">도전 ${icon('arrow',16)}</span>`:i+5<limit?`<span class="passed">${icon('check',17)} 통과</span>`:icon('lock',17)}</button>`).join('')}</div>
    </section><section><h2>오늘의 도전</h2><p>연습과 평가 결과는 단계 통과에 영향을 주지 않아요.</p>
      <div class="stack">${activities.map(([key,symbol,desc])=>`<button class="box level" data-activity="${key}">
        ${icon(symbol,24)}<span><strong>${modes[key]}</strong>
        <small>${key==='daily'&&daily?'오늘 첫 완료 '+daily.correct+'/10 · 다시 풀기':desc}</small></span>${icon('next',17)}</button>`).join('')}</div>
      <a class="back" href="#reference">${icon('book',17)} 가나표와 문형 보기</a>
    </section></div></section>`;
}

const option=(key,label,active)=>`<option value="${esc(key)}" ${key===active?'selected':''}>${esc(label)}</option>`;
const scopeOptions=(items,active)=>items.map((text,i)=>option(String(i),text,active)).join('');
export function configure(pool,filters,count,notice='') {
  const {domain,mode,type,script,level}=filters;
  const custom=mode==='custom';
  const scoped=usesScope(filters);
  const restricted=limited(filters);
  const wider=count?[]:widerOptions(pool,filters);
  const choices=pool.filter(q=>!domain||q.type[0]===domain);
  const types=[...new Set(choices.map(q=>q.type))].sort();
  return `<section class="course narrow"><a href="#course" class="back">${icon('back',17)} 확장 학습</a>
  <h1>${domains[domain]?domains[domain]+' · ':''}${modes[mode]}</h1>
  <p>${custom?'원하는 범위와 길이를 골라 보세요.':'최대 20문제씩 연습해요. 중간에 나가도 제출한 답안은 남아요.'}</p>
  <div class="box pad course-form">
    ${custom?`<label>분야<select id="course-domain">${option('','전체',domain)}${Object.entries(domains).map(([k,v])=>option(k,v,domain)).join('')}</select></label>`:''}
    ${scoped?`<label>생활 주제<select id="course-topic">${option('','모든 주제',filters.topic)}${scopeOptions(topics,filters.topic)}</select></label>
    <label>난이도<select id="course-band">${option('','모든 난이도',filters.band)}${scopeOptions(bands,filters.band)}</select></label>`:''}
    <label>문제 유형<select id="course-type">${option('','전체 유형',type)}${types.map(t=>option(t,domains[t[0]]+' · '+typeLabel(t),type)).join('')}</select></label>
    <label>문자 체계<select id="course-script">${[['','전체 표기'],['hiragana','히라가나'],['katakana','가타카나'],['mixed','혼합']].map(([k,v])=>option(k,v,script)).join('')}</select></label>
    ${custom?`<label>학습 범위<select id="course-level">${option('','모든 단계',level)}${levels.slice(0,5).map((v,i)=>option(String(i+5),'Lv.'+(i+5)+' '+v,level)).join('')}</select></label>
    <label>문제 수<select id="course-count">${[5,10,20,50].map(n=>option(n,n+'문제',filters.count)).join('')}</select></label>
    ${domain===''?`<label class="sound-switch"><input type="checkbox" id="course-sound" ${restricted||type.startsWith('L')?'disabled':''} ${filters.sound?'checked':''}> 듣기 포함</label>`:''}`:''}
    ${!scoped?'<p class="scope-info">문자·짧은 글·듣기는 주제와 난이도에 관계없이 연습해요.</p>':
      !domain && restricted?'<p class="scope-info">이 범위는 단어·조사와 문법·회화만 포함해요. 듣기는 모든 주제에서 기초나 모든 난이도를 선택하면 추가할 수 있어요.</p>':''}
    ${notice?`<p class="scope-info" role="alert">${esc(notice)}</p>`:''}
    ${wider.length?`<div class="scope-widen">${wider.map(([key,text])=>`<button class="outline" data-widen="${key}">${text}</button>`).join('')}</div>`:''}
    <div class="course-note"><span role="status">${!count?'조건에 맞는 문제가 없어요. 선택 범위를 넓혀 보세요.':
      count<filters.count?'중복을 빼면 '+count+'문제로 연습할 수 있어요.':'한 회차에서 같은 단어나 대화를 반복하지 않아요.'}</span>
      <button class="primary" data-b="begin" ${count?'':'disabled'}>${count}문제 시작 ${icon('arrow',16)}</button></div>
  </div></section>`;
}

export function note(a) {
  return `<div class="course-mark ${a.isCorrect?'good':'bad'}">
    <strong>${icon(a.isCorrect?'check':'miss',18)} ${a.isCorrect?a.helped?'도움 정답':'정답':'오답'}</strong>
    <span>${a.isCorrect?'':'내 답 '+esc(a.answer)+' · '}정답 <b>${esc(a.expected)}</b></span>
    <p>${esc(a.explain)}</p></div>`;
}
const resultLabel={quit:'중단',time:'시간 종료',lives:'목숨 소진',short:'연습 종료',complete:'완료'};
const rate=(a,n)=>n?Math.round(1000*a/n)/10+'%':'—';
const log=a=>`<div class="course-log"><small>${esc(domains[a.type[0]]??'이전 자료')} · ${esc(typeLabel(a.type))} · ${esc(a.createdAt.slice(0,10))}</small>
  <b>${esc(a.prompt)} ${esc(a.text)}</b>${note(a)}</div>`;
export function historyView({runs,answers}) {
  const rows=new Map();
  for (const a of answers) {
    if (!rows.has(a.runId)) rows.set(a.runId,[]);
    rows.get(a.runId).push(a);
  }
  const fixed=runs.filter(r=>r.reason==='complete' && ['level','daily','exam','custom'].includes(r.mode));
  const score=fixed.reduce((n,r)=>n+r.correct,0), total=fixed.reduce((n,r)=>n+r.questions,0);
  const cards=runs.filter(r=>rows.has(r.runId)).sort((a,b)=>rows.get(b.runId).at(-1).answerId-rows.get(a.runId).at(-1).answerId);
  return `<section class="narrow course"><h1>학습 기록</h1>${tabs('history')}
    <div class="box metrics">
      <div><span>제출 정답률</span><strong>${rate(answers.filter(a=>a.isCorrect).length,answers.length)}</strong><small>답안 ${answers.length}개</small></div>
      <div><span>회차 정답률</span><strong>${rate(score,total)}</strong><small>${score} / ${total}문제</small></div>
      <div><span>도움 정답</span><strong>${answers.filter(a=>a.helped&&a.isCorrect).length}개</strong><small>정답에 포함</small></div>
    </div><p>회차 정답률은 끝까지 푼 공통 도전·오늘의 문제·맞춤 연습·종합 평가 기준이에요. 제출에는 중단한 답안도 포함돼요.</p>
    <h2>최근 학습</h2>${cards.length?`<div class="box list">${cards.slice(0,50).map(r=>{
      const batch=rows.get(r.runId);
      return `<details data-run-log><summary>${esc(r.title)} · ${resultLabel[r.reason]??'미완료'} · ${batch.filter(a=>a.isCorrect).length}/${batch.length}
        <small>${esc(r.createdAt.replace('T',' ').slice(0,16))}</small></summary>${batch.map(log).join('')}</details>`;
    }).join('')}</div>`:'<p>아직 제출한 답안이 없어요.</p>'}
    <a class="back" href="#course">확장 학습으로 ${icon('arrow')}</a></section>`;
}
function tabs(name) {
  return `<div class="tabs"><a href="#${name}">기본 학습</a><a href="#${name}/course" aria-current="page">확장 학습</a></div>
    <div class="path-filter" role="group" aria-label="과정 선택"><a href="#paths/${name}">전체</a><b>입문</b>
      ${['kanji','n5','n4'].map((p,i)=>`<a href="#paths/${name}/${p}">${['한자','N5','N4'][i]}</a>`).join('')}</div>`;
}
export function wrongView(facts,filter='') {
  const rows=[...facts.targets.values()].filter(t=>t.errors).sort((a,b)=>b.errors-a.errors);
  const types=[...new Set(rows.map(t=>t.miss.type))].sort();
  const group=open=>rows.filter(t=>t.open===open && (!filter||filter===t.miss.type));
  const available=group(true).filter(t=>!t.unavailable).length;
  const list=items=>items.length?`<div class="box list">${items.map(t=>`<details><summary>${esc(t.miss.text || t.miss.prompt)} · ${t.errors}회
    <small>${esc(typeLabel(t.miss.type))} · ${t.unavailable?'이전 자료 · 복습 보류':'다음 복습 '+esc(t.next)}</small></summary>${log(t.miss)}</details>`).join('')}</div>`:'<p>해당 항목이 없어요.</p>';
  return `<section class="course narrow"><h1>오답 노트</h1>${tabs('wrong')}
    <p>같은 목표를 도움 없이 맞히면 해결로 옮겨요. 시간 도전·생존·오늘의 재도전은 기록에서 확인하세요.</p>
    ${rows.length?`<select aria-label="유형별 오답" id="course-wrong">${option('','전체 유형',filter)}${types.map(t=>option(t,(domains[t[0]]??'이전 자료')+' · '+typeLabel(t),filter)).join('')}</select>`:''}
    <div class="section-head sub"><h2>다시 풀기 · ${group(true).length}개</h2>
      ${available?`<button class="primary" data-b="retry-wrong">최대 ${Math.min(available,10)}문제 복습</button>`:''}</div>
    ${list(group(true))}<h2>해결 · ${group(false).length}개</h2>${list(group(false))}
    ${rows.length?'<button class="plain" data-b="clear">확장 오답 비우기</button>':''}
    <a href="#course" class="back">확장 학습으로 ${icon('arrow')}</a></section>`;
}

// 각 조작은 고유 번호를 사용하며 입력이 끝난 뒤에만 채점한다.
export function questionView(run,q,number,score,order) {
  const hint=q.hint && ['free','weak','custom'].includes(run.mode);
  const game=run.mode==='survival';
  const timed=run.mode==='timer';
  const sound=q.audio;
  const latin=/^[a-z]+$/i.test(q.text);
  const jp=s=>/[ぁ-ヿ一-龠]/.test(s)&&!/[가-힣]/.test(s)?'lang="ja"':'';
  const alt='<button class="plain" data-b="replace">문자 문제로 계속</button>';
  const visible=q.kind==='pairs'?q.matches:q.options;
  const audio=sound?`<div class="course-audio">
    <button class="primary" aria-label="문제 음성 재생" data-b="play">음성 재생</button>
    <button class="outline" data-b="script">대본으로 공부</button>
    <div id="sound-state" role="status">한 번 끝까지 들으면 답을 고를 수 있어요.</div>
    ${alt}<br><a target="_blank" rel="noopener" href="${import.meta.env.BASE_URL}audio/credits.txt">합성 음성 · HTS Voice “Mei” © Nagoya Institute of Technology (CC BY 3.0)</a></div>`:'';
  const inputs=q.kind==='input'?`<form id="course-answer"><label for="course-input" class="sr">로마자 답안</label>
      <input id="course-input" placeholder="로마자 입력…" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="120" lang="en">
      <button class="primary" type="submit">확인</button></form>`:
    q.kind==='choice'?`<div class="choices">${order.map((i,j)=>`<button class="box" data-answer="${i}">
      <kbd>${j+1}</kbd><span ${jp(q.options[i])}>${esc(q.options[i])}</span></button>`).join('')}</div>`:
    `<div class="assembly"><div id="placed" aria-live="polite"></div><div class="tiles">
      ${order.map(i=>`<button class="outline" data-tile="${i}" ${jp(visible[i])}>${esc(visible[i])}</button>`).join('')}</div>
      <div class="actions"><button class="plain" data-b="undo">하나 취소</button>
      <button class="outline" data-b="reset">다시 놓기</button>
      <button class="primary" data-b="assemble">제출</button></div></div>`;
  return `<section class="course narrow game" data-question="${esc(q.id)}">
    <div class="spread"><h1>${esc(run.title)}</h1><button class="plain" data-b="exit">${icon('close',18)} 그만하기</button></div>
    <progress value="${number-1}" max="${run.questions}" aria-label="푼 문제"></progress>
    <div class="spread"><b>${number} / ${run.questions}</b><span>${domains[q.type[0]]} · ${typeLabel(q.type)}</span>
    ${timed?'<b id="seconds">60초</b>':game?`<span class="lives">목숨 ${3-number+1+score}개</span>`:
      run.mode==='exam'?'':`<span>정답 ${score}개</span>`}</div>
    <div class="box paper course-question"><p>${esc(q.prompt)}${q.context?' '+esc(q.context):''}</p>
      ${q.text?`<div class="stimulus ${q.text.length>8?'sentence':''}" ${latin?'lang="en"':jp(q.text)} ${q.picture?'aria-hidden="true"':''}>${esc(q.text)}</div>`:''}
      ${sound?audio:q.picture?alt:''}
      ${hint?`<button class="plain" data-b="hint">${icon('bookmark',16)} 힌트 보기</button>`:''}</div>
    <div id="course-controls" ${sound?'inert':''}>${inputs}</div>
    <div id="course-feedback"></div><div id="notice"></div></section>`;
}

export function resultView(run,answers,best,items) {
  const level=run.mode==='level', passed=level && run.reason==='complete' && pass(run.correct);
  const title=passed?(run.level===10?'입문 과정 완료':'Lv. '+(run.level+1)+' 도전 가능'):
    level?'통과까지 '+(16-run.correct)+'문제 더 필요해요':run.reason==='complete'?'연습을 마쳤어요':resultLabel[run.reason];
  const next=passed&&run.level<10;
  const missed=answers.filter(a=>!a.isCorrect);
  const byLevel=run.mode==='exam' || run.level===10;
  const labels=byLevel?levels.slice(0,5):domains;
  const parts=Object.entries(labels).map(([id,label])=>{
    const set=answers.filter((a,i)=>byLevel?items[i].level===5+Number(id):a.type.startsWith(id));
    return set.length?label+' '+set.filter(a=>a.isCorrect).length+'/'+set.length:'';
  }).filter(Boolean);
  return `<section class="box narrow course course-result result">
    <small>${esc(run.title)}</small><h1>${title}</h1>
    <div class="course-total">${run.correct} / ${run.submitted} <small>정답 · ${rate(run.correct,run.submitted)}</small></div>
    <p>${parts.join('　')}${run.helped?' · 도움 정답 '+run.helped+'개':''}</p>
    ${run.mode==='survival'?`<p>최고 연속 정답 ${best}개</p>`:''}
    <div class="actions">
      ${next?`<button class="primary" data-stage="${run.level+1}">다음 단계 ${icon('arrow')}</button>`:''}
      <button class="${next?'outline':'primary'}" data-b="again">${run.mode==='free'?'다음 묶음':'다시 풀기'}</button>
      ${missed.length?'<button class="outline" data-b="mistakes">틀린 목표 연습</button>':''}
      <a class="outline" href="#course">확장 학습으로</a></div>
    <div class="course-detail">${(['exam','timer'].includes(run.mode)?answers:missed).map(log).join('')}</div></section>`;
}
