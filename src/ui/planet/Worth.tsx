// On a task's card: what it's worth and why, which goal it's for, and what you got done if you stopped halfway.
import { useRef, useState } from 'preact/hooks';
import { gemini } from '../../gemini';
import { store } from '../../model/store';
import { dayKey } from '../../model/day';
import type { Price } from '../../game/rules';
import { describeGemini } from '../GeminiSetup';
import { IconCheck, IconFlag, IconPlus } from '../icons';
import { Menu, under, type At } from '../menu';
import { ui, useSubscribe } from '../state';

export function whoSays(price: Price): string {
  return { claude: 'Claude’s price', you: 'Your price', list: 'From the price list', gemini: 'A rough price from Gemini', guess: 'A rough guess' }[price.by] ?? '';
}

/** The goals a task can be for: what's growing now, its big steps, and this week's comets. */
export function openGoals() {
  const { planets, moons, comets } = store.game;
  return [...planets.filter((p) => p.state === 'on').flatMap((p) => [p, ...moons.filter((m) => m.of === p.id && m.state === 'on')]), ...moons.filter((m) => m.state === 'on' && !planets.some((p) => p.id === m.of && p.state === 'on')), ...comets.filter((c) => c.state === 'on')];
}

export const goalName = (id?: string | null) => {
  const { planets, moons, comets } = store.game;
  const g = id ? [...planets, ...moons, ...comets].find((x) => x.id === id) : undefined;
  return g ? `${g.emoji} ${g.title}` : undefined;
};

export function GoalMenu({ at, value, onPick, onClose }: { at: At; value?: string | null; onPick: (id: string | null) => void; onClose: () => void }) {
  const goals = openGoals();
  const act = (id: string | null) => () => (onClose(), onPick(id));
  return (
    <Menu at={at} onClose={onClose} width={260}>
      {goals.map((g) => (
        <button key={g.id} role="menuitemradio" aria-checked={value === g.id} style={g.kind === 'moon' && g.of ? { paddingLeft: 24 } : undefined} onClick={act(g.id)}>
          <span>{g.emoji}</span><span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{g.title}</span>{value === g.id && <IconCheck size={13} />}
        </button>
      ))}
      {goals.length > 0 && <hr />}
      {value ? <button role="menuitem" onClick={act(null)}>No goal</button> : null}
      <button role="menuitem" onClick={() => (onClose(), ui.set({ detail: null, editor: null, quick: null, goal: {} }))}><IconPlus size={13} />New goal</button>
    </Menu>
  );
}

const SHARES: [number, string][] = [[0.25, 'A little'], [0.5, 'About half'], [0.8, 'Most of it']];

/** Stopping early still pays, for the work that went in. */
function PartForm({ id, day, title, minutes, onClose }: { id: string; day: string; title: string; minutes: number; onClose: () => void }) {
  useSubscribe(gemini);
  const [said, setSaid] = useState('');
  const [share, setShare] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const work = useRef<AbortController>();
  const client = gemini.client;
  const save = async () => {
    let much = share;
    if (much === null && client && said.trim()) {
      setBusy(true);
      const mine = (work.current = new AbortController());
      try {
        much = await client.share(title, minutes, said, mine.signal);
      } catch (e) {
        setBusy(false);
        return setProblem(`${describeGemini(e)} Pick how much it was instead.`);
      }
      setBusy(false);
    }
    if (much === null) return setProblem('About how much of it was that?');
    store.play({ do: 'part', day, id, share: much, said: said.trim() });
    const p = store.game.paid[`${day}|${id}`]?.p;
    ui.say(p ? `+${p} for the work you put in` : 'Saved');
    onClose();
  };
  return (
    <form class="partform" onSubmit={(e) => (e.preventDefault(), void save())}>
      <textarea class="field" rows={2} maxLength={300} style={{ resize: 'none' }} autofocus placeholder="What did you get done? “Wrote the intro, stuck on the results”" value={said} aria-label="What you got done" onInput={(e) => setSaid((e.target as HTMLTextAreaElement).value)} />
      <div class="row">
        {SHARES.map(([v, label]) => <button type="button" key={v} class={`chip ${share === v ? 'on' : ''}`} aria-pressed={share === v} onClick={() => setShare(share === v ? null : v)}>{label}</button>)}
      </div>
      {client && share === null && <span class="hintline">Leave this open and Gemini works it out from what you wrote.</span>}
      {problem && <div class="error" role="alert">{problem}</div>}
      <div class="row">
        <button type="submit" class="btn primary" disabled={busy || (share === null && !said.trim())}>{busy ? 'Thinking…' : 'Save'}</button>
        <button type="button" class="btn" onClick={() => (work.current?.abort(), onClose())}>Cancel</button>
      </div>
    </form>
  );
}

export function Worth({ id, day, title, minutes, done }: { id: string; day: string; title: string; minutes: number; done: boolean }) {
  const [goals, setGoals] = useState<At | null>(null);
  const [part, setPart] = useState(false);
  const price = store.game.prices[id];
  const paid = store.game.paid[`${day}|${id}`];
  if (!price) return null;
  const goal = store.goalOf(id);
  const suggested = goal ? undefined : store.suggestGoal(title);
  const some = paid?.part !== undefined ? paid : undefined;
  const shown = done && paid ? paid.p : price.p;
  const set = (p: number) => store.play({ do: 'price', id, p, by: 'you', why: price.why });
  const today = dayKey(new Date());
  return (
    <div class="scard worth">
      <div class="wtop">
        <span class={`wnum ${price.rough && !done ? 'rough' : ''}`}><b class="serif">{price.big ? '1½' : shown}</b><small>{price.big ? 'good days' : shown === 1 ? 'point' : 'points'}</small></span>
        <span class="wwhy"><b>{price.why || (price.rough ? 'Nobody has looked at it yet' : 'What it takes out of you')}</b><small>{done && paid ? (paid.half ? 'Half, because it’s the second time that day' : 'Paid') : price.big ? 'It fills the whole day' : whoSays(price)}</small></span>
        {!done && !price.big && (
          <span class="wset">
            <button aria-label="One point less" title="One point less" disabled={price.p <= 1} onClick={() => set(price.p - 1)}>−</button>
            <button aria-label="One point more" title="One point more" disabled={price.p >= 10} onClick={() => set(price.p + 1)}>+</button>
          </span>
        )}
        {done && paid && !paid.felt && !paid.big && (
          <span class="wset wide">
            <button onClick={() => store.play({ do: 'felt', day, id, v: 1 })}>Harder</button>
            <button onClick={() => store.play({ do: 'felt', day, id, v: -1 })}>Easier</button>
          </span>
        )}
      </div>
      {price.couldFill && !done && <p class="wnote">If this fills your day, make it five hours or longer. Then it counts as a good day and a half.</p>}
      <div class="wrow">
        <IconFlag size={14} />
        <button class="btn link" aria-haspopup="menu" onClick={(e) => setGoals(under(e))}>{goalName(goal) ?? 'Not for a goal'}</button>
        {suggested && <button class="btn rounded" onClick={() => store.setGoal(id, suggested)}>For {goalName(suggested)}?</button>}
        {!done && day <= today && !part && !some && <><span class="grow1" /><button class="btn link" onClick={() => setPart(true)}>I did part of it</button></>}
      </div>
      {!done && day <= today && !part && some && (
        <div class="wrow">
          <span class="wpart">+{some.p} so far, for about {Math.round(some.part! * 100)}%</span>
          <button class="btn link" onClick={() => setPart(true)}>Change</button>
          <button class="btn link" onClick={() => store.play({ do: 'unpart', day, id })}>Take back</button>
        </div>
      )}
      {part && <PartForm id={id} day={day} title={title} minutes={minutes} onClose={() => setPart(false)} />}
      {goals && <GoalMenu at={goals} value={goal} onClose={() => setGoals(null)} onPick={(g) => store.setGoal(id, g)} />}
    </div>
  );
}
