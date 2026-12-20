// 단원 선택부터 복습까지 화면 전환과 입력·음성·저장 수명 주기를 관리한다.
import {esc} from '../ui/views.js';
import {player} from '../course/sound.js';
import {paths,progress,assessment,choose,orderFor,poolFor,belongs,sharedGoals} from './model.js';
import {makeRun,reply,learning} from './records.js';
import * as view from './views.js';
import '../course/style.css';
import './style.css';

const $=s=>document.querySelector(s);
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0]||1;
const defaults=()=>({count:10,topic:'',type:''});

export function createCourse({store,paint,guarded,confirmAction,openSection,stamp,setStatus}) {
  let route,p,hist,course,state,targets,units,unit,pool,config,selection,key,due;
  let run,items,answers,order,started,helped,pending,feedback,sound,heard,script,blockUntil=0;
  let active=false;
  const clock=()=>stamp(new Date());
  const here=()=>openSection(route,false);
  function stop() {
    active=false;
    sound?.stop();
    sound=null;
    setStatus('');
  }
  async function refresh() {
    [hist,course]=await Promise.all([store.paths(),store.course()]);
    if(hist.revision!==course.revision) throw new Error('다른 탭에서 기록이 바뀌었습니다. 다시 열어 주세요.');
    state=learning(hist,course,clock().slice(0,10));
    targets=[...state.targets.values()];
    if(p) {
      units=progress(p,hist.runs);
      due=targets.filter(t=>belongs(p,t.goal)&&[0,2].includes(t.bucket)).map(t=>t.goal);
    }
  }
  async function open(source) {
    route=source;
    const [,slug,id,extra]=source.split('/');
    const journal=['history','wrong'].includes(slug);
    p=paths.find(x=>x.slug===(journal?id:slug));
    await refresh();
    if(journal) return paint(view.journal(slug,p,hist,course,targets));
    if(!p||p.readonly||extra) return paint(view.overview(hist,targets,!!slug));
    if(!id) return paint(view.unitsView(p,units,due));
    unit=units.find(x=>x.id===id);
    if(!unit&&id!=='all') return paint(view.overview(hist,targets,true));
    pool=await poolFor(p,id);
    config=defaults();
    key=seed();
    configure();
  }
  function configure(focus) {
    selection=choose(pool,config,key,state);
    const options=selection.length?[]:[['type','모든 문자 문제'],['topic','모든 주제']].filter(([k])=>
      config[k]&&choose(pool,{...config,[k]:''},key,state).length);
    if(!selection.length&&!options.length) options.push(['all','범위 초기화']);
    const goals=new Set(pool.map(q=>q.goal));
    const helped=hist.answers.filter(a=>goals.has(a.goal)&&a.helped).length;
    paint(view.settings(p,units,unit,pool,config,selection.length,options,due.filter(g=>goals.has(g)),helped),!focus);
    if(focus) $('#'+focus)?.focus({preventScroll:true});
  }
  function change(input) {
    if(!input.id.startsWith('path-')||active) return;
    const k=input.id.slice(5);
    if(k==='unit') return openSection('paths/'+p.slug+'/'+input.value);
    config[k]=k==='count'?+input.value:input.value;
    configure(input.id);
  }
  async function begin(rows,nodeId,form,filters={}) {
    if(!rows.length) throw new Error('이 범위에서 쓸 수 있는 문제가 없어 복습을 보류했어요. 단원 목록에서 다른 연습을 선택하세요.');
    const row=makeRun(p,nodeId,form,key,rows,filters,clock());
    try {
      run=await store.startPath(row,hist,form!=='P'&&!!unit.active);
    } catch(error) {
      if(error.code!=='CONFLICT') throw error;
      await here();
      throw new Error('다른 탭에서 학습 기록이 바뀌었어요. 최신 정보를 확인하고 다시 시작하세요.');
    }
    items=rows;
    answers=[];
    active=true;
    if(!history.state?.exercise) {
      history.replaceState({scroll:scrollY},'');
      history.pushState({exercise:true},'','#'+route);
    }
    next();
  }
  async function exam(id) {
    await refresh();
    const selected=units.find(u=>u.id===id);
    if(!selected?.open) throw new Error('이전 단원 평가를 먼저 통과하세요.');
    const source=await poolFor(p,id),examSeed=seed();
    const rows=assessment(p,source,selected.form,examSeed);
    confirmAction(p.name+' '+selected.no+'단원 평가', (selected.active?'기존 평가를 중단하고 새로 시작합니다. ':'')+
      (p.kanji?'읽기·뜻·표기·가나 입력':'문자·어휘·문법·독해')+' 20문제 중 16개 이상 정답이면 통과해요. 듣기와 힌트는 없어요. 중단하면 제출한 답안만 남고 통과와 복습에 반영되지 않아요.',
      'start-exam',selected.active?'기존 평가 종료 후 시작':'평가 시작',()=>{
        unit=selected;
        pool=source;
        key=examSeed;
        return begin(rows,id,unit.form);
      });
  }
  async function practice(nodeId,filters,sourcePool) {
    await refresh();
    unit=units.find(u=>u.id===nodeId);
    pool=sourcePool??await poolFor(p,nodeId);
    key=seed();
    config=filters;
    return begin(choose(pool,config,key,state),nodeId,'P',config);
  }
  function audio(q) {
    const number=answers.length;
    sound=player(q.audio,()=>{
      if(!active||script||answers.length!==number||pending||feedback) return;
      heard=true;
      $('#course-controls').inert=false;
    });
  }
  function next() {
    const i=answers.length,q=items[i];
    pending=null;
    helped=feedback=heard=script=false;
    setStatus('');
    order=orderFor(q,run.seed,i);
    paint(view.question(run,q,i,order));
    $('header').hidden=$('.skip').hidden=true;
    if(q.audio) audio(q);
    const input=$('#course-input');
    blockUntil=0;
    if(input) {
      input.addEventListener('compositionend',()=>{blockUntil=performance.now()+90;});
      input.form.addEventListener('pointerdown',()=>{blockUntil=0;});
      input.focus({preventScroll:true});
    } else $('[data-option]')?.focus({preventScroll:true});
    started=performance.now();
  }
  function complete() {
    stop();
    const nextUnit=unit?units[+unit.no]:null;
    paint(view.result(p,run,answers,nextUnit));
  }
  function exit() {
    if(run.reason) return complete();
    sound?.stop();
    sound=null;
    confirmAction('학습을 그만할까요?',`제출한 답안 ${answers.length}개는 남아요. 이번 회차는 완료 기록에서 제외돼요.`,
      'leave-path','그만하기',async()=>{
        await store.endPath(run.runId,clock(),hist.generation);
        stop();
        await here();
      });
    $('dialog').addEventListener('close',()=>{
      const q=items[answers.length];
      if(active&&!feedback&&!pending&&q?.audio&&!script&&$('[data-b=play]')) audio(q);
    },{once:true});
  }
  async function save() {
    $('#course-controls').inert=true;
    try { run=await store.submitPath(pending,hist.generation); }
    catch(error) {
      $('#notice').innerHTML=`<p role="alert">${esc(error.message)} 저장되지 않았어요.</p>
        ${error.code==='CONFLICT'?'':'<button class="outline" data-c="save">다시 저장</button>'}
        <button class="outline" data-c="reload">최신 기록 보기</button>`;
      return;
    }
    const a=pending;
    pending=null;
    answers.push(a);
    if(run.mode==='assessment') return run.reason?complete():next();
    feedback=true;
    $('#course-controls').hidden=true;
    $('#notice').replaceChildren();
    $('.course-question').querySelectorAll('button').forEach(b=>b.disabled=true);
    $('#course-feedback').innerHTML=view.note(a,false)+`<button class="primary" data-c="next">${run.reason?'결과 보기':'다음 문제'} →</button>`;
    $('[data-c=next]').focus();
    setStatus((a.isCorrect?'정답. ':'오답. 정답은 ')+a.expected+'. '+a.explain);
  }
  async function submit(value) {
    if(!active||feedback||pending||script||performance.now()<blockUntil) return;
    const i=answers.length,q=items[i];
    if(q.audio&&!heard) return;
    pending=reply(run,q,i,value,helped,Math.round(performance.now()-started),clock());
    sound?.stop();
    sound=null;
    await save();
  }
  async function replace() {
    const i=answers.length,q=items[i];
    const candidates=pool.filter(x=>x.form==='P'&&x.nodeId===q.nodeId&&!x.audio&&x.type!=='W01'&&x.topic===q.topic&&
      !items.some(y=>y.group===x.group||y.answer===x.answer));
    const [item]=choose(candidates,{count:1},key+i,state);
    if(!item) {
      await store.endPath(run.runId,clock(),hist.generation);
      stop();
      await here();
      throw new Error('같은 단원과 주제에서 바꿀 문제가 없어 종료했어요. 듣기는 채점하지 않았어요.');
    }
    await store.replacePathItem(run.runId,i,item.id,hist.generation);
    sound?.stop();
    sound=null;
    items[i]=item;
    run.ids[i]=item.id;
    next();
    setStatus('문자 문제로 바꿨어요. 이전 문제는 채점하지 않아요.');
  }
  function pad(kana,c) {
    const input=$('#course-input');
    if(c==='clear') input.value='';
    else {
      const start=input.selectionStart,end=input.selectionEnd;
      input.setRangeText(kana??'',c==='erase'&&start===end?Math.max(0,start-1):start,end,'end');
    }
    $('#notice').replaceChildren();
  }
  async function handle(button) {
    const {c,b,kana,option,unit:id}=button.dataset;
    if(active) {
      if(c==='exit') return exit();
      if(pending) {
        if(c==='save') return save();
        if(c==='reload') return here();
        return;
      }
      if(feedback) return c==='next'?(run.reason?complete():next()):undefined;
      if(option!=null) return submit(order[+option]);
      if(kana||c==='erase'||c==='clear') return pad(kana,c);
      const q=items[answers.length];
      if(c==='hint') {
        helped=true;
        button.outerHTML=`<p role="status">${esc(q.hint??(q.type.startsWith('H')?'표시한 말의 끝부분과 앞뒤 동작을 함께 살펴보세요.':'누가, 언제, 무엇을 하는지 찾고 조건과 부정을 확인하세요.'))}</p>`;
      }
      if(b==='play') sound?.play();
      if(c==='script') {
        script=true;
        sound?.stop();
        sound=null;
        $('#course-controls').hidden=true;
        $('.course-audio').innerHTML=`<p lang="ja">${esc(q.transcript)}</p><p>${esc(q.explain)}</p>
          <button class="primary" data-c="replace">문자 문제로 계속</button>`;
        $('[data-c=replace]').focus();
      }
      if(c==='replace') return replace();
      return;
    }
    if(c==='exam') return exam(id);
    if(c==='practice') return begin(selection,unit?.id??'all','P',config);
    if(c==='widen') {
      if(button.dataset.key==='all') config=defaults();
      else config[button.dataset.key]='';
      return configure('path-type');
    }
    if(c==='again') return run.mode==='assessment'?exam(run.nodeId):practice(run.nodeId,config,pool);
    if(c==='missed') return practice(run.nodeId,{goals:answers.filter(a=>!a.isCorrect).map(a=>a.goal),count:50},pool);
    if(c==='wrong'||c==='due') {
      const goals=c==='due'?due:targets.filter(t=>belongs(p,t.goal)&&t.open).map(t=>t.goal);
      return practice(unit?.id??'all',{goals,count:20},pool);
    }
    if(c==='reset'||c==='shared') {
      const shared=c==='shared';
      const n=targets.filter(t=>t.errors&&(shared?sharedGoals.includes(t.goal):!sharedGoals.includes(t.goal)&&belongs(p,t.goal))).length;
      confirmAction('오답을 비울까요?',(shared?'입문·생활 한자·N5·N4 공유':p.name+' 전용')+' 오답 '+n+'개를 비워요. 기록과 복습일은 남아요.',
        'clear-paths','비우기',async()=>{
          await store.clearPaths(shared?'shared':p.id,hist);
          await here();
        });
    }
  }
  function composing(event) {
    if(event.isComposing||event.keyCode===229) return true;
    if(event.key==='Enter'&&performance.now()<blockUntil) {event.preventDefault();return true;}
    return false;
  }
  function keydown(event) {
    if(event.key==='Escape') {event.preventDefault();return guarded(exit);}
    if(!feedback&&!pending&&order.length&&/^[1-4]$/.test(event.key)) guarded(()=>submit(order[+event.key-1]));
  }
  return {open,stop,exit,handle,change,composing,keydown,submit,get active(){return active;}};
}
