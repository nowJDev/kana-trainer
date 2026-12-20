// 학습 데이터와 독립적으로 현재 브라우저의 화면 모드를 관리한다.
const key = 'kana-trainer:theme:v1';
const root = document.documentElement;
const media = window.matchMedia?.('(prefers-color-scheme: dark)');
export const preference = () => root.dataset.preference;

function apply(value) {
  const mode = ['light','dark'].includes(value) ? value : 'system';
  const dark = mode==='dark' || (mode==='system' && media?.matches);
  root.dataset.preference = mode;
  root.dataset.theme = dark ? 'dark' : 'light';
  root.style.colorScheme = root.dataset.theme;
  document.querySelector('meta[name="theme-color"]').content = dark ? '#151d29' : '#faf8f2';
  const radio = document.querySelector('input[name="theme"][value="'+mode+'"]');
  if (radio) radio.checked = true;
}

export function selectTheme(value) {
  apply(value);
  const warning = document.querySelector('#theme-warning');
  try {
    localStorage.setItem(key,preference());
    warning.textContent = '';
  } catch {
    warning.textContent = '브라우저 설정을 저장할 수 없어 이 탭에만 적용합니다.';
  }
}

media?.addEventListener('change', () => {
  if (preference()==='system') apply('system');
});
window.addEventListener('storage', e => {
  if (e.key!==key && e.key!==null) return;
  try {
    if (e.storageArea===localStorage) apply(localStorage.getItem(key));
  } catch { /* 이 탭에서 선택한 모드를 유지한다. */ }
});
apply(preference());
