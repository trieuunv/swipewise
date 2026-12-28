export const ACTIONS = [
  'speedUp', 'speedDown', 'speedReset', 'autoScroll', 'pip', 'clean', 'translate', 'bookmark', 'download',
] as const;
export type Action = (typeof ACTIONS)[number];

export const ACTION_LABELS: Record<Action, string> = {
  speedUp: 'Tăng tốc độ',
  speedDown: 'Giảm tốc độ',
  speedReset: 'Về tốc độ 1×',
  autoScroll: 'Bật/tắt tự chuyển video',
  pip: 'Cửa sổ nổi (PiP)',
  clean: 'Chế độ sạch',
  translate: 'Dịch mô tả và bình luận',
  bookmark: 'Lưu vào thư viện',
  download: 'Tải video',
};

type KeyLike = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey'>;
const MODIFIER_CODE = /^(Control|Alt|Shift|Meta)(Left|Right)$/;

/** Builds a layout-independent combo such as "Shift+KeyA". Null for a bare modifier press. */
export function comboFromEvent(e: KeyLike): string | null {
  if (!e.code || MODIFIER_CODE.test(e.code)) return null;
  return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', e.code]
    .filter(Boolean)
    .join('+');
}

const CODE_LABELS: Record<string, string> = {
  Period: '.', Comma: ',', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
};

export function formatCombo(combo: string): string {
  if (!combo) return 'Chưa đặt';
  return combo
    .split('+')
    .map((part) => CODE_LABELS[part] ?? part.replace(/^(Key|Digit)/, ''))
    .join(' + ');
}
