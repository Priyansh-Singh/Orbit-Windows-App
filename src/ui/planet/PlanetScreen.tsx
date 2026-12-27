// The Planet tab: every long goal is a planet that grows as the goal gets done. Here you see how far it is,
// send probes, and find the next small thing to do for it.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ASK_CHECK_IN, askClaude } from '../../claude';
import { plusDays, weekOf, type Find, type GoalView, type PlanetView } from '../../game/rules';
import { FINDS } from '../../game/worldNames';
import { dayKey, duration, shortTitle, dateFromKey } from '../../model/day';
import { store } from '../../model/store';
import type { PlanTask } from '../../model/types';
import { engine } from '../../sync/engine';
import { Check, EmojiBadge } from '../art';
import { IconCheck, IconClaude, IconEdit, IconLeft, IconMore, IconPlanet, IconPlay, IconPlus, IconProbe, IconRight, IconX } from '../icons';
import { Dialog, Menu, under, type At } from '../menu';
import { Calendar, SheetHead } from '../sheet';
import { ui, useSubscribe } from '../state';
import { finish, openDetail } from '../plan/common';
import { AskClaude, CheckInCard, finishGoal, HowFar, LevelCard, MoonIcon, Ring, shortDay, TodayCard } from './parts';
import { PlanetFrame, PlanetPicture, type PlanetApi, type PlanetMessage } from './PlanetFrame';

/** How far along the drawing is at the start of each stage, so a new one can grow in front of you. */
const GROWN_AT = [0, 0, 12, 25, 38, 52, 65, 79, 94];

const STAGE_NEWS: Record<number, string> = {
  2: 'It’s taking shape. Probes can bring things for its sky now.',
  3: 'It’s solid. Probes can land, but what they bring stays asleep until this world wakes up.',
  5: 'A quarter of the way there.',
  6: 'Almost halfway there, and it shows.',
  7: 'Most of it is done. It glows in the dark now.',
  8: 'It’s finished, and it stays in your sky for good. Three probes are waiting for you.',
};

const findName = (f: Find) => (FINDS[f.k]?.[f.n] as string | undefined) ?? 'Something new';
/** "Garden world", or "a garden world". */
export const worldName = (world: string, a = false) => (a ? `${/^[aeiou]/i.test(world) ? 'an' : 'a'} ${world.toLowerCase()} world` : `${world} world`);
const things = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

function Track({ planet }: { planet: PlanetView }) {
  const last = planet.stage >= planet.stages.length;
  return (
    <section class="gcard" aria-label="Stages">
      <div class="gtrack" role="img" aria-label={`Stage ${planet.stage} of ${planet.stages.length}, ${planet.stages[planet.stage - 1]}`}>
        {planet.stages.map((name, i) => <i key={name} title={i < 3 || i < planet.stage ? name : planet.secret ? 'Still a secret' : name} class={i + 1 < planet.stage ? 'past' : i + 1 === planet.stage ? 'on' : ''} />)}
      </div>
      <div class="ghead small"><b>{planet.stages[planet.stage - 1]}</b>{!last && <span>Next: {planet.stage === 3 ? 'its secret' : planet.stages[planet.stage]}</span>}</div>
      <p>{last ? 'Everything it could become.' : planet.state === 'on' ? `Comes ${planet.next.startsWith('at') || planet.next.startsWith('when') ? planet.next : `after ${planet.next}`}.` : 'It waits right where it is.'}</p>
    </section>
  );
}

/** What's next for this goal, and a line to add one more small thing. */
function NextUp({ planet }: { planet: PlanetView }) {
  const [text, setText] = useState('');
  const today = dayKey(new Date());
  const ids = new Set([...planet.tasks, ...planet.moons.flatMap((m) => store.game.moons.find((x) => x.id === m)?.tasks ?? [])]);
  const open = store.data.tasks
    .filter((t) => ids.has(t.id))
    .map((t) => ({ task: t, key: t.repeatDays.length ? store.nextDay(t) : t.date }))
    .filter((x): x is { task: PlanTask; key: string } => !!x.key && x.key >= today && !store.statusOf(x.task, x.key))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(0, 4);
  const add = () => {
    if (!text.trim()) return;
    store.addSimple(text, today, 10, planet.id);
    setText('');
    ui.say('Added to today');
  };
  return (
    <section class="gcard" aria-label="Next for this goal">
      <div class="ghead"><h2>Next for this goal</h2></div>
      {open.map(({ task, key }) => (
        <div class="grow" key={task.id + key}>
          <button class="gopen" onClick={() => openDetail(task, key)}>
            <EmojiBadge emoji={task.emoji} color={task.color} size={28} />
            <span><b>{task.title}</b><small>{shortTitle(dateFromKey(key))} · {duration(task.minutes)}</small></span>
          </button>
          <button class="checkbtn" aria-label={`Finish ${task.title}`} onClick={() => finish(task, key)}><Check /></button>
        </div>
      ))}
      {!open.length && <p>Nothing planned for it yet. What’s one small thing you could do?</p>}
      <form class="stepnew" onSubmit={(e) => (e.preventDefault(), add())}>
        <IconPlus size={13} />
        <input value={text} maxLength={120} placeholder="One small step, for today" aria-label="Add a small step for today" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
      </form>
    </section>
  );
}

function when(goal: GoalView): string {
  if (goal.state === 'done') return `done ${goal.ended ? shortDay(goal.ended) : ''}`.trim();
  if (goal.state === 'asleep') return 'asleep';
  if (goal.measure !== 'finish') return `${goal.count} of ${goal.target}`;
  return goal.due ? `by ${shortDay(goal.due)}` : `${goal.progress}%`;
}

function MoonRow({ goal }: { goal: GoalView }) {
  return (
    <button class="grow gopen" onClick={() => ui.set({ goalCard: goal.id })}>
      <MoonIcon progress={goal.progress} asleep={goal.state === 'asleep'} />
      <span><b>{goal.title}</b><small>{goal.share && goal.of ? `${goal.share}% of the whole` : goal.emoji}</small></span>
      <em>{when(goal)}</em>
    </button>
  );
}

function Moons({ planet }: { planet?: PlanetView }) {
  const all = store.game.moons.filter((m) => (planet ? m.of === planet.id : !m.of || !store.game.planets.some((p) => p.id === m.of)));
  if (!planet && !all.length) return null;
  return (
    <section class="gcard" aria-label={planet ? 'Big steps' : 'Other goals'}>
      <div class="ghead"><h2>{planet ? 'Big steps' : 'Other goals'}</h2>{all.length > 0 && <span>{all.filter((m) => m.state === 'done').length} of {all.length} done</span>}</div>
      {all.map((m) => <MoonRow key={m.id} goal={m} />)}
      {planet && !all.length && <p>Each big step is a moon. Finishing one sends a probe.</p>}
      {(!planet || planet.state === 'on') && <button class="btn link" onClick={() => ui.set({ goal: { kind: 'moon', of: planet?.id } })}><IconPlus size={12} />Add a step</button>}
    </section>
  );
}

function ThisWeek() {
  const today = dayKey(new Date());
  const week = store.game.comets.filter((c) => weekOf(c.made) === weekOf(today) || c.state === 'on');
  return (
    <section class="gcard" aria-label="This week">
      <div class="ghead"><h2>This week</h2>{week.length > 0 && <span>{week.filter((c) => c.state === 'done').length} of {week.length}</span>}</div>
      {week.map((c) => (
        <button class="grow gopen" key={c.id} onClick={() => ui.set({ goalCard: c.id })}>
          <span class="gemoji s">{c.emoji}</span>
          <span><b>{c.title}</b><small>{c.state === 'flown' ? 'The week is over. That’s fine.' : `${c.count} of ${c.target}`}</small></span>
          <Ring size={26} width={3.5} fraction={c.progress / 100}>{c.state === 'done' ? <IconCheck size={11} /> : null}</Ring>
        </button>
      ))}
      {!week.length && <p>A comet is something small for this week, like studying three evenings.</p>}
      {week.length < 3 && <button class="btn link" onClick={() => ui.set({ goal: { kind: 'comet' } })}><IconPlus size={12} />Add one</button>}
    </section>
  );
}

function Finds({ planet, api }: { planet: PlanetView; api: { current: PlanetApi | null } }) {
  const list = [...planet.finds].reverse();
  return (
    <section class="gcard" aria-label="What your probes found">
      <div class="ghead"><h2>What your probes found</h2>{list.length > 0 && <span>{list.length}</span>}</div>
      {!list.length && <p>Nothing yet. Every five good days send a probe, and each one brings something that stays.</p>}
      {list.slice(0, 12).map((f) => {
        const asleep = planet.secret && !FINDS[f.k]?.[4];
        return (
          <button class="grow gopen" key={f.k} onClick={() => api.current?.look(f.k)}>
            <span class={`gfind ${asleep ? 'asleep' : ''}`}>{asleep ? 'z' : <PlanetPicture planet={planet} look={f} size={40} />}</span>
            <span><b>{asleep ? 'Something is asleep here' : findName(f)}</b><small>{f.from ? `The week of “${f.from}”` : 'Found'}, {shortDay(f.day)}</small></span>
            {f.n > 1 && !asleep && <em>size {f.n} of 3</em>}
          </button>
        );
      })}
    </section>
  );
}

function RestDialog({ onClose }: { onClose: () => void }) {
  const today = dayKey(new Date());
  const [to, setTo] = useState<string | null>(plusDays(today, 6));
  const save = () => {
    store.play({ do: 'rest', from: today, ...(to && to >= today ? { to } : {}) });
    ui.say('Enjoy it. Your planets stay awake.');
    onClose();
  };
  return (
    <Dialog label="Take a break" width="min(400px, calc(100vw - 48px))" onClose={onClose}>
      <SheetHead title="Take a break" onClose={onClose} onSave={save} />
      <div class="sbody">
        <p class="hintline" style={{ margin: '0 4px' }}>For exams, illness or a holiday. Your streak pauses, your planets stay awake, there are no check-ins, and your goals’ dates move by as many days.</p>
        <div class="row">
          <button class={`chip ${to ? 'on' : ''}`} aria-pressed={!!to} onClick={() => setTo(to ?? plusDays(today, 6))}>Until {to ? shortDay(to) : 'a day'}</button>
          <button class={`chip ${to ? '' : 'on'}`} aria-pressed={!to} onClick={() => setTo(null)}>Until I’m back</button>
        </div>
        {to && <div class="scard pad"><Calendar value={to} onPick={(d) => setTo(d < today ? today : d)} /></div>}
      </div>
    </Dialog>
  );
}

function Toolbar({ planet }: { planet?: PlanetView }) {
  const [more, setMore] = useState<At | null>(null);
  const [resting, setResting] = useState(false);
  const today = dayKey(new Date());
  const act = (f: () => void) => () => (setMore(null), f());
  return (
    <div class="toolbar">
      <div class="group">
        <h1>Planet</h1>
        {store.game.rest && <span class="muted" style={{ fontSize: 12 }}>On a break{store.game.rest.to ? ` until ${shortDay(store.game.rest.to)}` : ''}</span>}
      </div>
      <div class="group">
        <AskClaude />
        <button class="btn primary" onClick={() => ui.set({ goal: {} })}><IconPlus size={13} />New goal</button>
        <button class="btn icon" aria-label="More" aria-haspopup="menu" onClick={(e) => setMore(under(e, 'right'))}><IconMore size={14} /></button>
      </div>
      {more && (
        <Menu at={more} onClose={() => setMore(null)}>
          {planet && <button role="menuitem" onClick={act(() => ui.set({ goal: { goal: planet } }))}><IconEdit size={14} />Edit this goal</button>}
          {planet?.state === 'on' && <button role="menuitem" onClick={act(() => finishGoal(planet))}><IconCheck size={14} />I finished this goal</button>}
          {engine.phase !== 'off' && <button role="menuitem" onClick={act(() => void askClaude(ASK_CHECK_IN))}><IconClaude size={14} />Check in with Claude now</button>}
          <hr />
          {store.game.rest
            ? <button role="menuitem" onClick={act(() => (store.play({ do: 'back', day: today }), ui.say('Welcome back. The bar starts low.')))}><IconPlay size={12} />I’m back</button>
            : <button role="menuitem" onClick={act(() => setResting(true))}><IconPlanet size={14} />Take a break</button>}
        </Menu>
      )}
      {resting && <RestDialog onClose={() => setResting(false)} />}
    </div>
  );
}

/** Nothing here yet: what a planet is, and the way to the first one. */
function First() {
  return (
    <div class="pfirst">
      <h2 class="serif">What do you want to get done?</h2>
      <p>Name something that takes months, like finishing a degree or writing a book. It becomes a planet of its own. It starts as dust, and every bit of work makes it grow.</p>
      <button class="btn accent big" onClick={() => ui.set({ goal: { kind: 'planet' } })}><IconPlanet size={16} />Start my first planet</button>
    </div>
  );
}

const DUST = { id: '', word: 'orbit#first', grown: 0, finds: [], quiet: false } as unknown as PlanetView;

export function PlanetScreen() {
  useSubscribe(store, ui, engine);
  const g = store.game;
  const today = dayKey(new Date());
  // Growing ones first, then finished ones, then the ones asleep.
  const rank = { on: 0, done: 1, asleep: 2, flown: 3 };
  const sky = [...g.planets].sort((a, b) => rank[a.state] - rank[b.state]);
  const planet = sky.find((p) => p.id === ui.planetId) ?? sky[0];
  const at = planet ? sky.indexOf(planet) : 0;
  const api = useRef<PlanetApi | null>(null);
  const [ready, setReady] = useState(false);
  /** Choosing where a probe lands: which probe, and whether the spots are there. */
  const [probe, setProbe] = useState<string | null>(null);
  const [spots, setSpots] = useState(0);
  const [flying, setFlying] = useState('');
  const [landed, setLanded] = useState<{ name: string; grew: boolean; asleep: boolean } | null>(null);
  const news = planet ? g.news.filter((n) => n.type === 'stage' && n.goal === planet.id) : [];
  const newest = news[news.length - 1];

  const stop = () => {
    api.current?.cancel();
    setProbe(null);
    setSpots(0);
  };
  const launch = () => {
    if (!planet || !g.probes.length || flying) return;
    setLanded(null);
    setProbe(g.probes[0]);
    api.current?.probe();
  };
  const hear = (m: PlanetMessage) => {
    if (m.type === 'drawn') setReady(true);
    else if (m.type === 'spots') {
      setSpots(m.labels.length);
      if (!m.labels.length) (setProbe(null), ui.say('There’s no room for a probe right now'));
    } else if (m.type === 'picked' && planet && probe) {
      setSpots(0);
      setProbe(null);
      setFlying(m.craft);
      store.play({ do: 'send', probe, goal: planet.id, find: m.find, day: today, at: planet.finds.reduce((n, f) => Math.max(n, f.at), 0) + 1 });
    } else if (m.type === 'landed') setLanded(m);
    else if (m.type === 'free') setFlying('');
  };
  // Launched from the level-up card: go as soon as there's something to see.
  useEffect(() => {
    if (!ui.launch || !ready) return;
    ui.set({ launch: false });
    launch();
  }, [ui.launch, ready]);
  useEffect(() => {
    setLanded(null);
    setProbe(null);
    setSpots(0);
    setReady(false);
  }, [planet?.id]);
  const turnTo = (p: PlanetView) => ui.set({ planetId: p.id });
  const seen = () => store.play({ do: 'seen', keys: news.map((n) => n.key) });
  const { level, probes } = g;

  return (
    <>
      <Toolbar planet={planet} />
      <div class="scroll planetscreen">
        <div class="pstage glow">
          <PlanetFrame planet={planet ?? DUST} from={newest ? GROWN_AT[newest.n!] - 3 : undefined} api={api} onMessage={hear} />
          <span class="plevel" title={`${level.have} of ${level.need} good days`}><Ring size={24} width={4} fraction={level.have / level.need} />Level {level.n}</span>
          {planet && probe === null && !flying && probes.length > 0 && planet.state !== 'asleep' && <button class="btn accent big plaunch" disabled={!ready} onClick={launch}><IconProbe size={16} />{probes.length === 1 ? 'Launch a probe' : `Launch a probe (${probes.length})`}</button>}
          {probe !== null && <button class="btn big plaunch" onClick={stop}><IconX size={13} />Not now</button>}
          {probe !== null && spots > 0 && <div class="phint" role="status">Pick a spot. What’s there is a surprise.</div>}
          {flying && !landed && <div class="phint" role="status">{flying} is on its way</div>}
          {landed && (
            <div class="phint found rise" role="status">
              <b class="serif">{landed.name}</b>
              <span>{landed.asleep ? 'It wakes up when this world does.' : landed.grew ? 'It grew. It stays that way for good.' : 'It stays here for good.'}</span>
              <button class="btn rounded" onClick={() => (setLanded(null), api.current?.back())}>Nice</button>
            </div>
          )}
          {sky.length > 1 && probe === null && !flying && (
            <>
              {at > 0 && <button class="pnext left" aria-label={`Show ${sky[at - 1].title}`} title={sky[at - 1].title} onClick={() => turnTo(sky[at - 1])}><PlanetPicture planet={sky[at - 1]} size={104} /><IconLeft size={14} /></button>}
              {at < sky.length - 1 && <button class="pnext right" aria-label={`Show ${sky[at + 1].title}`} title={sky[at + 1].title} onClick={() => turnTo(sky[at + 1])}><PlanetPicture planet={sky[at + 1]} size={104} /><IconRight size={14} /></button>}
            </>
          )}
        </div>
        {!planet ? <First /> : (
          <div class="ptitle">
            <h2 class="serif">{planet.title}</h2>
            <p>{[planet.secret ? 'A secret world' : `${planet.name}, ${worldName(planet.world, true)}`, planet.state === 'asleep' ? `asleep since ${planet.ended ? shortDay(planet.ended) : 'a while'}` : `stage ${planet.stage} of 8`, planet.quiet ? 'quiet' : ''].filter(Boolean).join(' · ')}</p>
          </div>
        )}
        {newest && planet && (
          <section class="pnews rise" aria-label="What’s new">
            <div>
              <h2 class="serif">{newest.n === 4 ? `It’s ${worldName(planet.world, true)}` : planet.stages[newest.n! - 1]}</h2>
              <p>{newest.n === 4 ? `This is ${planet.name}. It has been one since the day you named this goal.${planet.finds.length ? ' Everything that was asleep is waking up.' : ''}` : STAGE_NEWS[newest.n!]}</p>
            </div>
            <button class="btn rounded primary" onClick={seen}>{newest.n === 8 ? 'Wonderful' : 'Keep growing it'}</button>
          </section>
        )}
        {planet?.quiet && (
          <section class="pnews" aria-label="Quiet">
            <div><h2 class="serif">It’s quiet here</h2><p>Nothing has happened for this goal in a week. Nothing is lost, and anything you do for it wakes this world up again.</p></div>
          </section>
        )}
        {planet?.state === 'asleep' && (
          <section class="pnews" aria-label="Asleep">
            <div><h2 class="serif">It’s asleep</h2><p>Everything on it is still here. Wake it whenever you want to go on.</p></div>
            <button class="btn rounded primary" disabled={g.planets.filter((p) => p.state === 'on').length >= 2} onClick={() => store.play({ do: 'wake', id: planet.id, day: today })}>Wake it up</button>
          </section>
        )}
        <div class="ggrid">
          {planet && <Track planet={planet} />}
          {planet && planet.state !== 'asleep' && <section class="gcard"><HowFar goal={planet} /></section>}
          {planet?.state === 'on' && <NextUp planet={planet} />}
          {planet && <Moons planet={planet} />}
          <ThisWeek />
          {planet && <Finds planet={planet} api={api} />}
          <Moons />
        </div>
        {sky.length > 2 && (
          <section class="psky" aria-label="Your sky">
            <h2 class="serif">Your sky</h2>
            <div>{sky.map((p) => <button key={p.id} class={p === planet ? 'on' : ''} onClick={() => turnTo(p)}><PlanetPicture planet={p} size={76} /><b>{p.title}</b><small>{p.state === 'on' ? `${p.progress}%` : p.state === 'done' ? 'finished' : 'asleep'}</small></button>)}</div>
          </section>
        )}
        <p class="pfoot">{things(g.probes.length, 'probe')} ready · {things(g.planets.reduce((n, p) => n + p.finds.length, 0), 'thing')} found</p>
      </div>
    </>
  );
}

/** What's beside the planet: today, the check-in and the next probe. */
export function PlanetAside() {
  useSubscribe(store);
  return (
    <aside class="aside gaside" aria-label="Today and level">
      <CheckInCard />
      <TodayCard />
      <LevelCard />
    </aside>
  );
}

/** A moon or a comet, opened from its row. */
export function GoalCard({ id }: { id: string }) {
  useSubscribe(store);
  const goal = [...store.game.moons, ...store.game.comets, ...store.game.planets].find((x) => x.id === id);
  const today = dayKey(new Date());
  const close = () => ui.set({ goalCard: null });
  const [text, setText] = useState('');
  useEffect(() => {
    if (!goal) close();
  }, [!goal]);
  if (!goal) return null;
  const parent = store.game.planets.find((p) => p.id === goal.of);
  const isDone = (t: PlanTask) => !t.repeatDays.length && !!t.date && store.statusOf(t, t.date) === 'done';
  // What's open first, then the last few that are done.
  const all = goal.tasks.map((t) => store.task(t)).filter((t): t is PlanTask => !!t).sort((a, b) => ((a.date ?? today) < (b.date ?? today) ? 1 : -1));
  const tasks = [...all.filter((t) => !isDone(t)), ...all.filter(isDone).slice(0, 3)].slice(0, 7);
  return (
    <Dialog label={goal.title} width="min(440px, calc(100vw - 48px))" tint="var(--glow)" onClose={close}>
      <div class="shead">
        <button class="round wide" onClick={() => ui.set({ goalCard: null, goal: { goal } })}>Edit</button>
        <span style={{ flex: 1 }} />
        <button class="round" aria-label="Close" title="Close" onClick={close}><IconX size={15} /></button>
      </div>
      <div class="sbody" style={{ gap: 11 }}>
        <span style={{ alignSelf: 'center' }}>{goal.kind === 'comet' ? <span class="gemoji big">{goal.emoji}</span> : <MoonIcon progress={goal.progress} size={88} asleep={goal.state === 'asleep'} />}</span>
        <h2 class="serif cardtitle">{goal.title}</h2>
        {parent && <p class="muted" style={{ margin: '-6px 0 2px', textAlign: 'center', fontSize: 13 }}>{goal.share ? `${goal.share}% of ` : 'Part of '}{parent.title}</p>}
        <div class="scard pad"><HowFar goal={goal} /></div>
        {goal.state === 'on' && (
          <div class="scard pad stepbox">
            <div class="stephead"><span>Tasks for it</span></div>
            {tasks.map((t) => <button key={t.id} class={`stepline ${isDone(t) ? 'done' : ''}`} onClick={() => (close(), openDetail(t, t.date ?? today))}><Check small state={isDone(t) ? 'done' : undefined} /><span style={{ flex: 1 }}>{t.title}</span><small class="muted">{t.repeatDays.length ? 'repeats' : t.date ? shortTitle(dateFromKey(t.date)) : ''}</small></button>)}
            <form class="stepnew" onSubmit={(e) => {
              e.preventDefault();
              if (!text.trim()) return;
              store.addSimple(text, today, 10, goal.id);
              setText('');
              ui.say('Added to today');
            }}>
              <IconPlus size={13} />
              <input value={text} maxLength={120} placeholder="One small step, for today" aria-label="Add a small step for today" onInput={(e) => setText((e.target as HTMLInputElement).value)} />
            </form>
          </div>
        )}
        {goal.state === 'on' && goal.kind !== 'comet' && <button class="act white" onClick={() => (close(), finishGoal(goal))}><IconCheck size={15} />I finished it</button>}
        {goal.state === 'asleep' && <button class="act white" onClick={() => store.play({ do: 'wake', id: goal.id, day: today })}>Wake it up</button>}
      </div>
    </Dialog>
  );
}
