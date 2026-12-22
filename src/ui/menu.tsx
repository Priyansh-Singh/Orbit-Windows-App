// A small menu at the mouse, used all over Orbit. It stays inside the window, takes the arrow keys,
// and closes on Escape or a click somewhere else.
import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useEscape } from './state';

export interface At {
  x: number;
  y: number;
  /** Opens upwards, with its bottom edge at `y`. */
  up?: boolean;
}

/** Just under a button, lined up with its left or right edge. */
export function under(e: { currentTarget: EventTarget | null }, side: 'left' | 'right' = 'left'): At {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: side === 'left' ? r.left : r.right - 220, y: r.bottom + 6 };
}

/** Just above a button, for one near the bottom of the window. */
export function above(e: { currentTarget: EventTarget | null }): At {
  const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
  return { x: r.left, y: r.top - 6, up: true };
}

export function Menu({ at, onClose, head, width, children }: { at: At; onClose: () => void; head?: string; width?: number; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: at.x, top: at.y });
  useEscape(onClose);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const left = Math.max(8, Math.min(at.x, window.innerWidth - el.offsetWidth - 8));
    const top = Math.max(8, Math.min(at.up ? at.y - el.offsetHeight : at.y, window.innerHeight - el.offsetHeight - 8));
    if (left !== pos.left || top !== pos.top) setPos({ left, top });
  });

  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const down = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    window.addEventListener('mousedown', down, true);
    ref.current?.querySelector<HTMLElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('mousedown', down, true);
      if (document.activeElement === document.body) before?.focus?.({ preventScroll: true });
    };
  }, []);

  const onKeyDown = (e: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    const all = [...(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
    const i = all.indexOf(document.activeElement as HTMLElement);
    all[(i + step + all.length) % all.length]?.focus();
  };

  return (
    <div class="menu rise" ref={ref} role="menu" style={{ ...pos, width }} onKeyDown={onKeyDown} onContextMenu={(e) => e.preventDefault()} onClick={(e) => e.stopPropagation()}>
      {head && <div class="head">{head}</div>}
      {children}
    </div>
  );
}

/** A dialog in the middle of the window, lit from the top by `tint` if it has one. `guard` keeps a stray click outside from throwing away what you typed. */
export function Dialog({ label, width, tint, guard = false, onClose, children }: { label: string; width: string; tint?: string; guard?: boolean; onClose: () => void; children: ComponentChildren }) {
  useEscape(onClose);
  return (
    <div class="scrim" onMouseDown={(e) => !guard && e.target === e.currentTarget && onClose()}>
      <div class={`dialog rise ${tint ? 'tinted' : ''}`} style={{ width, ...(tint ? { '--tint': tint } : {}) }} role="dialog" aria-modal="true" aria-label={label}>
        {children}
      </div>
    </div>
  );
}

/** "Are you sure?", for things that can't be undone. */
export function Confirm({ title, text, action, onConfirm, onClose }: { title: string; text: string; action: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Dialog label={title} width="min(400px, calc(100vw - 48px))" onClose={onClose}>
      <div class="dbody" style={{ gap: 8, padding: '22px 22px 18px' }}>
        <h2 class="serif" style={{ margin: 0, fontSize: 22 }}>{title}</h2>
        <p class="muted" style={{ margin: 0, fontSize: 13, lineHeight: 1.5 }}>{text}</p>
      </div>
      <div class="dfoot">
        <button class="btn" autofocus onClick={onClose}>Cancel</button>
        <button class="btn danger" onClick={() => (onClose(), onConfirm())}>{action}</button>
      </div>
    </Dialog>
  );
}
