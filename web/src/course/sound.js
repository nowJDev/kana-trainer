// 사용자가 재생한 문제의 음원만 열고, 화면을 떠날 때 요청을 취소한다.
export function player(file,onEnd) {
  const audio=new Audio();
  const button=document.querySelector('[data-b=play]');
  const status=document.querySelector('#sound-state');
  let timer,disposed=false;
  function message(label,text,error=false) {
    clearTimeout(timer);
    button.textContent=label;
    button.setAttribute('aria-label','문제 '+label);
    status.setAttribute('role',error?'alert':'status');
    status.textContent=text;
  }
  function failed() {
    if (disposed) return;
    audio.pause();
    message('다시 듣기','음성을 재생하지 못했어요. 다시 듣거나 문자 문제로 계속해 주세요.',true);
  }
  audio.onerror=failed;
  audio.onplaying=()=>message('재생 멈춤','듣는 중…');
  audio.onended=()=>{
    message('다시 듣기','들린 내용에 맞게 답하세요.');
    onEnd();
  };
  return {
    play() {
      if (!audio.paused) {
        audio.pause();
        message('이어서 듣기','재생을 멈췄어요.');
        return;
      }
      if (!audio.src || audio.error) audio.src=import.meta.env.BASE_URL+file;
      message('재생 멈춤','음성을 불러오고 있어요.');
      timer=setTimeout(failed,10000);
      audio.play().catch(error=>{ if (error.name!=='AbortError') failed(); });
    },
    stop() {
      disposed=true;
      clearTimeout(timer);
      audio.onended=audio.onerror=audio.onplaying=null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    },
  };
}
