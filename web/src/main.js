// 학습 화면 전환과 답안 저장, 질문 및 백업 복원을 연결한다.
import { selectTheme } from './ui/theme.js';
import { rebase } from './storage/path-db.js';
import { comparison } from './paths/model.js';
import { learning } from './paths/records.js';
import { openStore } from './storage/db.js';
import { parseFiles, exportBackup, exportCourseBackup } from './import/files.js';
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

let course, store, snapshot, run, mode, pending, preview, lastResult;
let section = 'home';
let busy = false;
let original, entry, pendingNavigation;
let route = 'home';
history.scrollRestoration = 'manual';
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
  finally {
    busy = false;
    if (pendingNavigation) {
      const {key,scroll} = pendingNavigation;
      pendingNavigation = null;
      await guarded(()=>openSection(key,false,scroll));
    }
  }
}

function paint(html, focus = true) {
  $('header').hidden = !!run;
  $('.skip').hidden = !!run;
  app.innerHTML = html;
  if (focus) {
    app.focus({ preventScroll: true });
    window.scrollTo(0,0);
  }
}

async function openSection(key, push = true, restoreScroll = null) {
  course?.stop();
  course=null;
  const pathRoute=/^paths(?:\/|$)/.test(key);
  const extension=pathRoute||['course','history/course','wrong/course'].includes(key);
  const base = key.split('/')[0];
  section = Object.hasOwn(view.names,base) ? base : 'home';
  const {tab,area} = library.route(key);
  route = extension ? key : section==='reference' && key.includes('/') ? 'reference/'+tab+
    (['hiragana','katakana'].includes(tab) && key.split('/')[2] ? '/'+area : '') : section;
  if (push && location.hash !== '#'+route) {
    history.replaceState({scroll:window.scrollY},'');
    history.pushState(null, '', '#'+route);
  }
  entry = null;
  run = mode = pending = preview = lastResult = null;
  document.title = (extension?'확장 학습':view.names[section]) + ' · Kana Trainer';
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
  if (section==='reference' && tab==='original') {
    try { original ??= (await import('../../일본어.md?raw')).default; }
    catch { original = null; }
  }
  function ready() {
    $('header').innerHTML = view.navigation(section);
    $('header').inert = app.inert = false;
  }
  if (extension && !failure) {
    try {
      const {createCourse}=pathRoute?await import('./paths/trainer.js'):await import('./course/app.js');
      setStatus('');
      course=createCourse({store,paint,guarded,confirmAction,openSection,stamp,setStatus});
      await course.open(route,snapshot.sessions);
      ready();
      if (restoreScroll!=null) window.scrollTo(0,restoreScroll);
      return;
    } catch (error) {
      course=null;
      ready();
      paint('<p role="alert">'+esc(error.message)+'</p><a href="#home" class="outline">기본 학습</a> <button class="primary" id="retry">다시 시도</button>');
      return;
    }
  }
  const date=stamp(new Date()).slice(0,10);
  const info=section==='home' && store ? await store.courseSummary(date).catch(()=>null) : null;
  ready();
  const warning = failure ? `<p role="alert">${esc(failure.message)} <button id="retry" class="outline">다시 시도</button></p>` : '';
  const screens = {
    home: () => view.home(snapshot,date,info),
    history: () => view.history(snapshot),
    wrong: () => view.wrong(snapshot),
    chat: library.chat,
    reference: () => library.reference(tab,original,area),
    settings: () => library.settings(font,!store),
  };
  const blocked = failure && ['home','wrong','history'].includes(section);
  paint(warning + (blocked ? '<p>참고 자료와 자료에 대한 질문은 계속 이용할 수 있습니다.</p>' : screens[section]()));
  if (restoreScroll!=null) window.scrollTo(0,restoreScroll);
  else if (section==='reference' && $('#jump') && area!=='basic') {
    $('#'+area).focus({preventScroll:true});
    $('#'+area).scrollIntoView();
  }
}

function navigate(key, push = true) {
  if (course?.active) return guarded(course.exit);
  if (run) {
    confirmAction('연습을 그만할까요?',`제출한 답안 ${run.index}개는 남고, 이번 회차는 완료 기록에서 제외됩니다.`,
      'leave','그만하기',returnToEntry);
  } else guarded(()=>openSection(key,push));
}

async function returnToEntry() {
  const start = entry;
  await openSection(section,false);
  if (!store || !start) return;
  if (start.mode) {
    mode = start.mode;
    paint(view.levels(mode,snapshot.sessions));
  }
  const target = $(start.selector);
  if (target && !target.disabled) target.focus();
  else {
    const heading = $('main h1');
    if (heading) {
      heading.tabIndex = -1;
      heading.focus();
    }
  }
}

async function startRun(selected,level,source) {
  snapshot = await store.snapshot();
  if (source?.dataset.quick && unlocked(snapshot.sessions,selected)!==level) {
    await openSection('home',false);
    showError(new Error('열린 단계가 바뀌었어요. 다시 선택해 주세요.'));
    return;
  }
  const script = ['hiragana','katakana'].includes(selected) ? selected : '';
  const setup = prepare(script?'romaji':selected,script,level,snapshot);
  if (!setup.questions.length) {
    await openSection('wrong');
    setStatus('현재 읽기 복습 대상이 없습니다.');
    return;
  }
  if (source) {
    const attr = source.dataset.quick ? 'quick' : source.dataset.level ? 'level' : 'mode';
    entry = {mode:attr==='level'?selected:null, selector:'[data-'+attr+'="'+source.dataset[attr]+'"]'};
  }
  // 연속 회차는 시작할 때 만든 탐색 항목 하나를 공유한다.
  if (source && !history.state?.exercise) history.pushState({exercise:true},'','#'+section);
  else history.replaceState({exercise:true},'','#'+section);
  run = { ...setup, selected, levelMode:level ? selected : null, runId:crypto.randomUUID(),
    correct:0, streak:0, bestStreak:0, index:0, generation:snapshot.generation };
  paint(view.quiz(run));
  $('#romaji')?.focus();
  if (!$('#romaji')) setStatus(run.title+' 첫 문제 '+setup.questions[0].prompt);
}

async function submit(value) {
  if (!run || $('#restart')) return;
  const q = run.questions[run.index];
  let marked;
  try { marked = grade(q, value); }
  catch (error) {
    showError(error);
    $('#romaji')?.focus();
    return;
  }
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
  const delay = setTimeout(()=>setStatus('저장 중…'),350);
  try {
    await store.submit(attempt, session, run.generation);
  } catch (error) {
    if (input) input.readOnly = false;
    $('#notice').innerHTML = `<p role="alert">${esc(error.message)} 답안이 저장되지 않았습니다.</p>
      ${error.code==='CONFLICT'?'':'<button id="resubmit" class="outline">다시 저장</button>'}`;
    pending = error.code==='CONFLICT' ? null : value;
    setStatus('');
    if (error.code==='CONFLICT') {
      $('#notice').insertAdjacentHTML('beforeend','<button class="outline" id="restart">최신 기록 열기</button>');
      if (input) input.readOnly = true;
      for (const button of app.querySelectorAll('[data-pick], #answer button')) button.disabled = true;
    } else if (!input) {
      for (const button of app.querySelectorAll('[data-pick]')) button.setAttribute('aria-pressed',String(button.dataset.pick===value));
    }
    return;
  } finally { clearTimeout(delay); }
  pending = null;
  const last = {...marked,prompt:q.prompt,latin:['choice','confusing'].includes(run.kind),after:q.after};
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

function download(json,label) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([json],{type:'application/json'}));
  link.download = 'kana-trainer-'+label+'-'+stamp(new Date()).replaceAll(':','-')+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

function saveAll(base,extra,paths,target,done) {
  const files=exportCourseBackup(base,extra,paths);
  target.replaceChildren();
  if (files.length===1) {
    download(files[0],'full-v3');
    done?.();
    return;
  }
  const saved=new Set();
  target.textContent='분할 백업입니다. 아래 파일을 모두 저장해 한 묶음으로 보관하세요.';
  for (const [i,json] of files.entries()) {
    const button=document.createElement('button');
    button.className='outline';
    button.textContent=(i+1)+' / '+files.length+' 저장';
    button.onclick=()=>{
      download(json,'part-'+(i+1)+'-of-'+files.length);
      saved.add(i);
      button.textContent=(i+1)+'번 다시 저장';
      if (saved.size===files.length) done?.();
    };
    target.append(button);
  }
}

async function previewBackup(parsed,target) {
  const [current,extra,paths]=await Promise.all([store.snapshot(),store.course(),store.paths()]);
  if (current.revision!==paths.revision || current.generation!==extra.generation || current.revision!==extra.revision)
    throw new Error('다른 탭에서 학습 기록이 변경되었어요. 파일을 다시 선택해 주세요.');
  const empty=parsed.course && [
    library.hasRecords(current) && !library.hasRecords(parsed.snapshot) && '기본 학습',
    extra.runs.length && !parsed.course.runs.length && '입문',
    ...comparison(paths,parsed.paths).filter(r=>r.empty).map(r=>r.name),
  ].filter(Boolean).join(', ');
  preview={parsed,current,extra,paths,empty};
  target.innerHTML=library.compare(current,parsed,extra,paths);
  if(parsed.course && !parsed.paths && paths.runs.length) {
    const day=stamp(new Date()).slice(0,10);
    const due=(h,b)=>[...learning(h,b,day).targets.values()].filter(t=>t.next<=day).length;
    const note=document.createElement('p');
    note.textContent='단원 복습 예정 '+due(paths,extra)+'개 → '+due(rebase(paths,parsed.course),parsed.course)+'개';
    target.prepend(note);
  }
}

async function loadFiles(input) {
  const target = $('#import-preview');
  const files = [...input.files];
  input.value = '';
  preview = null;
  if (!files.length) { target.replaceChildren(); return; }
  target.textContent = '파일을 확인하고 있습니다.';
  try {
    const parsed = await parseFiles(files,{split:input.id==='split-files'});
    await previewBackup(parsed,target);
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
  if (course && button.id!=='retry') return course.handle(button);
  const {level,mode:selected,pick,ask:example,size} = button.dataset;
  if (button.dataset.quick) {
    await startRun(button.dataset.quick,Number(button.dataset.shown),button);
  } else if (selected) {
    if (['hiragana','katakana','choice','matching'].includes(selected)) {
      snapshot = await store.snapshot();
      mode = selected;
      lastResult = null;
      paint(view.levels(mode,snapshot.sessions));
    } else await startRun(selected,undefined,button);
  } else if (level) await startRun(mode,Number(level),button);
  else if (pick) await submit(pick);
  else if (example) await askQuestion(example);
  else if (size) {
    font = clamp(font+Number(size));
    document.documentElement.style.setProperty('--size',font+'px');
    $('#size').textContent = font;
    $('[data-size="-2"]').disabled = font<=12;
    $('[data-size="2"]').disabled = font>=72;
    try { localStorage.setItem(fontKey,String(font)); }
    catch { $('#size-warning').textContent = '글자 크기는 이 탭에만 적용됩니다.'; }
  } else switch (button.id) {
    case 'reask': $('#question').select(); break;
    case 'restart': await returnToEntry(); break;
    case 'next-level':
    case 'again':
      await startRun(lastResult.selected,Number(button.dataset.next)||lastResult.level);
      break;
    case 'exit': navigate(section); break;
    case 'retry':
      if (route.startsWith('paths')) location.reload();
      else await openSection(route,false);
      break;
    case 'resubmit': await submit(pending); break;
    case 'clear':
      confirmAction('오답을 초기화할까요?', '오답 목록과 복습 대상이 비워집니다. 제출 통계와 학습 기록은 남습니다.',
        'confirm-clear','초기화',async()=>{
          await store.clearWrong(snapshot.generation,snapshot.revision);
          await openSection('wrong',false);
        });
      break;
    case 'backup': download(exportBackup(await store.snapshot()),'basic-v1'); break;
    case 'backup-all': {
      const [base,extra,paths]=await Promise.all([store.snapshot(),store.course(),store.paths()]);
      saveAll(base,extra,paths,$('#parts'));
      break;
    }
    case 'before-restore':
      saveAll(preview.current,preview.extra,preview.paths,$('#restore-parts'),()=>{
        $('#restore').disabled=false;
        button.textContent='백업 다시 저장';
      });
      break;
    case 'cancel-import':
      preview = null;
      $('#import-preview').replaceChildren();
      break;
    case 'restore':
      confirmAction('기록을 가져올까요?',preview.parsed.course
        ? preview.parsed.paths?'기본·입문·한자·N5·N4 기록을 모두 교체합니다.':'기본과 입문 기록을 교체하고 단원 기록은 유지합니다.'
        : '기본 기록을 교체합니다. 확장 기록은 유지됩니다.',
      'confirm-restore','가져오기',async()=>{
        if (preview.empty) {
          confirmAction('빈 영역으로 교체할까요?',preview.empty+' 기록이 모두 없어집니다. 전체 백업을 보관했는지 확인하세요.',
            'confirm-empty','교체',restoreBackup);
        } else await restoreBackup();
      });
      break;
  }
}

async function restoreBackup(confirmArchive=false) {
  if(!confirmArchive && preview.parsed.paths?.runs.some(r=>r.archive)) {
    return confirmAction('열람 전용으로 보존할까요?','판정 자료가 없는 회차와 의존하는 단원은 복습과 통과에 반영하지 않아요.',
      'confirm-archive','보존하고 가져오기',()=>restoreBackup(true));
  }
  const {parsed,current} = preview;
  const target = $('#import-preview');
  target.inert = true;
  const note = document.createElement('p');
  note.setAttribute('role','status');
  note.textContent = '기록을 저장하고 있어요. 완료될 때까지 이 탭을 열어 두세요.';
  target.before(note);
  try { await store.restore(parsed,current.generation,current.revision,{confirmEmpty:!!preview.empty,confirmArchive}); }
  catch (error) {
    if (error.code!=='CONFLICT') throw error;
    // 이전 비교표와 백업 권한을 폐기하고 새 스냅샷을 기준으로 재확인한다.
    preview = null;
    target.replaceChildren();
    await previewBackup(parsed,target);
    showError(new Error('다른 탭에서 기록을 변경했어요. 최신 비교표를 확인한 뒤 다시 진행하세요.'),target);
    target.scrollIntoView({block:'start'});
    return;
  } finally { target.inert = false; note.remove(); }
  await openSection('history');
  setStatus('기록을 가져왔습니다.');
}

document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (link && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
    if (link.hash==='#app') {
      app.focus();
      app.scrollIntoView();
    } else if (!busy) navigate(link.hash.slice(1));
    return;
  }
  const button = event.target.closest('main button:not([type=submit])');
  if (!button || button.form || event.detail>1 && (button.dataset.pick || course?.active && !button.hasAttribute('data-kana'))) return;
  guarded(()=>handle(button));
});
app.addEventListener('input', event=>{
  if (event.target.id==='romaji' && !$('#restart')) {
    pending = null;
    $('#notice').replaceChildren();
  }
});
app.addEventListener('change',event=>{
  if (event.target.id==='jump' && !busy) navigate('reference/'+event.target.dataset.script+'/'+event.target.value);
  if (event.target.name==='theme') selectTheme(event.target.value);
  if (course && !busy) {
    if (event.target.id==='path-unit') guarded(()=>course.change(event.target));
    else course.change(event.target);
  }
  if (['files','split-files'].includes(event.target.id)) guarded(()=>loadFiles(event.target));
});
app.addEventListener('submit',event=>{
  event.preventDefault();
  if (event.target.id==='course-answer') guarded(()=>course.submit($('#course-input').value));
  if (event.target.id==='answer') guarded(()=>submit($('#romaji').value));
  if (event.target.id==='ask') guarded(()=>askQuestion($('#question').value));
});
document.addEventListener('keydown',event=>{
  if (course?.active && course.composing?.(event)) return;
  if (event.isComposing || event.keyCode===229 || event.repeat && event.key==='Enter') {
    if (event.key==='Enter') event.preventDefault();
    return;
  }
  if (dialog.open || event.ctrlKey || event.metaKey || event.altKey || event.repeat || busy) return;
  if (course?.active) return course.keydown(event);
  if (event.key==='Escape' && (run || mode || lastResult)) {
    event.preventDefault();
    navigate(section);
  }
  if (run?.questions[run.index]?.choices && /^[1-4]$/.test(event.key) && Number(event.key)<=run.questions[run.index].choices.length) guarded(()=>submit(event.key));
});
window.addEventListener('popstate', event=>{
  const key = location.hash.slice(1) || 'home';
  if (run || course?.active) {
    history.pushState({exercise:true},'','#'+route);
    if (!busy && !dialog.open) navigate(section);
  } else if (busy && section==='reference' && !dialog.open) {
    // 구역을 그리는 도중 뒤로 가기를 누르면 마지막 탐색을 읽기 완료 후 반영한다.
    pendingNavigation = {key,scroll:event.state?.scroll};
  } else if (busy || dialog.open) {
    history.replaceState(null,'','#'+route);
  } else guarded(()=>openSection(key,false,event.state?.scroll));
});

window.visualViewport?.addEventListener('resize',()=>{
  const focused = document.activeElement;
  if (focused?.matches('#romaji,#question,#course-input')) {
    const rect = focused.getBoundingClientRect();
    const viewport = window.visualViewport;
    if (rect.bottom>viewport.offsetTop+viewport.height-8 || rect.top<viewport.offsetTop)
      focused.scrollIntoView({block:'center'});
  }
});
guarded(()=>openSection(location.hash.slice(1),false));
