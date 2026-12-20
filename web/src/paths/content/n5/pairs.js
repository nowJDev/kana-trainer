// N5 원고 한 쌍을 같은 목표의 평가와 별도 연습으로 펼친다.
const prompts={
  H01:'표시한 말의 읽기를 고르세요.',
  H03:'문맥에 맞는 한자 표기를 고르세요.',
  J01:'빈칸에 가장 잘 맞는 낱말을 고르세요.',
  J02:'표시한 말의 뜻을 고르세요.',
  J03:'빈칸에 알맞은 표현을 고르세요.',
  J04:'우리말과 뜻이 같고 문법에 맞는 문장을 고르세요.',
};

// 첫 보기가 정답이다. 낱말·문법은 연습에서 마지막 오답을 바꾼다.
function variants(choices) {
  const [answer,a,b,c,d]=choices.split(' ');
  return [[answer,a,b,c],[answer,a,b,d]];
}

function words(type,[choices,test,practice,reason]) {
  let target='（　）';
  if (type.startsWith('H')) {
    const [kanji,kana,meaning,...others]=choices.split(' ');
    target=type==='H01'?kanji:kana;
    choices=[type==='H01'?kana:kanji,...others].join(' ');
    reason=kanji+'（'+kana+'）는 ‘'+meaning.replaceAll('_',' ')+'’이라는 뜻입니다.';
  }
  const options=variants(choices);
  return [test,practice].map((s,i)=>({
    text:s.replace('*',type.startsWith('H')?'【'+target+'】':target),
    options:options[i],explain:reason,
  }));
}

// 문장 구성은 대괄호 안의 같은 순번끼리 결합해 완성된 네 후보를 만든다.
function sentences([test,first,practice,second,explain]) {
  return [first,second].map((template,i)=>({
    text:i?practice:test,
    options:[0,1,2,3].map(n=>template.replace(/\[([^\]]+)\]/g,(_,part)=>part.split('/')[n])),
    explain,
  }));
}

function passages([prompt,test,first,why,practice,second,because]) {
  return [{prompt,text:test,options:first.split(' '),explain:why},
    {prompt,text:practice,options:second.split(' '),explain:because}];
}

export function unit(code,topic,rows) {
  return rows.flatMap(([key,type,source,tag=topic])=>{
    const fields=source.split(';');
    const pair=type==='J04'?sentences(fields):['J05','J06'].includes(type)?passages(fields):words(type,fields);
    const goal='n5:'+code+key+':'+type;
    const group=type.startsWith('H')?'n5:'+fields[0].split(' ')[0]:goal;
    return pair.map(({text,options,explain,prompt=prompts[type]},i)=>{
      if (type==='J03'&&i===0) {
        options=options.map(v=>text.replace('（　）',v).replace(/\{([^|]+)\|[^}]+\}/gu,'$1'));
        prompt='빈칸을 올바르게 채운 문장을 고르세요.';
      }
      return {
        id:'n5.'+code+'.'+key+(i?'p':''),type,form:i?'P':key[0],goal,group,topic:tag,
        prompt,text,options,answer:options[0],explain,
      };
    });
  });
}
