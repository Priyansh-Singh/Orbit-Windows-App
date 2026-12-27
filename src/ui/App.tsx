// The main window: Windows title bar, side menu, the boxed main panel and the boxed side panel.
// Every screen uses the same shell, as in the week view mockup.
import { useEffect, useState } from 'preact/hooks';
import { closeSelf, minimizeSelf, onMaximized, toggleMaximizeSelf } from '../bridge';
import { clockText, elapsed, focus, NOISE_LABEL } from '../focus';
import { duration } from '../model/day';
import { store } from '../model/store';
import { reachedMilestone } from '../model/types';
import { engine } from '../sync/engine';
import { finishFocusTask, open } from '../shell';
import { pendingProposals } from '../sync/proposals';
import { Check, Confetti, Dial, FocusRing, focusFace, OrbitLogo, StreakBadges } from './art';
import { IconCheck, IconCloud, IconFocus, IconLists, IconMini, IconPause, IconPlan, IconPlanet, IconPlay, IconProgress, IconSettings, WinClose, WinMax, WinMin, WinRestore } from './icons';
import { ui, useEscape, useSubscribe, type Screen } from './state';
import { PlanScreen } from './plan/PlanScreen';
import { QuickBar } from './plan/QuickBar';
import { TaskDetail } from './plan/TaskDetail';
import { TaskEditor } from './plan/TaskEditor';
import { EventMenu } from './plan/Events';
import { RetimeMenu, TaskMenu } from './plan/TaskMenu';
import { LeftoversDialog } from './plan/Leftovers';
import { BrainDump } from './plan/BrainDump';
import { ClaudePanel } from './ClaudePanel';
import { FocusScreen } from './FocusScreen';
import { justDone, ListsScreen } from './ListsScreen';
import { JourneyScreen } from './JourneyScreen';
import { GoalEditor } from './planet/GoalEditor';
import { News, Paid } from './planet/News';
import { GoalCard, PlanetAside, PlanetScreen } from './planet/PlanetScreen';
import { StreakIcon } from './StreakIcon';
import { STREAK_ICONS } from './streakIcons';
import { ReflectionDialog, ReflectionPanel } from './Reflection';
import { SettingsScreen } from './SettingsScreen';
import { Welcome } from './Welcome';

export function TitleBar() {
  useSubscribe(engine);
  const [, tick] = useState(0);
  const [maximized, setMaximized] = useState(false);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    let off: (() => void) | undefined;
    void onMaximized(setMaximized).then((u) => (off = u));
    return () => (clearInterval(t), off?.());
  }, []);
  const failed = engine.phase === 'failed';
  return (
    <header class="titlebar" data-tauri-drag-region="deep">
      <OrbitLogo size={16} stroke={2} />
      <span>Orbit</span>
      <span class="drag" />
      {engine.phase !== 'off' && (
        <button class={`sync ${failed ? 'failed' : ''}`} style={{ border: 'none', background: 'transparent', font: 'inherit', padding: 0 }} title={failed ? engine.message : engine.repoName} onClick={() => ui.set({ screen: 'settings' })}>
          <IconCloud ok={!failed} />
          {failed ? 'Sync paused' : engine.statusText}
        </button>
      )}
      <span style={{ display: 'flex' }}>
        <button class="winbtn" aria-label="Minimise" onClick={() => void minimizeSelf()}><WinMin /></button>
        <button class="winbtn" aria-label={maximized ? 'Restore' : 'Maximise'} onClick={() => void toggleMaximizeSelf()}>{maximized ? <WinRestore /> : <WinMax />}</button>
        <button class="winbtn close" aria-label="Close" onClick={() => void closeSelf()}><WinClose /></button>
      </span>
    </header>
  );
}

const NAV: { id: Screen; label: string; icon: () => preact.JSX.Element }[] = [
  { id: 'plan', label: 'Plan', icon: () => <IconPlan /> },
  { id: 'lists', label: 'To-do lists', icon: () => <IconLists /> },
  { id: 'focus', label: 'Focus', icon: () => <IconFocus /> },
  { id: 'planet', label: 'Planet', icon: () => <IconPlanet /> },
  { id: 'progress', label: 'Progress', icon: () => <IconProgress /> },
  { id: 'settings', label: 'Settings', icon: () => <IconSettings /> },
];

function FocusCard() {
  useSubscribe(focus, store);
  const s = focus.state();
  const active = s.phase === 'running' || s.phase === 'paused';
  const noise = s.noise === 'off' ? '' : `${NOISE_LABEL[s.noise]} noise`;
  const subtitle = s.phase === 'finished' ? 'Session done ✨' : s.phase === 'paused' ? `Paused, ${clockText(s.remaining)} left` : active ? [`${clockText(s.remaining)} left`, noise].filter(Boolean).join(' · ') : duration(s.minutes);
  const task = s.taskId ? store.task(s.taskId) : undefined;
  const canFinish = task && s.taskKey && s.phase !== 'idle' && store.statusOf(task, s.taskKey) !== 'done';
  return (
    <section aria-label="Focus" class="card" style={{ padding: '12px 14px 12px 10px', display: 'flex', alignItems: 'center', gap: 10 }}>
      <button style={{ border: 'none', background: 'transparent', padding: 0, display: 'flex' }} aria-label="Open Focus" onClick={() => ui.set({ screen: 'focus' })}>
        {s.phase === 'idle'
          ? <Dial size={86} fraction={s.minutes / 60} value={String(s.minutes)} unit="MIN" glow={false} />
          : <FocusRing size={86} fraction={elapsed(s.sessionTotal, s.remaining)} resting={s.phase === 'paused'} {...focusFace(s)} />}
      </button>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div class="cap">Focus</div>
        <div style={{ marginTop: 4, fontSize: 13, fontWeight: 600, lineHeight: 1.3, overflow: 'hidden', textOverflow: 'ellipsis', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' }}>{s.label || 'Focus time'}</div>
        <div style={{ marginTop: 2, fontSize: 11, color: 'var(--text-3)' }}>{subtitle}</div>
        <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
          <button class="btn icon" style={{ width: 32, height: 32, background: 'var(--card)' }} aria-label={s.phase === 'running' ? 'Pause focus' : 'Start focus'} onClick={() => focus.toggle()}>
            {s.phase === 'running' ? <IconPause size={14} /> : <IconPlay size={12} />}
          </button>
          {canFinish ? (
            <button class="btn icon" style={{ width: 32, height: 32, background: 'var(--card)' }} aria-label="Finish task" title={`Mark "${task.title}" done`} onClick={() => finishFocusTask()}>
              <IconCheck size={14} />
            </button>
          ) : (
            <button class="btn icon" style={{ width: 32, height: 32, background: 'var(--card)' }} aria-label="Open the focus window" title="Keep the timer on top of your other windows" onClick={() => void open('mini')}>
              <IconMini size={14} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

function InboxCard() {
  useSubscribe(store);
  const list = store.defaultList;
  const [text, setText] = useState('');
  if (!list) return null;
  const open = list.items.filter((i) => !i.done);
  const recentDone = list.items.filter((i) => i.done && i.doneAt && Date.now() - Date.parse(i.doneAt) < 8000);
  const shown = [...open.slice(0, 6), ...recentDone].slice(0, 7);
  return (
    <section aria-label="Inbox" class="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button style={{ border: 'none', background: 'transparent', padding: 0 }} class="cap" onClick={() => ui.set({ screen: 'lists', listId: list.id })}>Inbox</button>
        <span class="count">{open.length}</span>
      </div>
      <input class="field" style={{ width: '100%' }} aria-label="Add to inbox" placeholder="Add to inbox, press Enter" value={text}
        onInput={(e) => setText((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && text.trim()) {
            store.addItem(text, 'none', list.id);
            setText('');
          }
        }} />
      {shown.map((item) => (
        <button key={item.id} class="step" style={{ height: 28, padding: '0 6px', color: item.done ? 'var(--text-3)' : 'var(--fg)' }} onClick={() => store.toggleItem(item.id, list.id)}>
          <Check small state={item.done ? 'done' : undefined} ring={justDone(item)} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: item.done ? 'line-through' : 'none' }}>{item.title}</span>
        </button>
      ))}
    </section>
  );
}

function Nav() {
  useSubscribe(store, ui);
  const waiting = store.game.probes.length;
  return (
    <nav class="nav" aria-label="Main">
      <div class="brand">
        <OrbitLogo size={24} />
        <span>Orbit</span>
      </div>
      <div class="navlist">
        {NAV.map((n) => (
          <button key={n.id} class={`navbtn ${ui.screen === n.id ? 'on' : ''}`} onClick={() => ui.set({ screen: n.id })}>
            {n.icon()}
            <span>{n.label}</span>
            {n.id === 'planet' && waiting > 0 && <i class="count" title={`${waiting} probe${waiting === 1 ? '' : 's'} ready`}>{waiting}</i>}
          </button>
        ))}
      </div>
      <FocusCard />
      <InboxCard />
      <div class="navfoot">
        <StreakBadges streak={store.streak} completed={store.data.totalCompleted} />
      </div>
    </nav>
  );
}

function Trophy() {
  useSubscribe(store);
  const m = store.pendingTrophy;
  if (!m) return null;
  return <TrophyDialog m={m} />;
}

function TrophyDialog({ m }: { m: NonNullable<typeof store.pendingTrophy> }) {
  useEscape(() => store.dismissTrophy());
  return (
    <div class="scrim" onClick={() => store.dismissTrophy()}>
      <div class="dialog rise night" style={{ width: 360, alignItems: 'center', padding: '28px 24px 20px', gap: 10, textAlign: 'center' }} onClick={(e) => e.stopPropagation()}>
        <StreakIcon icon={m.palette} size={230} play={m.days} />
        <div class="cap">Trophy unlocked</div>
        <div class="serif" style={{ fontSize: 26 }}>{m.name}</div>
        <div class="muted" style={{ fontSize: 13 }}>Showing up {store.streak} day{store.streak === 1 ? '' : 's'} in a row</div>
        <button class="btn accent big" style={{ marginTop: 14, width: '100%' }} onClick={() => store.dismissTrophy()}>Keep going</button>
      </div>
    </div>
  );
}

export function App() {
  useSubscribe(store, ui, engine);
  const pending = pendingProposals(engine.proposals, store.data);

  if (!store.data.onboarded || ui.intro) {
    return (
      <div class="app">
        <TitleBar />
        <Welcome replay={store.data.onboarded} />
        <Confetti burst={ui.burst} />
      </div>
    );
  }

  let main: preact.JSX.Element;
  let aside: preact.JSX.Element | null = null;
  switch (ui.screen) {
    case 'plan':
      main = <PlanScreen />;
      if (pending.length) aside = <ClaudePanel proposals={pending} />;
      break;
    case 'lists':
      main = <ListsScreen />;
      if (pending.length) aside = <ClaudePanel proposals={pending} />;
      break;
    case 'focus':
      main = <FocusScreen />;
      break;
    case 'planet':
      main = <PlanetScreen />;
      aside = <PlanetAside />;
      break;
    case 'progress':
      main = <JourneyScreen />;
      aside = <ReflectionPanel />;
      break;
    case 'settings':
      main = <SettingsScreen />;
      break;
  }

  // The Progress screen takes the colour of the furthest milestone reached.
  const reached = ui.screen === 'progress' ? reachedMilestone(store.data.unlockedMilestones, store.streak) : undefined;

  return (
    <div class="app" style={reached ? { '--tint-night': STREAK_ICONS[reached.palette].night, '--tint-day': STREAK_ICONS[reached.palette].day } : undefined}>
      <TitleBar />
      <div class="body">
        <Nav />
        <main class="panel">{main}</main>
        {aside}
      </div>
      {ui.detail && <TaskDetail key={ui.detail.id + ui.detail.key} request={ui.detail} />}
      {ui.quick && <QuickBar start={ui.quick} />}
      {ui.editor && <TaskEditor start={ui.editor} />}
      {ui.reflect && <ReflectionDialog key={ui.reflect} day={ui.reflect} />}
      {ui.brainDump && <BrainDump />}
      {ui.leftovers && <LeftoversDialog />}
      {ui.goalCard && <GoalCard key={ui.goalCard} id={ui.goalCard} />}
      {ui.goal && <GoalEditor {...ui.goal} />}
      {ui.menu && <TaskMenu request={ui.menu} />}
      {ui.event && <EventMenu request={ui.event} />}
      {ui.retime && <RetimeMenu request={ui.retime} />}
      <Trophy />
      {!store.pendingTrophy && !ui.detail && !ui.quick && !ui.editor && !ui.reflect && !ui.brainDump && !ui.leftovers && !ui.goal && !ui.goalCard && <News />}
      <Confetti burst={ui.burst} />
      <Paid />
      {ui.toast && (
        <div class="rise" role="status" style={{ position: 'fixed', left: '50%', bottom: ui.paid ? 78 : 22, transform: 'translateX(-50%)', zIndex: 70, padding: '9px 14px', borderRadius: 10, background: 'var(--raised)', border: '1px solid var(--line-strong)', fontSize: 12.5, boxShadow: '0 12px 32px rgba(0,0,0,.5)' }}>
          {ui.toast}
        </div>
      )}
    </div>
  );
}

