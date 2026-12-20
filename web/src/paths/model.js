// 단원과 평가 규칙을 고정하고, 선택한 단원의 원고만 읽어 연습과 평가를 분리한다.
import { optionsFor, select, sharedGoals } from '../course/engine.js';
import { requireValid } from '../storage/records.js';

export const labels={H01:'읽기 선택',H02:'뜻 찾기',H03:'표기 선택',H04:'가나 입력',J01:'문맥 어휘',
  J02:'같은 뜻·용법',J03:'조사·활용',J04:'문장 구성',J05:'정보 찾기',J06:'조건·이유',J07:'대화 듣기',W01:'입문 가나 뜻'};
export const area=t=>t.startsWith('H')?'문자':t==='J07'?'듣기':t<='J02'||t==='W01'?'어휘':t<='J04'?'문법':'독해';
const types=['H01','H03','J01','J02','J03','J04','J05','J06'];
const flags=import.meta.env?.VITE_PATHS_READONLY?.split(',')??[];
function path(slug,name,titles,quota) {
  const kanji=slug==='kanji';
  const units=titles.split('|').map((title,i)=>{
    const no=String(i+1).padStart(2,'0');
    const [label,goal]=title.split('/');
    return {id:(kanji?'k':slug)+no,no,label,goal};
  });
  const kinds=kanji?['H01','H02','H03','H04']:types;
  return {slug,name,units,kanji,id:kanji?slug:'jlpt.'+slug,readonly:flags.includes('1')||flags.includes(slug),
    quota:Object.fromEntries(kinds.map((kind,i)=>[kind,quota[i]]))};
}
export const paths=[
  path('kanji','생활 한자','수와 단위|달력과 시간|사람과 가족|학교와 공부|길과 방향|식사와 장보기|집과 살림|날씨와 자연|몸과 건강|이동과 여행|일과 일정|색과 묘사|연락과 안내|문화와 여가|생활 문제 해결',[5,5,5,5]),
  path('n5','JLPT N5','자기소개/이름과 소속 · は, です|시간표/요일과 시각 · に, から, まで|약속 장소/방향과 위치 · に, へ, で|집 안/물건과 생물 · ある, いる|메뉴/수량과 가격 · ください|가게/특징과 묘사 · い, な|교통/출발과 도착 · 이동 수단|학교 일과/행동 순서 · て, ます|날씨와 몸 상태/부정과 과거|초대와 메모/행동 결정 · ませんか',[3,2,3,2,4,2,3,1]),
  path('n4','JLPT N4','경력과 현재/경험과 진행 · ている, たことがある|일정과 마감/준비 · までに, ておく|약속 변경/이유와 결정 · ので, ことになった|주거 안내/금지와 허가 · てはいけない, てもいい|주문 변경/대안과 비교 · なら, より|할인과 교환/조건 · 場合, ても|환승 안내/우회 조건 · たら, 前に|수업과 업무/부탁과 수혜 · てくれる, てもらう|건강 안내/조언 · たほうがいい, ようにする|행사 안내/변경과 계획 · そうだ, 予定だ',[2,2,2,2,3,3,2,4]),
];
export const pathById=id=>paths.find(p=>p.id===id);
export {sharedGoals};
export const belongs=(p,goal)=>goal.startsWith(p.slug+':')||sharedGoals.includes(goal);

export function progress(p,runs) {
  let open=true;
  return p.units.map(unit=>{
    const attempts=runs.filter(r=>r.courseId===p.id&&r.nodeId===unit.id&&r.mode==='assessment'&&!r.archive);
    const finished=attempts.filter(r=>r.reason==='complete'&&r.submitted===20);
    const first=finished.find(r=>r.correct>=16)?.endedAt;
    const row={...unit,open,first,best:finished.length?Math.max(...finished.map(r=>r.correct)):null,
      latest:finished.at(-1)?.correct,active:attempts.find(r=>!r.reason),form:attempts.length%2?'B':'A'};
    open=open&&!!first;
    return row;
  });
}

export function comparison(before,after) {
  return paths.map(({id,name})=>{
    const counts=hist=>{
      const rows=hist.runs.filter(r=>r.courseId===id);
      return {runs:rows.length,answers:rows.reduce((n,r)=>n+r.submitted,0)};
    };
    const current=counts(before),next=counts(after??before);
    return {name,current,next,empty:!!(current.runs&&!next.runs||current.answers&&!next.answers)};
  });
}

export function normalize(value) {
  const v=value.trim();
  requireValid(/^[ぁ-ゖァ-ヶーｦ-ﾟ\u3099\u309a]+$/u.test(v),'공백 없이 가나로 입력하세요.');
  const kana=v.normalize('NFKC').replace(/[ァ-ヶ]/gu,c=>String.fromCodePoint(c.codePointAt(0)-96)).normalize('NFC');
  requireValid(/^[ぁ-ゖー]+$/u.test(kana),'탁점을 붙일 글자를 확인하세요.');
  return kana;
}

export function mark(q,value) {
  if(q.type==='H04') return [q.answer,...(q.aliases??[])].map(normalize).includes(normalize(value));
  requireValid(q.options.includes(value),'보기를 선택하세요.');
  return q.answer===value;
}

export function orderFor(q,seed,i) {
  return optionsFor(q,(seed+Math.imul(i+1,0x9e3779b9))>>>0).map(n=>q.options[n]);
}

export function assessment(p,pool,form,seed) {
  const set=pool.filter(q=>q.form===form);
  const error='평가 세트가 불완전합니다. 단원 연습을 이용하세요.';
  requireValid(['A','B'].includes(form)&&set.length===20&&new Set(set.map(q=>q.group)).size===20&&
    Object.entries(p.quota).every(([t,n])=>set.filter(q=>q.type===t).length===n),error);
  for(const q of set) {
    requireValid(q.prompt&&q.text&&q.explain&&q.answer&&!q.audio&&q.options.length===(q.type==='H04'?0:4)
      && mark(q,q.answer)&&pool.some(x=>x.form==='P'&&x.goal===q.goal&&x.type===q.type&&x.text!==q.text),error);
  }
  return optionsFor({options:set},seed).map(i=>set[i]);
}

export function choose(pool,{type,topic,count,goals},seed,state) {
  const items=pool.filter(q=>q.form==='P'&&(!type||q.type===type)&&(!String(topic??'')||+topic===q.topic)
    &&(type||goals||!['W01','J07'].includes(q.type)));
  // 입문 출제기의 영역 균형을 급수별 네 영역에 적용한다.
  const rows=items.map(q=>({item:q,goal:q.goal,group:q.group,type:area(q.type)+q.type,
    groups:[q.group,q.goal,...(q.block??[])]})).sort((a,b)=>a.item.id<b.item.id?-1:1);
  return select(rows,{mode:'free',count,seed,goals:goals?new Set(goals):undefined},state).map(x=>x.item);
}

export async function loadUnit(courseId,nodeId) {
  const p=pathById(courseId), unit=p?.units.find(u=>u.id===nodeId);
  requireValid(unit,'단원을 찾을 수 없습니다.');
  let raw;
  try {
    raw=(await import(`./content/${p.slug}/u${unit.no}.js`)).default;
  } catch {
    throw new Error('단원 자료를 불러오지 못했어요. 연결을 확인한 뒤 새로고침하세요.');
  }
  let clips=[];
  if(!p.kanji) {
    try { clips=(await import('./content/voices.js')).clips(p.slug,unit.no); }
    catch { /* 음원 목록이 없어도 문자 연습과 평가를 계속한다. */ }
  }
  const rows=[...raw,...clips].map(q=>({...q,nodeId,revision:'1'}));
  // 이 두 문제만 입문과 동일한 단서·보기·목표를 사용한다.
  if(p.kanji?['03','04'].includes(unit.no):unit.no==='01') {
    const {wordQuestions}=await import('../course/words.js');
    for(const goal of sharedGoals) {
      if(p.kanji&&unit.no!==(goal===sharedGoals[0]?'03':'04')) continue;
      const q=wordQuestions.find(x=>x.type==='W01'&&x.goal===goal);
      rows.push({...q,nodeId,revision:'1',form:'P',topic:6});
    }
  }
  const terms=[['学校','がっこう'],['先生','せんせい']];
  for(const q of rows) {
    const word=q.type==='W01'?q.text:q.text.match(/【([^】]+)】/u)?.[1];
    const match=terms.find(t=>t.includes(word));
    if(match) q.block=['word:'+match[1]];
  }
  return rows;
}

export async function poolFor(p,nodeId) {
  if(nodeId!=='all') return loadUnit(p.id,nodeId);
  return (await Promise.all(p.units.map(u=>loadUnit(p.id,u.id)))).flat();
}
