// 단어마다 별도 문장의 연습 네 유형과 평가 한 문제를 연결한다.
const prompts={
  H01:'표시된 말 전체의 읽기를 고르세요.',
  H02:'문장에서 표시된 말의 뜻을 고르세요.',
  H03:'표시된 읽기에 맞는 한자 표기를 고르세요.',
  H04:'표시된 말 전체의 읽기를 히라가나로 입력하세요.',
};

export function unit(entries) {
  return entries.flatMap(([key,topic,focus,word,kana,meaning,practice,exam,read,gloss,spell,form,skill,note=''])=>{
    const group='kanji:'+key;
    // 선택형 오답은 연습과 평가에서 마지막 보기 한 개 이상이 달라진다.
    const choices={H01:read,H02:gloss,H03:spell,H04:[]};
    const answers={H01:kana,H02:meaning,H03:word,H04:kana};
    function question(type,set,example) {
      const [sentence,translation]=example;
      const answer=answers[type];
      const options=type==='H04'?[]:[answer,...choices[type].slice(set==='P'?0:1,set==='P'?3:4)];
      const text=sentence.replace('_','【'+(type==='H03'?kana:word)+'】');
      const prompt=note&&(type==='H01'||type==='H04')?prompts[type]+' '+note:prompts[type];
      return {
        id:'kanji.'+key+'.'+set+'.'+type,type,form:set,goal:group+':'+type,group,topic,focus,
        prompt,text,options,answer,explain:word+'（'+kana+'） · '+meaning+'\n'+translation,
      };
    }
    return [...Object.keys(prompts).map(type=>question(type,'P',practice)),question(skill,form,exam)];
  });
}
