// Dragging tasks around the plan: to another place in the day, another day, or another time in the week.
// Windows' own drag and drop belongs to Tauri here (it's for files), so this follows the mouse itself.
import { changesTime, drop, type Spot } from '../../model/arrange';
import { dateFromKey, shortTitle, timeString } from '../../model/day';
import { isRoutine, splitRoutine } from '../../model/routines';
import { store } from '../../model/store';
import { TIME_LABEL, timeOfDayFromMinute, type PlanTask, type TimeOfDay } from '../../model/types';
import { ui } from '../state';

/** How a week column turns a height into a time: pixels per hour, and how far down the day its top is. */
export const WEEK_HOUR = 56;

type Target =
  | { kind: 'day'; el: Element; key: string }
  | { kind: 'spot'; el: Element; key: string; spot: Spot }
  | { kind: 'time'; el: Element; key: string; minute: number }
  | { kind: 'any'; el: Element; key: string };

const near = (key: string) => {
  const name = shortTitle(dateFromKey(key));
  return /^(Today|Tomorrow|Yesterday)$/.test(name) ? name.toLowerCase() : name;
};

/** Saves a drop. A routine that would change its time asks first whether that's for good. */
export function apply(task: PlanTask, from: string, spot: Spot, to: string, at: { x: number; y: number }) {
  const say = () => {
    if (to !== from) ui.say(`Moved to ${near(to)}${spot.startMinute !== undefined ? `, ${timeString(spot.startMinute)}` : ''}`);
    else if (spot.startMinute !== task.startMinute) ui.say(spot.startMinute === undefined ? `Moved to ${TIME_LABEL[spot.timeOfDay].toLowerCase()}` : `Now at ${timeString(spot.startMinute)}`);
  };
  if (to === from && task.repeatDays.length && changesTime(task, spot)) {
    ui.set({ retime: { task, key: from, spot, ...at } });
    return;
  }
  store.place(task, from, spot, { to });
  say();
}

/** The tasks next to a gap that share a list with this one: a routine sorts among routine tasks, everything else among the rest. */
function neighbours(task: PlanTask, ids: string[]): PlanTask[] {
  const others = ids.map((id) => store.task(id)).filter((t): t is PlanTask => !!t && t.id !== task.id);
  const folded = store.settings.groupRoutines && splitRoutine([task, ...others]).routine.length > 0;
  return folded ? others.filter((t) => isRoutine(t) === isRoutine(task)) : others;
}

export function spotAt(task: PlanTask, tod: TimeOfDay, idsBefore: string[], idsAfter: string[]): Spot {
  const all = neighbours(task, [...idsBefore, ...idsAfter]);
  return drop(task, tod, all.filter((t) => idsBefore.includes(t.id)), all.filter((t) => idsAfter.includes(t.id)));
}

const cardsIn = (section: Element) => [...section.querySelectorAll<HTMLElement>('[data-task]')];

/** Alt + Up or Down moves the focused task one place, into the next part of the day at the edges. */
export function nudge(task: PlanTask, key: string, card: HTMLElement, dir: -1 | 1) {
  const section = card.closest<HTMLElement>('[data-tod]');
  if (!section) return;
  const near = new Set(neighbours(task, cardsIn(section).map((c) => c.dataset.task!)).map((t) => t.id));
  const list = cardsIn(section).filter((c) => c === card || near.has(c.dataset.task!));
  const ids = list.map((c) => c.dataset.task!);
  const i = list.indexOf(card);
  const at = card.getBoundingClientRect();
  const spotIn = (tod: TimeOfDay, before: string[], after: string[]) => apply(task, key, spotAt(task, tod, before, after), key, { x: at.left + 60, y: at.top + 40 });
  if (dir < 0 ? i > 0 : i < ids.length - 1) {
    const rest = ids.filter((id) => id !== task.id);
    spotIn(section.dataset.tod as TimeOfDay, rest.slice(0, i + dir), rest.slice(i + dir));
  } else {
    const next = (dir < 0 ? section.previousElementSibling : section.nextElementSibling) as HTMLElement | null;
    if (!next?.dataset.tod) return;
    const there = cardsIn(next).map((c) => c.dataset.task!);
    if (dir < 0) spotIn(next.dataset.tod as TimeOfDay, there, []);
    else spotIn(next.dataset.tod as TimeOfDay, [], there);
  }
  requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-task="${task.id}"] .tt`)?.focus()));
}

/** Call from pointerdown on anything that shows a task. Nothing happens until the mouse really moves. */
export function grab(e: PointerEvent, task: PlanTask, key: string) {
  if (e.button !== 0 || e.pointerType === 'touch') return;
  const from = e.currentTarget as HTMLElement;
  const start = { x: e.clientX, y: e.clientY };
  const box = from.getBoundingClientRect();
  const hold = { x: start.x - box.left, y: start.y - box.top };
  const inWeek = from.classList.contains('blk');
  let ghost: HTMLElement | undefined;
  let line: HTMLElement | undefined;
  let target: Target | undefined;
  let last = start;
  let scrolling = 0;

  const begin = () => {
    ghost = from.cloneNode(true) as HTMLElement;
    ghost.classList.add('dragghost');
    ghost.classList.remove('now');
    ghost.removeAttribute('data-task');
    Object.assign(ghost.style, { width: `${Math.min(box.width, 420)}px`, height: inWeek ? `${box.height}px` : '', left: '0px', top: '0px' });
    line = document.createElement('div');
    line.className = 'dropline';
    document.body.append(ghost, line);
    from.classList.add('lifted');
    document.documentElement.classList.add('dragging');
    scrolling = window.setInterval(scroll, 16);
  };

  const scroll = () => {
    const el = document.elementFromPoint(last.x, last.y)?.closest('.scroll');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const push = last.y < r.top + 48 ? last.y - (r.top + 48) : last.y > r.bottom - 48 ? last.y - (r.bottom - 48) : 0;
    if (push) (el.scrollTop += push / 5), aim();
  };

  const find = (): Target | undefined => {
    const el = document.elementFromPoint(last.x, last.y);
    if (!el) return undefined;
    const day = el.closest<HTMLElement>('[data-dropday]');
    if (day) return { kind: 'day', el: day, key: day.dataset.dropday! };
    const any = el.closest<HTMLElement>('[data-any]');
    if (any) return { kind: 'any', el: any, key: any.dataset.any! };
    const col = el.closest<HTMLElement>('[data-col]');
    if (col) {
      const r = col.getBoundingClientRect();
      const y = last.y - (inWeek ? hold.y : 0) - r.top + Number(col.dataset.top);
      const minute = Math.max(0, Math.min(1425, Math.round(((y / WEEK_HOUR) * 60) / 15) * 15));
      return { kind: 'time', el: col, key: col.dataset.col!, minute };
    }
    const section = el.closest<HTMLElement>('[data-tod]');
    if (section) {
      const cards = cardsIn(section).filter((c) => c !== from);
      const i = cards.findIndex((c) => c.getBoundingClientRect().top + c.offsetHeight / 2 > last.y);
      const at = i < 0 ? cards.length : i;
      const ids = cards.map((c) => c.dataset.task!);
      const spot = spotAt(task, section.dataset.tod as TimeOfDay, ids.slice(0, at), ids.slice(at));
      const ref = cards[at] ?? cards[at - 1] ?? section.querySelector('.pill')!;
      const r = ref.getBoundingClientRect();
      const y = cards[at] ? r.top - 5 : r.bottom + 4;
      const wide = (cards[0] ?? section).getBoundingClientRect();
      Object.assign(line!.style, { left: `${wide.left}px`, top: `${y}px`, width: `${wide.width}px` });
      line!.dataset.at = spot.startMinute !== undefined && spot.startMinute !== task.startMinute ? timeString(spot.startMinute) : '';
      return { kind: 'spot', el: section, key: section.dataset.day!, spot };
    }
    return undefined;
  };

  const aim = () => {
    if (!ghost || !line) return;
    ghost.style.transform = `translate(${last.x - Math.min(hold.x, 380)}px, ${last.y - hold.y}px)`;
    ghost.hidden = line.hidden = true;
    const next = find();
    ghost.hidden = false;
    if (target?.el !== next?.el) {
      target?.el.classList.remove('dropon');
      if (next && next.kind !== 'spot' && next.kind !== 'time') next.el.classList.add('dropon');
    }
    target = next;
    line.hidden = !next || next.kind === 'day' || next.kind === 'any';
    if (next?.kind === 'time') {
      const r = next.el.getBoundingClientRect();
      Object.assign(line.style, { left: `${r.left}px`, top: `${r.top + (next.minute / 60) * WEEK_HOUR - Number((next.el as HTMLElement).dataset.top)}px`, width: `${r.width}px` });
      line.dataset.at = timeString(next.minute);
    }
  };

  const move = (ev: PointerEvent) => {
    last = { x: ev.clientX, y: ev.clientY };
    if (!ghost && Math.hypot(last.x - start.x, last.y - start.y) < 6) return;
    if (!ghost) begin();
    ev.preventDefault();
    aim();
  };

  const finish = (save: boolean) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    window.removeEventListener('keydown', escape, true);
    if (!ghost) return;
    clearInterval(scrolling);
    // The click that ends a drag isn't a click on the card.
    const swallow = (c: MouseEvent) => (c.stopPropagation(), c.preventDefault());
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, true), 0);
    target?.el.classList.remove('dropon');
    from.classList.remove('lifted');
    document.documentElement.classList.remove('dragging');
    ghost.remove();
    line?.remove();
    ghost = undefined;
    const now = store.task(task.id);
    if (!save || !target || !now) return;
    if (target.kind === 'day') {
      if (target.key !== key) (store.moveTask(now, key, target.key), ui.say(`Moved to ${near(target.key)}`));
    } else if (target.kind === 'spot') {
      apply(now, key, target.spot, target.key, last);
    } else if (target.kind === 'any') {
      if (target.key !== key || now.startMinute !== undefined) apply(now, key, { timeOfDay: now.startMinute === undefined ? now.timeOfDay : 'anytime' }, target.key, last);
    } else if (target.key !== key || target.minute !== now.startMinute) {
      apply(now, key, { timeOfDay: timeOfDayFromMinute(target.minute), startMinute: target.minute }, target.key, last);
    }
  };
  const up = () => finish(true);
  const cancel = () => finish(false);
  const escape = (k: KeyboardEvent) => {
    if (k.key !== 'Escape' || !ghost) return;
    k.preventDefault();
    k.stopPropagation();
    finish(false);
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
  window.addEventListener('keydown', escape, true);
}

