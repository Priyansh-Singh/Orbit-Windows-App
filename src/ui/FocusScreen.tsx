// The focus timer as a full screen (FocusView.swift): sounds, a task to focus on, the dial and its buttons.
import { useState } from 'preact/hooks';
import { dialText, focus, NOISE_KINDS, NOISE_LABEL, NOISE_SUBTITLE, type NoiseKind } from '../focus';
import { dayKey, duration } from '../model/day';
import { store } from '../model/store';
import { finishFocusTask, focusOn, open } from '../shell';
import { Dial } from './art';
import { IconCheck, IconFocus, IconMini, IconPause, IconPlay, IconPlus5, IconSound, IconStop } from './icons';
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

export function FocusScreen() {
  useSubscribe(focus, store);
  const [menu, setMenu] = useState<{ kind: 'sound' | 'task'; at: At } | null>(null);
  const s = focus.state();
  const active = s.phase === 'running' || s.phase === 'paused';
  const [value, unit] = dialText(s.phase, s.minutes, s.remaining);
  const settable = s.phase === 'idle' || s.phase === 'finished';
  const today = store.focusMinutes(dayKey(new Date()));
  const task = s.taskId ? store.task(s.taskId) : undefined;
  const canFinish = s.phase === 'finished' && task && s.taskKey && store.statusOf(task, s.taskKey) !== 'done';

  return (
    <>
      <div class="toolbar">
        <div class="group"><h1>Focus</h1></div>
        <div class="group">
          <button class={`btn ${s.noise === 'off' ? '' : 'primary'}`} aria-haspopup="menu" onClick={(e) => setMenu({ kind: 'sound', at: under(e) })}><IconSound size={14} />{s.noise === 'off' ? 'Tune in' : `${NOISE_LABEL[s.noise]} noise`}</button>
          <button class={`btn ${s.taskId ? 'primary' : ''}`} aria-haspopup="menu" disabled={active} onClick={(e) => setMenu({ kind: 'task', at: under(e) })}><IconFocus size={14} />{s.taskId ? 'Change task' : 'Pick a task'}</button>
          <button class="btn" title="Keep the timer on top of your other windows" onClick={() => void open('mini')}><IconMini size={14} />Float</button>
        </div>
      </div>
      <div class="scroll glow focusscreen">
        <div class="ftitle">
          {s.taskId ? (
            <>
              <span style={{ fontSize: 26 }}>{s.emoji}</span>
              <span class="serif" style={{ fontSize: 30 }}>{s.label}</span>
            </>
          ) : (
            <span class="serif" style={{ fontSize: 36 }}>{s.phase === 'finished' ? 'Nice focus ✨' : 'Focus'}</span>
          )}
        </div>
        <Dial size={320} fraction={focus.dialFraction()} value={value} unit={unit} glow={s.phase === 'running'} minutes={s.minutes} onMinutes={settable ? (m) => focus.setMinutes(m) : undefined} />
        <div class="fbuttons">
          {s.phase === 'idle' && <button class="fmain" onClick={() => focus.start()}>Start<IconPlay size={15} /></button>}
          {active && (
            <>
              <button class="fround" aria-label="Stop" title="Stop" onClick={() => focus.stop()}><IconStop size={16} /></button>
              <button class="fmain" onClick={() => focus.toggle()}>{s.phase === 'running' ? <>Pause<IconPause size={16} /></> : <>Resume<IconPlay size={15} /></>}</button>
              <button class="fround" aria-label="Add 5 minutes" title="Add 5 minutes" onClick={() => focus.addFiveMinutes()}><IconPlus5 size={19} /></button>
            </>
          )}
          {s.phase === 'finished' && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              {canFinish && <button class="fmain" onClick={() => finishFocusTask()}>Mark "{task.title}" done<IconCheck size={15} /></button>}
              <button class={canFinish ? 'btn link' : 'fmain'} onClick={() => focus.reset()}>Start another</button>
            </div>
          )}
        </div>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-3)' }}>{today ? `${duration(today)} focused today` : settable ? 'Drag the ring to set your time' : 'Every minute counts'}</div>
      </div>
      {menu?.kind === 'sound' && <SoundMenu at={menu.at} onClose={() => setMenu(null)} />}
      {menu?.kind === 'task' && <TaskPicker at={menu.at} onClose={() => setMenu(null)} />}
    </>
  );
}
