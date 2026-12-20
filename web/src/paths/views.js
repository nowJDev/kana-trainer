// 과정 지도, 단원 설정, 연습과 평가의 공개 범위에 맞춰 학습 노트를 그린다.
import {topics} from '../course/life/scope.js';
import {esc} from '../ui/views.js';
import {icon} from '../ui/icons.js';
import {area,labels,paths,pathById,progress,belongs,sharedGoals} from './model.js';

const a=(route,title,cls='outline')=>`<a class="${cls}" href="#paths${route?'/'+route:''}">${esc(title)}</a>`;
const back=(route,title)=>a(route,'← '+title,'back');
const action=(key,title,primary=false,attr='')=>`<button class="${primary?'primary':'outline'}" data-c="${key}" ${attr}>${esc(title)}</button>`;
const links=slug=>`<div class="actions">${a('history'+slug,'학습 기록','back')}${a('wrong'+slug,'오답 노트','back')}</div>`;
const ready=t=>t.bucket===2||t.bucket===0;
const jp=s=>/[가-힣]/.test(s)?'':'lang="ja"';

export function sentence(text) {
  const focus=text.match(/【([^】]+)】/u)?.[1];
  return esc(text).replace(/\{([^|{}]+)\|([^{}]+)\}/gu,(_,word,kana)=>
    focus&&word.includes(focus)?word:`<ruby>${word}<rt>${kana}</rt></ruby>`)
    .replace(/【([^】]+)】/gu,'<strong>$1</strong>');
}
export function overview(hist,targets,missing=false) {
  const due=targets.filter(t=>ready(t)&&paths.some(p=>!p.readonly&&belongs(p,t.goal)));
  return `<section class="course paths"><a href="#course" class="back">← 확장 학습</a>
    <div class="section-head"><h1>한자와 급수별 학습</h1>${links('')}</div>
    ${missing?'<p role="alert">사용할 수 없는 단원입니다. 아래에서 과정을 선택하세요.</p>':''}
    <p>어느 과정이든 바로 시작하세요. 단원 평가는 한 과정 안에서 순서대로 열려요.</p>
    <div class="path-list">${paths.map((p,i)=>{
      const units=progress(p,hist.runs),n=units.filter(u=>u.first).length;
      const next=units[n],last=hist.runs.findLast(r=>r.courseId===p.id);
      const count=due.filter(t=>belongs(p,t.goal)).length;
      return `<article class="box pad"><div class="spread"><span class="seal" lang="ja">${['漢','初','進'][i]}</span>
        <span>${n} / ${units.length}단원 통과</span></div><h2>${p.name}</h2>
        <small>${['300자 · 단어 600개','짧은 글에서 사실 찾기','이유와 조건을 연결해 읽기'][i]}</small>
        <progress max="${units.length}" value="${n}" aria-label="${p.name} 진도"></progress>
        <p>${p.readonly?'기록 열람 전용':next?'다음 평가 · '+next.no+' '+next.label:'과정 완료'}</p>
        ${p.readonly?a('history/'+p.slug,'기록 보기'):a(p.slug,'단원 보기  →','primary')}
        <small>${last?'최근 '+last.createdAt.slice(0,10):'시작 전'} · 복습 ${count}개</small>
        ${last&&!p.readonly?a(p.slug+'/'+last.nodeId,'이어하기 · '+last.title.split(' · ').at(-1),'back'):''}</article>`;
    }).join('')}</div>
    <p>중복을 뺀 복습 목표는 ${due.length}개예요. 급수 대비 단원 평가에는 듣기가 없으며 공식 JLPT 점수와 무관해요.</p>
    <a href="#home" class="back">기본 학습으로</a></section>`;
}
function examButton(u,prev,p) {
  return u.open?action('exam',u.active?'기존 평가 종료 후 새로 시작':u.first?'재평가':'단원 평가',false,`data-unit="${u.id}"`):
    `<button disabled class="outline">평가 잠김</button>${a(p.slug+'/'+prev.id,prev.no+'단원 평가 통과 후 열려요','back')}`;
}
export function unitsView(p,units,due) {
  return `<section class="course paths narrow">${back('','과정 목록')}
    <div class="section-head"><h1>${p.name}</h1>${links('/'+p.slug)}</div>
    <div id="notice"></div><div class="actions">${a(p.slug+'/all','전체 단원 자유 연습','primary')}
    ${due.length?action('due','복습 '+due.length+'개'):''}</div>
    <p>${p.kanji?'단어 전체를 읽고 뜻과 표기를 익혀요.':'문자·어휘·문법·독해를 익혀요. 평가는 듣기 제외예요.'} 20문제 중 16개를 맞히면 다음 평가가 열려요.</p>
    <div class="stack">${units.map((u,i)=>`<article class="box path-unit ${u.open&&!u.first?'current':''}">
      <div><a href="#paths/${p.slug}/${u.id}"><b>${u.no}　${u.label}</b> ${icon('next',16)}</a>
      <small>${u.first?'통과 · ':''}${u.best!=null?'최고 '+u.best+'/20':u.goal??'대표 한자 20자 · 단어 40개'}</small></div>
      <div class="actions">${a(p.slug+'/'+u.id,'자유 연습')}${examButton(u,units[i-1],p)}</div></article>`).join('')}</div></section>`;
}

function field(key,title,values,selected) {
  return `<label>${title}<select id="path-${key}">${values.map(([id,label])=>
    `<option value="${esc(id)}" ${String(selected)===String(id)?'selected':''}>${esc(label)}</option>`).join('')}</select></label>`;
}
export function settings(p,units,u,pool,config,n,options,due,helped) {
  const practice=pool.filter(q=>q.form==='P');
  const types=[...new Set(practice.map(q=>q.type))].sort();
  const sound=practice.filter(q=>q.type==='J07');
  const example=practice[0];
  const unit=u?.id??'all';
  return `<section class="course paths narrow">${back(p.slug,p.name)}
    <h1>${u?u.no+' '+u.label:'전체 단원'} · 자유 연습</h1>
    <p>${u?.goal??(p.kanji?'문맥 속에서 단어 전체의 읽기·뜻·표기를 익혀요.':'문자·어휘·문법·독해를 함께 연습해요.')}
    연습 ${practice.length}문제 · 도움 사용 ${helped}회</p>
    <div class="box pad course-form">
      ${field('unit','연습 범위',[['all','전체 단원'],...units.map(x=>[x.id,x.no+' '+x.label])],unit)}
      ${field('type','문제 유형',[['','문자 문제 전체'],...types.map(t=>[t,labels[t]])],config.type)}
      ${field('topic','생활 주제',[['','모든 주제'],...topics.map((t,i)=>[i,t])],config.topic)}
      ${field('count','문제 수',[5,10,20,50].map(v=>[v,v+'문제']),config.count)}
      ${p.kanji?'':`<small class="scope-info">${sound.length?'듣기 '+sound.length+'개 · 유형에서 대화 듣기를 선택하세요.':'검수 음원 준비 중 · 문자 연습은 가능해요.'}</small>`}
      <div class="course-note"><span role="status">${n?'중복을 제외한 '+n+'문제':'조건에 맞는 문제가 없어요.'}</span>
        ${n?action('practice',n+'문제 시작',true):options.map(([key,t])=>action('widen',t,false,'data-key="'+key+'"')).join('')}</div>
    </div>
    <div id="notice"></div>
    ${u?`<h2>단원 평가 · 듣기 제외</h2><p>20문제 중 16개 정답으로 통과해요. 연습은 통과 기록에 반영되지 않아요.</p>
      <div class="actions">${examButton(u,units[+u.no-2],p)}${due.length?action('due','복습 '+due.length+'개'):''}</div>
      <small>${u.best==null?'완료한 평가가 없어요.':'최근 '+u.latest+'/20 · 최고 '+u.best+'/20'}${u.first?' · 첫 통과 '+u.first.slice(0,10):''}</small>`:''}
    ${example?`<h2>예시</h2><p class="path-example" ${jp(example.text)}>${sentence(example.text)}</p>`:''}
    ${p.kanji&&u?`<details class="box pad"><summary>이 단원의 한자와 단어</summary>
    ${practice.filter(q=>q.type==='H02').map(q=>`<p><b lang="ja">${esc(q.focus)}</b>　${esc(q.explain)}</p>`).join('')}</details>`:''}
    ${links('/'+p.slug)}</section>`;
}

function pad() {
  return `<details class="kana-pad"><summary>가나 입력판</summary>
    ${['あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもや　ゆ　よらりるれろわ　を　ん',
    'がぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ','ぁぃぅぇぉゃゅょっーゔゎ'].map(row=>
      `<div>${[...row].map(c=>c==='　'?'<span></span>':`<button lang="ja" data-kana="${c}">${c}</button>`).join('')}</div>`).join('')}
    <div class="actions">${action('erase','한 글자 지우기')}${action('clear','전체 지우기')}</div></details>`;
}

export function question(run,q,i,order) {
  const audio=q.audio?`<div class="course-audio"><button class="primary" data-b="play">음성 재생</button>
    ${action('script','대본으로 공부')}<div id="sound-state" role="status">한 번 끝까지 들으면 답을 고를 수 있어요.</div>
    ${action('replace','문자 문제로 계속')}<br><a href="${import.meta.env.BASE_URL}audio/credits.txt" target="_blank" rel="noopener">합성 음성 · HTS Voice “Mei” © Nagoya Institute of Technology (CC BY 3.0)</a></div>`:'';
  return `<section class="course paths narrow game" data-question="${esc(q.id)}">
    <div class="spread"><h1>${esc(run.title)} · ${run.form==='P'?'연습':'평가'}</h1>
    <button class="plain" data-c="exit">${icon('close',18)} 그만하기</button></div>
    <progress value="${i}" max="${run.ids.length}" aria-label="제출 수"></progress>
    <div class="spread"><b>${i+1} / ${run.ids.length}</b>${labels[q.type]}</div>
    <div class="box paper course-question"><p>${esc(q.prompt)}</p>
      ${audio||`<div class="stimulus sentence" ${jp(q.text)}>${sentence(q.text)}</div>`}
      ${run.form==='P'&&!audio?'<button class="plain" data-c="hint">힌트 보기</button>':''}</div>
    <div id="course-controls" ${audio?'inert':''}>
    ${q.type==='H04'?`<form id="course-answer"><label class="sr" for="course-input">가나 답안</label>
      <input id="course-input" lang="ja" autocomplete="off" maxlength="80" spellcheck="false" placeholder="가나로 입력">
      <button type="submit" class="primary">제출</button></form>${pad()}`:
      `<div class="choices">${order.map((v,j)=>`<button class="box" data-option="${j}"><kbd>${j+1}</kbd><span ${jp(v)}>${esc(v)}</span></button>`).join('')}</div>`}
    </div><div id="notice"></div><div id="course-feedback"></div></section>`;
}

export function note(a,full=true) {
  return `<article class="course-log">${full?`<b>${esc(a.prompt)}</b><p ${jp(a.text)}>${sentence(a.text)}</p>`:''}
    <div class="course-mark ${a.isCorrect?'good':'bad'}"><strong>${a.isCorrect?a.helped?'도움 정답':'정답':'오답'}</strong>
    내 답　<span ${jp(a.answer)}>${esc(a.answer)}</span> · 정답　<b ${jp(a.expected)}>${esc(a.expected)}</b>
    <p>${esc(a.explain)}</p></div></article>`;
}
export function result(p,r,answers,next) {
  const exam=r.mode==='assessment',passed=exam&&r.correct>=16;
  const stats=[...new Set(answers.map(x=>p.kanji?labels[x.type]:area(x.type)))].map(t=>{
    const rows=answers.filter(x=>(p.kanji?labels[x.type]:area(x.type))===t);
    return t+' '+rows.filter(x=>x.isCorrect).length+'/'+rows.length;
  });
  return `<section class="course paths box pad narrow"><small>${esc(r.title)}</small>
    <h1>${exam?passed?next?'단원 통과':'과정 완료':'이번 평가 미통과':'연습 완료'}</h1>
    <div class="course-total">${r.correct} / ${r.submitted}</div><p>${stats.join(' · ')} · 도움 ${r.helped}회</p>
    ${exam?'<p>연습에서 도움 없이 맞히면 오답이 해결돼요. 통과하려면 평가에서 16개 이상 맞혀야 해요.</p>':''}
    <div class="actions">${passed&&next?a(p.slug+'/'+next.id,'다음 단원','primary'):''}
      ${answers.some(x=>!x.isCorrect)?action('missed','틀린 목표 연습',true):''}
      ${action('again',exam?'재평가':'다음 묶음')}${a(p.slug,'단원 목록')}</div>
    <div id="notice"></div><h2>정답과 해설</h2>${answers.map(x=>note(x)).join('')}</section>`;
}

export function journal(kind,p,hist,course,targets) {
  const wrong=kind==='wrong',rows=targets.filter(t=>t.errors&&(!p||belongs(p,t.goal)));
  const nav=`<div class="path-filter">${a(kind,'전체','back')}<a href="#${kind}/course">입문</a>
    ${paths.map(x=>a(kind+'/'+x.slug,x.name,x===p?'primary':'back')).join('')}</div>`;
  const prefix=`<section class="course paths narrow">${back('','과정 목록')}<h1>${wrong?'오답 노트':'학습 기록'}</h1>${nav}`;
  if(wrong) {
    const shared=rows.filter(t=>sharedGoals.includes(t.goal)).length;
    const section=open=>`<h2>${open?'다시 풀기':'해결'}</h2><div class="box list">${rows.filter(t=>t.open===open).map(t=>
      `<details><summary>${esc(t.miss.text||t.miss.prompt)} · ${t.errors}회<small>${pathById(t.miss.source)?.name??'입문'} · ${sharedGoals.includes(t.goal)?'공유 · ':''}${open?'복습 '+t.next:'도움 없이 정답'}</small></summary>${note(t.miss)}</details>`).join('')}</div>`;
    return prefix+`<p>같은 목표를 도움 없이 맞히면 해결돼요. 입문 전용 오답은 입문에서 복습하세요.</p>
      ${p&&!p.readonly&&rows.some(t=>t.open)?action('wrong','오답 연습',true):''}
      ${rows.length?section(true)+section(false):'<p>오답이 없어요.</p>'}
      <div class="actions">${p&&rows.length>shared?action('reset',p.name+' 전용 오답 비우기'):''}
      ${shared?action('shared','공유 오답 '+shared+'개 비우기'):''}</div><div id="notice"></div></section>`;
  }
  const runs=hist.runs.filter(r=>!p||r.courseId===p.id);
  const combined=[...runs,...(p?[]:course.runs)].sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const index=new Map();
  for(const row of hist.answers) {
    if(!index.has(row.runId)) index.set(row.runId,[]);
    index.get(row.runId).push(row);
  }
  return prefix+`<p>최근 회차 50개 · 진행 중인 평가에서는 제출 수만 표시해요.</p><div class="box list">
    ${combined.slice(0,50).map(r=>{
      if(!r.courseId) return `<div class="row"><a href="#history/course">입문 · ${esc(r.title)} · ${r.submitted}문제</a></div>`;
      const hidden=!r.reason&&r.mode==='assessment';
      return `<details><summary>${esc(r.title)} · ${r.form==='P'?'연습':'평가'} · ${r.archive?'열람 전용':r.reason==='complete'?'완료':r.reason?'중단':'미완료'}
       <small>${esc(r.createdAt.slice(0,10))} · 제출 ${r.submitted}개 ${hidden?'':'· 정답 '+r.correct+'개 · 도움 '+r.helped+'회'}</small></summary>
       ${hidden?a(pathById(r.courseId).slug+'/'+r.nodeId,'단원 안내'):(index.get(r.runId)??[]).map(x=>note(x)).join('')}</details>`;
    }).join('')}</div></section>`;
}
