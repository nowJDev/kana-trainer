// N4 원고의 같은 학습 목표에 평가 한 문제와 별도 연습 한 문제를 연결한다.
const prompts={
  H01:'표시한 말의 읽기를 고르세요.',
  H03:'표시한 말에 맞는 한자 표기를 고르세요.',
  J01:'문맥에 맞는 낱말로 빈칸을 채우세요.',
  J02:'표시한 표현과 뜻이 가장 가까운 말을 고르세요.',
  J03:'빈칸에 들어갈 문법 표현을 고르세요.',
  J04:'앞의 내용에 이어질 자연스러운 문장을 고르세요.'
};

// 문자·어휘·문법은 두 문맥의 공통 보기 3개와 문맥별 오답 1개를 쓴다.
// 문장 구성에서는 # 뒤의 틀에 후보를 넣어 완성된 문장을 제시한다.
export function pair(key,type,choices,exam,practice,reason) {
  const [answer,b,c,d,e]=choices.split(' ');
  const marked=type==='H01'||type==='H03'||type==='J02';
  return [exam,practice].map((context,i)=>{
    const [body,frame]=context.split('#');
    const [word,sentence]=marked ? body.split(' ') : ['',body];
    const text=sentence.replace('@',marked?'【'+word+'】':'（　）');
    let options=[answer,b,c,i?e:d].map(x=>frame?frame.replace('@',x):x);
    let prompt=prompts[type];
    if (type==='J03'&&i===0) {
      options=options.map(v=>text.replace('（　）',v).replace(/\{([^|]+)\|[^}]+\}/gu,'$1'));
      prompt='빈칸을 올바르게 채운 문장을 고르세요.';
    }
    const term=marked?word+' → '+answer:answer;
    return {key,type,text,options,prompt,explain:term+' · '+reason+'.'};
  });
}

export function read(key,type,prompt,exam,practice) {
  return [exam,practice].map(([text,choices,reason])=>({
    key,type,prompt,text,options:choices.split('/'),explain:reason+'.'
  }));
}

export function unit(number,topic,pairs) {
  return pairs.flatMap(rows=>rows.map(({key,type,...item},i)=>({
    id:'n4.'+number+'.'+key+(i?'.p':''),
    type,form:i?'P':key[0],topic,goal:'n4:'+number+':'+key+':'+type,
    group:'n4.'+number+'.'+key,...item,answer:item.options[0]
  })));
}
