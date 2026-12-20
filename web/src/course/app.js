// 확장 학습의 시작·중단·입력·저장과 연습 화면을 연결한다.
import { practicePool, replacementPool, scopeTitle, limited } from './life/scope.js';
import { beginner } from './paths.js';
import { modes, levels, select, grade, analyze, unlocked, optionsFor, groups } from './engine.js';
import { hub, configure, wrongView, historyView, questionView, note, resultView } from './screens.js';
import { learning } from '../paths/records.js';
import { pathById, sharedGoals } from '../paths/model.js';
import { player } from './sound.js';
import { esc } from '../ui/views.js';
import './style.css';

const {items:pool,byId}=beginner;
const catalog=pool.filter(q=>!q.audio);
const $=s=>document.querySelector(s);
const today=()=>new Date();
const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0] || 1;
const count=rows=>rows.filter(a=>a.isCorrect).length;
const mistakes=answers=>new Set(answers.flatMap(a=>a.effects.filter(e=>!e.isCorrect).map(e=>e.goal)));

export function createCourse({store,paint,guarded,confirmAction,openSection,stamp,setStatus}) {
  let run, data, answers, historyData, state, stage, setup, choices, config, filter='', source;
  let q, order, placed, helped, heard, replays, sound, feedback, pending;
  let active=false, started, tick, remaining, timer, best, streak, paused;
  const day=()=>stamp(today()).slice(0,10);
  function stop() {
    clearInterval(timer);
    sound?.stop();
    sound=null;
    active=false;
    document.removeEventListener('visibilitychange',visibility);
  }
  function draw(html) {
    paint(html);
    $('header').hidden=$('.skip').hidden=active;
  }
  async function refresh() {
    historyData=await store.course();
    state=analyze(historyData,day(),byId);
    const hist=await store.paths();
    if(hist.answers.some(a=>sharedGoals.includes(a.goal))||hist.cleared.beginner) {
      const shared=learning(hist,historyData,day(),byId);
      for(const goal of sharedGoals) {
        const old=state.targets.get(goal),current=shared.targets.get(goal);
        if(!current) continue;
        for(const [bucket,key] of [[2,'due'],[0,'weak']]) {
          state[key]+=Number(current.bucket===bucket&&!current.unavailable)-Number(old?.bucket===bucket&&!old.unavailable);
        }
        state.targets.set(goal,current);
      }
    }
  }
  async function open(route,sessions) {
    source=route;
    await refresh();
    stage=unlocked(sessions,historyData);
    if (route==='wrong/course') draw(wrongView(state));
    else if (route==='history/course') draw(historyView(historyData));
    else {
      const recent=await store.recentPath(),p=pathById(recent?.courseId);
      draw(hub(stage,state,pool.length-catalog.length,historyData.runs.find(r=>r.mode==='daily' && r.day===day() && r.reason==='complete'),
        p&&!p.readonly?{url:'#paths/'+p.slug+'/'+recent.nodeId,title:recent.title}:null));
    }
  }
  function showConfig(focus,notice='') {
    if (limited(config)) config.sound=false;
    choices=select(practicePool(pool,config),config,state);
    const html=configure(pool,config,choices.length,notice);
    if (focus) {
      paint(html,false);
      $('#'+focus)?.focus({preventScroll:true});
    } else draw(html);
  }
  function change(input) {
    if (input.id==='course-wrong') {
      filter=input.value;
      paint(wrongView(state,filter),false);
      $('#course-wrong')?.focus({preventScroll:true});
      return;
    }
    if (active || !config || !input.closest('.course-form')) return;
    const key=input.id.slice(7);
    if (key==='domain') config.type='';
    if (key==='type' && input.value.startsWith('L')) config.sound=true;
    config[key]=key==='count'?+input.value:key==='sound'?input.checked:input.value;
    showConfig(input.id);
  }
  async function start(opts,selected) {
    const {mode,level=0}=opts;
    if (!selected) await refresh();
    const createdAt=stamp(today()),date=createdAt.slice(0,10);
    const first=mode==='daily' && historyData.runs.find(r=>r.mode===mode && r.day===date);
    const key=mode==='daily'?first?.seed??Number(date.replaceAll('-','')):opts.seed??seed();
    const candidates=opts.filters&&!selected?practicePool(pool,opts.filters):pool;
    // 사용자가 문자로 대체한 문제는 원래 유형 밖이어도 해당 오답만 다시 풀 수 있다.
    if (opts.filters && opts.retryIds) {
      for (const id of opts.retryIds) {
        const row=byId.get(id);
        if (row && !candidates.includes(row)) candidates.push(row);
      }
    }
    const items=first?first.ids.map(id=>byId.get(id)):selected??select(candidates,{...opts,seed:key},state);
    if (first && items.some(q=>!q || q.practiceOnly)) throw new Error('오늘 처음 푼 문제 중 사용할 수 없는 항목이 있어요. 다른 연습을 선택해 주세요.');
    if (!items.length || items.some(x=>!x)) throw new Error('현재 조건에 맞는 문항이 부족해요. 다른 연습을 선택해 주세요.');
    const title=mode==='level'?'Lv. '+level+' '+levels[level-5]:modes[mode]+(first?' · 재도전':'')+scopeTitle(opts.filters);
    const row={mode,title,runId:crypto.randomUUID(),level,seed:key,createdAt,day:date,
      questions:items.length,ids:items.map(q=>q.id),version:'1',repeat:!!first};
    try {
      await store.startCourse(row,historyData.generation,selected?historyData.revision:undefined);
    } catch(error) {
      if (!selected || error.code!=='CONFLICT') throw error;
      await refresh();
      return showConfig(null,'다른 탭에서 기록이 바뀌어 문제를 다시 골랐어요. 문제 수를 확인한 뒤 시작하세요.');
    }
    setup=opts;
    data=items;
    answers=[];
    run=row;
    active=true;
    if (!history.state?.exercise) {
      history.replaceState({scroll:scrollY},'');
      history.pushState({exercise:true},'','#'+source);
    }
    best=streak=0;
    remaining=60000;
    paused=false;
    next();
    if (mode==='timer') {
      timer=setInterval(clock,100);
      document.addEventListener('visibilitychange',visibility);
    }
  }
  function clock() {
    if (paused || !active || run.mode!=='timer') return;
    const now=performance.now();
    remaining=Math.max(0,remaining-(now-tick));
    tick=now;
    $('#seconds').textContent=Math.ceil(remaining/1000)+'초';
    if (!remaining) guarded(()=>end('time'));
  }
  function visibility() {
    if (document.hidden) { clock(); paused=true; }
    else if (!$('dialog').open && !pending) { tick=performance.now(); paused=false; }
  }
  function listened() {
    if (heard) replays++;
    heard=true;
    $('#course-controls').inert=false;
  }
  function next() {
    setStatus('');
    const i=answers.length;
    q=data[i];
    order=optionsFor(q,run.seed+Math.imul(i+1,2654435761));
    placed=[];
    helped=heard=feedback=false;
    pending=null;
    replays=0;
    draw(questionView(run,q,i+1,count(answers),order));
    if (q.kind==='pairs' || q.kind==='order') tiles();
    if (q.audio) {
      sound=player(q.audio,listened);
    } else $('#course-input')?.focus();
    started=tick=performance.now();
    paused=document.hidden;
    clock();
  }
  function tiles() {
    const pairs=q.kind==='pairs';
    $('#placed').innerHTML=pairs?q.options.map((v,i)=>`<span class="${i===placed.length?'active-pair':''}"><b lang="ja">${esc(v)}</b> → ${esc(q.matches[placed[i]]??'…')}</span>`).join(''):
      `<span lang="ja">${esc(placed.map(n=>q.options[n]).join('')||'…')}</span>`;
    for (const b of document.querySelectorAll('[data-tile]')) b.disabled=placed.includes(+b.dataset.tile);
    $('[data-b=assemble]').disabled=placed.length!==order.length;
    $('[data-b=undo]').disabled=$('[data-b=reset]').disabled=!placed.length;
  }
  function finish(rows,reason) {
    return {...run,submitted:rows.length,correct:count(rows),helped:rows.filter(a=>a.isCorrect&&a.helped).length,
      reason,finishedAt:stamp(today())};
  }
  async function end(reason) {
    paused=true;
    const final=finish(answers,reason);
    try { await store.endCourse(final,historyData.generation); }
    catch (error) {
      clearInterval(timer);
      pending={final};
      $('#course-controls').inert=true;
      $('#notice').innerHTML=`<p role="alert">${esc(error.message)} 종료 결과를 저장하지 못했어요.</p>
        ${error.code==='CONFLICT'?'':'<button class="outline" data-b="end-retry">종료 다시 저장</button>'}
        <button class="outline" data-b="reload">최신 기록 보기</button>`;
      return;
    }
    stop();
    if (reason==='quit') await openSection(source,false,history.state?.scroll);
    else draw(resultView(final,answers,best,data));
  }
  function exit() {
    if (run.reason) return complete();
    clock();
    paused=true;
    sound?.stop();
    sound=null;
    confirmAction('연습을 그만할까요?',`이미 제출한 답안 ${answers.length}개는 남아요. 이번 회차는 완료 기록에서 제외됩니다.`,
      'leave-course','그만하기',()=>end('quit'));
    $('dialog').addEventListener('close',()=>{
      if (active && !pending) {
        paused=document.hidden;
        tick=performance.now();
        if (q.audio && !feedback && !sound && $('[data-b=play]')) {
          sound=player(q.audio,listened);
          $('[data-b=play]').textContent='음성 재생';
        }
      }
    },{once:true});
  }
  function complete() {
    stop();
    draw(resultView(run,answers,best,data));
  }
  async function save() {
    const {a,final}=pending;
    $('#course-controls').inert=true;
    try { await store.submitCourse(a,final,historyData.generation); }
    catch (error) {
      $('#notice').innerHTML=`<p role="alert">${esc(error.message)} 답안이 저장되지 않았어요.</p>
        <button class="outline" data-b="${error.code==='CONFLICT'?'reload':'save'}">${error.code==='CONFLICT'?'최신 기록 보기':'다시 저장'}</button>`;
      return;
    }
    pending=null;
    streak=a.isCorrect?streak+1:0;
    best=Math.max(streak,best);
    answers.push(a);
    sound?.stop();
    sound=null;
    if (final) run=final;
    if (run.mode==='timer'||run.mode==='exam') return final?complete():next();
    feedback=true;
    $('#notice').replaceChildren();
    $('.course-question').querySelectorAll('button').forEach(b=>b.disabled=true);
    $('#course-controls').hidden=true;
    $('#course-feedback').innerHTML=note(a)+`<button class="primary" data-b="next">${final?'결과 보기':'다음 문제'} →</button>`;
    $('[data-b=next]').focus();
    setStatus((a.isCorrect?'정답. ':'오답. 정답은 ')+a.expected+'. '+a.explain);
  }
  async function submit(value) {
    if (!active || feedback || pending || (q.audio&&!heard)) return;
    clock();
    if (run.mode==='timer' && remaining<=0) return end('time');
    const marked=grade(q,value), now=today(), number=answers.length+1;
    const a={...marked,runId:run.runId,number,submissionId:run.runId+':'+number,createdAt:stamp(now),offset:-now.getTimezoneOffset(),
      qid:q.id,type:q.type,group:q.group,goal:q.goal,prompt:q.context?q.prompt+' '+q.context:q.prompt,text:q.transcript||q.text,
      expected:q.answer,explain:(q.transcript?q.transcript+' · ':'')+q.explain,helped,elapsed:Math.round(performance.now()-started),
      replays,order:order.map(i=>(q.matches??q.options)[i]),scheduled:!['timer','survival'].includes(run.mode)&&!run.repeat};
    const rows=[...answers,a],lost=run.mode==='survival' && number-count(rows)===3;
    pending={a,final:lost || number===run.questions?finish(rows,lost?'lives':'complete'):null};
    paused=true;
    await save();
  }

  async function replace() {
    const blocked=new Set(data.flatMap(groups));
    const text=replacementPool(catalog,setup.filters).filter(x=>!x.picture && !x.groups && x.answer!==q.answer && !blocked.has(x.group));
    const area=q.type==='L01'?'K':q.type==='L05'?'R':'W';
    const candidates=text.filter(x=>x.type.startsWith(area));
    const replacement=select(candidates.length?candidates:text,{mode:'free',count:1,seed:run.seed+answers.length},state)[0];
    if (!replacement) return end('short');
    await store.replaceCourseQuestion(run.runId,answers.length+1,replacement.id,historyData.generation);
    sound?.stop();
    sound=null;
    run.ids[answers.length]=replacement.id;
    data[answers.length]=replacement;
    next();
    setStatus('문자 문제로 바꿨어요. 이전 문제는 채점하지 않아요.');
  }
  async function handle(button) {
    const {domain,activity,stage:level,b,answer,tile}=button.dataset;
    if (active) {
      if (b==='exit') return exit();
      if (b==='reload') { stop(); return openSection(source,false); }
      if (pending) {
        if (b==='end-retry') return end(pending.final.reason);
        if (b==='save') return save();
        return;
      }
      if (feedback) return b==='next'?(run.reason?complete():next()):undefined;
      if (answer!==undefined) return submit(q.options[+answer]);
      if (tile!==undefined && !placed.includes(+tile)) { placed.push(+tile); tiles(); }
      if (b==='undo') { placed.pop(); tiles(); }
      if (b==='reset') { placed=[]; tiles(); }
      if (b==='assemble') return submit(q.kind==='pairs'?placed.map(i=>q.matches[i]):placed);
      if (b==='hint') {
        helped=true;
        button.outerHTML=`<p role="status">힌트 · ${esc(q.hint)}</p>`;
      }
      if (b==='play') sound?.play();
      if (b==='script') {
        sound?.stop();
        sound=null;
        heard=false;
        $('#course-controls').hidden=true;
        $('.course-audio').innerHTML=`<b lang="ja">${esc(q.transcript)}</b><p>${esc(q.explain)}</p>
          <button class="primary" data-b="replace">문자 문제로 계속</button>`;
        $('[data-b=replace]').focus();
      }
      if (b==='replace') return replace();
      return;
    }
    if (domain || activity==='custom') {
      config={topic:'',band:'0',mode:domain?'free':'custom',domain:domain??'',level:'',script:'',type:'',sound:false,count:20,seed:seed()};
      return showConfig();
    }
    if (button.dataset.widen) {
      config[button.dataset.widen]='';
      return showConfig('course-'+button.dataset.widen);
    }
    if (level) return start({mode:'level',level:+level});
    if (activity) return start({mode:activity});
    if (b==='begin') return start({mode:config.mode,seed:config.seed,filters:{...config}},choices);
    if (b==='again') {
      if (setup.mode==='free'||setup.mode==='custom') {
        await refresh();
        config.seed=seed();
        showConfig();
        return start({...setup,seed:config.seed},choices);
      }
      return start(setup);
    }
    if (b==='mistakes') return start({mode:'weak',goals:mistakes(answers),filters:setup.filters,
      retryIds:answers.filter(a=>!a.isCorrect).map(a=>a.qid)});
    if (b==='retry-wrong') {
      await refresh();
      const goals=new Set([...state.targets.values()].filter(t=>t.open&&!t.unavailable&&(!filter||filter===t.miss.type)).map(t=>t.goal));
      return start({mode:'weak',goals});
    }
    if (b==='clear') confirmAction('확장 오답을 비울까요?','입문 오답과 취약 추천을 비워요. 한자·N5·N4와 공유하는 가나 뜻 오답도 함께 비워요. 복습 일정과 학습 기록은 유지됩니다.',
      'clear-course','비우기',async()=>{
        await store.clearCourse(historyData.generation,historyData.revision);
        await openSection(source,false);
      });
  }
  function keydown(event) {
    if (event.key==='Escape') { event.preventDefault(); return guarded(exit); }
    if (q.kind==='choice' && /^[1-4]$/.test(event.key) && +event.key<=order.length)
      guarded(()=>submit(q.options[order[+event.key-1]]));
  }
  return {open,change,handle,stop,exit,keydown,submit,get active(){ return active; }};
}
