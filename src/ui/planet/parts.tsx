// The cards around the planet: today's points, the next probe, Claude's check-in and how far a goal is.
import { useState } from 'preact/hooks';
import { ASK_PRICES, askClaude } from '../../claude';
import { dateFromKey, dayKey, monthName, weekdayShort } from '../../model/day';
import { store } from '../../model/store';
import type { GoalView, Idea } from '../../game/rules';
import type { PlanTask } from '../../model/types';
import { IconCheck, IconClaude, IconNot } from '../icons';
import { ui } from '../state';
import { openDetail } from '../plan/common';

/** "May 25", with the year only when it isn't this one. */
export function shortDay(key: string): string {
  const d = dateFromKey(key);
  const year = d.getFullYear() === new Date().getFullYear() ? '' : ` ${d.getFullYear()}`;
  return `${monthName(d).slice(0, 3)} ${d.getDate()}${year}`;
}
export const goodDays = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} good day${n === 1 ? '' : 's'}`;

export function Ring({ size, fraction, width = 5, children }: { size: number; fraction: number; width?: number; children?: preact.ComponentChildren }) {
  const r = (size - width) / 2;
  const c = 2 * Math.PI * r;
  return (
    <span class="gring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" stroke-width={width} />
        <circle class="gfill" cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--accent)" stroke-width={width} stroke-linecap="round" stroke-dasharray={`${c}`} stroke-dashoffset={c * (1 - Math.max(0, Math.min(1, fraction)))} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ opacity: fraction > 0 ? 1 : 0 }} />
      </svg>
      <span>{children}</span>
    </span>
  );
}

/** A moon as full as its goal is: crescent, half, full. */
/** Where a moon's craters are and how big, on a square of 32. */
const CRATERS = [[11.8, 11, 2.7], [19.1, 8.7, 1.4], [21.2, 16, 3.3], [14.2, 18.6, 1.7], [17.3, 24.1, 2.1], [8.5, 17.3, 1.2]];

export function MoonIcon({ progress, size = 30, asleep = false }: { progress: number; size?: number; asleep?: boolean }) {
  const p = Math.max(0, Math.min(100, progress)) / 100;
  const r = 13;
  const bend = Math.abs(1 - 2 * p) * r;
  const lit = p >= 1 ? 'M16 3a13 13 0 1 1 0 26 13 13 0 1 1 0-26z' : `M16 3a${r} ${r} 0 0 1 0 26a${bend} ${r} 0 0 ${p > 0.5 ? 1 : 0} 0-26z`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" class={`moon ${asleep ? 'asleep' : ''}`}>
      <circle cx="16" cy="16" r="13" class="dark" />
      {p > 0.01 && <path d={lit} class="lit" />}
      {/* Up close there's more to see. */}
      {p > 0.01 && size > 60 && (
        <>
          <defs>
            <clipPath id="moon-lit"><path d={lit} /></clipPath>
            <radialGradient id="moon-light" cx=".66" cy=".28" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".5" /><stop offset="1" stop-color="#fff" stop-opacity="0" /></radialGradient>
            <radialGradient id="moon-shade" cx=".6" cy=".36" r=".74"><stop offset=".48" stop-color="#c98a48" stop-opacity="0" /><stop offset="1" stop-color="#c98a48" stop-opacity=".42" /></radialGradient>
          </defs>
          <g clip-path="url(#moon-lit)">
            {CRATERS.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} class="crater" />)}
            <circle cx="16" cy="16" r="13" fill="url(#moon-light)" />
            <circle cx="16" cy="16" r="13" fill="url(#moon-shade)" />
          </g>
        </>
      )}
      <circle cx="16" cy="16" r="13" fill="none" class="rim" style={size > 60 ? { strokeWidth: 0.3 } : undefined} />
    </svg>
  );
}

/** The smallest open thing of today, for a day that's too much. */
function smallest(): PlanTask | undefined {
  const { prices } = store.game;
  const key = dayKey(new Date());
  return store.tasksOn(new Date()).filter((t) => !store.statusOf(t, key)).sort((a, b) => (prices[a.id]?.p ?? 5) - (prices[b.id]?.p ?? 5) || a.minutes - b.minutes)[0];
}
/** Something bigger, for a day that's too easy. */
function biggest(): PlanTask | undefined {
  const { prices } = store.game;
  const key = dayKey(new Date());
  return store.tasksOn(new Date()).filter((t) => !store.statusOf(t, key)).sort((a, b) => (prices[b.id]?.p ?? 0) - (prices[a.id]?.p ?? 0))[0];
}

export function TodayCard() {
  const g = store.game;
  const t = g.today;
  const today = t.day;
  const won = t.gain >= 1;
  const small = t.small?.task ? store.task(t.small.task) : smallest();
  const dare = t.challenge ?? { say: biggest() ? `Finish “${biggest()!.title}” too` : 'Add one more thing you’d be glad to have done', p: 3, done: store.data.game[`earn/${today}|challenge`] !== undefined, task: undefined };
  const line = t.big ? 'A big day. It counts as a good day and a half.' : won ? 'That’s a good day ✨' : t.points ? `${t.bar - t.points} more for a good day` : t.resting ? 'You’re on a break. Nothing is expected.' : `${t.bar} points make a good day`;
  const week = g.days.slice(-7);
  const most = Math.max(...week.map((d) => Math.max(d.points, d.bar)), 1);
  return (
    <section class="gcard" aria-label="Today">
      <div class="gtoday">
        <Ring size={74} fraction={t.big ? 1 : t.points / t.bar} width={6}><b class="serif">{t.points}</b><small>of {t.bar}</small></Ring>
        <div>
          <h2>Today</h2>
          <p>{line}</p>
          {t.why && !won && <p class="why">{t.why}</p>}
        </div>
      </div>
      {!won && !t.resting && (
        <div class="gbtns">
          <button class="btn rounded" disabled={t.cut} onClick={() => store.play({ do: 'cut', day: today })}>{t.cut ? 'Made smaller' : 'Too much today'}</button>
          <button class="btn rounded" disabled={t.more} onClick={() => store.play({ do: 'more', day: today })}>Give me more</button>
        </div>
      )}
      {won && !t.more && !t.resting && <div class="gbtns"><button class="btn rounded" onClick={() => store.play({ do: 'more', day: today })}>Give me more</button></div>}
      {t.cut && !won && (t.small || small) && (
        <div class="gnote">
          <b>Just start here</b>
          <span>{t.small?.say ?? small!.title}</span>
          {small && <button class="btn rounded primary" onClick={() => openDetail(small, today)}>Open it</button>}
        </div>
      )}
      {t.more && (
        <div class="gnote">
          <b>Challenge · {dare.p} extra points</b>
          <span>{dare.say}</span>
          <button class={`btn rounded ${dare.done ? '' : 'primary'}`} onClick={() => store.play({ do: 'challenge', day: today, done: !dare.done })}>{dare.done ? 'Done ✨' : 'I did it'}</button>
        </div>
      )}
      {week.length > 1 && (
        <div class="gweek" aria-label="The last seven days">
          {week.map((d) => (
            <span key={d.day} class={`${d.gain >= 1 ? 'won' : ''} ${d.day === today ? 'now' : ''}`} title={`${d.points} of ${d.bar} points`}>
              <i style={{ height: `${Math.max(4, (d.points / most) * 40)}px` }} /><em style={{ bottom: `${17 + (d.bar / most) * 40}px` }} />
              <b>{weekdayShort(dateFromKey(d.day))[0]}</b>
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export function LevelCard() {
  const { level, probes } = store.game;
  const left = Math.max(0, level.need - level.have);
  return (
    <section class="gcard" aria-label="Level">
      <div class="ghead"><h2>Level {level.n}</h2><span>{probes.length ? `${probes.length} probe${probes.length === 1 ? '' : 's'} ready` : ''}</span></div>
      <div class="gbar"><i style={{ width: `${(level.have / level.need) * 100}%` }} /></div>
      <p>{goodDays(Math.round(left * 10) / 10)} until the next probe</p>
    </section>
  );
}

function IdeaRow({ day, idea }: { day: string; idea: Idea }) {
  return (
    <div class="idea">
      <span>{idea.say}</span>
      {idea.state ? (
        <small>{idea.state === 'taken' ? 'Done ✓' : 'Skipped'}</small>
      ) : (
        <span class="ibtns">
          <button class="btn icon" aria-label={`Skip: ${idea.say}`} title="Skip" onClick={() => store.play({ do: 'idea', day, id: idea.id, v: 'skipped' })}><IconNot size={14} /></button>
          <button class="btn primary" onClick={() => (ui.say(store.takeIdea(day, idea)), undefined)}><IconCheck size={13} />Do it</button>
        </span>
      )}
    </div>
  );
}

/** Last night's card from Claude. On the plan it goes away once you've read it; beside the planet it stays. */
export function CheckInCard({ onPlan = false }: { onPlan?: boolean }) {
  const note = store.game.checkIn;
  if (!note) return null;
  const today = dayKey(new Date());
  const key = `note/${note.day}`;
  if (onPlan && (note.kind === 'plain' || store.data.game[`seen/${key}`])) return null;
  return (
    <section class={`gcard checkin ${note.kind} ${onPlan ? 'onplan' : ''}`} aria-label="Check-in">
      <div class="ghead"><h2>Check-in</h2><span>{note.day === today ? 'Tonight' : note.kind === 'plain' ? '' : 'Last night'}</span></div>
      <p class="said">{note.text}</p>
      {note.ideas.map((i) => <IdeaRow key={i.id} day={note.day} idea={i} />)}
      {onPlan && <button class="btn link" onClick={() => store.play({ do: 'seen', keys: [key] })}>Got it</button>}
    </section>
  );
}

/** Asks Claude to look at what only has a rough price. */
export function AskClaude({ always = false }: { always?: boolean }) {
  const n = store.game.unpriced.length;
  if (!n && !always) return null;
  return (
    <button class="btn" title="Opens Claude with the question ready" onClick={() => void askClaude(ASK_PRICES)}>
      <IconClaude size={14} />Ask Claude{n ? <span class="count">{n}</span> : null}
    </button>
  );
}

export function finishGoal(goal: GoalView) {
  store.play({ do: 'end', id: goal.id, how: 'done', day: dayKey(new Date()) });
  ui.celebrate();
}

const WHO: Record<string, string> = { claude: 'Claude', you: 'You', gemini: 'Gemini', app: 'Orbit' };

/** How far a goal is, what's left, and who says so. */
export function HowFar({ goal }: { goal: GoalView }) {
  const [own, setOwn] = useState<number | null>(null);
  const counted = goal.measure !== 'finish';
  const amount = counted ? `${goal.count} of ${goal.target}${goal.unit ? ` ${goal.unit}` : ''}` : `${goal.progress}%`;
  const today = dayKey(new Date());
  return (
    <div class="howfar">
      <div class="ghead"><h2>{goal.state === 'done' ? 'Finished' : 'How far you are'}</h2><span>{amount}</span></div>
      <div class="gbar big"><i style={{ width: `${own ?? goal.progress}%` }} /></div>
      {goal.state === 'on' && (
        <>
          <p>
            {goal.left !== undefined ? `About ${goal.left} ${goal.left === 1 ? 'hour' : 'hours'} left at your real speed. ` : goal.hours ? `${goal.hours} hours put in so far. ` : counted ? '' : goal.judged ? '' : 'Nobody has judged it yet. Claude does at 11 PM, or you can. '}
            {goal.from && goal.to ? `Done between ${shortDay(goal.from)} and ${shortDay(goal.to)}.` : goal.due ? `You want it done by ${shortDay(goal.due)}.` : ''}
          </p>
          {goal.late && <p class="late">That’s after {shortDay(goal.due!)}. One more day a week, a smaller goal or a later date would all work.</p>}
          {goal.judged?.why && <p class="why">“{goal.judged.why}” {WHO[goal.judged.by] ?? 'Claude'}, {goal.judged.day === today ? 'today' : shortDay(goal.judged.day)}</p>}
          {counted ? (
            goal.measure === 'count' && (
              <div class="gbtns left">
                <button class="btn rounded primary" onClick={() => store.play({ do: 'tally', goal: goal.id, id: crypto.randomUUID(), day: today })}>One more</button>
                {!!goal.count && <button class="btn rounded" onClick={() => store.play({ do: 'untally', goal: goal.id })}>One less</button>}
              </div>
            )
          ) : own === null ? (
            <button class="btn link" onClick={() => setOwn(goal.progress)}>That’s not right</button>
          ) : (
            <div class="ownfar">
              <input type="range" min={0} max={100} value={own} aria-label="How far it is, in percent" style={{ '--at': `${own}%` }} onInput={(e) => setOwn(+(e.target as HTMLInputElement).value)} />
              <b>{own}%</b>
              <button class="btn primary" onClick={() => (store.play({ do: 'far', goal: goal.id, done: own, by: 'you', day: today }), setOwn(null))}>Save</button>
              <button class="btn" onClick={() => setOwn(null)}>Cancel</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
