// 공통 단계와 개인별 복습 일정, 중복 없는 출제 및 입력 판정을 담당한다.
export const sharedGoals=['word:せんせい:1:meaning','word:がっこう:1:meaning'];
const intervals = [1,3,7,14,30];
export const pass = correct => correct >= 16;
export const levels = ['소리와 표기','생활 단어','조사와 문형','짧은 글','생활 회화','종합'];
export const modes = {level:'공통 도전',free:'자유 연습',daily:'오늘의 문제',weak:'약점 복습',
  custom:'맞춤 연습',timer:'시간 도전',survival:'생존',exam:'종합 평가'};
export const domains = {K:'문자',W:'단어',G:'조사·문법',R:'짧은 글',D:'회화',L:'듣기'};
export const titles = {
  K:['로마자 입력','역매칭','가타카나 선택','한글 단서','탁음 변환','요음 조합','순서','다른 글자','참거짓','혼동 문자'],
  W:['뜻','역방향','로마자','빈칸','배열','바른 표기','짝짓기','그림'],
  G:['조사 빈칸','조사 읽기','문형','오류 수정'],R:['어순','문장 뜻','정보 찾기'],
  D:['상황','응답','대화 정보'],L:['문자','뜻','받아쓰기','소리 대조','문장 이해'],
};
export const typeLabel = t => titles[t[0]]?.[Number(t.slice(1))-1] ?? t;

export function unlocked(sessions,{admission,runs}) {
  const eligible = sessions.some(s=>/^word:(hiragana|katakana):level4$/.test(s.mode)
    && s.questions===20 && pass(s.correct));
  if (!admission && !eligible) return 4;
  let n = 5;
  while (n<=10 && runs.some(r=>r.mode==='level' && r.level===n && r.reason==='complete' &&
    r.submitted===20 && r.questions===20 && pass(r.correct))) n++;
  return n;
}
function advance(day,days) {
  const d = new Date(day);
  d.setUTCDate(d.getUTCDate()+days);
  return d.toISOString().slice(0,10);
}

export function updateSchedule(t,date,independent) {
  if (sharedGoals.includes(t.goal)) {
    if (t.lastDay>date) date=t.lastDay;
    t.lastDay=date;
  }
  if (!independent || date>=t.next) {
    t.stage = independent ? Math.min(4,t.stage+1) : -1;
    t.next = advance(date,intervals[t.stage]??1);
  }
}

export function analyze({answers=[],cleared=0},day,byId) {
  const targets = new Map(), recent = new Map();
  let today=0, due=0, weak=0;
  for (const row of answers) {
    const date = row.createdAt.slice(0,10);
    if (date===day) today++;
    if (!recent.has(row.runId)) {
      recent.set(row.runId,new Set());
      if (recent.size>2) recent.delete(recent.keys().next().value);
    }
    recent.get(row.runId).add(row.group);
    if (row.type==='W07') for (const effect of row.effects)
      recent.get(row.runId).add(effect.goal.replace(/:1:meaning$/,''));
    if (!row.scheduled) continue;
    for (const {goal,isCorrect} of row.effects) {
      const t = targets.get(goal) ?? {goal,stage:-1,errors:0,open:false,last:[],next:''};
      t.band = byId?.get(row.qid)?.band??0;
      const independent = isCorrect && !row.helped;
      updateSchedule(t,date,independent);
      if (row.answerId>cleared) {
        t.last = [...t.last.slice(-4),independent];
        if (!isCorrect) { t.errors++; t.open=true; t.miss=row; }
        if (independent) t.open=false;
      }
      targets.set(goal,t);
    }
  }
  if (byId && targets.size) {
    for (const t of targets.values()) t.unavailable=true;
    for (const q of byId.values()) {
      for (const goal of q.goals??[q.goal]) {
        const t=targets.get(goal);
        if (t && (q.band??0)<=t.band) t.unavailable=false;
      }
    }
  }
  for (const t of targets.values()) {
    t.rate = t.last.length ? t.last.filter(Boolean).length/t.last.length : 1;
    t.bucket = t.next<=day ? 2 : t.open || (t.last.length>=3 && t.rate<0.6) ? 0 : 3;
    if (t.unavailable) continue;
    if (t.bucket===2) due++;
    if (t.bucket===0) weak++;
  }
  return {targets,today,due,weak,recent:[...recent.values()].reverse()};
}
export function quotas(n) {
  const values = [3,3,2,2].map(x=>x*n);
  const counts = values.map(v=>Math.floor(v/10));
  const order = [0,1,2,3].sort((a,b)=>values[b]%10-values[a]%10);
  for (const i of order.slice(0,n-counts.reduce((a,b)=>a+b))) counts[i]++;
  return counts;
}
function random(seed) {
  let x = (seed>>>0)||1;
  return ()=>{
    x ^= x<<13;
    x ^= x>>>17;
    x ^= x<<5;
    return (x>>>0)/4294967296;
  };
}
function shuffle(list,rng) {
  const a=[...list];
  for (let i=a.length-1;i>0;i--) {
    const j=Math.floor(rng()*(i+1));
    [a[i],a[j]]=[a[j],a[i]];
  }
  return a;
}
export function optionsFor(q,seed) {
  const ids=q.options.map((_,i)=>i);
  if (q.type==='K08') return ids;
  const order=shuffle(ids,random(seed));
  if (q.kind==='pairs' && order.every((v,i)=>v===i)) order.push(order.shift());
  if (q.kind==='order' && grade(q,order).isCorrect) {
    for (let i=order.length-1;i>0;i--) {
      const candidate=[...order];
      [candidate[0],candidate[i]]=[candidate[i],candidate[0]];
      if (!grade(q,candidate).isCorrect) return candidate;
    }
    throw new Error('다른 배열을 만들 수 없는 문제입니다.');
  }
  return order;
}

const distribution = {
  5:{sokuon:6,long:6,yoon:4,voice:4},6:{W01:6,W02:6,W06:4,W05:4},
  7:{G01:8,G02:4,G03:4,G04:4},8:{R01:6,R02:6,R03:8},9:{D01:8,D02:8,D03:4},
};
export const sizes = {level:20,daily:10,free:20,timer:100,survival:50,exam:50,weak:10,custom:20};
const personal = ['level','free','custom'];
const flexible = ['weak','free','custom'];
export const groups = q=>q.groups ?? [q.group];

function slotOf(q,mode,level) {
  if (mode==='level' && level!==10) return q.level===level ? q.slot||q.type : null;
  if (mode==='exam'||mode==='level') return q.level===5&&!q.slot ? null : String(q.level);
  return 'all';
}
function bySlot(mode,level,n) {
  if (mode==='level' && level!==10) return distribution[level];
  if (mode==='exam'||mode==='level') return {5:n/5,6:n/5,7:n/5,8:n/5,9:n/5};
  return {all:n};
}

function interleave(items,rng) {
  const left=shuffle(items,rng), out=[];
  while (left.length) {
    let i=0;
    if (out.length>=2 && out.at(-1).type===out.at(-2).type)
      i=Math.max(0,left.findIndex(q=>q.type!==out.at(-1).type));
    out.push(left.splice(i,1)[0]);
  }
  return out;
}

// 연습은 같은 우선순위와 분야의 맨 앞 후보만 비교한다. 이미 쓴 그룹은 다시 훑지 않는다.
function practiceQueues(list) {
  const queues=new Map();
  for (const item of list) {
    const key=item.q.type[0]+(item.penalty*4+item.bucket);
    if (!queues.has(key)) queues.set(key,{items:[],index:0});
    queues.get(key).items.push(item);
  }
  return [...queues.values()];
}

function* heads(queues,taken,reviewed) {
  for (const queue of queues) {
    const {items}=queue;
    while (queue.index<items.length && groups(items[queue.index].q).some(key=>taken.has(key))) queue.index++;
    let repeat;
    for (let i=queue.index;i<items.length;i++) {
      const item=items[i];
      if (groups(item.q).some(key=>taken.has(key))) continue;
      if (reviewed.has(item.goal)) {
        repeat??=item;
        continue;
      }
      yield item;
      repeat=null;
      break;
    }
    if (repeat) yield repeat;
  }
}

// 먼저 희소한 출제 칸을 채운다. 같은 단어를 공유하는 칸은 기존 선택을 옮겨 자리를 확보한다.
export function select(pool,{mode,level=0,seed,count=sizes[mode],goals},state=analyze({},'')) {
  const rng=random(seed), adaptive=personal.includes(mode), mixed=mode==='exam'||level===10 && mode==='level';
  const slots=bySlot(mode,level,count);
  const byKey=new Map(Object.keys(slots).map(k=>[k,[]]));
  // 고정 모드에서는 섞기 전부터 원래 순서를 유지해야 같은 시드의 결과가 같다.
  const practice=mode==='free'||mode==='custom';
  const active=flexible.includes(mode)?pool:pool.filter(q=>!q.practiceOnly);
  const singles=mode==='weak'?new Set(active.filter(q=>q.type==='W01').map(q=>q.goal)):null;
  for (const q of shuffle(active,rng)) {
    if (!flexible.includes(mode) && (q.audio || q.picture || ['W07','W08','K09'].includes(q.type))) continue;
    if (mode==='timer' && q.kind!=='choice') continue;
    const list=byKey.get(slotOf(q,mode,level));
    if (!list) continue;
    const goal = (q.goals??[q.goal]).find(g=>goals?goals.has(g):[0,2].includes(state.targets.get(g)?.bucket)) ?? q.goal;
    if (goals && !goals.has(goal)) continue;
    if (q.goals && singles?.has(goal)) continue;
    const target=state.targets.get(goal);
    const bucket=target?.bucket??1;
    if (mode==='weak' && target && (q.band??0)>(target.band??0)) continue;
    if (mode==='weak' && !goals && ![0,2].includes(bucket)) continue;
    const recent=adaptive && bucket!==2 ? state.recent.findIndex(set=>groups(q).some(k=>set.has(k))) : -1;
    list.push({q,goal,target,bucket,penalty:recent<0?0:2-recent});
  }
  const remaining=quotas(count);
  const taken=new Map(), picked=[], reviewed=new Set();
  function assign(row,candidate) {
    if (row.current) {
      for (const key of groups(row.current.q)) taken.delete(key);
      remaining[row.current.bucket]++;
    }
    row.current=candidate;
    for (const key of groups(candidate.q)) taken.set(key,row);
    remaining[candidate.bucket]--;
  }
  function exchange(row,visited) {
    for (const item of row.list) {
      if (visited.has(item.q.group)) continue;
      visited.add(item.q.group);
      const owner=taken.get(item.q.group);
      if (!owner || exchange(owner,visited)) {
        assign(row,item);
        return true;
      }
    }
    return false;
  }
  const priority=[2,0,1,3];
  for (const [key,list] of [...byKey].sort((a,b)=>a[1].length-b[1].length)) {
    if (adaptive || mode==='weak') list.sort((a,b)=>a.penalty-b.penalty ||
      priority.indexOf(a.bucket)-priority.indexOf(b.bucket) ||
      (a.bucket===2?a.target.next.localeCompare(b.target.next):a.bucket===0?a.target.rate-b.target.rate:0));
    // 과목별로 한 번씩 고르되 기한과 취약도, 최근 회피와 배정량을 우선한다.
    const queues=practice?practiceQueues(list):null;
    const counts=new Map();
    const types=new Set();
    for (let i=0;i<slots[key];i++) {
      const row={list};
      let best=null, score=Infinity;
      for (const item of queues?heads(queues,taken,reviewed):list) {
        if (mode==='weak' && (item.q.goals??[item.goal]).some(g=>reviewed.has(g))) continue;
        if (groups(item.q).some(k=>taken.has(k))) continue;
        const rank=item.penalty*4 + (adaptive && remaining[item.bucket]<=0?1:0) +
          (mixed && types.size===1 && types.has(item.q.type)?16:0);
        // 최근 출제 회피(4), 목표 중복 회피(2), 남은 배정량(1), 복습 순서, 분야 순이다.
        const balance=practice?(reviewed.has(item.goal)?2:0) + (priority.indexOf(item.bucket) +
          (counts.get(item.q.type[0])??0)/(count+1))/4:0;
        if (rank+balance<score) { best=item; score=rank+balance; }
        if (!score) break;
      }
      if (best) assign(row,best);
      else if (!(byKey.size>1 && exchange(row,new Set()))) break;
      for (const g of row.current.q.goals??[row.current.goal]) reviewed.add(g);
      const area=row.current.q.type[0];
      counts.set(area,(counts.get(area)??0)+1);
      types.add(row.current.q.type);
      picked.push(row);
    }
  }
  if (['level','exam','daily'].includes(mode) && picked.length!==count) return [];
  const all=picked.map(r=>r.current.q);
  if (practice && all.length<count && all.some(q=>q.groups)) {
    const individual=select(pool.filter(q=>!q.groups),{mode,level,seed,count,goals},state);
    if (individual.length>all.length) return individual;
  }
  if (mixed && [5,6,7,8,9].some(n=>new Set(all.filter(q=>q.level===n).map(q=>q.type)).size<2)) return [];
  return mode==='weak'?all:interleave(all,rng);
}

export function grade(q,value) {
  let answer, isCorrect;
  if (q.kind==='order' || q.kind==='pairs') {
    const order=q.kind==='order';
    const valid=order?q.options.map((_,i)=>i):q.matches;
    if (!Array.isArray(value) || value.length!==valid.length || new Set(value).size!==valid.length ||
        !valid.every(x=>value.includes(x))) throw new Error('모든 조각을 한 번씩 사용해 주세요.');
    if (!order) {
      const effects=q.goals.map((goal,i)=>({goal,isCorrect:value[i]===q.matches[i]}));
      return {answer:value.map((word,i)=>q.options[i]+' → '+word).join(', '),
        isCorrect:effects.every(e=>e.isCorrect),effects};
    }
    answer=value.map(i=>q.options[i]).join('');
    isCorrect=[q.answer,...(q.aliases??[])].includes(answer);
  } else if (q.kind==='input') {
    const normal=s=>s.trim().normalize('NFC').toLowerCase();
    answer=value.trim();
    if (!answer) throw new Error('로마자를 입력해 주세요.');
    isCorrect=[q.answer,...(q.aliases??[])].some(x=>normal(x)===normal(answer));
  } else {
    if (!q.options.includes(value)) throw new Error('보기에서 답을 골라 주세요.');
    answer=value;
    isCorrect=value===q.answer;
  }
  return {answer,isCorrect,effects:[{goal:q.goal,isCorrect}]};
}
