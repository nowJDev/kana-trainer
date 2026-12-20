// 고정된 아이콘만 SVG로 표시하고 접근 가능한 이름은 버튼에서 제공한다.
import {
  BookOpen, NotebookPen, ChartColumn, MessageCircle, Settings, ArrowLeftRight,
  PanelsTopLeft, ScanEye, TextCursorInput, ChevronRight, LockKeyhole, Heart,
  Check, LibraryBig, X, RotateCcw, Download, Upload, Trash2, Keyboard, Send,
  BookMarked, CalendarDays, Clock3, ArrowLeft, ArrowRight, Target, Flame,
  ListChecks, PencilLine, Languages, Bookmark, CircleAlert, CircleX, SquareCheckBig,
} from 'lucide';

const icons = {
  home: BookOpen, wrong: NotebookPen, history: ChartColumn, reference: LibraryBig,
  chat: MessageCircle, settings: Settings, matching: ArrowLeftRight, choice: PanelsTopLeft,
  confusing: ScanEye, particle: TextCursorInput, next: ChevronRight, lock: LockKeyhole,
  heart: Heart, check: Check, close: X, review: RotateCcw, backup: Download, import: Upload,
  clear: Trash2, keyboard: Keyboard, send: Send, book: BookMarked, today: CalendarDays,
  time: Clock3, back: ArrowLeft, arrow: ArrowRight, target: Target, fire: Flame,
  list: ListChecks, pencil: PencilLine, language: Languages, bookmark: Bookmark,
  warning: CircleAlert, miss: CircleX, correct: SquareCheckBig,
};

export function icon(name, size = 20) {
  const shapes = icons[name].map(([tag, attrs]) => {
    const values = Object.entries(attrs).map(([key, value]) => `${key}="${value}"`).join(' ');
    return `<${tag} ${values}/>`;
  }).join('');
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`;
}
