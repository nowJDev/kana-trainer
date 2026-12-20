// 참고 자료, 질문과 학습 기록 관리 화면을 구성한다.
import data from '../data/content.json' with { type: 'json' };
import { unlocked, wrongRows } from '../core/stats.js';
import { preference } from './theme.js';
import { icon } from './icons.js';
import { comparison } from '../paths/model.js';
import { esc } from './views.js';

const tabs = {hiragana:'히라가나', katakana:'가타카나', particle:'조사와 문형', original:'원문'};
const areas = {basic:'기본', voiced:'탁음·반탁음', combo:'작은 글자 조합',
  reading:'읽기 예시', sokuon:'촉음 예시', pairs:'헷갈리는 문자'};
export function route(path) {
  const [,name,part] = path.split('/');
  const tab = Object.hasOwn(tabs,name) ? name : 'hiragana';
  const area = Object.hasOwn(areas,part) ? part : 'basic';
  return {tab,area};
}

function chart(items,level) {
  const rows = [];
  // 요음은 a·u·o 열에 놓고 야행·와행과 ん의 빈 칸을 보존한다.
  const pattern = level===1 ? ['11111','11111','11111','11111','11111','11111','11111','10101','11111','10001','10000']
    : Array(level===2?5:11).fill(level===2?'11111':'10101');
  let cursor = 0;
  for (const mask of pattern) {
    rows.push([...mask].map(bit=>{
      if(bit==='0') return '<span aria-hidden="true"></span>';
      const i = items[cursor++];
      return `<span><b lang="ja">${esc(i.text)}</b>${esc(i.romaji)}</span>`;
    }).join(''));
  }
  const half = Math.floor(rows.length/2);
  return `<div class="chart">${[rows.slice(0,half),rows.slice(half)].map(group=>
    `<div class="box kana-grid">${group.join('')}</div>`).join('')}</div>`;
}

export function reference(tab, raw, area='basic') {
  const heading = `<h1 id="reference-top" tabindex="-1">참고 자료</h1><div class="tabs">${Object.entries(tabs).map(([key,title]) =>
    `<a href="#reference/${key}" data-tab="${key}" ${tab===key?'aria-current="page"':''}>${title}</a>`).join('')}</div>`;
  if (tab==='original') return heading + (raw==null ?
    '<p role="alert">원문을 열 수 없어요. 연결 상태를 확인해 주세요.</p><a href="#reference/original" class="outline">다시 시도</a>'
    : `<pre class="box">${esc(raw)}</pre>`);
  if (tab==='particle') return heading + `<div class="box list">${data.items.filter(i=>i.kind==='particle').map(i=>
    `<details><summary><b lang="ja">${esc(i.text)}</b> &nbsp; ${esc(i.reading)} · ${esc(i.meaning)}</summary>
    <p>${esc(i.note)}</p>${i.examples.map(e=>`<p lang="ja">${esc(e)}</p>`).join('')}</details>`).join('')}</div>
    <h2>기본 문형</h2><section class="box pad">${data.items.filter(i=>i.kind==='pattern').map(i =>
      `<p lang="ja">${esc(i.text)}</p>`).join('')}</section>`;
  const items = data.items.filter(i=>i.script===tab);
  const examples = key => `<div class="box list">${items.filter(i=>i.payload[key]).map(i=>
    `<div class="row"><b lang="ja">${esc(i.text)}</b><span>${esc(i.romaji)} · ${esc(i.reading)}</span><span>${esc(i.meaning)}</span></div>`).join('')}</div>`;
  const parts = [1,2,3].map(n=>chart(items.filter(i=>i.kind==='kana' && i.level===n),n));
  parts.push(examples('reading_example'),examples('sokuon_example'),
    `<div class="box list">${data.relations.filter(r=>r.script===tab).map(r=>
      `<div class="row"><b lang="ja">${esc(r.left_text)} / ${esc(r.right_text)}</b><span>${esc(r.note)}</span></div>`).join('')}</div>`);
  return heading + `<label class="jump">구역 이동 <select id="jump" data-script="${tab}">
    ${Object.entries(areas).map(([key,label])=>`<option value="${key}" ${area===key?'selected':''}>${label}</option>`).join('')}
    </select></label>` + Object.entries(areas).map(([key,label],i)=>
      `<section><div class="section-head sub"><h2 tabindex="-1" id="${key}">${label}${i===0?' 46자':''}</h2>
      <a href="#reference/${tab}/basic">맨 위로 ${icon('next',16)}</a></div>${parts[i]}</section>`).join('');
}

const questions = ['し는 어떻게 읽어?', 'ねこ 뜻 알려줘', 'は 조사 설명', '조사 に 예문', 'シ와 ツ 차이',
  '이번 주 히라가나 오답 5개', '오늘 정답률', '히라가나 열린 레벨 알려줘', '도움말'];
const chips = list => `<div class="chips">${list.map(question=>`<button data-ask="${esc(question)}">${esc(question)}</button>`).join('')}</div>`;
export function chat() {
  return `<section class="narrow"><h1>학습 질문</h1>
    <p>기본 학습 자료와 이 브라우저의 기본 학습 기록에서 답을 찾아요. 한 번에 한 가지씩 물어보세요.</p>
    <label for="question">질문 내용</label><form id="ask"><input id="question" name="question" maxlength="2000" required aria-label="학습 질문" placeholder="예) 오늘 단어 뜻 정답률 알려줘…" autocomplete="off">
    <button class="primary" aria-label="질문하기">${icon('send',18)} 질문</button></form>
    <div id="response" aria-live="polite"></div><h2>자료 찾기</h2>${chips(questions.slice(0,5))}
    <h2>내 기록</h2>${chips(questions.slice(5,8))}${chips(questions.slice(8))}</section>`;
}

export function response(result) {
  const sources = [...new Set(result.sources.map(s=>s.label).filter(Boolean))];
  return `<article class="box pad"><div class="answer-text">${esc(result.answer)}</div>
    ${sources.length?`<small>출처 · ${esc(sources.join(' · '))}</small>`:''}
    ${result.suggestions.length?chips(result.suggestions):''}
    <button class="plain" id="reask">다시 묻기</button></article>`;
}

export function settings(font, blocked) {
  return `<section class="narrow settings"><h1>설정</h1>
    <div class="box pad">
      <fieldset><legend>화면 모드</legend><div class="theme-options">
        ${[['system','기기 설정'],['light','라이트'],['dark','다크']].map(([mode,label])=>
          `<label><input type="radio" name="theme" value="${mode}" ${mode===preference()?'checked':''}>
          <span>${icon('check',16)}${label}</span></label>`).join('')}
      </div></fieldset>
      <small>선택한 모드는 이 브라우저에 저장돼요.</small><div id="theme-warning" role="status"></div>
    </div>
    <div class="box pad"><div class="spread"><strong>학습 글자 크기</strong>
      <div class="actions"><button class="outline" data-size="-2" ${font<=12?'disabled':''} aria-label="글자 줄이기">A−</button>
      <output id="size">${font}</output><button class="outline" data-size="2" ${font>=72?'disabled':''} aria-label="글자 키우기">A+</button></div></div>
      <div class="sample" lang="ja">あいう · アイウ</div><div id="size-warning" role="status"></div></div>
    <h2>학습 기록 관리</h2><div class="box pad">
    <p>기록은 이 기기의 현재 브라우저에 저장돼요. 기기를 바꾸거나 사이트 데이터를 지우기 전에 백업하세요.</p>
    <button class="primary" id="backup-all" ${blocked?'disabled':''}>${icon('backup')} 전체 백업 저장</button>
    <div id="parts"></div><small>기본·입문·한자·N5·N4 기록을 함께 저장합니다. 32 MiB를 넘으면 나눠 저장해요.</small>
    <button class="outline" id="backup" ${blocked?'disabled':''}>${icon('backup')} 기본 학습 JSON 백업 저장 · 확장 제외</button>
    <small>파일에는 제출한 답안이 들어 있습니다. 안전한 곳에 보관하세요.</small><hr>
    <h3>기록 가져오기</h3>
    <p>Windows 앱을 닫고 복사한 <code>learning.db</code> 또는 웹 백업을 선택하세요. 구형 오답·이력 JSON은 두 파일을 함께 선택할 수 있어요.</p>
    <label class="outline file">${icon('import')} 파일 선택<input type="file" id="files" accept=".db,.json,.sqlite,.sqlite3" multiple ${blocked?'disabled':''}></label>
    <small>최대 32 MiB · 기기 안에서만 처리합니다.</small>
    <label class="outline file">${icon('import')} 분할 백업 전체 선택<input type="file" id="split-files" accept=".json" multiple ${blocked?'disabled':''}></label>
    <p class="caution">전체 v3는 기본·입문·한자·N5·N4, v2는 기본과 입문을 교체해요. Windows와 v1은 기본만 바꿔요.</p>
    <div id="import-preview" aria-live="polite"></div></div></section>`;
}

export function hasRecords(s) {
  return !!(s.sessions.length || s.attempts.length || s.legacyWrong.length);
}

export function compare(current, parsed, course, paths) {
  const fields = s => [s.sessions.length, s.attempts.length, s.legacyWrong.reduce((a,i)=>a+i.count,0),
    wrongRows(s,{questionKind:'reading'}).length,...['hiragana','katakana'].map(k=>'Lv. '+unlocked(s.sessions,k))];
  const before = fields(current);
  const after = fields(parsed.snapshot);
  const populated = hasRecords(current) || !!(parsed.course && course?.runs.length || parsed.paths && paths?.runs.length);
  const disabled = populated && (parsed.partial || (!hasRecords(parsed.snapshot) && !parsed.course?.runs.length && !parsed.paths?.runs.length));
  return `<hr><h3>가져오기 미리보기</h3><table><thead><tr><th>항목</th><th>현재</th><th>교체 후</th></tr></thead>
    <tbody>${['완료한 학습','제출 답안','날짜 없는 오답','읽기 복습','히라가나','가타카나'].map((name,i)=>
      `<tr><th>${name}</th><td>${before[i]}</td><td>${after[i]}</td></tr>`).join('')}
      ${course?`<tr><th>입문 회차</th><td>${course.runs.length}</td><td>${(parsed.course??course).runs.length}</td></tr>
      <tr><th>입문 답안</th><td>${course.answers.length}</td><td>${(parsed.course??course).answers.length}</td></tr>`:''}
      ${paths?comparison(paths,parsed.paths).map(({name,current,next})=>`<tr><th>${name} 회차</th><td>${current.runs}</td><td>${next.runs}</td></tr>
      <tr><th>${name} 답안</th><td>${current.answers}</td><td>${next.answers}</td></tr>`).join(''):''}</tbody></table>
      <p>${parsed.paths?'기본·입문·한자·N5·N4를 모두 교체합니다.':parsed.course?'기본·입문만 교체하고 한자·N5·N4를 유지합니다.':'확장 기록은 그대로 유지됩니다.'}</p>
      <div id="restore-parts"></div>
    ${parsed.warnings.map(w=>`<p>${esc(w)}</p>`).join('')}
    ${disabled?'<p role="alert">기존 기록이 있어 빈 파일이나 구형 JSON 한 종류만으로 교체할 수 없습니다.</p>': populated?
      '<p class="bad">선택한 영역의 기존 기록을 교체합니다. 백업 이후에 푼 문제도 사라집니다.</p><button class="outline" id="before-restore">현재 기록 먼저 백업</button>':''}
    <div class="actions"><button class="plain" id="cancel-import">취소</button>
    <button id="restore" class="primary" ${populated?'disabled':''}>기록 가져오기</button></div>`;
}
