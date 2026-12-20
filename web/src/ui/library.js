// 참고 자료, 질문과 학습 기록 관리 화면을 구성한다.
import data from '../data/content.json' with { type: 'json' };
import { unlocked, wrongRows } from '../core/stats.js';
import { icon } from './icons.js';
import { esc } from './views.js';

const tabs = {hiragana:'히라가나', katakana:'가타카나', particle:'조사와 문형', original:'원문'};
export function reference(tab, raw) {
  const heading = `<h1>참고 자료</h1><div class="tabs">${Object.entries(tabs).map(([key,title]) =>
    `<button data-tab="${key}" aria-pressed="${tab===key}">${title}</button>`).join('')}</div>`;
  if (tab==='original') return heading + `<pre class="box">${esc(raw)}</pre>`;
  if (tab==='particle') return heading + `<div class="box list">${data.items.filter(i=>i.kind==='particle').map(i=>
    `<details><summary><b lang="ja">${esc(i.text)}</b> &nbsp; ${esc(i.reading)} · ${esc(i.meaning)}</summary>
    <p>${esc(i.note)}</p>${i.examples.map(e=>`<p lang="ja">${esc(e)}</p>`).join('')}</details>`).join('')}</div>
    <h2>기본 문형</h2><section class="box pad">${data.items.filter(i=>i.kind==='pattern').map(i =>
      `<p lang="ja">${esc(i.text)}</p>`).join('')}</section>`;
  const items = data.items.filter(i=>i.script===tab);
  const examples = (key, label) => `<h2>${label}</h2><div class="box list">${items.filter(i=>i.payload[key]).map(i=>
    `<div class="row"><b lang="ja">${esc(i.text)}</b><span>${esc(i.romaji)} · ${esc(i.reading)}</span>${esc(i.meaning)}</div>`).join('')}</div>`;
  return heading + ['기본','탁음·반탁음','작은 글자 조합'].map((title,n)=>
    `<h2>${title}</h2><div class="kana-grid">${items.filter(i=>i.level===n+1).map(i=>
      `<span class="box"><b lang="ja">${i.text}</b>${i.romaji}</span>`).join('')}</div>`).join('')
    + examples('reading_example','읽기 예시')+examples('sokuon_example','촉음 예시')
    + `<h2>헷갈리는 문자</h2><div class="box list">${data.relations.filter(r=>r.script===tab).map(r=>
      `<div class="row"><b lang="ja">${r.left_text} / ${r.right_text}</b>${esc(r.note)}</div>`).join('')}</div>`;
}

const questions = ['し는 어떻게 읽어?', 'ねこ 뜻 알려줘', 'は 조사 설명', '조사 に 예문', 'シ와 ツ 차이',
  '이번 주 히라가나 오답 5개', '오늘 정답률', '히라가나 열린 레벨 알려줘', '도움말'];
const chips = list => `<div class="chips">${list.map(question=>`<button data-ask="${esc(question)}">${esc(question)}</button>`).join('')}</div>`;
export function chat() {
  return `<section class="narrow"><h1>학습 질문</h1>
    <p>등록된 자료와 이 브라우저의 학습 기록에서 답을 찾아요. 한 번에 한 가지씩 물어보세요.</p>
    <form id="ask"><input id="question" maxlength="2000" required aria-label="학습 질문" placeholder="예) 오늘 단어 뜻 정답률 알려줘" autocomplete="off">
    <button class="primary" aria-label="질문하기">${icon('send')}</button></form>
    <div id="response" aria-live="polite"></div><h2>질문 예시</h2>${chips(questions)}</section>`;
}

export function response(result) {
  const sources = [...new Set(result.sources.map(s=>s.label).filter(Boolean))];
  return `<article class="box pad"><div class="answer-text">${esc(result.answer)}</div>
    ${sources.length?`<small>출처 · ${esc(sources.join(' · '))}</small>`:''}
    ${result.suggestions.length?chips(result.suggestions):''}</article>`;
}

export function settings(font, blocked) {
  return `<section class="narrow"><h1>설정</h1>
    <div class="box pad"><div class="spread"><strong>학습 글자 크기</strong>
      <div class="actions"><button class="outline" data-size="-2" aria-label="글자 줄이기">A−</button>
      <output id="size">${font}</output><button class="outline" data-size="2" aria-label="글자 키우기">A+</button></div></div>
      <div class="sample" lang="ja">あいう · アイウ</div><div id="size-warning"></div></div>
    <h2>학습 기록 관리</h2><div class="box pad">
    <p>기록은 이 기기의 현재 브라우저에 저장돼요. 기기를 바꾸거나 사이트 데이터를 지우기 전에 백업하세요.</p>
    <button class="outline" id="backup" ${blocked?'disabled':''}>${icon('backup')} JSON 백업 저장</button>
    <small>파일에는 제출한 답안이 들어 있습니다. 안전한 곳에 보관하세요.</small><hr>
    <h3>기록 가져오기</h3>
    <p>Windows 앱을 닫고 복사한 <code>learning.db</code> 또는 웹 백업을 선택하세요. 구형 오답·이력 JSON은 두 파일을 함께 선택할 수 있어요.</p>
    <label class="outline file">${icon('import')} 파일 선택<input type="file" id="files" accept=".db,.json,.sqlite,.sqlite3" multiple ${blocked?'disabled':''}></label>
    <small>최대 32MB · 기기 안에서만 처리합니다. 기존 기록과 합치지 않고 교체합니다.</small>
    <div id="import-preview"></div></div></section>`;
}

export function hasRecords(s) {
  return !!(s.sessions.length || s.attempts.length || s.legacyWrong.length);
}

export function compare(current, parsed) {
  const fields = s => [s.sessions.length, s.attempts.length, s.legacyWrong.reduce((a,i)=>a+i.count,0),
    wrongRows(s,{questionKind:'reading'}).length,...['hiragana','katakana'].map(k=>'Lv. '+unlocked(s.sessions,k))];
  const before = fields(current);
  const after = fields(parsed.snapshot);
  const populated = hasRecords(current);
  const disabled = populated && (parsed.partial || !hasRecords(parsed.snapshot));
  return `<hr><h3>가져오기 미리보기</h3><table><thead><tr><th>항목</th><th>현재</th><th>교체 후</th></tr></thead>
    <tbody>${['완료한 학습','제출 답안','날짜 없는 오답','읽기 복습','히라가나','가타카나'].map((name,i)=>
      `<tr><th>${name}</th><td>${before[i]}</td><td>${after[i]}</td></tr>`).join('')}</tbody></table>
    ${parsed.warnings.map(w=>`<p>${esc(w)}</p>`).join('')}
    ${disabled?'<p role="alert">기존 기록이 있어 빈 파일이나 구형 JSON 한 종류만으로 교체할 수 없습니다.</p>': populated?
      '<p class="bad">현재 기록 전체가 선택한 파일의 내용으로 교체됩니다. 백업 이후에 푼 문제도 사라집니다.</p><button class="outline" id="before-restore">현재 기록 먼저 백업</button>':''}
    <div class="actions"><button class="plain" id="cancel-import">취소</button>
    <button id="restore" class="primary" ${populated?'disabled':''}>기록 가져오기</button></div>`;
}
