// The first run (OnboardingFlow.swift and TutorialAndStreak.swift): your name, or your data back from GitHub; a routine
// for each part of the day; reminders; some lists; a practice round; and the first day of a streak.
// Settings can play it again (`replay`), which only adds to what's already there.
import { useEffect, useRef, useState } from 'preact/hooks';
import { catalogItems, LIST_TEMPLATES, SUGGESTED_LISTS, SUGGESTED_ROUTINE, type CatalogItem } from '../model/catalog';
import { duration, timeString } from '../model/day';
import { store } from '../model/store';
import { MILESTONES, SCHEDULED_TIMES, TIME_LABEL, type TimeOfDay } from '../model/types';
import { engine } from '../sync/engine';
import { Check, EmojiBadge, LivingOrb } from './art';
import { StreakIcon } from './StreakIcon';
import { GitHubConnect } from './GitHubConnect';
import { IconBell, IconLeft, IconRight, IconX, TodIcon } from './icons';
import { ui, useAutoFocus, useSubscribe } from './state';

type Step = 'welcome' | 'restore' | 'morning' | 'afternoon' | 'evening' | 'reminders' | 'lists' | 'practice' | 'streak';
const ORDER: Step[] = ['welcome', 'morning', 'afternoon', 'evening', 'reminders', 'lists', 'practice', 'streak'];

export function Welcome({ replay = false }: { replay?: boolean }) {
  useSubscribe(engine, store);
  const [step, setStep] = useState<Step>('welcome');
  const [name, setName] = useState(store.data.userName);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [lists, setLists] = useState<Set<string>>(new Set());
  const [reminders, setReminders] = useState<boolean | undefined>(undefined);
  const items = SCHEDULED_TIMES.flatMap((t) => catalogItems(t)).filter((i) => picked.has(i.id));

  const at = ORDER.indexOf(step);
  const next = () => setStep(ORDER[at + 1]);
  const back = () => setStep(step === 'restore' ? 'welcome' : ORDER[at - 1]);
  const close = () => ui.set({ intro: false });
  const finish = () => {
    store.completeOnboarding(name, items, [...lists], reminders);
    // The last step has already celebrated the first milestone.
    store.dismissTrophy();
    ui.set({ intro: false, screen: 'plan', planMode: 'day', cursor: new Date() });
  };

  return (
    <div class="body" style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div class="panel intro night" role="region" aria-label="Welcome to Orbit">
        <div class="introbar">
          {at !== 0 ? <button class="iconbtn" aria-label="Back" onClick={back}><IconLeft size={16} /></button> : <span style={{ width: 28 }} />}
          <span class="dots" aria-hidden="true">{step !== 'restore' && ORDER.map((s, i) => <i key={s} class={i === at ? 'on' : i < at ? 'past' : ''} />)}</span>
          {replay ? <button class="iconbtn" aria-label="Close" onClick={close}><IconX size={14} /></button> : <span style={{ width: 28 }} />}
        </div>
        <div class="introbody rise" key={step}>
          {step === 'welcome' && <WelcomeStep name={name} setName={setName} onNext={next} onRestore={replay ? undefined : () => setStep('restore')} />}
          {step === 'restore' && <RestoreStep />}
          {(step === 'morning' || step === 'afternoon' || step === 'evening') && <RoutineStep tod={step} picked={picked} setPicked={setPicked} onNext={next} />}
          {step === 'reminders' && <RemindersStep items={items} onAnswer={(on) => (setReminders(on || !replay ? on : undefined), next())} />}
          {step === 'lists' && (
            <PickStep title="Create your first lists" sub="Pick a few lists for tasks you'll add later."
              options={LIST_TEMPLATES.map((t) => ({ id: t.id, label: `${t.emoji} ${t.name}` }))} suggested={SUGGESTED_LISTS} picked={lists} setPicked={setLists} onNext={next} />
          )}
          {step === 'practice' && <PracticeStep onNext={next} />}
          {step === 'streak' && <StreakStep onFinish={finish} />}
        </div>
      </div>
    </div>
  );
}

function WelcomeStep({ name, setName, onNext, onRestore }: { name: string; setName: (n: string) => void; onNext: () => void; onRestore?: () => void }) {
  const ref = useAutoFocus<HTMLInputElement>();
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '6px 0 14px' }}><span class="fo" style={{ display: 'flex' }}><LivingOrb size={92} /></span></div>
      <h1>A calmer way to plan your day</h1>
      <p>Orbit turns your day into small, visual steps. Built for busy, wonderful brains.</p>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span class="label" style={{ margin: 0 }}>What should we call you?</span>
        <input class="field" style={{ height: 40, fontSize: 14.5 }} placeholder="Your name" value={name} ref={ref} onInput={(e) => setName((e.target as HTMLInputElement).value)} onKeyDown={(e) => e.key === 'Enter' && onNext()} />
      </label>
      <div class="introfoot">
        <button class="btn accent big" onClick={onNext}>{name.trim() ? 'Continue' : 'Skip for now'}</button>
        {onRestore && <button class="btn big" onClick={onRestore}>Already use Orbit on your iPhone? Sync with GitHub</button>}
      </div>
    </>
  );
}

function RestoreStep() {
  useSubscribe(engine);
  const [waiting, setWaiting] = useState(false);
  const failed = waiting && engine.phase === 'failed';
  if (waiting && engine.isOn && !failed) {
    return (
      <div class="row" style={{ justifyContent: 'center', padding: '60px 0', gap: 12 }} role="status">
        <span class="fo" style={{ display: 'flex' }}><LivingOrb size={28} /></span>
        <span class="muted">Getting your plan from {engine.repoName}…</span>
      </div>
    );
  }
  return (
    <>
      <h1>Restore from GitHub</h1>
      <p>Use the same private repository your iPhone syncs with, and your plan shows up here.</p>
      {failed && <div class="error" role="alert">{engine.message}</div>}
      <GitHubConnect purpose="restore" onDone={() => setWaiting(true)} />
    </>
  );
}

function PickStep({ pill, title, sub, options, suggested, picked, setPicked, onNext }: {
  pill?: preact.JSX.Element;
  title: string;
  sub: string;
  options: { id: string; label: string; hint?: string }[];
  suggested: string[];
  picked: Set<string>;
  setPicked: (s: Set<string>) => void;
  onNext: () => void;
}) {
  const some = options.some((o) => picked.has(o.id));
  const toggle = (id: string) => {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  };
  return (
    <>
      {pill}
      <h1>{title}</h1>
      <p>{sub}</p>
      <div class="sugg" style={{ gap: 10 }}>
        {options.map((o) => (
          <button key={o.id} class={`chip pickchip ${picked.has(o.id) ? 'on' : ''}`} aria-pressed={picked.has(o.id)} title={o.hint} onClick={() => toggle(o.id)}>{o.label}</button>
        ))}
      </div>
      <div class="introfoot">
        {some ? (
          <button class="btn accent big" onClick={onNext}>Continue</button>
        ) : (
          <>
            <button class="btn accent big" onClick={() => setPicked(new Set([...picked, ...suggested]))}>✨ Suggest for me</button>
            <button class="btn link" onClick={onNext}>Skip for now</button>
          </>
        )}
      </div>
    </>
  );
}

function RoutineStep({ tod, picked, setPicked, onNext }: { tod: Exclude<TimeOfDay, 'anytime'>; picked: Set<string>; setPicked: (s: Set<string>) => void; onNext: () => void }) {
  const part = TIME_LABEL[tod].toLowerCase();
  return (
    <PickStep key={tod} pill={<span class={`todpill tod-${tod}`} style={{ alignSelf: 'flex-start' }}><TodIcon tod={tod} />{TIME_LABEL[tod]}</span>}
      title={`Build your ${part} routine`} sub={`Pick what fits your ${part}. You can change it later.`}
      options={catalogItems(tod).map((i) => ({ id: i.id, label: `${i.emoji} ${i.title}`, hint: `${timeString(i.start)} · ${duration(i.minutes)}` }))}
      suggested={SUGGESTED_ROUTINE[tod]} picked={picked} setPicked={setPicked} onNext={onNext} />
  );
}

function RemindersStep({ items, onAnswer }: { items: CatalogItem[]; onAnswer: (on: boolean) => void }) {
  const sample = items.find((i) => i.id === 'e.dinner') ?? items.find((i) => i.tod === 'evening') ?? items[0] ?? { emoji: '🥙', title: 'Have dinner', color: 5 };
  useEffect(() => {
    if (items.length) ui.celebrate();
  }, []);
  return (
    <>
      {items.length > 0 && (
        <div class="pile" aria-hidden="true">
          {items.slice(0, 18).map((i, n) => <span key={i.id} style={{ animationDelay: `${n * 0.05}s` }}><EmojiBadge emoji={i.emoji} color={i.color} size={40} /></span>)}
        </div>
      )}
      <h1>{items.length ? "Great plan! I've added them to your day." : 'Never miss a task'}</h1>
      <p>Want gentle reminders before things start, so you can stay on top of your day?</p>
      <div class="samplenote" aria-hidden="true">
        <EmojiBadge emoji={sample.emoji} color={sample.color} size={36} />
        <span style={{ flex: 1 }}><b>{sample.title}</b><small>Starts in 10 mins</small></span>
        <small>Now</small>
      </div>
      <div class="introfoot">
        <button class="btn accent big" onClick={() => onAnswer(true)}><IconBell size={14} />Turn on reminders</button>
        <button class="btn link" onClick={() => onAnswer(false)}>Skip for now</button>
      </div>
    </>
  );
}

function PracticeStep({ onNext }: { onNext: () => void }) {
  const [phase, setPhase] = useState<'complete' | 'skip' | 'done'>('complete');
  const [brushed, setBrushed] = useState(false);
  const [skipped, setSkipped] = useState(false);
  const [hint, setHint] = useState("Click the circle next to 'Brush teeth' once.");
  const later = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(later.current), []);

  const brush = () => {
    if (phase !== 'complete' || brushed) return;
    ui.celebrate();
    setBrushed(true);
    setHint('Nice, you completed a task');
    later.current = setTimeout(() => (setPhase('skip'), setHint("Now double-click the circle next to 'Shower'.")), 1000);
  };
  const once = () => phase === 'skip' && setHint('Almost! Click twice, quickly ✌️');
  const twice = () => {
    if (phase !== 'skip') return;
    setSkipped(true);
    setPhase('done');
    setHint('Great, the task is now skipped');
  };
  return (
    <>
      <h1>{{ complete: 'First try checking off a task', skip: 'Now try skipping a task', done: "That's how it works" }[phase]}</h1>
      <p>{{ complete: "Click the circle next to 'Brush teeth' to complete this practice task.", skip: "Double-click the circle next to 'Shower' to skip this practice task.", done: "Check off what you've done. Skip what you don't need today." }[phase]}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <span class="pill tod-morning" style={{ alignSelf: 'flex-start' }}><TodIcon tod="morning" size={12} />Morning</span>
        <div class={`task ${brushed ? 'done' : phase === 'complete' ? 'now' : ''}`}>
          <EmojiBadge emoji="🪥" color={1} muted={brushed} />
          <span class="tt"><b>Brush teeth</b>{!brushed && <small>5m</small>}</span>
          <button class="checkbtn" aria-label="Finish Brush teeth" onClick={brush}><Check state={brushed ? 'done' : undefined} ring={brushed} /></button>
        </div>
        <div class={`task ${skipped ? 'skipped' : phase === 'skip' ? 'now' : ''}`}>
          <EmojiBadge emoji="🛁" color={0} muted={skipped} />
          <span class="tt"><b>Shower</b>{!skipped && <small>10m</small>}</span>
          <button class="checkbtn" aria-label="Skip Shower" onClick={once} onDblClick={twice}><Check state={skipped ? 'skipped' : undefined} /></button>
        </div>
      </div>
      <div role="status" style={{ textAlign: 'center', color: 'var(--link)', fontSize: 13.5, fontWeight: 500 }}>{hint}</div>
      <div class="introfoot">
        <button class="btn accent big" disabled={phase !== 'done'} onClick={onNext}>Continue</button>
        {phase !== 'done' && <button class="btn link" onClick={onNext}>Skip practice</button>}
      </div>
    </>
  );
}

function StreakStep({ onFinish }: { onFinish: () => void }) {
  const [unlocked, setUnlocked] = useState(false);
  const spark = MILESTONES[0];
  return (
    <>
      <h1>{unlocked ? "You're on your way ✨" : 'Your first streak starts today'}</h1>
      <p>{unlocked ? "Keep going. You're already building momentum." : "One small step at a time. We'll celebrate every step with you."}</p>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18, padding: '26px 0 14px' }}>
        <span class="sparkorb" data-unlocked={unlocked}><StreakIcon icon={spark.palette} size={210} play={unlocked ? 1 : 0} /></span>
        <div style={{ textAlign: 'center' }}>
          <div class="serif" style={{ fontSize: 18 }}>{spark.name}</div>
          <div class="cap" style={{ marginTop: 4 }}>{unlocked ? 'Your first milestone' : 'Ready to unlock?'}</div>
        </div>
      </div>
      <div class="introfoot">
        {unlocked ? <button class="btn accent big" onClick={onFinish}>Continue</button> : <Slider label="Slide to start my streak" onDone={() => (setUnlocked(true), ui.celebrate())} />}
      </div>
    </>
  );
}

/** Drag the knob to the end (SlideToConfirm in Components.swift). Enter does it too. */
function Slider({ label, onDone }: { label: string; onDone: () => void }) {
  const track = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const [x, setX] = useState(0);
  const room = () => (track.current?.clientWidth ?? 300) - 48;
  const release = () => {
    if (from.current === null) return;
    from.current = null;
    if (x >= room() * 0.85) onDone();
    else setX(0);
  };
  return (
    <div class="slider" ref={track}>
      <span class="slabel" style={{ opacity: 1 - Math.min(1, (x / room()) * 1.6) }}>{label}</span>
      <button class="knob" aria-label={label} style={{ transform: `translateX(${x}px)`, transition: from.current === null ? 'transform .25s' : 'none' }}
        onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (from.current = e.clientX - x))}
        onPointerMove={(e) => from.current !== null && setX(Math.max(0, Math.min(room(), e.clientX - from.current)))}
        onPointerUp={release} onPointerCancel={release} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onDone())}>
        <IconRight size={18} />
      </button>
    </div>
  );
}
