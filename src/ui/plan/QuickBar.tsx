// The quick add bar (QuickAddBar in QuickAdd.swift): one line to type or say, the two choices that matter,
// and a way to the full page.
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { dateFromKey, dayKey, duration, longDuration, shortTitle, timeString, weekdayLong } from '../../model/day';
import { draftMinutes, saveDraft, withTitle, type EntryDraft } from '../../model/draft';
import { store } from '../../model/store';
import { PRIORITY_TITLE, TIME_LABEL, TIMES_OF_DAY } from '../../model/types';
import { IconCheck, IconUp, IconVoice, TodIcon } from '../icons';
import { above, Menu, type At } from '../menu';
import { DURATIONS, useSpeak } from '../sheet';
import { ui, useEscape } from '../state';
import { PriorityMenu, priorityName } from './TaskEditor';
import { goalName } from '../planet/Worth';

/** "What's next?" for today, "Something for Thursday" this week, "Something for Thu, Dec 17" further away. */
function prompt(d: EntryDraft): string {
  if (d.listId) return 'Add to the list';
  const day = dateFromKey(d.day);
  const today = dateFromKey(dayKey(new Date()));
  if (day.getTime() === today.getTime()) return "What's next?";
  const away = Math.round((day.getTime() - today.getTime()) / 86_400_000);
  return `Something for ${away > 0 && away < 7 ? weekdayLong(day) : shortTitle(day)}`;
}

export function QuickBar({ start }: { start: EntryDraft }) {
  const [draft, setDraft] = useState(start);
  const [menu, setMenu] = useState<{ kind: 'time' | 'duration' | 'list' | 'priority'; at: At } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const [speak, voiceError] = useSpeak(field);
  const typed = !!draft.title.trim();
  const close = () => ui.set({ quick: null });
  useEscape(close);
  // Straight back to typing once a menu closes.
  useLayoutEffect(() => {
    if (!menu) field.current?.focus();
  }, [menu]);

  const pick = (change: Partial<EntryDraft>) => {
    setMenu(null);
    setDraft((d) => ({ ...d, ...change }));
  };
  const add = () => {
    if (!typed) return close();
    saveDraft(draft);
    if (!draft.listId) return close();
    // Lists are usually written in one go, so stay open for the next one.
    setDraft({ ...start, listId: draft.listId, priority: draft.priority });
    field.current?.focus();
  };
  const chip = (kind: NonNullable<typeof menu>['kind'], label: string, text: string) => (
    <button type="button" class="qchip" aria-label={label} aria-haspopup="menu" onClick={(e) => setMenu({ kind, at: above(e) })}>{text}</button>
  );
  const list = store.data.lists.find((l) => l.id === draft.listId);
  const worth = typed ? store.priceOf(draft.title, draftMinutes(draft)) : undefined;
  const goal = draft.goal ?? (draft.goal === undefined ? store.suggestGoal(draft.title) : undefined);

  return (
    <div class="scrim low" onMouseDown={(e) => {
      if (e.target !== e.currentTarget) return;
      e.preventDefault();
      if (typed) field.current?.focus();
      else close();
    }}>
      <form class="qbar rise" noValidate role="dialog" aria-modal="true" aria-label="Quick add" onSubmit={(e) => (e.preventDefault(), add())}>
        <input ref={field} class="serif" value={draft.title} placeholder={prompt(draft)} aria-label={prompt(draft)} onInput={(e) => setDraft((d) => withTitle(d, (e.target as HTMLInputElement).value))} />
        {voiceError && <div class="error">{voiceError}</div>}
        <div class="qchips">
          {draft.listId ? (
            <>
              {chip('list', `List, ${list?.name ?? ''}`, list?.name ?? 'List')}
              {chip('priority', `Priority, ${priorityName(draft.priority)}`, draft.priority === 'none' ? 'Priority' : PRIORITY_TITLE[draft.priority])}
            </>
          ) : (
            <>
              {chip('time', `Time, ${TIME_LABEL[draft.timeOfDay]}`, draft.startMinute === undefined ? TIME_LABEL[draft.timeOfDay] : timeString(draft.startMinute))}
              {chip('duration', `Duration, ${longDuration(draftMinutes(draft))}`, duration(draftMinutes(draft)))}
            </>
          )}
          {goal && <button type="button" class={`qchip ${draft.goal ? 'on' : 'maybe'}`} aria-pressed={!!draft.goal} title={draft.goal ? 'For this goal' : 'Is it for this goal? Click to say yes'} onClick={() => (pick({ goal: draft.goal ? null : goal }), field.current?.focus())}>{goalName(goal)}{draft.goal ? '' : '?'}</button>}
          <button type="button" class="qchip" aria-label="More options" title="More options" onClick={() => ui.set({ quick: null, editor: draft })}>•••</button>
          {worth && <span class={`pts ${worth.rough ? 'rough' : ''}`} title={worth.why || 'A rough guess, until Claude looks at it'}>{worth.big ? 'Big day' : `${worth.rough ? '~' : ''}${worth.p}`}</span>}
          <span style={{ flex: 1 }} />
          {typed ? (
            <button type="submit" class="lightcap"><IconUp size={13} />Add</button>
          ) : (
            <button type="button" class="lightcap" title="Windows voice typing (Windows + H)" onClick={speak}><IconVoice size={14} />Speak</button>
          )}
        </div>
      </form>
      {menu?.kind === 'time' && (
        <Menu at={menu.at} onClose={() => setMenu(null)}>
          {TIMES_OF_DAY.map((t) => (
            <button key={t} role="menuitemradio" aria-checked={draft.timeOfDay === t} onClick={() => pick({ timeOfDay: t, startMinute: undefined })}><TodIcon tod={t} size={13} /><span style={{ flex: 1 }}>{TIME_LABEL[t]}</span>{draft.timeOfDay === t && <IconCheck size={13} />}</button>
          ))}
        </Menu>
      )}
      {menu?.kind === 'duration' && (
        <Menu at={menu.at} onClose={() => setMenu(null)}>
          {DURATIONS.map((m) => (
            <button key={m} role="menuitemradio" aria-checked={draftMinutes(draft) === m} onClick={() => pick({ minutes: m })}><span style={{ flex: 1 }}>{longDuration(m)}</span>{draftMinutes(draft) === m && <IconCheck size={13} />}</button>
          ))}
        </Menu>
      )}
      {menu?.kind === 'list' && (
        <Menu at={menu.at} onClose={() => setMenu(null)}>
          {store.data.lists.map((l) => (
            <button key={l.id} role="menuitemradio" aria-checked={draft.listId === l.id} onClick={() => pick({ listId: l.id })}><span>{l.emoji}</span><span style={{ flex: 1 }}>{l.name}</span>{draft.listId === l.id && <IconCheck size={13} />}</button>
          ))}
        </Menu>
      )}
      {menu?.kind === 'priority' && <PriorityMenu at={menu.at} value={draft.priority} onPick={(priority) => pick({ priority })} onClose={() => setMenu(null)} />}
    </div>
  );
}
