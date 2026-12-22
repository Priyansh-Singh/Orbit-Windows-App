// The focus timer as a full screen (FocusView.swift): sounds, a task to focus on, the dial and its buttons.
import { useState } from 'preact/hooks';
import { clockText, elapsed, focus, NOISE_KINDS, NOISE_LABEL, NOISE_SUBTITLE, spanText, type NoiseKind } from '../focus';
import { dayKey, duration } from '../model/day';
import { store } from '../model/store';
import { finishFocusTask, focusOn, open } from '../shell';
import { Dial, FocusRing, focusFace } from './art';
import { IconAlarm, IconCheck, IconFocus, IconMini, IconPause, IconPlay, IconSound } from './icons';
import { Menu, under, type At } from './menu';
import { useSubscribe } from './state';

export function setNoise(noise: NoiseKind) {
  store.updateSettings({ noise });
  focus.setNoise(noise);
}

function SoundMenu({ at, onClose }: { at: At; onClose: () => void }) {
  return (
    <Menu at={at} onClose={onClose}>
      {NOISE_KINDS.map((k) => (
        <button key={k} role="menuitemradio" aria-checked={focus.noise.kind === k} onClick={() => (onClose(), setNoise(k))}>
          <span style={{ flex: 1 }}>{k === 'off' ? 'Off' : `${NOISE_LABEL[k]} noise`} <span class="gray">· {NOISE_SUBTITLE[k]}</span></span>
          {focus.noise.kind === k && <IconCheck size={13} />}
        </button>
      ))}
    </Menu>
  );
}

function TaskPicker({ at, onClose }: { at: At; onClose: () => void }) {
  const today = new Date();
  const key = dayKey(today);
  const tasks = store.tasksOn(today).filter((t) => !store.statusOf(t, key));
  return (
    <Menu at={at} onClose={onClose}>
      {!tasks.length && <div class="head" style={{ border: 'none', margin: 0 }}>No open tasks today</div>}
      <div style={{ maxHeight: 320, overflowY: 'auto' }}>
        {tasks.map((t) => (
          <button key={t.id} role="menuitemradio" aria-checked={focus.taskId === t.id} onClick={() => (onClose(), focusOn(t, key))}>
            <span>{t.emoji}</span>
            <span style={{ flex: 1, maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
            <span class="gray" style={{ fontSize: 11.5 }}>{duration(t.minutes)}</span>
          </button>
        ))}
      </div>
      {focus.taskId && (
        <>
          <hr />
          <button role="menuitem" onClick={() => (onClose(), focus.detach())}>Just focus, no task</button>
        </>
      )}
    </Menu>
  );
}

/** "Gather everything · 2 steps after this" */
export const StepLine = ({ step, left }: { step: string; left: number }) => (
  <span class="fstep"><b>{step}</b>{left > 0 ? ` · ${left} more after this` : ' · last step'}</span>
);

/** "+ 1 min", pause or resume, and End: the row under a running timer. */
export function SessionButtons({ running, onAdd, onToggle, onEnd, onNext }: { running: boolean; onAdd: () => void; onToggle: () => void; onEnd: () => void; onNext?: () => void }) {
  return (
    <div class="session">
      {onNext ? <button class="side" title="Tick this step off and go on" onClick={onNext}>Next step</button> : <button class="side" onClick={onAdd}>+ 1 min</button>}
      <button class="pausecap" aria-label={running ? 'Pause' : 'Resume'} title={running ? 'Pause' : 'Resume'} onClick={onToggle}>{running ? <IconPause size={20} /> : <IconPlay size={18} />}</button>
      <button class="side" onClick={onEnd}>End</button>
    </div>
  );
}

export function FocusScreen() {
  useSubscribe(focus, store);
  const [menu, setMenu] = useState<{ kind: 'sound' | 'task'; at: At } | null>(null);
  const s = focus.state();
  const active = s.phase === 'running' || s.phase === 'paused';
  const today = store.focusMinutes(dayKey(new Date()));
  const task = s.taskId ? store.task(s.taskId) : undefined;
  const canFinish = s.phase === 'finished' && task && s.taskKey && store.statusOf(task, s.taskKey) !== 'done';
  const setAlarm = (on: boolean) => {
    store.updateSettings({ focusAlarm: on });
    focus.setAlarm(on);
  };

  return (
    <>
      <div class="toolbar">
        <div class="group"><h1>Focus</h1></div>
        <div class="group">
          <button class={`btn rounded ${s.noise === 'off' ? '' : 'primary'}`} aria-haspopup="menu" onClick={(e) => setMenu({ kind: 'sound', at: under(e) })}><IconSound size={14} />{s.noise === 'off' ? 'Tune in' : `${NOISE_LABEL[s.noise]} noise`}</button>
          {active ? (
            <button class="btn rounded" role="switch" aria-checked={s.alarm} aria-label="Tell me when time is up" title="Tell me when time is up" onClick={() => setAlarm(!s.alarm)}><IconAlarm size={14} />{s.alarm ? 'On' : 'Off'}</button>
          ) : (
            <button class={`btn rounded ${s.taskId ? 'primary' : ''}`} aria-haspopup="menu" onClick={(e) => setMenu({ kind: 'task', at: under(e) })}><IconFocus size={14} />{s.taskId ? 'Change task' : 'Pick a task'}</button>
          )}
          <button class="btn rounded" title="Keep the timer on top of your other windows" onClick={() => void open('mini')}><IconMini size={14} />Float</button>
        </div>
      </div>
      <div class="scroll glow focusscreen">
        <div class="ftitle">
          {s.phase === 'idle' && s.taskId && <span style={{ fontSize: 24 }}>{s.emoji}</span>}
          <span class="serif" style={{ fontSize: s.taskId ? 30 : 36 }}>{s.taskId ? s.label : s.phase === 'finished' ? 'Nice focus ✨' : 'Focus'}</span>
          {active && s.step && <StepLine step={s.step} left={s.stepsLeft} />}
          {active && <span class="fspan">{spanText(s, s.remaining)}</span>}
        </div>
        {s.phase === 'idle'
          ? <Dial size={320} fraction={s.minutes / 60} value={String(s.minutes)} glow={false} minutes={s.minutes} onMinutes={(m) => focus.setMinutes(m)} />
          : <FocusRing size={320} fraction={elapsed(s.sessionTotal, s.remaining)} resting={s.phase === 'paused'} {...focusFace(s)} />}
        {active && <div class="fclock serif" role="timer" aria-label={`${clockText(s.remaining)} left`}>{clockText(s.remaining)}</div>}
        <div class="fbuttons">
          {s.phase === 'idle' && <button class="fmain" onClick={() => focus.start()}>Start<IconPlay size={15} /></button>}
          {active && <SessionButtons running={s.phase === 'running'} onAdd={() => focus.addMinute()} onToggle={() => focus.toggle()} onEnd={() => focus.stop()} onNext={s.step ? () => focus.nextStep() : undefined} />}
          {s.phase === 'finished' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              {canFinish && <button class="fmain" onClick={() => finishFocusTask()}>Mark "{task.title}" done<IconCheck size={15} /></button>}
              <button class={canFinish ? 'btn link' : 'fmain'} onClick={() => focus.reset()}>Start another</button>
            </div>
          )}
        </div>
        {!active && <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-3)' }}>{today ? `${duration(today)} focused today` : 'Drag the ring to set your time'}</div>}
      </div>
      {menu?.kind === 'sound' && <SoundMenu at={menu.at} onClose={() => setMenu(null)} />}
      {menu?.kind === 'task' && <TaskPicker at={menu.at} onClose={() => setMenu(null)} />}
    </>
  );
}
