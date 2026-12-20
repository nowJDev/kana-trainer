// 생활 주제와 난이도의 적용 범위를 설정·재도전·매체 대체에서 공유한다.
export const topics=["사람·인사·관계","시간·계획·약속","집·물건·집안일","음식·외식","쇼핑·옷·결제","교통·길찾기·여행","학교·직장","취미·자연·날씨","몸·건강·감정","연락·미디어·공공서비스"];
export const bands=['기초','생활','응용'];
const has=value=>value!=='' && value!=null;

export function usesScope({domain,type}) {
  return !['K','R','L'].includes(domain||type?.[0]);
}

export function limited(filters) {
  return usesScope(filters) && (has(filters.topic)||+filters.band>0);
}

export function practicePool(items,filters) {
  const {domain,type,script,level,sound,topic,band}=filters;
  const scoped=usesScope(filters);
  const lifeOnly=limited(filters);
  return items.filter(q=>{
    if (domain && domain!==q.type[0] || type && q.type!==type ||
        script && script!==q.script || level && +level!==q.level) return false;
    if (q.audio && !(sound||domain==='L'||type?.startsWith('L'))) return false;
    if (!scoped) return true;
    if (!'WGD'.includes(q.type[0])) return !lifeOnly;
    if (has(topic) && q.topic!==+topic) return false;
    return !has(band) || q.band===+band;
  });
}

export function scopeTitle(filters) {
  if (!filters || !usesScope(filters)) return '';
  return ' · '+(topics[filters.topic]??'모든 주제')+' · '+(bands[filters.band]??'모든 난이도');
}

export function replacementPool(items,filters) {
  if (!filters) return practicePool(items,{band:'0'});
  const {topic,band,script,level}=filters;
  return practicePool(items,{topic:usesScope(filters)?topic:'',band:usesScope(filters)?band:'0',script,level});
}

export function widerOptions(items,filters) {
  const changes=[['type','유형 전체'],['band','난이도 전체'],['topic','주제 전체'],
    ['script','문자 전체'],['level','단계 전체']];
  return changes.filter(([key])=>has(filters[key])&&practicePool(items,{...filters,[key]:''}).length);
}
