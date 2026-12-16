// Orbit's small windows: the floating focus timer, quick add, the tray panel and reminder pop-ups.
// They show the main window's data and send it commands; see remote.ts.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { hideSelf, onFocusChanged, routeParams } from '../../bridge';
import { NOISE_LABEL, type NoiseKind } from '../../focus';
import { parseBrainDump } from '../../model/brainDump';
import { addDays, dayKey, duration, timeString, weekdayLong } from '../../model/day';
import { store } from '../../model/store';
import { MOOD_EMOJIS, MOOD_LABELS, TIME_LABEL } from '../../model/types';
import { remote } from '../../remote';
import { Check, Dial, dialMinutes, LivingOrb, OrbitLogo, StreakBadges } from '../art';
import { IconCheck, IconPause, IconPlay, IconPlus, IconX } from '../icons';
import { useSubscribe } from '../state';
import { taskColors, badgeColor } from '../plan/common';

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
      <span class="drag" data-tauri-drag-region>
        <OrbitLogo size={14} stroke={2} />
        {children}
      </span>
      <button class="winbtn" style={{ width: 34, height: 30 }} aria-label="Close" onClick={onClose ?? (() => void hideSelf())}><IconX size={12} /></button>
    </div>
  );
}

// MARK: Floating focus timer

export function MiniFocus() {
  useSubscribe(remote);
  useTick(1000);
  const f = remote.focus;
  if (!f) return <div class="mini" />;
  const left = remote.remaining();
  const active = f.phase === 'running' || f.phase === 'paused';
  const minutes = f.phase === 'idle' ? f.minutes : Math.ceil(left / 60);
  const fraction = f.phase === 'idle' ? f.minutes / 60 : Math.min(1, left / 3600);
  const label = f.phase === 'finished' ? 'Session done ✨' : f.label ? `${f.emoji} ${f.label}` : 'Focus time';
  const setFromDial = (e: { clientX: number; clientY: number; currentTarget: Element }) => {
    if (f.phase === 'idle' || f.phase === 'finished') remote.send({ type: 'focus.minutes', minutes: dialMinutes(e) });
  };
  return (
    <div class="mini">
      <Head><span>Focus</span></Head>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, padding: '8px 16px 16px' }}>
        <Dial size={190} fraction={fraction} value={String(minutes)} onPointer={f.phase === 'idle' || f.phase === 'finished' ? setFromDial : undefined} />
        <div style={{ fontSize: 13, fontWeight: 600, textAlign: 'center', maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</div>
        <div class="row" style={{ justifyContent: 'center' }}>
          <button class="btn icon" style={{ width: 40, height: 40, borderRadius: 20 }} aria-label="Add 5 minutes" onClick={() => remote.send({ type: 'focus.add5' })}>+5</button>
          <button class="btn accent" style={{ width: 52, height: 52, borderRadius: 26, padding: 0 }} aria-label={f.phase === 'running' ? 'Pause' : 'Start'} onClick={() => remote.send({ type: f.phase === 'finished' ? 'focus.reset' : 'focus.toggle' })}>
            {f.phase === 'running' ? <IconPause size={18} /> : <IconPlay size={16} />}
          </button>
          {f.taskId && active ? (
            <button class="btn icon" style={{ width: 40, height: 40, borderRadius: 20 }} aria-label="Finish task" onClick={() => remote.send({ type: 'focus.finishTask' })}><IconCheck size={15} /></button>
          ) : (
            <button class="btn icon" style={{ width: 40, height: 40, borderRadius: 20 }} aria-label="Stop" disabled={!active} onClick={() => remote.send({ type: 'focus.stop' })}><span style={{ width: 12, height: 12, borderRadius: 2, background: 'currentColor' }} /></button>
          )}
        </div>
        <div class="seg">
          {(['off', 'brown', 'pink', 'white'] as NoiseKind[]).map((k) => (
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
  const parsed = useMemo(() => parseBrainDump(text, 'organize', new Date()), [text]);

  useEffect(() => {
    const focusIn = () => setTimeout(() => input.current?.focus(), 30);
    focusIn();
    let off: (() => void) | undefined;
    void onFocusChanged((focused) => {
      if (focused) focusIn();
      else void hideSelf();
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
      <div class="row" style={{ flexWrap: 'nowrap', padding: '12px 12px 10px', gap: 10, borderBottom: '1px solid var(--line-soft)' }} data-tauri-drag-region>
        <LivingOrb size={20} />
        <input ref={input} class="field" style={{ flex: 1, height: 38, fontSize: 15, border: 'none', background: 'transparent', padding: '0 4px' }} placeholder="Add anything" value={text}
          aria-label="Add anything" onInput={(e) => setText((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && submit()} />
        <div class="seg">
          <button class={target === 'plan' ? 'on' : ''} onClick={() => setTarget('plan')}>Plan</button>
          <button class={target === 'list' ? 'on' : ''} onClick={() => setTarget('list')}>{store.defaultList?.name ?? 'To-do'}</button>
        </div>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 12px 12px', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {parsed.map((t) => (
          <div key={t.key} class="task" style={{ minHeight: 40, background: 'var(--card)', borderColor: 'var(--line)', cursor: 'default' }}>
            <span class="badge" style={{ background: '#1f1f22' }}>{t.emoji}</span>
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
    let off: (() => void) | undefined;
    void onFocusChanged((focused) => !focused && void hideSelf()).then((u) => (off = u));
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && void hideSelf();
    window.addEventListener('keydown', esc);
    return () => (off?.(), window.removeEventListener('keydown', esc));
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
            <span class="badge" style={{ background: 'rgba(255,255,255,.08)' }}>{f.emoji || '⏳'}</span>
            <span class="tt"><b>{f.label || 'Focus time'}</b><small>{f.phase === 'paused' ? 'Paused' : `${Math.ceil(remote.remaining() / 60)} min left`}</small></span>
            <button class="iconbtn" aria-label={f.phase === 'running' ? 'Pause' : 'Resume'} onClick={() => remote.send({ type: 'focus.toggle' })}>{f.phase === 'running' ? <IconPause size={13} /> : <IconPlay size={12} />}</button>
          </div>
        )}
        {next && (
          <>
            <div class="cap" style={{ marginTop: 4 }}>Up next</div>
            <div class="task" style={{ ...taskColors(next.color), cursor: 'default' }}>
              <span class="badge" style={{ background: badgeColor(next.color) }}>{next.emoji}</span>
              <span class="tt"><b>{next.title}</b><small>{next.startMinute !== undefined ? timeString(next.startMinute) : TIME_LABEL[next.timeOfDay]} · {duration(next.minutes)}</small></span>
              {!focusing && <button class="iconbtn" aria-label={`Focus on ${next.title}`} onClick={() => go({ type: 'task.focus', id: next.id, key })}><IconPlay size={12} /></button>}
              <button class="iconbtn" aria-label={`Finish ${next.title}`} onClick={() => remote.send({ type: 'task.done', id: next.id, key })}><Check /></button>
            </div>
          </>
        )}
        {rest.length > 0 && <div class="cap" style={{ marginTop: 6 }}>Later</div>}
        {rest.map((t) => (
          <button key={t.id} class="step" style={{ height: 32 }} onClick={() => remote.send({ type: 'task.done', id: t.id, key })}>
            <Check small />
            <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.emoji} {t.title}</span>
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
      {remote.sync.on && <div style={{ padding: '0 12px 10px', fontSize: 10.5, color: remote.sync.phase === 'failed' ? '#f2c9d0' : 'var(--text-4)' }}>{remote.sync.phase === 'failed' ? 'Sync paused' : remote.sync.text}</div>}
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
  useEffect(() => {
    const t = setTimeout(() => void hideSelf(), kind === 'mood' ? 10 * 60_000 : 2 * 60_000);
    return () => clearTimeout(t);
  }, [location.hash]);
  const act = (cmd: Parameters<typeof remote.send>[0]) => (remote.send(cmd), void hideSelf());

  if (kind === 'mood') {
    return (
      <div class="toast">
        <Head><span>Evening check-in</span></Head>
        <div style={{ padding: '10px 14px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div class="serif" style={{ fontSize: 17 }}>How was today?</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 6 }}>
            {MOOD_EMOJIS.map((e, i) => (
              <button key={e} class={`moodbtn ${picked === i ? 'on' : ''}`} aria-label={MOOD_LABELS[i]} onClick={() => {
                setPicked(i);
                remote.send({ type: 'mood.set', mood: i, key });
                setTimeout(() => void hideSelf(), 700);
              }}>{e}</button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div class="toast">
      <Head><span>Reminder</span></Head>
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
