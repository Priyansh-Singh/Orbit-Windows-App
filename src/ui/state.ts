// What the main window is showing: which screen, which day, and any open dialog or menu.
import { useEffect, useState } from 'preact/hooks';
import type { PlanTask, TimeOfDay } from '../model/types';

export type Screen = 'plan' | 'lists' | 'progress' | 'settings';
export type PlanMode = 'day' | 'week' | 'month';

export interface EditorRequest {
  task?: PlanTask;
  /** For a new task. */
  day?: string;
  timeOfDay?: TimeOfDay;
  startMinute?: number;
  title?: string;
}

export interface MenuRequest {
  task: PlanTask;
  key: string;
  x: number;
  y: number;
}

class UIState {
  screen: Screen = 'plan';
  planMode: PlanMode = 'day';
  cursor = new Date();
  search = '';
  editor: EditorRequest | null = null;
  brainDump = false;
  menu: MenuRequest | null = null;
  burst = 0;
  listId: string | null = null;
  toast: string | null = null;
  private listeners = new Set<() => void>();
  private toastTimer: ReturnType<typeof setTimeout> | undefined;

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  set(change: Partial<Pick<UIState, 'screen' | 'planMode' | 'cursor' | 'search' | 'editor' | 'brainDump' | 'menu' | 'burst' | 'listId' | 'toast'>>) {
    Object.assign(this, change);
    for (const l of this.listeners) l();
  }

  private burstTimer: ReturnType<typeof setTimeout> | undefined;

  celebrate() {
    this.set({ burst: this.burst + 1 });
    // Take the confetti away once it has fallen, so nothing is left floating over the text.
    clearTimeout(this.burstTimer);
    this.burstTimer = setTimeout(() => this.set({ burst: 0 }), 4500);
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
  useEffect(() => {
    const offs = sources.map((s) => s.subscribe(bump));
    return () => offs.forEach((off) => off());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
