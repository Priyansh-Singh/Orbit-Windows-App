// A goal: what it is, how long it takes, and how you'll know it's done. Long ones become planets, medium ones moons, short ones comets.
import { useMemo, useRef, useState } from 'preact/hooks';
import { gemini } from '../../gemini';
import { freshWord, LIMITS, plusDays, weekOf, type GoalView } from '../../game/rules';
import { guessEmoji } from '../../model/catalog';
import { dayKey } from '../../model/day';
import { evenShares } from '../../model/gemini';
import { store } from '../../model/store';
import { newId } from '../../model/types';
import { EmojiPicker } from '../EmojiPicker';
import { describeGemini } from '../GeminiSetup';
import { IconFlag, IconPlan, IconPlus, IconSpark, IconX } from '../icons';
import { Confirm } from '../menu';
import { Calendar, SheetHead, SheetRow } from '../sheet';
import { ui, useAutoFocus, useEscape, useSubscribe } from '../state';
import { finishGoal, shortDay } from './parts';

type Kind = GoalView['kind'];
const KIND: Record<Kind, { label: string; sky: string; note: string }> = {
  planet: { label: 'Months', sky: 'A planet', note: 'It grows as the goal gets done.' },
  moon: { label: 'A few weeks', sky: 'A moon', note: 'It fills up, and helps its planet grow.' },
  comet: { label: 'This week', sky: 'A comet', note: 'Worth half a good day extra when it’s done.' },
};

export const planetsOn = () => store.game.planets.filter((p) => p.state === 'on');

export function GoalEditor({ goal, kind: startKind, of }: { goal?: GoalView; kind?: Kind; of?: string }) {
  useSubscribe(gemini);
  const today = dayKey(new Date());
  const raw = goal ? (store.data.game[`goal/${goal.id}`] as Record<string, unknown>) : undefined;
  const planets = planetsOn();
  const [title, setTitle] = useState(goal?.title ?? '');
  const [emoji, setEmoji] = useState(goal?.emoji ?? '');
  const [picking, setPicking] = useState(false);
  const [kind, setKind] = useState<Kind>(goal?.kind ?? startKind ?? (planets.length ? 'moon' : 'planet'));
  const [measure, setMeasure] = useState<GoalView['measure']>(goal?.measure ?? 'finish');
  const [target, setTarget] = useState(goal?.target ?? 0);
  const [unit, setUnit] = useState(goal?.measure === 'count' ? goal.unit ?? '' : '');
  const [per, setPer] = useState(goal?.per ?? 3);
  const [due, setDue] = useState<string | undefined>(goal?.due);
  const [parent, setParent] = useState<string | undefined>(goal ? goal.of : of ?? planets[0]?.id);
  const [share, setShare] = useState(goal?.share ?? 0);
  const [open, setOpen] = useState<'due' | null>(null);
  const [steps, setSteps] = useState<{ title: string; share: number }[]>([]);
  const [first, setFirst] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [sure, setSure] = useState(false);
  const work = useRef<AbortController>();
  const field = useAutoFocus<HTMLInputElement>();
  const close = () => (work.current?.abort(), ui.set({ goal: null }));
  useEscape(close);

  const moons = store.game.moons.filter((m) => m.state === 'on');
  const comets = store.game.comets.filter((c) => weekOf(c.made) === weekOf(today) && c.state !== 'flown');
  const full = !goal && (kind === 'planet' ? planets.length >= LIMITS.planets : kind === 'moon' ? (parent ? moons.filter((m) => m.of === parent).length >= LIMITS.steps : moons.filter((m) => !m.of).length >= LIMITS.moons) : comets.length >= LIMITS.comets);
  const shown = emoji || guessEmoji(title, kind === 'comet' ? '☄️' : '🎯');
  const siblings = useMemo(() => store.game.moons.filter((m) => m.of === parent && m.id !== goal?.id && m.state !== 'asleep').reduce((n, m) => n + (m.share ?? 0), 0), [parent]);
  const freeShare = Math.max(5, 100 - siblings);

  const draft = async () => {
    const client = gemini.client;
    if (!client || !title.trim()) return;
    const mine = (work.current = new AbortController());
    setBusy(true);
    setProblem('');
    try {
      const found = await client.goalSteps(title.trim(), due, mine.signal);
      setSteps(found.steps);
      setFirst(found.first);
      if (found.emoji && !emoji) setEmoji(found.emoji);
    } catch (e) {
      if (!mine.signal.aborted) setProblem(describeGemini(e));
    }
    setBusy(false);
  };

  const save = () => {
    const name = title.trim();
    if (!name || full) return;
    const id = goal?.id ?? newId();
    const value: Record<string, unknown> = { ...(raw ?? {}), title: name, emoji: shown, kind, made: raw?.made ?? today };
    for (const k of ['measure', 'target', 'unit', 'per', 'due', 'of', 'share']) delete value[k];
    if (kind === 'comet') Object.assign(value, { target: Math.max(1, target || 3), due: goal?.due ?? plusDays(weekOf(today), 6) });
    else {
      value.measure = measure;
      if (measure !== 'finish') value.target = Math.max(1, target || (measure === 'count' ? 12 : 8));
      if (measure === 'count' && unit.trim()) value.unit = unit.trim();
      if (measure === 'habit') value.per = per;
      if (due) value.due = due;
    }
    if (kind === 'planet' && !value.word) value.word = freshWord(store.data.game, name);
    if (kind === 'moon' && parent) Object.assign(value, { of: parent, share: Math.min(100, share || Math.min(freeShare, 25)) });
    if (value.due !== raw?.due) value.dueSet = today;
    const goals = [{ id, goal: value }];
    const real = evenShares(steps.filter((s) => s.title.trim()));
    if (kind === 'planet' && !goal) for (const s of real) goals.push({ id: newId(), goal: { title: s.title.trim(), emoji: guessEmoji(s.title, '🌙'), kind: 'moon', measure: 'finish', made: today, of: id, share: s.share } });
    store.saveGoals(goals);
    if (kind === 'planet' && !goal && first.trim()) store.addSimple(first.trim(), today, 5, id);
    close();
    if (!goal) ui.set({ screen: 'planet', planetId: kind === 'planet' ? id : parent ?? ui.planetId });
    if (!goal && kind === 'planet') ui.say('A new cloud of dust. It turns into something with your first two days of work.');
  };

  return (
    <div class="scrim" onMouseDown={(e) => !title.trim() && e.target === e.currentTarget && close()}>
      <form class="dialog rise editor" noValidate role="dialog" aria-modal="true" aria-label={goal ? 'Edit goal' : 'New goal'} onSubmit={(e) => (e.preventDefault(), save())}>
        <SheetHead title={goal ? 'Edit goal' : 'New goal'} canSave={!!title.trim() && !full} onClose={close} />
        <div class="sbody">
          <div class="scard">
            <div class="titlerow">
              <input ref={field} class="serif" maxLength={80} placeholder="What do you want to get done?" aria-label="Goal" value={title} onInput={(e) => setTitle((e.target as HTMLInputElement).value)} />
              <button type="button" class="lookbtn" aria-label="Emoji" title="Emoji" aria-expanded={picking} onClick={() => setPicking(!picking)}><span class="gemoji">{shown}</span></button>
            </div>
            {picking && <div class="choices"><EmojiPicker value={shown} onPick={(e) => (setEmoji(e), setPicking(false))} /></div>}
          </div>

          {!goal && (
            <div class="scard pad">
              <div class="stephead"><span>How long will it take?</span></div>
              <div class="kinds">
                {(['comet', 'moon', 'planet'] as Kind[]).map((k) => <button type="button" key={k} class={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}><b>{KIND[k].label}</b><small>{KIND[k].sky}</small></button>)}
              </div>
              <p class="hintline" style={{ margin: '10px 2px 0' }}>{full ? { planet: 'Two planets at a time is enough. Finish one or put one to sleep first.', moon: parent ? 'That’s enough big steps for one goal. Finish one first.' : 'Three moons at a time is enough. Finish one first.', comet: 'Three comets a week is enough.' }[kind] : KIND[kind].note}</p>
            </div>
          )}

          {kind === 'comet' ? (
            <div class="scard pad">
              <label class="fine"><span>How many times this week?</span><input class="field" type="number" min={1} max={14} value={target || 3} aria-label="Times" onInput={(e) => setTarget(Math.trunc(+(e.target as HTMLInputElement).value))} /></label>
              <p class="hintline" style={{ margin: '6px 0 0' }}>Tasks you link to it count by themselves.</p>
            </div>
          ) : (
            <>
              <div class="scard pad">
                <div class="stephead"><span>How will you know it’s done?</span></div>
                <div class="row">
                  {([['finish', 'It gets finished'], ['count', 'I count it'], ['habit', 'I keep it up']] as const).map(([k, label]) => <button type="button" key={k} class={`chip ${measure === k ? 'on' : ''}`} aria-pressed={measure === k} onClick={() => setMeasure(k)}>{label}</button>)}
                </div>
                {measure === 'count' && (
                  <div class="fine" style={{ marginTop: 10 }}>
                    <span>Up to</span>
                    <input class="field" type="number" min={1} max={9999} value={target || 12} aria-label="How many" onInput={(e) => setTarget(Math.trunc(+(e.target as HTMLInputElement).value))} />
                    <input class="field" style={{ width: 130 }} maxLength={20} placeholder="books" aria-label="What you count" value={unit} onInput={(e) => setUnit((e.target as HTMLInputElement).value)} />
                  </div>
                )}
                {measure === 'habit' && (
                  <div class="fine" style={{ marginTop: 10 }}>
                    <span>Good weeks</span>
                    <input class="field" type="number" min={1} max={104} value={target || 8} aria-label="How many good weeks" onInput={(e) => setTarget(Math.trunc(+(e.target as HTMLInputElement).value))} />
                    <span style={{ flex: 'none' }}>with</span>
                    <input class="field" type="number" min={1} max={7} value={per} aria-label="Days a week" onInput={(e) => setPer(Math.max(1, Math.min(7, Math.trunc(+(e.target as HTMLInputElement).value))))} />
                    <span style={{ flex: 'none' }}>days each</span>
                  </div>
                )}
              </div>
              <div class="scard rows">
                <SheetRow title="By when?" icon={<IconPlan size={14} />} value={due ? shortDay(due) : 'No date'} open={open === 'due'} onClick={() => setOpen(open === 'due' ? null : 'due')}>
                  <Calendar value={due ?? plusDays(today, kind === 'planet' ? 120 : 30)} onPick={setDue} />
                  {due && <button type="button" class="btn link" onClick={() => setDue(undefined)}>No date</button>}
                </SheetRow>
              </div>
            </>
          )}

          {kind === 'moon' && planets.length > 0 && (
            <div class="scard pad">
              <div class="stephead"><span>Part of</span></div>
              <div class="row">
                {planets.map((p) => <button type="button" key={p.id} class={`chip ${parent === p.id ? 'on' : ''}`} aria-pressed={parent === p.id} onClick={() => setParent(p.id)}>{p.emoji} {p.title}</button>)}
                <button type="button" class={`chip ${!parent ? 'on' : ''}`} aria-pressed={!parent} onClick={() => setParent(undefined)}>Its own thing</button>
              </div>
              {parent && (
                <label class="fine" style={{ marginTop: 10 }}>
                  <span>How much of the whole goal it is</span>
                  <input class="field" type="number" min={1} max={100} step={5} value={share || Math.min(freeShare, 25)} aria-label="Share in percent" onInput={(e) => setShare(Math.trunc(+(e.target as HTMLInputElement).value))} />
                  <span style={{ flex: 'none' }}>%</span>
                </label>
              )}
            </div>
          )}

          {kind === 'planet' && !goal && measure === 'finish' && (
            <div class="scard pad stepbox">
              <div class="stephead"><span>Big steps on the way</span><span class="muted">{steps.length ? 'its moons' : 'optional'}</span></div>
              {steps.map((s, i) => (
                <div class="stepedit" key={i}>
                  <i />
                  <input value={s.title} aria-label={`Step ${i + 1}`} placeholder="A big step" onInput={(e) => setSteps(steps.map((x, k) => (k === i ? { ...x, title: (e.target as HTMLInputElement).value } : x)))} />
                  <small class="muted">{s.share}%</small>
                  <button type="button" class="iconbtn" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps(evenShares(steps.filter((_, k) => k !== i)))}><IconX size={12} /></button>
                </div>
              ))}
              {steps.length < 6 && <button type="button" class="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => setSteps(evenShares([...steps, { title: '', share: steps.length ? 100 / steps.length : 100 }]))}><IconPlus size={12} />Add a step</button>}
              {gemini.isOn && <button type="button" class="btn link" style={{ alignSelf: 'flex-start' }} disabled={busy || !title.trim()} title="Sends the goal's name to Gemini" onClick={() => void draft()}><span class={busy ? 'twinkle' : ''} style={{ display: 'flex' }}><IconSpark size={14} /></span>{busy ? 'Thinking…' : steps.length ? 'Draft them again' : 'Draft them for me'}</button>}
              {first && <label class="fine"><span>First, today</span><input class="field" style={{ flex: 2 }} value={first} aria-label="First step" onInput={(e) => setFirst((e.target as HTMLInputElement).value)} /></label>}
              {problem && <div class="error" role="alert">{problem}</div>}
            </div>
          )}

          {goal && goal.state === 'on' && kind !== 'comet' && (
            <div class="acts2">
              <button type="button" class="act" onClick={() => (store.play({ do: 'end', id: goal.id, how: 'asleep', day: today }), ui.say('It’s asleep. Wake it whenever you like.'), close())}>Put it to sleep</button>
              <button type="button" class="act" onClick={() => (close(), finishGoal(goal))}><IconFlag size={15} />I finished it</button>
            </div>
          )}
          {goal && !goal.worked && goal.state === 'on' && <button type="button" class="scard deletebtn" onClick={() => setSure(true)}>Delete this goal</button>}
        </div>
      </form>
      {sure && goal && <Confirm title="Delete this goal?" text="Nothing has been done for it yet, so nothing is lost." action="Delete" onClose={() => setSure(false)} onConfirm={() => (store.play({ do: 'forget', id: goal.id }), close())} />}
    </div>
  );
}
