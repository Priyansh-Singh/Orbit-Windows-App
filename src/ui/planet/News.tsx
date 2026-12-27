// What the game has to say when something happens: a new level, a full moon, or what a task just paid.
import { useEffect } from 'preact/hooks';
import { dayKey } from '../../model/day';
import { store } from '../../model/store';
import { Dialog } from '../menu';
import { ui, useSubscribe } from '../state';
import { IconPlanet, IconProbe } from '../icons';
import { MoonIcon } from './parts';

/** One thing at a time, and only when nothing else is open. */
export function News() {
  useSubscribe(store, ui);
  const g = store.game;
  const levels = g.news.filter((n) => n.type === 'level');
  const level = levels[levels.length - 1];
  const done = g.news.find((n) => n.type === 'done');
  // A world that showed itself, or a finished one, is worth a trip to the Planet tab. There it has its own card.
  const world = ui.screen === 'planet' ? undefined : g.news.find((n) => n.type === 'stage' && (n.n === 4 || n.n === 8));
  const planet = g.planets.find((p) => p.id === (world?.goal ?? ui.planetId) && p.state !== 'asleep') ?? g.planets.find((p) => p.state === 'on');
  const seen = (...keys: string[]) => store.play({ do: 'seen', keys });
  const send = (keys: string[]) => {
    seen(...keys);
    if (planet) ui.set({ screen: 'planet', planetId: planet.id, launch: true });
    else ui.set({ screen: 'planet', goal: { kind: 'planet' } });
  };

  const open = !!(level || done || world);
  // Something bigger to look at than what a task paid.
  useEffect(() => {
    if (open && ui.paid) ui.set({ paid: null });
  }, [open]);

  if (level) {
    const keys = levels.map((n) => n.key);
    return (
      <Dialog label="Level up" width="min(380px, calc(100vw - 48px))" tint="var(--glow)" onClose={() => seen(...keys)}>
        <div class="gnews">
          <span class="glevel serif">{level.n}</span>
          <h2 class="serif">Level up</h2>
          <p>{g.today.points ? `You reached level ${level.n} with ${g.today.points} points today.` : `You reached level ${level.n}.`}</p>
          <div class="gprobe"><IconProbe size={34} /><span><b class="serif">You earned {levels.length > 1 ? `${levels.length} probes` : 'a probe'}</b><small>{planet ? `What ${levels.length > 1 ? 'they bring' : 'it brings'} stays on your planet for good.` : levels.length > 1 ? 'They need a planet to fly to. A long goal makes one.' : 'It needs a planet to fly to. A long goal makes one.'}</small></span></div>
          <button class="btn accent big" onClick={() => send(keys)}>{planet ? 'Launch it' : 'Start a planet'}</button>
          <button class="btn link" onClick={() => seen(...keys)}>Keep it for later</button>
        </div>
      </Dialog>
    );
  }
  if (done) {
    const goal = [...g.moons, ...g.comets].find((x) => x.id === done.goal);
    if (!goal) return null;
    const moon = goal.kind === 'moon';
    return (
      <Dialog label="Goal done" width="min(380px, calc(100vw - 48px))" tint="var(--glow)" onClose={() => seen(done.key)}>
        <div class="gnews">
          {moon ? <MoonIcon progress={100} size={112} /> : <span class="gemoji big">{goal.emoji}</span>}
          <h2 class="serif">{goal.title}</h2>
          <p>{moon ? 'The moon is full, and a probe came with it.' : 'You did it this week. That’s half a good day extra.'}</p>
          {moon && <button class="btn accent big" onClick={() => send([done.key])}>{planet ? 'Launch the probe' : 'Start a planet'}</button>}
          <button class={moon ? 'btn link' : 'btn accent big'} onClick={() => seen(done.key)}>{moon ? 'Keep it for later' : 'Nice'}</button>
        </div>
      </Dialog>
    );
  }
  if (world) {
    return (
      <Dialog label="Your planet changed" width="min(380px, calc(100vw - 48px))" tint="var(--glow)" onClose={() => seen(world.key)}>
        <div class="gnews">
          <IconPlanet size={64} />
          <h2 class="serif">{world.n === 4 ? planet?.stages[3] ?? 'First water' : 'It’s finished'}</h2>
          <p>{world.n === 4 ? `The planet for “${planet?.title ?? ''}” just showed what it is.` : `“${planet?.title ?? ''}” is done, and its planet is yours for good.`}</p>
          <button class="btn accent big" onClick={() => ui.set({ screen: 'planet', planetId: world.goal ?? null })}>Go and look</button>
        </div>
      </Dialog>
    );
  }
  return null;
}

/** Right after a tick: what it paid, and whether it was harder than that. */
export function Paid() {
  useSubscribe(store, ui);
  const at = ui.paid;
  const paid = at && store.game.paid[`${at.key}|${at.id}`];
  const gone = !!at && !paid;
  // Unticked again: nothing to show.
  useEffect(() => {
    if (gone) ui.set({ paid: null });
  }, [gone]);
  if (!at || !paid) return null;
  const { today } = store.game;
  const here = at.key === dayKey(new Date());
  const felt = (v: 1 | -1) => {
    store.play({ do: 'felt', day: at.key, id: at.id, v });
    ui.set({ paid: null });
    ui.say(v === 1 ? 'One point more, and it’s worth more from now on' : 'It’s worth one point less from now on');
  };
  return (
    <div class="gpaid rise" role="status">
      <b>+{paid.p}</b>
      <span>{paid.big ? 'A big day' : here ? (today.points >= today.bar ? 'That’s a good day ✨' : `${today.count === 1 ? 'and 2 for starting · ' : ''}${today.points} of ${today.bar} today`) : 'Points added'}</span>
      {!paid.felt && !paid.big && (
        <>
          <button class="btn rounded" title="It gave less than it took out of you" onClick={() => felt(1)}>Harder than that</button>
          <button class="btn rounded" title="It was easier than its points" onClick={() => felt(-1)}>Easier</button>
        </>
      )}
      <button class="iconbtn" aria-label="Close" onClick={() => ui.set({ paid: null })}>×</button>
    </div>
  );
}
