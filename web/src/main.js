// 학습 화면 전환과 답안 저장, 질문 및 백업 복원을 연결한다.
import { openStore } from './storage/db.js';
import { parseFiles, exportBackup } from './import/files.js';
import { ask } from './chat/ask.js';
import { prepare, grade, progress } from './core/quiz.js';
import { unlocked } from './core/stats.js';
import * as view from './ui/views.js';
import * as library from './ui/library.js';

const $ = selector => document.querySelector(selector);
const app = $('#app');
const dialog = $('dialog');
const { esc } = view;
const fontKey = 'kana-trainer:display:v1';
const clamp = n => Math.max(12, Math.min(n, 72));
let font = 24;
try { font = clamp(Number(localStorage.getItem(fontKey)) || 24); } catch { /* 현재 탭의 기본값 유지 */ }
document.documentElement.style.setProperty('--size', font+'px');

let store, snapshot, run, mode, pending, preview, lastResult;
let section = 'home';
let busy = false;
let original;
const stamp = d => new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,19);
const setStatus = text => { $('#status').textContent = text; };
function showError(error, target = $('#notice') || app) {
  target.querySelector('[role=alert]')?.remove();
  target.insertAdjacentHTML('afterbegin', `<p role="alert">${esc(error.message)}</p>`);
}

function confirmAction(title, description, id, label, action) {
  dialog.innerHTML = `<h2 id="dialog-title">${title}</h2><p>${description}</p>
    <div class="actions"><button class="outline" autofocus>취소</button>
    <button class="primary" id="${id}">${label}</button></div>`;
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.querySelector('#'+id).onclick = () => { dialog.close(); guarded(action); };
  dialog.showModal();
}

async function guarded(action) {
  if (busy) return;
  busy = true;
  try { await action(); }
  catch (error) { showError(error); }
  finally { busy = false; }
}

function paint(html, focus = true) {
  app.innerHTML = html;
  if (focus) {
    app.focus({ preventScroll: true });
    window.scrollTo(0,0);
  }
}

async function openSection(key, push = true) {
  section = Object.hasOwn(view.names,key) ? key : 'home';
  if (push && location.hash !== '#'+section) history.pushState(null, '', '#'+section);
  run = mode = pending = preview = lastResult = null;
  document.title = view.names[section] + ' · Kana Trainer';
  // 이전 화면에서 새 경로의 동작이 실행되지 않도록 읽기 중에는 탐색을 잠근다.
  $('header').inert = app.inert = true;
  let failure;
  try {
    store ??= await openStore();
    snapshot = await store.snapshot();
  } catch (error) {
    failure = error;
    store?.close();
    store = snapshot = null;
  }
  $('header').innerHTML = view.navigation(section);
  $('header').inert = app.inert = false;
  const warning = failure ? `<p role="alert">${esc(failure.message)} <button id="retry" class="outline">다시 시도</button></p>` : '';
  const screens = {
    home: () => view.home(snapshot,stamp(new Date()).slice(0,10)),
    history: () => view.history(snapshot),
    wrong: () => view.wrong(snapshot),
    chat: library.chat,
    reference: () => library.reference('hiragana'),
    settings: () => library.settings(font,!store),
  };
  const blocked = failure && ['home','wrong','history'].includes(section);
  paint(warning + (blocked ? '<p>참고 자료와 자료에 대한 질문은 계속 이용할 수 있습니다.</p>' : screens[section]()));
}

function navigate(key, push = true) {
  if (run) {
    confirmAction('연습을 그만할까요?',`제출한 답안 ${run.index}개는 남고, 이번 회차는 완료 기록에서 제외됩니다.`,
      'leave','그만하기',()=>openSection(key,push));
  } else guarded(()=>openSection(key,push));
}

function begin(selected, level) {
  const script = ['hiragana','katakana'].includes(selected) ? selected : '';
  const setup = prepare(script?'romaji':selected,script,level,snapshot);
  if (!setup.questions.length) throw new Error('연습할 문제가 없습니다.');
  run = { ...setup, selected, levelMode:level ? selected : null, runId:crypto.randomUUID(),
    correct:0, streak:0, bestStreak:0, index:0, generation:snapshot.generation };
  paint(view.quiz(run));
  $('#romaji')?.focus();
}

async function submit(value) {
  if (!run) return;
  const q = run.questions[run.index];
  const marked = grade(q, value);
  const state = progress(run,marked.isCorrect);
  const number = run.index + 1;
  const finished = number === run.questions.length || state.lives === 0;
  const now = new Date();
  const shared = {runId:run.runId,mode:run.mode,createdAt:stamp(now)};
  const attempt = {
    ...shared, submissionId:run.runId+':'+number, number, itemId:q.itemId, symbol:q.symbol,
    expected:q.expected, questionKind:q.questionKind, script:q.script, answer:marked.answer,
    isCorrect:marked.isCorrect, offset:-now.getTimezoneOffset(),
  };
  const session = finished ? {...shared,title:run.title,script:run.script,correct:state.correct,questions:run.questions.length} : null;
  const input = $('#romaji');
  if (input) input.readOnly = true;
  try {
    await store.submit(attempt, session, run.generation);
  } catch (error) {
    if (input) input.readOnly = false;
    $('#notice').innerHTML = `<p role="alert">${esc(error.message)} 답안이 저장되지 않았습니다.</p>
      ${error.code==='CONFLICT'?'':'<button id="resubmit" class="outline">다시 저장</button>'}`;
    pending = value;
    return;
  }
  pending = null;
  const last = {...marked,symbol:q.symbol,after:q.after};
  Object.assign(run,state,{index:number,last});
  const message = (marked.isCorrect?'정답. ':'오답. 정답은 ')+marked.correctLabel+'. '+(q.after || '');
  if (finished) {
    lastResult = run;
    run = null;
    const oldLevel = unlocked(snapshot.sessions,session.script);
    const newLevel = unlocked([...snapshot.sessions,session],session.script);
    paint(view.result(lastResult, newLevel>oldLevel ? newLevel : null));
  } else {
    // 모바일 키보드가 매 문제마다 닫히지 않도록 기존 입력 요소와 폼을 유지한다.
    const next = view.quiz(run);
    if (input) {
      const fragment = document.createElement('template');
      fragment.innerHTML = next;
      const game = $('.game');
      const form = $('#answer');
      while (game.firstElementChild !== form) game.firstElementChild.remove();
      while (game.lastElementChild !== form) game.lastElementChild.remove();
      const elements = [...fragment.content.querySelector('.game').children];
      const split = elements.findIndex(node => node.id==='answer');
      form.before(...elements.slice(0,split));
      form.after(...elements.slice(split+1));
      input.value = '';
      input.readOnly = false;
      input.focus();
    } else {
      paint(next,false);
      $('[data-pick]')?.focus({preventScroll:true});
    }
  }
  setStatus(message + (run ? '다음 문제 '+run.questions[number].prompt : '학습 종료'));
}

function saveBackup(data) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([exportBackup(data)],{type:'application/json'}));
  link.download = 'kana-trainer-'+stamp(new Date()).replaceAll(':','-')+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

async function loadFiles(input) {
  const target = $('#import-preview');
  const files = [...input.files];
  input.value = '';
  preview = null;
  if (!files.length) { target.replaceChildren(); return; }
  target.textContent = '파일을 확인하고 있습니다.';
  try {
    const parsed = await parseFiles(files);
    const current = await store.snapshot();
    preview = {parsed,current};
    target.innerHTML = library.compare(current,parsed);
  } catch (error) {
    target.replaceChildren();
    showError(error,target);
  }
}

async function askQuestion(message) {
  $('#question').value = message;
  try { snapshot = await store?.snapshot() ?? null; } catch { snapshot = null; }
  $('#response').innerHTML = library.response(ask(message,snapshot));
}

async function handle(button) {
  const {level,mode:selected,pick,tab,ask:example,size} = button.dataset;
  if (selected) {
    snapshot = await store.snapshot();
    if (['hiragana','katakana','choice','matching'].includes(selected)) {
      mode = selected;
      paint(view.levels(mode,snapshot.sessions));
    } else begin(selected);
  } else if (level) begin(mode,Number(level));
  else if (pick) await submit(pick);
  else if (example) await askQuestion(example);
  else if (tab) {
    if (tab==='original') original ??= (await import('../../일본어.md?raw')).default;
    paint(library.reference(tab,original),false);
    $('[aria-pressed=true]').focus({preventScroll:true});
  } else if (size) {
    font = clamp(font+Number(size));
    document.documentElement.style.setProperty('--size',font+'px');
    $('#size').textContent = font;
    try { localStorage.setItem(fontKey,String(font)); }
    catch { $('#size-warning').textContent = '글자 크기는 이 탭에만 적용됩니다.'; }
  } else switch (button.id) {
    case 'again':
      snapshot = await store.snapshot();
      begin(lastResult.selected,lastResult.level);
      break;
    case 'exit': navigate(section); break;
    case 'retry': await openSection(section,false); break;
    case 'resubmit': await submit(pending); break;
    case 'clear':
      confirmAction('오답을 초기화할까요?', '오답 목록과 복습 대상이 비워집니다. 제출 통계와 학습 기록은 남습니다.',
        'confirm-clear','초기화',async()=>{
          await store.clearWrong(snapshot.generation,snapshot.revision);
          await openSection('wrong',false);
        });
      break;
    case 'backup': saveBackup(await store.snapshot()); break;
    case 'before-restore':
      saveBackup(preview.current);
      $('#restore').disabled = false;
      button.textContent = '백업 다시 저장';
      break;
    case 'cancel-import':
      preview = null;
      $('#import-preview').replaceChildren();
      break;
    case 'restore':
      confirmAction('기록을 가져올까요?',library.hasRecords(preview.current)
        ? '백업 파일을 저장했는지 확인하세요. 현재 학습 기록은 모두 교체됩니다.' : '미리보기의 학습 기록을 이 브라우저에 저장합니다.',
      'confirm-restore','가져오기',async()=>{
        const {parsed,current} = preview;
        const target = $('#import-preview');
        target.inert = true;
        const note = document.createElement('p');
        note.setAttribute('role','status');
        note.textContent = '기록을 저장하고 있어요. 완료될 때까지 이 탭을 열어 두세요.';
        target.before(note);
        try { await store.restore(parsed,current.generation,current.revision); }
        finally { target.inert = false; note.remove(); }
        await openSection('history');
        setStatus('기록을 가져왔습니다.');
      });
      break;
  }
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    if (!busy) navigate(link.hash.slice(1));
    return;
  }
  const button = event.target.closest('main button:not([type=submit])');
  if (!button || button.form || event.detail>1 && button.dataset.pick) return;
  guarded(()=>handle(button));
});
app.addEventListener('change',event=>{
  if (event.target.id==='files') guarded(()=>loadFiles(event.target));
});
app.addEventListener('submit',event=>{
  event.preventDefault();
  if (event.target.id==='answer') guarded(()=>submit($('#romaji').value));
  if (event.target.id==='ask') guarded(()=>askQuestion($('#question').value));
});
document.addEventListener('keydown',event=>{
  if (event.isComposing || event.keyCode===229 || event.repeat && event.key==='Enter') {
    if (event.key==='Enter') event.preventDefault();
    return;
  }
  if (dialog.open || event.ctrlKey || event.metaKey || event.altKey || event.repeat || busy) return;
  if (event.key==='Escape' && (run || mode || lastResult)) {
    event.preventDefault();
    navigate(section);
  }
  if (run?.questions[run.index]?.choices && /^[1-4]$/.test(event.key)) guarded(()=>submit(event.key));
});
window.addEventListener('popstate',()=>{
  const key = location.hash.slice(1) || 'home';
  if (busy || dialog.open || run) history.replaceState(null,'','#'+section);
  if (!busy && !dialog.open) navigate(key,!!run);
});
guarded(()=>openSection(location.hash.slice(1),false));
