// To-do lists: the lists on the left of the panel, the chosen list by priority on the right.
import { Fragment } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { LIST_TEMPLATES, listSuggestions } from '../model/catalog';
import { dayKey, duration } from '../model/day';
import { doneDays } from '../model/doneItems';
import { draftForList, draftFromItem } from '../model/draft';
import { store } from '../model/store';
import { PRIORITY_TITLE, type Priority, type TodoItem, type TodoList } from '../model/types';
import { Check, EmojiBadge, itemColor, PlannerOrb } from './art';
import { IconCheck, IconDown, IconEdit, IconMore, IconPlan, IconPlus, IconRefresh, IconTrash, IconX } from './icons';
import { Confirm, Dialog, Menu, under, type At } from './menu';
import { Points } from './plan/common';
import { PRIORITIES, priorityName } from './plan/TaskEditor';
import { EmojiPicker } from './EmojiPicker';
import { useSettling, type Settling } from './settle';
import { ui, useAutoFocus, useSubscribe } from './state';

/** The ring plays only right after an item is ticked, not every time the list is shown. */
export const justDone = (item: TodoItem) => item.done && !!item.doneAt && Date.now() - Date.parse(item.doneAt) < 1500;

/** Renaming in place: Enter or clicking away saves, Escape puts it back. */
function RenameField({ value, label, style, onDone }: { value: string; label: string; style?: preact.JSX.CSSProperties; onDone: (next?: string) => void }) {
  const [text, setText] = useState(value);
  const ref = useAutoFocus<HTMLInputElement>();
  // Taking the field away also makes it lose the focus; only the first ending counts.
  const over = useRef(false);
  const end = (next?: string) => {
    if (over.current) return;
    over.current = true;
    onDone(next?.trim() || undefined);
  };
  return (
    <input class="field" style={style} value={text} ref={ref} aria-label={label} onInput={(e) => setText((e.target as HTMLInputElement).value)} onBlur={() => end(text)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') end(text);
        if (e.key === 'Escape') (e.preventDefault(), end());
      }} />
  );
}

/** "30m · 3 steps", when an item has them. */
export function itemExtras(item: TodoItem): string {
  const steps = item.subtasks?.length ?? 0;
  return [item.minutes ? duration(item.minutes) : '', steps ? `${steps} step${steps === 1 ? '' : 's'}` : '', item.notes ? 'Notes' : ''].filter(Boolean).join(' · ');
}

function ItemRow({ item, list, motion = '' }: { item: TodoItem; list: TodoList; motion?: string }) {
  const [menu, setMenu] = useState<At | null>(null);
  const toggle = () => {
    if (!store.toggleItem(item.id, list.id)) return;
    ui.celebrate();
    ui.showPaid(item.id, dayKey(new Date()));
  };
  const extras = itemExtras(item);
  return (
    <div class={`item ${item.done ? 'done' : ''} ${motion}`} onContextMenu={(e) => (e.preventDefault(), setMenu({ x: e.clientX, y: e.clientY }))}>
      <button class="open" aria-label={`Open ${item.title}`} onClick={() => ui.set({ editor: draftFromItem(item, list.id) })}>
        <EmojiBadge emoji={item.emoji} color={itemColor(item.id)} muted={item.done} />
        <span class="ttl">{item.title}{extras && <small>{extras}</small>}</span>
      </button>
      <span class="acts">
        {!item.done && <button class="iconbtn" aria-label="Add to today's plan" title="Add to today's plan" onClick={() => (store.scheduleToday(item), ui.say(`${item.title} is on today's plan`))}><IconPlan size={14} /></button>}
        <button class="iconbtn" aria-label="More" onClick={(e) => setMenu({ x: e.clientX, y: e.clientY })}><IconMore size={14} /></button>
      </span>
      <Points id={item.id} day={item.done && item.doneAt ? dayKey(new Date(item.doneAt)) : undefined} />
      <button class="checkbtn" aria-label={item.done ? `Mark ${item.title} not done` : `Finish ${item.title}`} onClick={toggle}>
        <Check state={item.done ? 'done' : undefined} ring={justDone(item)} />
      </button>
      {menu && <ItemMenu item={item} list={list} at={menu} onClose={() => setMenu(null)} />}
    </div>
  );
}

function ItemMenu({ item, list, at, onClose }: { item: TodoItem; list: TodoList; at: At; onClose: () => void }) {
  const act = (f: () => void) => () => (onClose(), f());
  return (
    <Menu at={at} onClose={onClose}>
      <button role="menuitem" onClick={act(() => (store.scheduleToday(item), ui.say(`${item.title} is on today's plan`)))}><IconPlan size={14} />Add to today's plan</button>
      <button role="menuitem" onClick={act(() => ui.set({ editor: draftFromItem(item, list.id) }))}><IconEdit size={14} />Edit</button>
      <hr />
      {PRIORITIES.map((p) => (
        <button role="menuitemradio" aria-checked={item.priority === p} key={p} onClick={act(() => store.setPriority(p, item.id, list.id))}>
          <span class={`prio-${p}`} style={{ width: 10, height: 10, borderRadius: 5, boxShadow: 'inset 0 0 0 1px rgba(var(--fg-rgb),.3)' }} />
          <span style={{ flex: 1 }}>{priorityName(p)}</span>
          {item.priority === p && <IconCheck size={13} />}
        </button>
      ))}
      <hr />
      <button role="menuitem" class="danger" onClick={act(() => store.deleteItem(item.id, list.id))}><IconTrash size={14} />Delete</button>
    </Menu>
  );
}

const PRIORITY_PLACEHOLDER: Record<Priority, string> = { high: 'Need focus', medium: 'Not urgent', low: 'No rush', none: 'Add it to your list' };

function PrioritySymbol({ p }: { p: Priority }) {
  if (p === 'none') return null;
  if (p === 'medium') return <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="3.5" fill="currentColor" /></svg>;
  return (
    <svg width="9" height="8" viewBox="0 0 9 8" aria-hidden="true">
      <path d={p === 'high' ? 'M4.5 0.5L8.5 7.5H0.5Z' : 'M4.5 7.5L8.5 0.5H0.5Z'} fill="currentColor" />
    </svg>
  );
}

/** The dashed "add here" slot. It opens the quick add bar on that priority. */
function AddSlot({ list, priority }: { list: TodoList; priority: Priority }) {
  return (
    <button class="slot" onClick={() => ui.set({ quick: draftForList(list.id, priority) })}>
      <span>{PRIORITY_PLACEHOLDER[priority]}</span>
      <span class="plus"><IconPlus size={11} /></span>
    </button>
  );
}

function PrioritySection({ p, items, list, settling }: { p: Priority; items: TodoItem[]; list: TodoList; settling: Settling }) {
  const [open, setOpen] = useState(true);
  const left = items.filter((i) => !i.done).length;
  return (
    <section class="section" aria-label={PRIORITY_TITLE[p]}>
      <button class={`pill prio-${p} ${open ? '' : 'closed'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <PrioritySymbol p={p} />
        {PRIORITY_TITLE[p]}{left ? ` (${left})` : ''}
        <span class="chev"><IconDown size={11} /></span>
      </button>
      {open && (
        <>
          {items.map((i) => <ItemRow key={i.id} item={i} list={list} motion={settling.motion(i.id)} />)}
          <AddSlot list={list} priority={p} />
        </>
      )}
    </section>
  );
}

/** What's finished, by the day it was finished. Earlier days stay folded away until you ask for them. */
function DoneItems({ list, items, settling }: { list: TodoList; items: TodoItem[]; settling: Settling }) {
  const [open, setOpen] = useState(true);
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const days = doneDays(items);
  const today = dayKey(new Date());
  const earlier = days.filter((d) => d.key !== today).reduce((n, d) => n + d.items.length, 0);
  return (
    <section class="section donesec" aria-label="Done">
      <button class={`pill donepill ${open ? '' : 'closed'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <IconCheck size={12} />
        {`DONE (${items.length})`}
        <span class="chev"><IconDown size={11} /></span>
      </button>
      {open && (
        <>
          {days.filter((d) => all || d.key === today).map((d) => (
            <Fragment key={d.key}>
              <div class="doneday">{d.title}</div>
              {d.items.map((i) => <ItemRow key={i.id} item={i} list={list} motion={settling.motion(i.id)} />)}
            </Fragment>
          ))}
          {earlier > 0 && <button class="earlier" onClick={() => setAll(!all)}>{all ? 'Hide earlier days' : `Show earlier (${earlier})`}</button>}
        </>
      )}
    </section>
  );
}

function NewListDialog({ onClose }: { onClose: (id?: string) => void }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('📝');
  const used = new Set(store.data.lists.map((l) => l.templateId).filter(Boolean));
  const ref = useAutoFocus<HTMLInputElement>();
  const create = (n: string, e: string, templateId?: string) => onClose(store.addList(n, e, templateId));
  return (
    <Dialog label="New list" width="min(520px, calc(100vw - 48px))" guard={!!name.trim()} onClose={() => onClose()}>
      <form onSubmit={(e) => (e.preventDefault(), name.trim() && create(name.trim(), emoji))}>
        <div class="dhead">
          <h2>New list</h2>
          <button type="button" class="iconbtn" aria-label="Close" onClick={() => onClose()}><IconX size={14} /></button>
        </div>
        <div class="dbody">
          <div class="row" style={{ flexWrap: 'nowrap' }}>
            <span class="btn" style={{ width: 40, height: 36, fontSize: 18, padding: 0 }}>{emoji}</span>
            <input class="field" style={{ flex: 1, height: 36 }} placeholder="List name" value={name} ref={ref} onInput={(e) => setName((e.target as HTMLInputElement).value)} aria-label="List name" />
          </div>
          <EmojiPicker value={emoji} onPick={setEmoji} />
          <div>
            <div class="label">Start from</div>
            <div class="sugg">
              {LIST_TEMPLATES.filter((t) => !used.has(t.id)).map((t) => (
                <button type="button" key={t.id} class="chip" onClick={() => create(t.name, t.emoji, t.id)}>{t.emoji} {t.name}</button>
              ))}
            </div>
          </div>
        </div>
        <div class="dfoot">
          <button type="button" class="btn" onClick={() => onClose()}>Cancel</button>
          <button type="submit" class="btn primary" disabled={!name.trim()}>Create list</button>
        </div>
      </form>
    </Dialog>
  );
}

function ListHeaderMenu({ list, at, onClose, onRename, onDelete }: { list: TodoList; at: At; onClose: () => void; onRename: () => void; onDelete: () => void }) {
  const [emoji, setEmoji] = useState(false);
  const done = list.items.filter((i) => i.done).length;
  const act = (f: () => void) => () => (onClose(), f());
  return (
    <Menu at={at} onClose={onClose} width={emoji ? 290 : undefined}>
      {emoji ? (
        <div style={{ width: 340, padding: 6 }}><EmojiPicker value={list.emoji} onPick={(e) => act(() => store.setListEmoji(list.id, e))()} /></div>
      ) : (
        <>
          <button role="menuitem" onClick={act(onRename)}><IconEdit size={14} />Rename list</button>
          <button role="menuitem" onClick={() => setEmoji(true)}><span style={{ width: 14, textAlign: 'center' }}>{list.emoji}</span>Change emoji</button>
          <button role="menuitem" disabled={!done} onClick={act(() => store.clearCompleted(list.id))}><IconCheck size={14} />Clear completed{done ? ` (${done})` : ''}</button>
          {!list.isDefault && (
            <>
              <hr />
              <button role="menuitem" class="danger" onClick={act(onDelete)}><IconTrash size={14} />Delete list</button>
            </>
          )}
        </>
      )}
    </Menu>
  );
}

/** A few ideas at a time, with a button for more (suggestions in ListsView.swift). */
function Suggestions({ list }: { list: TodoList }) {
  const [seed, setSeed] = useState(0);
  const titles = new Set(list.items.map((i) => i.title.toLowerCase()));
  const pool = listSuggestions(list.templateId).filter(([t]) => !titles.has(t.toLowerCase()));
  if (!pool.length) return null;
  const SHOWN = 6;
  const from = (seed * SHOWN) % pool.length;
  const picks = [...pool.slice(from), ...pool.slice(0, from)].slice(0, SHOWN);
  return (
    <div class="section" style={{ marginTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span class="cap">Suggested</span>
        {pool.length > SHOWN && <button class="iconbtn" aria-label="More suggestions" title="More suggestions" onClick={() => setSeed(seed + 1)}><IconRefresh size={13} /></button>}
      </div>
      <div class="sugg">
        {picks.map(([t, e]) => (
          <button key={t} class="chip" onClick={() => store.addItem(t, 'none', list.id, e)}>{e} {t}</button>
        ))}
      </div>
    </div>
  );
}

export function ListsScreen() {
  useSubscribe(store, ui);
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState<At | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const lists = store.data.lists;
  const list = lists.find((l) => l.id === ui.listId) ?? store.defaultList;
  if (!list) return null;
  const items = store.sortedItems(list.id);
  const open = items.filter((i) => !i.done).length;
  const showDone = store.settings.showCompleted;
  const settling = useSettling(list.id, list.items.filter((i) => i.done).map((i) => i.id));
  const finished = list.items.filter((i) => i.done && !settling.held(i.id));

  return (
    <>
      <div class="toolbar">
        <div class="group">
          {renaming ? (
            <RenameField key={list.id} value={list.name} label="List name" style={{ height: 34, fontSize: 18, width: 260 }} onDone={(next) => {
              setRenaming(false);
              if (next) store.renameList(list.id, next);
            }} />
          ) : (
            <h1 onDblClick={() => setRenaming(true)}>{list.emoji} {list.name}</h1>
          )}
          <span class="count">{open} open</span>
        </div>
        <div class="group">
          <button class="btn" onClick={() => ui.set({ brainDump: true })}><PlannerOrb size={16} />Brain dump</button>
          <button class="btn icon" aria-label="List options" aria-haspopup="menu" onClick={(e) => setMenu(under(e, 'right'))}><IconMore size={14} /></button>
          <button class="btn primary" onClick={() => setCreating(true)}><IconPlus size={13} />New list</button>
        </div>
      </div>
      <div class="lists">
        <div class="listnav" role="tablist" aria-label="Lists">
          {lists.map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === list.id} class={`l ${l.id === list.id ? 'on' : ''}`} onClick={() => (setRenaming(false), ui.set({ listId: l.id }))}>
              <span>{l.emoji}</span>
              <span class="n">{l.name}</span>
              <span class="count">{l.items.filter((i) => !i.done).length}</span>
            </button>
          ))}
        </div>
        <div class="listbody">
          <div class="sections">
          {PRIORITIES.map((p) => {
            const these = list.items
              .filter((i) => i.priority === p && (!i.done || settling.held(i.id)))
              .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
            return <PrioritySection key={`${list.id}-${p}`} p={p} items={these} list={list} settling={settling} />;
          })}
          {showDone && <DoneItems key={`${list.id}-done`} list={list} items={finished} settling={settling} />}
          <Suggestions key={list.id} list={list} />
          </div>
        </div>
      </div>
      {creating && <NewListDialog onClose={(id) => (setCreating(false), id && ui.set({ listId: id }))} />}
      {menu && <ListHeaderMenu list={list} at={menu} onClose={() => setMenu(null)} onRename={() => setRenaming(true)} onDelete={() => setDeleting(true)} />}
      {deleting && <Confirm title="Delete this list?" text={`"${list.name}" and everything on it will be removed${list.items.length ? ` (${list.items.length} item${list.items.length === 1 ? '' : 's'})` : ''}.`} action="Delete list" onClose={() => setDeleting(false)}
        onConfirm={() => (store.deleteList(list.id), ui.set({ listId: null }))} />}
    </>
  );
}
