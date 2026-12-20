// 원본 표기와 검수 자료를 연결하고 서로 다른 과정이 같은 목표를 참조할 수 있게 한다.
import source from '../data/content.json' with {type:'json'};
import { catalog } from './catalog.js';
import { listening } from './listening.js';
import { extraDialogue } from './life/dialogue.js';
import { extraGrammar } from './life/grammar.js';
import { extraWords } from './life/words.js';
import { classify } from './life/legacy.js';
import { levels } from './engine.js';

const sources=new Map();
const words=source.items.filter(row=>row.kind==='word');
for (const word of words) {
  sources.set('word:'+word.text,words.filter(other=>other.romaji===word.romaji &&
    other.meaning===word.meaning).map(row=>row.item_id));
}
for (const item of source.items.filter(row=>row.kind==='kana')) sources.set(item.item_id,[item.item_id]);

// 선행 단계는 앞에 선언해야 한다. 뒤에서 추가된 경로가 이전 경로의 판정을 바꾸지 않는다.
export function buildPath({id,nodes},packs) {
  const order=new Set(), byId=new Map(), versions=new Map();
  for (const node of nodes) {
    if (order.has(node.id) || node.requires.some(key=>!order.has(key))) throw new Error('선행 단계를 확인해 주세요.');
    order.add(node.id);
  }
  for (const pack of packs) {
    if (!pack.approved || !pack.version || versions.has(pack.id)) throw new Error('자료 묶음의 승인과 버전을 확인해 주세요.');
    versions.set(pack.id,pack.version);
    for (const q of pack.items) {
      if (!q.id || !q.goal || !q.group || byId.has(q.id)) throw new Error('문항 식별자와 학습 목표를 확인해 주세요.');
      byId.set(q.id,{...q,practiceOnly:!!pack.practiceOnly,packId:pack.id,revision:pack.version,sourceIds:sources.get(q.group)??[]});
    }
  }
  function available(history) {
    const passed=new Set(history.filter(row=>row.courseId===id && row.passed).map(row=>row.nodeId));
    return nodes.map(node=>({...node,passed:passed.has(node.id),open:node.requires.every(k=>passed.has(k))}));
  }
  return {id,nodes,packs,items:[...byId.values()],byId,available};
}

export const beginner=buildPath({
  id:'beginner',
  nodes:levels.map((label,i)=>({label,id:String(i+5),requires:i?[String(i+4)]:[],minimum:16,size:20})),
},[
  {id:'foundation',version:'1',approved:true,items:catalog.map(classify)},
  {id:'listening',version:'1',approved:true,items:listening},
  {id:'life.grammar',version:'1',approved:true,practiceOnly:true,items:extraGrammar},
  {id:'life.words',version:'1',approved:true,practiceOnly:true,items:extraWords},
  {id:'life.dialogue',version:'1',approved:true,practiceOnly:true,items:extraDialogue},
]);
