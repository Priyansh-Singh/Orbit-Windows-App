// Orbit's small windows: the floating focus timer, quick add, the tray panel and reminder pop-ups.
// They show the main window's data and send it commands; see remote.ts.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hideSelf, onFocusChanged, routeParams } from '../../bridge';
import { clockText, elapsed, NOISE_KINDS, NOISE_LABEL, spanText } from '../../focus';
import { parseBrainDump } from '../../model/brainDump';
import { addDays, dayKey, duration, timeString, weekdayLong } from '../../model/day';
import { store } from '../../model/store';
import { MOOD_EMOJIS, MOOD_LABELS, TIME_LABEL } from '../../model/types';
import { remote } from '../../remote';
import { Check, Dial, EmojiBadge, FocusRing, focusFace, LivingOrb, OrbitLogo, StreakBadges } from '../art';
import { SessionButtons, StepLine } from '../FocusScreen';
import { IconCheck, IconPause, IconPlay, IconPlus, IconUp, IconVoice, IconX } from '../icons';
import { useSpeak } from '../sheet';
import { useSubscribe } from '../state';

function useTick(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

function Head({ children, onClose }: { children?: preact.ComponentChildren; onClose?: () => void }) {
  return (
    <div class="minihead">
      <span class="drag" data-tauri-drag-region="deep">
        <OrbitLogo size={14} stroke={2} />
        {children}
      </span>
      <button class="winbtn" style={{ width: 34, height: 30 }} aria-label="Close" onClick={onClose ?? (() => void hideSelf())}><IconX size={12} /></button>
    </div>
  );
}

// MARK: Floating focus timer

export function MiniFocus() {
  useSubscribe(remote, store);
  useTick(1000);
  const f = remote.focus;
  if (!f) return <div class="mini"><Head><span>Focus</span></Head></div>;
  const left = remote.remaining();
  const active = f.phase === 'running' || f.phase === 'paused';
  const label = f.label || (f.phase === 'finished' ? 'Nice focus ✨' : 'Focus');
  const task = f.taskId ? store.task(f.taskId) : undefined;
  const canFinish = task && f.taskKey && store.statusOf(task, f.taskKey) !== 'done';
  return (
    <div class="mini">
      <Head><span>Focus</span></Head>
      <div class="glow minibody">
        <div class="minititle">
          <span class="serif">{label}</span>
          {canFinish && active && <button class="iconbtn" aria-label="Finish task" title="Mark the task done" onClick={() => remote.send({ type: 'focus.finishTask' })}><IconCheck size={15} /></button>}
        </div>
        {active && (f.step ? <StepLine step={f.step} left={f.stepsLeft} /> : <div class="fspan">{spanText(f, left)}</div>)}
        {f.phase === 'idle'
          ? <Dial size={196} fraction={f.minutes / 60} value={String(f.minutes)} glow={false} minutes={f.minutes} onMinutes={(m) => remote.send({ type: 'focus.minutes', minutes: m })} />
          : <FocusRing size={active ? 168 : 196} fraction={elapsed(f.sessionTotal, left)} resting={f.phase === 'paused'} {...focusFace(f)} />}
        {active && <div class="fclock serif" role="timer" aria-label={`${clockText(left)} left`}>{clockText(left)}</div>}
        {f.phase === 'finished' ? (
          <div class="row" style={{ justifyContent: 'center', height: 44 }}>
            {canFinish && <button class="btn rounded accent big" onClick={() => remote.send({ type: 'focus.finishTask' })}><IconCheck size={14} />Mark done</button>}
            <button class="btn rounded big" onClick={() => remote.send({ type: 'focus.reset' })}>Start another</button>
          </div>
        ) : active ? (
          <SessionButtons running={f.phase === 'running'} onAdd={() => remote.send({ type: 'focus.addMinute' })} onToggle={() => remote.send({ type: 'focus.toggle' })} onEnd={() => remote.send({ type: 'focus.stop' })} onNext={f.step ? () => remote.send({ type: 'focus.nextStep' }) : undefined} />
        ) : (
          <button class="fmain" onClick={() => remote.send({ type: 'focus.toggle' })}>Start<IconPlay size={14} /></button>
        )}
        <div class="seg">
          {NOISE_KINDS.map((k) => (
            <button key={k} class={f.noise === k ? 'on' : ''} style={{ padding: '0 9px' }} onClick={() => remote.send({ type: 'focus.noise', noise: k })}>{NOISE_LABEL[k]}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

// MARK: Quick add

export function QuickAdd() {
  useSubscribe(remote);
  const [text, setText] = useState('');
  const [target, setTarget] = useState<'plan' | 'list'>('plan');
  const input = useRef<HTMLInputElement>(null);
  const [speak, voiceError] = useSpeak(input);
  const parsed = useMemo(() => parseBrainDump(text, 'organize', new Date()), [text]);

  useEffect(() => {
    const focusIn = () => setTimeout(() => input.current?.focus(), 30);
    focusIn();
    let off: (() => void) | undefined;
    void onFocusChanged((focused) => {
      // Clicking somewhere else hides it; lib.rs does that.
      if (focused) focusIn();
    }).then((u) => (off = u));
    return () => off?.();
  }, []);

  const submit = () => {
    if (!parsed.length) return;
    remote.send({ type: 'quick.add', text, target });
    setText('');
    void hideSelf();
  };

  return (
    <div class="quick" onKeyDown={(e) => {
      if (e.key === 'Escape') void hideSelf();
      if (e.key === 'Tab') (e.preventDefault(), setTarget(target === 'plan' ? 'list' : 'plan'));
    }}>
      <div class="qhead" data-tauri-drag-region="deep">
        <input ref={input} class="serif" placeholder="Add anything" value={text} aria-label="Add anything" onInput={(e) => setText((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        {voiceError && <div class="error">{voiceError}</div>}
        <div class="qchips">
          <button class={`qchip ${target === 'plan' ? 'on' : ''}`} aria-pressed={target === 'plan'} title="Tab switches" onClick={() => setTarget('plan')}>My day</button>
          <button class={`qchip ${target === 'list' ? 'on' : ''}`} aria-pressed={target === 'list'} title="Tab switches" onClick={() => setTarget('list')}>{store.defaultList?.name ?? 'To-do'}</button>
          <span style={{ flex: 1 }} />
          {parsed.length ? (
            <button class="lightcap" onClick={submit}><IconUp size={13} />{parsed.length > 1 ? `Add ${parsed.length}` : 'Add'}</button>
          ) : (
            <button class="lightcap" title="Windows voice typing (Windows + H)" onClick={speak}><IconVoice size={14} />Speak</button>
          )}
        </div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {parsed.map((t) => (
          <div key={t.key} class="task" style={{ minHeight: 40, background: 'var(--card)', borderColor: 'var(--line)', cursor: 'default' }}>
            <EmojiBadge emoji={t.emoji} color={(t.title.length * 3) % 10} />
            <span class="tt">
              <b>{t.title}</b>
              <small>{target === 'plan'
                ? [t.dayOffset === 0 ? 'Today' : t.dayOffset === 1 ? 'Tomorrow' : weekdayLong(addDays(new Date(), t.dayOffset)), t.startMinute !== undefined ? timeString(t.startMinute) : TIME_LABEL[t.timeOfDay], duration(t.minutes)].join(' · ')
                : t.priority === 'none' ? 'To-do' : `${t.priority[0].toUpperCase()}${t.priority.slice(1)} priority`}</small>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

// MARK: Tray panel

export function TrayFlyout() {
  useSubscribe(remote, store);
  useTick(1000);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && void hideSelf();
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  if (!remote.ready) return <div class="tray" />;
  const today = new Date();
  const key = dayKey(today);
  const p = store.dayProgress(today);
  const upNext = store.upNextId(today);
  const tasks = store.tasksOn(today).filter((t) => !store.statusOf(t, key));
  const next = tasks.find((t) => t.id === upNext) ?? tasks[0];
  const rest = tasks.filter((t) => t !== next).slice(0, 4);
  const f = remote.focus;
  const focusing = f && (f.phase === 'running' || f.phase === 'paused');
  const go = (cmd: Parameters<typeof remote.send>[0]) => (remote.send(cmd), void hideSelf());

  return (
    <div class="tray">
      <div style={{ padding: '14px 14px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
        <div style={{ flex: 1 }}>
          <div class="serif" style={{ fontSize: 20 }}>Today</div>
          <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>{p.total ? `${p.done} of ${p.total} done` : 'Nothing planned'}</div>
        </div>
        <StreakBadges streak={store.streak} completed={store.data.totalCompleted} />
      </div>
      {p.total > 0 && <div class="bar" style={{ margin: '0 14px 12px' }}><div style={{ width: `${Math.round(((p.done + p.skipped) / p.total) * 100)}%` }} /></div>}
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {focusing && f && (
          <div class="task" style={{ background: 'var(--chip-selected)', borderColor: 'var(--button-border)', cursor: 'default' }}>
            <span class="badge" style={{ background: '#2b2545' }}><span>{f.emoji || '⏳'}</span></span>
            <span class="tt"><b>{f.label || 'Focus time'}</b><small>{f.phase === 'paused' ? 'Paused' : remote.remaining() >= 60 ? `${Math.ceil(remote.remaining() / 60)} min left` : `${Math.ceil(remote.remaining())} sec left`}</small></span>
            <button class="iconbtn" aria-label={f.phase === 'running' ? 'Pause' : 'Resume'} onClick={() => remote.send({ type: 'focus.toggle' })}>{f.phase === 'running' ? <IconPause size={13} /> : <IconPlay size={12} />}</button>
          </div>
        )}
        {next && (
          <>
            <div class="cap" style={{ marginTop: 4 }}>Up next</div>
            <div class="task now" style={{ cursor: 'default' }}>
              <EmojiBadge emoji={next.emoji} color={next.color} />
              <span class="tt"><b>{next.title}</b><small>{next.startMinute !== undefined ? timeString(next.startMinute) : TIME_LABEL[next.timeOfDay]} · {duration(next.minutes)}</small></span>
              {!focusing && <button class="iconbtn" aria-label={`Focus on ${next.title}`} onClick={() => go({ type: 'task.focus', id: next.id, key })}><IconPlay size={12} /></button>}
              <button class="iconbtn" aria-label={`Finish ${next.title}`} onClick={() => remote.send({ type: 'task.done', id: next.id, key })}><Check /></button>
            </div>
          </>
        )}
        {rest.length > 0 && <div class="cap" style={{ marginTop: 6 }}>Later</div>}
        {rest.map((t) => (
          <button key={t.id} class="step" style={{ height: 36 }} onClick={() => remote.send({ type: 'task.done', id: t.id, key })}>
            <Check small />
            <EmojiBadge emoji={t.emoji} color={t.color} size={22} />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--fg)', fontWeight: 600 }}>{t.title}</span>
            <span style={{ fontSize: 11, color: 'var(--text-4)' }}>{t.startMinute !== undefined ? timeString(t.startMinute) : ''}</span>
          </button>
        ))}
        {!next && !focusing && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '22px 0' }}><span class="fo" style={{ display: 'flex' }}><LivingOrb size={44} /></span></div>
        )}
      </div>
      <div class="row" style={{ padding: 12, borderTop: '1px solid var(--line-soft)', flexWrap: 'nowrap' }}>
        <button class="btn primary" style={{ flex: 1 }} onClick={() => go({ type: 'show' })}>Open Orbit</button>
        <button class="btn icon" aria-label="Quick add" onClick={() => go({ type: 'quickAdd' })}><IconPlus size={14} /></button>
        <button class="btn" onClick={() => go({ type: 'show', screen: 'progress' })}>Journey</button>
        <button class="btn" onClick={() => remote.send({ type: 'quit' })}>Quit</button>
      </div>
      {remote.sync.on && <div style={{ padding: '0 12px 10px', fontSize: 10.5, color: remote.sync.phase === 'failed' ? 'var(--error)' : 'var(--text-4)' }}>{remote.sync.phase === 'failed' ? 'Sync paused' : remote.sync.text}</div>}
    </div>
  );
}

// MARK: Reminder and check-in pop-ups

export function Toast() {
  useSubscribe(remote);
  const q = routeParams();
  const kind = q.get('kind') ?? 'reminder';
  const key = q.get('day') ?? dayKey(new Date());
  const taskId = q.get('task') ?? '';
  const [picked, setPicked] = useState<number | null>(null);
  // Hide first, then say so: the main window may have another one waiting, and shows it in this same window.
  const close = async () => {
    await hideSelf();
    remote.send({ type: 'toast.closed' });
  };
  useEffect(() => {
    const t = setTimeout(() => void close(), kind === 'mood' ? 10 * 60_000 : 2 * 60_000);
    return () => clearTimeout(t);
  }, [location.hash]);
  const act = (cmd: Parameters<typeof remote.send>[0]) => (remote.send(cmd), void close());

  if (kind === 'mood') {
    return (
      <div class="toast">
        <Head onClose={() => void close()}><span>Evening check-in</span></Head>
        <div style={{ padding: '10px 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div class="serif" style={{ fontSize: 17 }}>How was today?</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
            {MOOD_EMOJIS.map((e, i) => (
              <button key={e} class={`moodbtn ${picked === i ? 'on' : ''}`} aria-label={MOOD_LABELS[i]} onClick={() => {
                setPicked(i);
                remote.send({ type: 'mood.set', mood: i, key });
                setTimeout(() => void close(), 700);
              }}>{e}</button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="toast">
      <Head onClose={() => void close()}><span>Reminder</span></Head>
      <div style={{ padding: '10px 14px 12px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div class="row" style={{ flexWrap: 'nowrap', gap: 10 }}>
          <span style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--chip-selected)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, flex: 'none' }}>{q.get('emoji') ?? '✨'}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{q.get('title') ?? ''}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-3)', marginTop: 2 }}>{q.get('meta') ?? ''}</div>
          </div>
        </div>
        <div class="row" style={{ flexWrap: 'nowrap' }}>
          <button class="btn accent" style={{ flex: 1 }} onClick={() => act({ type: 'task.focus', id: taskId, key })}>Start</button>
          <button class="btn" onClick={() => act({ type: 'task.skip', id: taskId, key })}>Skip today</button>
          <button class="btn" onClick={() => act({ type: 'task.tomorrow', id: taskId, key })}>Tomorrow</button>
        </div>
      </div>
    </div>
  );
}
