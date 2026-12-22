// To-do lists: the lists on the left of the panel, the chosen list by priority on the right.
import { useEffect, useRef, useState } from 'preact/hooks';
import { EMOJI_CHOICES, LIST_TEMPLATES, listSuggestions } from '../model/catalog';
import { store } from '../model/store';
import { PRIORITY_TITLE, type Priority, type TodoItem, type TodoList } from '../model/types';
import { Check, EmojiBadge, itemColor } from './art';
import { IconDown, IconEdit, IconMore, IconPlan, IconPlus, IconTrash, IconX } from './icons';
import { ui, useSubscribe } from './state';

/** The ring plays only right after an item is ticked, not every time the list is shown. */
export const justDone = (item: TodoItem) => item.done && !!item.doneAt && Date.now() - Date.parse(item.doneAt) < 1500;

function ItemRow({ item, list }: { item: TodoItem; list: TodoList }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(item.title);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const toggle = () => {
    if (store.toggleItem(item.id, list.id)) ui.celebrate();
  };
  const commit = () => {
    setEditing(false);
    if (text.trim() && text.trim() !== item.title) store.renameItem(item.id, list.id, text);
    else setText(item.title);
  };
  return (
    <div class={`item ${item.done ? 'done' : ''}`} onContextMenu={(e) => (e.preventDefault(), setMenu({ x: e.clientX, y: e.clientY }))}>
      <EmojiBadge emoji={item.emoji} color={itemColor(item.id)} muted={item.done} />
      {editing ? (
        <input class="field" style={{ flex: 1 }} value={text} ref={(el) => el?.focus()} aria-label="Rename"
          onInput={(e) => setText((e.target as HTMLInputElement).value)} onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') (setText(item.title), setEditing(false));
          }} />
      ) : (
        <span class="ttl" onDblClick={() => setEditing(true)}>{item.title}</span>
      )}
      <span class="acts">
        {!item.done && <button class="iconbtn" aria-label="Add to today's plan" title="Add to today's plan" onClick={() => (store.scheduleToday(item), ui.say(`${item.title} is on today's plan`))}><IconPlan size={14} /></button>}
        <button class="iconbtn" aria-label="More" onClick={(e) => setMenu({ x: e.clientX, y: e.clientY })}><IconMore size={14} /></button>
      </span>
      <button class="checkbtn" aria-label={item.done ? `Mark ${item.title} not done` : `Finish ${item.title}`} onClick={toggle}>
        <Check state={item.done ? 'done' : undefined} ring={justDone(item)} />
      </button>
      {menu && <ItemMenu item={item} list={list} at={menu} onClose={() => setMenu(null)} onRename={() => setEditing(true)} />}
    </div>
  );
}

function ItemMenu({ item, list, at, onClose, onRename }: { item: TodoItem; list: TodoList; at: { x: number; y: number }; onClose: () => void; onRename: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('mousedown', down, true);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('mousedown', down, true);
      window.removeEventListener('keydown', key);
    };
  }, []);
  const act = (f: () => void) => () => (onClose(), f());
  return (
    <div class="menu rise" ref={ref} role="menu" style={{ left: Math.min(at.x, window.innerWidth - 230), top: Math.min(at.y, window.innerHeight - 300) }}>
      <button role="menuitem" onClick={act(() => (store.scheduleToday(item), ui.say(`${item.title} is on today's plan`)))}><IconPlan size={14} />Plan for today</button>
      <hr />
      {PRIORITY_ORDER.map((p) => (
        <button role="menuitemradio" aria-checked={item.priority === p} key={p} onClick={act(() => store.setPriority(p, item.id, list.id))}>
          <span class={`prio-${p}`} style={{ width: 10, height: 10, borderRadius: 5, border: p === 'none' ? '1px solid #55555a' : 'none' }} />
          {p === 'none' ? 'To-do' : p[0].toUpperCase() + p.slice(1)}
          {item.priority === p && <span style={{ marginLeft: 'auto', color: 'var(--hint)' }}>●</span>}
        </button>
      ))}
      <hr />
      <button role="menuitem" onClick={act(onRename)}><IconEdit size={14} />Rename</button>
      <button role="menuitem" class="danger" onClick={act(() => store.deleteItem(item.id, list.id))}><IconTrash size={14} />Delete</button>
    </div>
  );
}

const PRIORITY_PLACEHOLDER: Record<Priority, string> = { high: 'Need focus', medium: 'Not urgent', low: 'No rush', none: 'Add it to your list' };
const PRIORITY_ORDER: Priority[] = ['high', 'medium', 'low', 'none'];

function PrioritySymbol({ p }: { p: Priority }) {
  if (p === 'none') return null;
  if (p === 'medium') return <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true"><circle cx="4" cy="4" r="3.5" fill="currentColor" /></svg>;
  return (
    <svg width="9" height="8" viewBox="0 0 9 8" aria-hidden="true">
      <path d={p === 'high' ? 'M4.5 0.5L8.5 7.5H0.5Z' : 'M4.5 7.5L8.5 0.5H0.5Z'} fill="currentColor" />
    </svg>
  );
}

/** The dashed "add here" slot; typing in it adds to that priority, Enter keeps it open for the next one. */
function AddSlot({ list, priority }: { list: TodoList; priority: Priority }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  if (!editing) {
    return (
      <button class="slot" onClick={() => setEditing(true)}>
        <span>{PRIORITY_PLACEHOLDER[priority]}</span>
        <span class="plus"><IconPlus size={11} /></span>
      </button>
    );
  }
  return (
    <div class="slot editing">
      <input value={text} ref={(el) => el?.focus()} placeholder={PRIORITY_PLACEHOLDER[priority]} aria-label={`Add to ${PRIORITY_TITLE[priority].toLowerCase()}`}
        onInput={(e) => setText((e.target as HTMLInputElement).value)}
        onBlur={() => !text.trim() && setEditing(false)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && text.trim()) {
            store.addItem(text, priority, list.id);
            setText('');
          }
          if (e.key === 'Escape') (setText(''), setEditing(false));
        }} />
      <span class="plus"><IconPlus size={11} /></span>
    </div>
  );
}

function PrioritySection({ p, items, list }: { p: Priority; items: TodoItem[]; list: TodoList }) {
  const [open, setOpen] = useState(true);
  return (
    <section class="section" aria-label={PRIORITY_TITLE[p]}>
      <button class={`pill prio-${p} ${open ? '' : 'closed'}`} aria-expanded={open} onClick={() => setOpen(!open)}>
        <PrioritySymbol p={p} />
        {PRIORITY_TITLE[p]}{items.length ? ` (${items.length})` : ''}
        <span class="chev"><IconDown size={11} /></span>
      </button>
      {open && (
        <>
          {items.map((i) => <ItemRow key={i.id} item={i} list={list} />)}
          <AddSlot list={list} priority={p} />
        </>
      )}
    </section>
  );
}

function NewListDialog({ onClose }: { onClose: (id?: string) => void }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('📝');
  const used = new Set(store.data.lists.map((l) => l.templateId).filter(Boolean));
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  const create = (n: string, e: string, templateId?: string) => onClose(store.addList(n, e, templateId));
  return (
    <div class="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form class="dialog rise" style={{ width: 'min(520px, calc(100vw - 48px))' }} onSubmit={(e) => (e.preventDefault(), name.trim() && create(name.trim(), emoji))}>
        <div class="dhead">
          <h2>New list</h2>
          <button type="button" class="iconbtn" aria-label="Close" onClick={() => onClose()}><IconX size={14} /></button>
        </div>
        <div class="dbody">
          <div class="row" style={{ flexWrap: 'nowrap' }}>
            <span class="btn" style={{ width: 40, height: 36, fontSize: 18, padding: 0 }}>{emoji}</span>
            <input class="field" style={{ flex: 1, height: 36 }} placeholder="List name" value={name} ref={(el) => el?.focus()} onInput={(e) => setName((e.target as HTMLInputElement).value)} aria-label="List name" />
          </div>
          <div class="emojigrid">
            {EMOJI_CHOICES.slice(0, 28).map((e) => <button type="button" key={e} class={e === emoji ? 'on' : ''} onClick={() => setEmoji(e)}>{e}</button>)}
          </div>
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
    </div>
  );
}

function ListHeaderMenu({ list, at, onClose, onRename }: { list: TodoList; at: { x: number; y: number }; onClose: () => void; onRename: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [emoji, setEmoji] = useState(false);
  useEffect(() => {
    const down = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && onClose();
    window.addEventListener('mousedown', down, true);
    return () => window.removeEventListener('mousedown', down, true);
  }, []);
  const done = list.items.filter((i) => i.done).length;
  return (
    <div class="menu rise" ref={ref} role="menu" style={{ left: Math.min(at.x, window.innerWidth - 300), top: at.y, width: emoji ? 290 : undefined }}>
      {emoji ? (
        <div class="emojigrid" style={{ gridTemplateColumns: 'repeat(8, 1fr)' }}>
          {EMOJI_CHOICES.map((e) => <button key={e} class={e === list.emoji ? 'on' : ''} style={{ height: 30, justifyContent: 'center', padding: 0 }} onClick={() => (store.setListEmoji(list.id, e), onClose())}>{e}</button>)}
        </div>
      ) : (
        <>
          <button role="menuitem" onClick={() => (onClose(), onRename())}><IconEdit size={14} />Rename</button>
          <button role="menuitem" onClick={() => setEmoji(true)}><span style={{ width: 14, textAlign: 'center' }}>{list.emoji}</span>Change emoji</button>
          <button role="menuitem" disabled={!done} onClick={() => (onClose(), store.clearCompleted(list.id))}><IconCheck2 />Clear {done || ''} done</button>
          {!list.isDefault && (
            <>
              <hr />
              <button role="menuitem" class="danger" onClick={() => (onClose(), store.deleteList(list.id), ui.set({ listId: null }))}><IconTrash size={14} />Delete list</button>
            </>
          )}
        </>
      )}
    </div>
  );
}

const IconCheck2 = () => <span style={{ width: 14, textAlign: 'center', fontSize: 12 }}>✓</span>;

export function ListsScreen() {
  useSubscribe(store, ui);
  const [creating, setCreating] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState('');
  const lists = store.data.lists;
  const list = lists.find((l) => l.id === ui.listId) ?? store.defaultList;
  if (!list) return null;
  const items = store.sortedItems(list.id);
  const open = items.filter((i) => !i.done).length;
  const titles = new Set(list.items.map((i) => i.title.toLowerCase()));
  const ideas = listSuggestions(list.templateId).filter(([t]) => !titles.has(t.toLowerCase())).slice(0, 8);
  const showDone = store.settings.showCompleted;

  return (
    <>
      <div class="toolbar">
        <div class="group">
          {renaming ? (
            <input class="field" style={{ height: 34, fontSize: 18, width: 260 }} value={name} ref={(el) => el?.focus()} aria-label="List name"
              onInput={(e) => setName((e.target as HTMLInputElement).value)}
              onBlur={() => (store.renameList(list.id, name), setRenaming(false))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (store.renameList(list.id, name), setRenaming(false));
                if (e.key === 'Escape') setRenaming(false);
              }} />
          ) : (
            <h1 onDblClick={() => (setName(list.name), setRenaming(true))}>{list.emoji} {list.name}</h1>
          )}
          <span class="count">{open} open</span>
        </div>
        <div class="group">
          <button class="btn icon" aria-label="List options" onClick={(e) => setMenu({ x: e.clientX - 200, y: e.clientY + 14 })}><IconMore size={14} /></button>
          <button class="btn primary" onClick={() => setCreating(true)}><IconPlus size={13} />New list</button>
        </div>
      </div>
      <div class="lists">
        <div class="listnav" role="tablist" aria-label="Lists">
          {lists.map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === list.id} class={`l ${l.id === list.id ? 'on' : ''}`} onClick={() => ui.set({ listId: l.id })}>
              <span>{l.emoji}</span>
              <span class="n">{l.name}</span>
              <span class="count">{l.items.filter((i) => !i.done).length}</span>
            </button>
          ))}
        </div>
        <div class="listbody">
          <div class="sections">
          {PRIORITY_ORDER.map((p) => {
            // Open items first, then finished ones, each oldest first (ListsView.swift).
            const these = list.items
              .filter((i) => i.priority === p && (showDone || !i.done))
              .sort((a, b) => (a.done === b.done ? a.createdAt.localeCompare(b.createdAt) : a.done ? 1 : -1));
            return <PrioritySection key={`${list.id}-${p}`} p={p} items={these} list={list} />;
          })}
          {ideas.length > 0 && (
            <div class="section" style={{ marginTop: 10 }}>
              <div class="cap">Suggested</div>
              <div class="sugg">
                {ideas.map(([t, e]) => (
                  <button key={t} class="chip" onClick={() => store.addItem(t, 'none', list.id, e)}>{e} {t}</button>
                ))}
              </div>
            </div>
          )}
          </div>
        </div>
      </div>
      {creating && <NewListDialog onClose={(id) => (setCreating(false), id && ui.set({ listId: id }))} />}
      {menu && <ListHeaderMenu list={list} at={menu} onClose={() => setMenu(null)} onRename={() => (setName(list.name), setRenaming(true))} />}
    </>
  );
}
