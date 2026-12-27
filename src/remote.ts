// How Orbit's small windows (focus, quick add, tray, reminders) talk to the main window,
// which owns the data, the sync and the focus timer.
import { emit, listen } from './bridge';
import { applyLook } from './look';
import type { FocusState, NoiseKind } from './focus';
import { store } from './model/store';
import type { AppData } from './model/types';

export type Command =
  | { type: 'focus.toggle' }
  | { type: 'focus.stop' }
  | { type: 'focus.reset' }
  | { type: 'focus.addMinute' }
  | { type: 'focus.nextStep' }
  | { type: 'focus.minutes'; minutes: number }
  | { type: 'focus.finishTask' }
  | { type: 'focus.noise'; noise: NoiseKind }
  | { type: 'task.done'; id: string; key: string }
  | { type: 'task.skip'; id: string; key: string }
  | { type: 'task.tomorrow'; id: string; key: string }
  | { type: 'task.focus'; id: string; key: string }
  | { type: 'quick.add'; text: string; target: 'plan' | 'list' }
  | { type: 'mood.set'; mood: number; key: string }
  | { type: 'show'; screen?: 'plan' | 'lists' | 'focus' | 'planet' | 'progress' | 'settings' }
  | { type: 'quickAdd' }
  /** A reminder or check-in pop-up went away, so the next one can show. */
  | { type: 'toast.closed' }
  | { type: 'quit' };

export interface Mirror {
  data: AppData;
  sync: { on: boolean; phase: string; text: string };
}

export const EV_STATE = 'orbit:state';
export const EV_FOCUS = 'orbit:focus';
export const EV_HELLO = 'orbit:hello';
export const EV_COMMAND = 'orbit:command';
/** From lib.rs: true when the main window is shown, false when it goes to the tray. */
export const EV_AWAKE = 'orbit:awake';

/** The child window's copy of what the main window has. */
class Remote {
  sync: Mirror['sync'] = { on: false, phase: 'off', text: '' };
  focus: FocusState | null = null;
  focusAt = 0;
  ready = false;
  private listeners = new Set<() => void>();

  subscribe(l: () => void) {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private changed() {
    for (const l of this.listeners) l();
  }

  async start() {
    await listen<Mirror>(EV_STATE, (m) => {
      store.mirror(m.data);
      applyLook(m.data.settings);
      this.sync = m.sync;
      this.ready = true;
      this.changed();
    });
    await listen<FocusState>(EV_FOCUS, (f) => {
      this.focus = f;
      this.focusAt = Date.now();
      this.changed();
    });
    await emit(EV_HELLO, {});
  }

  /** Seconds left on the focus timer, counted down locally between updates. */
  remaining(now = Date.now()): number {
    const f = this.focus;
    if (!f) return 0;
    if (f.phase !== 'running') return f.remaining;
    return Math.max(0, f.remaining - (now - this.focusAt) / 1000);
  }

  send(cmd: Command) {
    void emit(EV_COMMAND, cmd);
  }
}

export const remote = new Remote();
