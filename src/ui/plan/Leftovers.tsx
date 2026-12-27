// "Left from earlier": what was planned and never happened (LeftoversView.swift). The card stays at the top of today
// until each one has somewhere to go, or until you say not now.
import { useState } from 'preact/hooks';
import { addDays, dateFromKey, dayKey, duration, shortTitle } from '../../model/day';
import { askWhy, IN_THE_WAY, type Leftover } from '../../model/leftovers';
import { store } from '../../model/store';
import { EmojiBadge } from '../art';
import { IconCheck, IconNot, IconPlan, IconTomorrow } from '../icons';
import { Dialog } from '../menu';
import { Calendar, SheetHead } from '../sheet';
import { ui, useSubscribe } from '../state';

const things = (n: number) => (n === 1 ? '1 thing' : `${n} things`);

export function LeftoversCard() {
  const left = store.leftovers;
  const today = dayKey(new Date());
  if (!left.length || store.settings.leftoversLater === today) return null;
  return (
    <div class="leftcard" role="region" aria-label="Left from earlier">
      <span class="rstack" aria-hidden="true">{left.slice(0, 3).map((l) => <EmojiBadge key={l.task.id} emoji={l.task.emoji} color={l.task.color} size={28} />)}</span>
      <span class="tt">
        <b>{things(left.length)} left from earlier</b>
        <small>No rush. Pick what still matters.</small>
      </span>
      <button class="btn rounded" onClick={() => store.updateSettings({ leftoversLater: today })}>Not now</button>
      <button class="btn rounded primary" onClick={() => ui.set({ leftovers: true })}>Sort them out</button>
    </div>
  );
}

function Row({ item, ask, onAnotherDay }: { item: Leftover; ask: boolean; onAnotherDay: () => void }) {
  const { task, key } = item;
  const today = dayKey(new Date());
  const go = (day: string) => store.carryOver([item], day);
  return (
    <>
    <div class="leftrow">
      <EmojiBadge emoji={task.emoji} color={task.color} size={34} />
      <span class="tt">
        <b>{task.title}</b>
        <small>{shortTitle(dateFromKey(key))} · {duration(task.minutes)}</small>
      </span>
      <span class="leftacts">
        <button class="btn primary" onClick={() => go(today)}>Today</button>
        <button class="btn icon" aria-label={`Move ${task.title} to tomorrow`} title="Tomorrow" onClick={() => go(dayKey(addDays(new Date(), 1)))}><IconTomorrow size={14} /></button>
        <button class="btn icon" aria-label={`Move ${task.title} to another day`} title="Another day" onClick={onAnotherDay}><IconPlan size={14} /></button>
        <button class="btn icon" aria-label={`${task.title} is already done`} title="I did it" onClick={() => store.toggleDone(task, key) && ui.celebrate()}><IconCheck size={14} /></button>
        <button class="btn icon" aria-label={`Let ${task.title} go`} title="Let it go" onClick={() => store.toggleSkip(task, key)}><IconNot size={14} /></button>
      </span>
    </div>
    {ask && (
      <div class="leftwhy">
        <span>What got in the way?</span>
        {IN_THE_WAY.map((why) => <button key={why} class="chip" onClick={() => store.play({ do: 'block', day: key, id: task.id, v: why.toLowerCase() })}>{why}</button>)}
      </div>
    )}
    </>
  );
}

export function LeftoversDialog() {
  useSubscribe(store);
  const [moving, setMoving] = useState<Leftover | null>(null);
  const [day, setDay] = useState(dayKey(addDays(new Date(), 2)));
  const left = store.leftovers;
  const why = askWhy(left, store.data.game);
  const close = () => ui.set({ leftovers: false });
  if (moving) {
    const send = () => (store.carryOver([moving], day), setMoving(null));
    return (
      <Dialog key="day" label="Another day" width="min(400px, calc(100vw - 48px))" onClose={() => setMoving(null)}>
        <SheetHead title={moving.task.title} canSave={day >= dayKey(new Date())} onClose={() => setMoving(null)} onSave={send} />
        <div class="sbody"><div class="scard pad"><Calendar value={day} onPick={setDay} /></div></div>
      </Dialog>
    );
  }
  return (
    <Dialog key="list" label="Left from earlier" width="min(560px, calc(100vw - 48px))" onClose={close}>
      <div class="shead lefthead">
        <h2 class="serif">{left.length ? 'Left from earlier' : 'All sorted ✨'}</h2>
        <button class="btn rounded" onClick={close}>{left.length ? 'Finish later' : 'Done'}</button>
      </div>
      <div class="sbody">
        {left.length ? (
          <>
            <div class="muted">Things move. Bring along what still matters, and let the rest go.</div>
            <div class="scard rows leftrows">{left.map((l) => <Row key={l.task.id} item={l} ask={l === why} onAnotherDay={() => setMoving(l)} />)}</div>
            <div class="row" style={{ justifyContent: 'space-between' }}>
              <button class="btn big" onClick={() => left.forEach((l) => store.toggleSkip(l.task, l.key))}>Let them all go</button>
              <button class="btn big primary" onClick={() => (store.carryOver(left, dayKey(new Date())), close(), ui.say(`Moved ${things(left.length)} to today`))}>Move all to today</button>
            </div>
          </>
        ) : (
          <div class="empty" style={{ padding: '26px 20px 34px' }}>Nothing is waiting from earlier days.</div>
        )}
      </div>
    </Dialog>
  );
}
