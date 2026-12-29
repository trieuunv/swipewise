import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { createPortal } from 'react-dom';

export type Option<T extends string | number> = readonly [value: T, label: string, disabled?: boolean];

const GAP = 4;
const EDGE = 8;
const MAX_HEIGHT = 300;
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase();

/** The list below (or above) its anchor. It sits in the top layer, so no scroll area or popup edge cuts it off. */
export function Menu<T extends string | number>({ id, label, anchor, options, value, active, onActive, onPick }: {
  id: string; label?: string | undefined; anchor: RefObject<HTMLElement | null>; options: readonly Option<T>[]; value?: T | undefined; active: number;
  onActive: (index: number) => void; onPick: (value: T) => void;
}) {
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = menu.current!;
    el.showPopover();
    const place = () => {
      const box = anchor.current!.getBoundingClientRect();
      const below = innerHeight - box.bottom - GAP - EDGE;
      const above = box.top - GAP - EDGE;
      el.style.minWidth = `${box.width}px`;
      const wanted = Math.min(MAX_HEIGHT, el.scrollHeight + 2);
      const up = below < wanted && above > below;
      el.style.maxHeight = `${Math.min(MAX_HEIGHT, up ? above : below)}px`;
      // A list wider than its button lines up with the button's right edge when the button is on the right.
      const left = box.left + box.width / 2 > innerWidth / 2 ? box.right - el.offsetWidth : box.left;
      el.style.left = `${Math.max(EDGE, Math.min(left, innerWidth - el.offsetWidth - EDGE))}px`;
      el.style.top = `${up ? box.top - GAP - el.offsetHeight : box.bottom + GAP}px`;
    };
    place();
    const onScroll = (e: Event) => { if (e.target !== el) place(); };
    addEventListener('scroll', onScroll, true);
    addEventListener('resize', place);
    return () => { removeEventListener('scroll', onScroll, true); removeEventListener('resize', place); };
  }, [anchor, options.length]);

  useLayoutEffect(() => { menu.current!.children[active]?.scrollIntoView({ block: 'nearest' }); }, [active]);

  // Outside any <label>: a click inside one would press the button again.
  return createPortal(
    <div ref={menu} id={id} role="listbox" aria-label={label} popover="manual" className="menu" onMouseDown={(e) => e.preventDefault()}>
      {options.map(([key, text, disabled], i) => (
        <div
          key={key} id={`${id}-${i}`} role="option" aria-selected={key === value} aria-disabled={disabled || undefined} data-active={i === active || undefined}
          className="menu-item" onPointerMove={() => !disabled && i !== active && onActive(i)} onClick={() => !disabled && onPick(key)}
        >
          <span className="min-w-0 flex-1 truncate" title={text}>{text}</span>
          {value !== undefined && <Check size={14} aria-hidden className={`shrink-0 text-accent ${key === value ? '' : 'invisible'}`} />}
        </div>
      ))}
    </div>,
    document.body,
  );
}

/** Replaces the browser's own <select>, with the same keys: arrows, Home, End, Enter, Space, Esc, Tab and typing to search. */
export function Select<T extends string | number>({ value, options, onChange, className = '', placeholder = '', 'aria-label': label }: {
  value: T; options: readonly Option<T>[]; onChange: (value: T) => void; className?: string; placeholder?: string; 'aria-label'?: string;
}) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const typed = useRef({ text: '', at: 0 });
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const current = options.findIndex(([key]) => key === value);

  useEffect(() => { if (open && active >= options.length) setActive(options.length - 1); }, [open, active, options.length]);

  /** The first enabled option from `from`, walking by `step`. */
  const enabled = (from: number, step: 1 | -1) => {
    for (let i = from; i >= 0 && i < options.length; i += step) if (!options[i]![2]) return i;
    return active;
  };
  const show = () => { setActive(current >= 0 ? current : enabled(0, 1)); setOpen(true); };
  const pick = (next: T) => { setOpen(false); if (next !== value) onChange(next); };

  const search = (char: string) => {
    const now = Date.now();
    const text = now - typed.current.at > 700 ? plain(char) : typed.current.text + plain(char);
    typed.current = { text, at: now };
    const from = open ? active : current;
    const start = text.length === 1 ? from + 1 : Math.max(from, 0);
    for (let n = 0; n < options.length; n++) {
      const i = (start + n) % options.length;
      if (!options[i]![2] && plain(options[i]![1]).startsWith(text)) { setActive(i); setOpen(true); return; }
    }
    if (!open) show();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.nativeEvent.isComposing) return;
    const typing = Date.now() - typed.current.at < 700;
    if (e.key.length === 1 && (e.key !== ' ' || (open && typing))) { e.preventDefault(); search(e.key); return; }
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); show(); }
      return;
    }
    const moves: Record<string, () => number> = {
      ArrowDown: () => enabled(active + 1, 1),
      ArrowUp: () => enabled(active - 1, -1),
      PageDown: () => enabled(Math.min(active + 8, options.length - 1), -1),
      PageUp: () => enabled(Math.max(active - 8, 0), 1),
      Home: () => enabled(0, 1),
      End: () => enabled(options.length - 1, -1),
    };
    const move = moves[e.key];
    if (move) { e.preventDefault(); setActive(move()); return; }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'Tab') {
      if (e.key !== 'Tab') e.preventDefault();
      const option = options[active];
      if (option) pick(option[0]); else setOpen(false);
    }
  };

  return (
    <>
      <button
        ref={button} type="button" role="combobox" aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? id : undefined}
        aria-activedescendant={open && active >= 0 ? `${id}-${active}` : undefined}
        className={`field select ${className}`} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKeyDown} onBlur={() => setOpen(false)}
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate">{options[current]?.[1] ?? placeholder}</span>
          {/* Keeps the button as wide as its longest option, so choosing one never moves the page. */}
          {options.map(([key, text]) => <span key={key} aria-hidden data-label={text} className="select-size" />)}
        </span>
        <ChevronDown size={15} aria-hidden className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <Menu id={id} label={label} anchor={button} options={options} value={value} active={active} onActive={setActive} onPick={pick} />}
    </>
  );
}
