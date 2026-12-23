// The right-click menu for a task: done, skip, focus, edit, move, delete (contextMenu in DayView.swift).
import { useState } from 'preact/hooks';
import { dateFromKey, isToday, timeString } from '../../model/day';
import { draftFromTask } from '../../model/draft';
import { store } from '../../model/store';
import { TIME_LABEL } from '../../model/types';
import { IconCheck, IconEdit, IconFocus, IconSkip, IconTomorrow, IconTrash } from '../icons';
import { Menu } from '../menu';
import { ui, type MenuRequest, type RetimeRequest } from '../state';
import { finish } from './common';
import { DeleteMenu, goFocus } from './TaskDetail';

/** After dragging a routine task to another time. */
export function RetimeMenu({ request }: { request: RetimeRequest }) {
  const { task, key, spot } = request;
  const close = () => ui.set({ retime: null });
  const act = (onlyThis: boolean) => () => (close(), store.place(store.task(task.id) ?? task, key, spot, { onlyThis }));
  const when = spot.startMinute !== undefined ? timeString(spot.startMinute) : TIME_LABEL[spot.timeOfDay].toLowerCase();
  return (
    <Menu at={{ x: request.x, y: request.y }} onClose={close} head={`${task.emoji} ${task.title} → ${when}`}>
      <button role="menuitem" onClick={act(true)}>Just {isToday(dateFromKey(key)) ? 'today' : 'this day'}</button>
      <button role="menuitem" onClick={act(false)}>Every time it repeats</button>
    </Menu>
  );
}

export function TaskMenu({ request }: { request: MenuRequest }) {
  const { key } = request;
  const task = store.task(request.task.id) ?? request.task;
  const at = { x: request.x, y: request.y };
  const [confirmDelete, setConfirmDelete] = useState(false);
  const status = store.statusOf(task, key);
  const close = () => ui.set({ menu: null });
  if (confirmDelete) return <DeleteMenu key="delete" task={task} dayOnly={key} at={at} onClose={close} />;

  const act = (f: () => void) => () => (close(), f());
  return (
    <Menu key="menu" at={at} onClose={close} head={`${task.emoji} ${task.title}${task.startMinute !== undefined ? ` · ${timeString(task.startMinute)}` : ''}`}>
      <button role="menuitem" onClick={act(() => finish(task, key))}><IconCheck size={14} />{status === 'done' ? 'Mark not done' : 'Mark done'}</button>
      <button role="menuitem" onClick={act(() => store.toggleSkip(task, key))}><IconSkip size={14} />{status === 'skipped' ? 'Unskip' : 'Skip'}</button>
      <button role="menuitem" onClick={act(() => goFocus(task, key))}><IconFocus size={14} />Focus on this</button>
      <hr />
      <button role="menuitem" onClick={act(() => ui.set({ editor: draftFromTask(task, key) }))}><IconEdit size={14} />Edit</button>
      <button role="menuitem" onClick={act(() => (store.moveToTomorrow(task, key), ui.say(isToday(dateFromKey(key)) ? 'Moved to tomorrow' : 'Moved to the next day')))}><IconTomorrow size={14} />Move to tomorrow</button>
      <hr />
      <button role="menuitem" class="danger" onClick={() => setConfirmDelete(true)}><IconTrash size={14} />Delete</button>
    </Menu>
  );
}
