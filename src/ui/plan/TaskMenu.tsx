// The menu for a task: done, skip, focus, edit, move, delete.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { focus } from '../../focus';
import { dateFromKey, isToday, timeString } from '../../model/day';
import { store } from '../../model/store';
import { openWindow } from '../../bridge';
import { IconCheck, IconEdit, IconFocus, IconSkip, IconTomorrow, IconTrash } from '../icons';
import { ui, type MenuRequest } from '../state';
import { finish } from './common';

export function TaskMenu({ request }: { request: MenuRequest }) {
  const { task, key } = request;
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: request.x, top: request.y });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const status = store.statusOf(task, key);
  const close = () => ui.set({ menu: null });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setPos({
      left: Math.max(8, Math.min(request.x, window.innerWidth - r.width - 8)),
      top: Math.max(8, Math.min(request.y, window.innerHeight - r.height - 8)),
    });
  }, [request.x, request.y, confirmDelete]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown, true);
    ref.current?.querySelector('button')?.focus();
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onDown, true);
    };
  }, []);

  const act = (f: () => void) => () => {
    close();
    f();
  };
  const date = dateFromKey(key);
  const head = `${task.emoji} ${task.title}${task.startMinute !== undefined ? ` · ${timeString(task.startMinute)}` : ''}`;

  return (
    <div class="menu rise" ref={ref} role="menu" style={pos} onContextMenu={(e) => e.preventDefault()}>
      <div class="head" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 260 }}>{head}</div>
      {confirmDelete ? (
        <>
          <button role="menuitem" class="danger" onClick={act(() => (store.deleteTask(task, key), ui.say('Removed from this day')))}><IconTrash size={14} />Only this day</button>
          <button role="menuitem" class="danger" onClick={act(() => (store.deleteTask(task), ui.say('Deleted')))}><IconTrash size={14} />Every day</button>
          <hr />
          <button role="menuitem" onClick={() => setConfirmDelete(false)}>Cancel</button>
        </>
      ) : (
        <>
          <button role="menuitem" onClick={act(() => finish(task, key))}><IconCheck size={14} />{status === 'done' ? 'Not done' : 'Done'}</button>
          <button role="menuitem" onClick={act(() => store.toggleSkip(task, key))}><IconSkip size={14} />{status === 'skipped' ? 'Unskip' : 'Skip'}</button>
          {isToday(date) && status !== 'done' && (
            <button role="menuitem" onClick={act(() => {
              focus.attach(task, key);
              focus.start();
              void openWindow('mini');
            })}><IconFocus size={14} />Focus on this</button>
          )}
          <hr />
          <button role="menuitem" onClick={act(() => ui.set({ editor: { task } }))}><IconEdit size={14} />Edit</button>
          <button role="menuitem" onClick={act(() => (store.moveToTomorrow(task, key), ui.say('Moved to tomorrow')))}><IconTomorrow size={14} />Move to tomorrow</button>
          <hr />
          {task.repeatDays.length ? (
            <button role="menuitem" class="danger" onClick={() => setConfirmDelete(true)}><IconTrash size={14} />Delete</button>
          ) : (
            <button role="menuitem" class="danger" onClick={act(() => (store.deleteTask(task), ui.say('Deleted')))}><IconTrash size={14} />Delete</button>
          )}
        </>
      )}
    </div>
  );
}
