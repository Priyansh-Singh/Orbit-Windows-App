// What the main window is showing: which screen, which day, and any open dialog or menu.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Spot } from '../model/arrange';
import type { EntryDraft } from '../model/draft';
import type { EventRequest } from './plan/Events';
import type { PlanTask } from '../model/types';
import type { GoalView } from '../game/rules';

export type Screen = 'plan' | 'lists' | 'focus' | 'planet' | 'progress' | 'settings';
export type PlanMode = 'day' | 'week' | 'month';

export interface MenuRequest {
  task: PlanTask;
  key: string;
  x: number;
  y: number;
}

/** A task opened from one day of the plan. */
export interface DetailRequest {
  id: string;
  key: string;
}

/** A routine task dropped on another time: just today, or every time? */
export interface RetimeRequest {
  task: PlanTask;
  key: string;
  spot: Spot;
  x: number;
  y: number;
}

/** The goal page: a goal to change, or what a new one starts as. */
export interface GoalRequest {
  goal?: GoalView;
  kind?: GoalView['kind'];
  of?: string;
}

/** Something that was just ticked off: what it paid, and was it harder than that? */
export interface PaidRequest {
  id: string;
  key: string;
}

class UIState {
  screen: Screen = 'plan';
  planMode: PlanMode = 'day';
  cursor = new Date();
  search = '';
  /** The full add or edit page. */
  editor: EntryDraft | null = null;
  /** The quick add bar. */
  quick: EntryDraft | null = null;
  brainDump = false;
  menu: MenuRequest | null = null;
  /** The menu of a calendar event. */
  event: EventRequest | null = null;
  detail: DetailRequest | null = null;
  retime: RetimeRequest | null = null;
  /** Sorting out what's left from earlier days. */
  leftovers = false;
  /** The day whose reflection is open. */
  reflect: string | null = null;
  /** Playing the intro again from Settings. */
  intro = false;
  burst = 0;
  /** Making or changing a goal. */
  goal: GoalRequest | null = null;
  /** The goal whose card is open. */
  goalCard: string | null = null;
  /** The planet in front on the Planet tab. */
  planetId: string | null = null;
  /** A probe is on its way out: the Planet tab shows where it can land as soon as it's open. */
  launch = false;
  paid: PaidRequest | null = null;
  listId: string | null = null;
  toast: string | null = null;
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  private paidTimer: ReturnType<typeof setTimeout> | undefined;

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  set(change: Partial<Pick<UIState, 'screen' | 'planMode' | 'cursor' | 'search' | 'editor' | 'quick' | 'brainDump' | 'menu' | 'detail' | 'retime' | 'event' | 'leftovers' | 'reflect' | 'intro' | 'burst' | 'listId' | 'toast' | 'goal' | 'goalCard' | 'planetId' | 'launch' | 'paid'>>) {
    Object.assign(this, change);
    for (const l of this.listeners) l();
  }

  /** Whether something is open on top of the screen, so its shortcuts should stay quiet. */
  get covered(): boolean {
    return !!(this.editor || this.quick || this.brainDump || this.menu || this.detail || this.retime || this.leftovers || this.reflect || this.goal || this.goalCard || document.querySelector('.scrim, .menu'));
  }

  private burstTimer: ReturnType<typeof setTimeout> | undefined;

  celebrate() {
    this.set({ burst: this.burst + 1 });
    // Take the confetti away once it has fallen, so nothing is left floating over the text.
    clearTimeout(this.burstTimer);
    this.burstTimer = setTimeout(() => this.set({ burst: 0 }), 4500);
  }

  /** Shows what a finished task paid, for a few seconds. */
  showPaid(id: string, key: string) {
    clearTimeout(this.paidTimer);
    this.set({ paid: { id, key } });
    this.paidTimer = setTimeout(() => this.set({ paid: null }), 8000);
  }

  /** A short line at the bottom of the window, for things like "Moved to tomorrow". */
  say(text: string) {
    clearTimeout(this.toastTimer);
    this.set({ toast: text });
    this.toastTimer = setTimeout(() => this.set({ toast: null }), 2600);
  }
}

export const ui = new UIState();

/** Re-renders the component whenever any of these change. */
export function useSubscribe(...sources: { subscribe(l: () => void): () => void }[]) {
  const [, setN] = useState(0);
  const bump = () => setN((n) => n + 1);
  // Before the browser paints: something may load while the first frame is still on its way.
  useLayoutEffect(() => {
    const offs = sources.map((s) => s.subscribe(bump));
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/** Calls `close` on Escape. Only the newest open dialog or menu hears it. */
export function useEscape(close: () => void) {
  const latest = useRef(close);
  latest.current = close;
  useLayoutEffect(() => {
    const me = () => latest.current();
    escapes.push(me);
    return () => void escapes.splice(escapes.indexOf(me), 1);
  }, []);
}

const escapes: (() => void)[] = [];
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !e.defaultPrevented) escapes[escapes.length - 1]?.();
  });
}

/** Puts the cursor in a field once, when it appears. (Focusing from a plain `ref` does it again on every redraw,
 *  which pulls the cursor out of whatever you moved on to.) */
export function useAutoFocus<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  // Before the next paint, so nothing typed straight away goes missing.
  useLayoutEffect(() => ref.current?.focus(), []);
  return ref;
}
