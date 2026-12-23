// Progress: milestone orbs, streak, completed tasks, this week's moods and focus time,
// with the daily reflection (Reflection.tsx) in the side panel.
import { useEffect, useRef, useState } from 'preact/hooks';
import { copyText } from '../bridge';
import { addDays, dayKey, duration, isToday, monthName, startOfWeek, weekdayLong, weekdayShort } from '../model/day';
import { store } from '../model/store';
import { MILESTONES, MOOD_EMOJIS, MOOD_LABELS, nextCompletionGoal, nextMilestone, reachedMilestone } from '../model/types';
import { Flame, LivingOrb } from './art';
import { IconLeft, IconPlus, IconRight, IconShare } from './icons';
import { ui, useSubscribe } from './state';
import { StreakIcon } from './StreakIcon';
import { STREAK_ICONS } from './streakIcons';

export function JourneyScreen() {
  useSubscribe(store);
  const streak = store.streak;
  const reached = reachedMilestone(store.data.unlockedMilestones, streak);
  const [picked, setPicked] = useState<number | null>(null);
  const [plays, setPlays] = useState(0);
  const sel = picked ?? (reached ?? MILESTONES[0]).days;
  const [weekOffset, setWeekOffset] = useState(0);
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // In a narrow window the row scrolls, so keep the chosen milestone in the middle.
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row.current && on) row.current.scrollLeft = on.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2;
  }, [sel]);
  const chosen = MILESTONES.find((m) => m.days === sel) ?? MILESTONES[0];
  const unlockedChosen = store.data.unlockedMilestones.includes(chosen.days) || streak >= chosen.days;
  const next = nextMilestone(streak);
  const done = store.data.totalCompleted;
  const goal = nextCompletionGoal(done);
  const start = addDays(startOfWeek(new Date()), weekOffset * 7);
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
  const counts = week.map((d) => store.completedOn(d));
  const most = Math.max(1, ...counts);
  const focusWeek = week.reduce((sum, d) => sum + store.focusMinutes(dayKey(d)), 0);
  const weekTitle = weekOffset === 0 ? 'This week' : weekOffset === -1 ? 'Last week' : `Week of ${monthName(start).slice(0, 3)} ${start.getDate()}`;

  const share = async () => {
    const ok = await copyText(`I'm on a ${streak}-day streak in Orbit and have finished ${done} tasks ✨`);
    ui.say(ok ? 'Copied. Paste it anywhere ✨' : "Couldn't copy that");
  };

  return (
    <>
      <div class="toolbar">
        <div class="group">
          <h1>Journey</h1>
          <span class="muted" style={{ fontSize: 12, minWidth: 96 }}>{weekTitle}</span>
          <div style={{ display: 'flex', gap: 4 }}>
            <button class="btn icon" aria-label="Previous week" onClick={() => setWeekOffset(weekOffset - 1)}><IconLeft size={14} /></button>
            <button class="btn icon" aria-label="Next week" disabled={weekOffset >= 0} onClick={() => setWeekOffset(weekOffset + 1)}><IconRight size={14} /></button>
          </div>
          {weekOffset !== 0 && <button class="btn" onClick={() => setWeekOffset(0)}>This week</button>}
        </div>
        <button class="btn" onClick={() => void share()}><IconShare size={14} />Share</button>
      </div>
      <div class="scroll tinted">
        <section aria-label="Milestones" style={{ padding: '18px 14px 20px' }}>
          <div class="orbrow" ref={row}>
            {MILESTONES.map((m) => {
              const unlocked = store.data.unlockedMilestones.includes(m.days) || streak >= m.days;
              const isSel = m.days === sel;
              return (
                <button key={m.days} class="orbbtn" aria-pressed={isSel} aria-label={`${m.name}, ${unlocked ? 'unlocked' : 'locked'}`} title={unlocked ? `${m.name}: click to see it unlock again` : m.name} onClick={() => (setPicked(m.days), setPlays(plays + 1))}>
                  <span class={`sky ${unlocked ? '' : 'off'}`} style={{ '--sky': `${isSel ? 128 : 76}px`, '--night': STREAK_ICONS[m.palette].night }}><StreakIcon icon={m.palette} size={isSel ? 128 : 76} locked={!unlocked} play={isSel ? plays : 0} /></span>
                </button>
              );
            })}
          </div>
          <div style={{ textAlign: 'center' }}>
            <div class="serif" style={{ fontSize: 22 }}>{chosen.name}</div>
            <div style={{ marginTop: 4, fontSize: 12.5, fontWeight: 500, letterSpacing: '.1em', color: 'var(--text-2)' }}>
              {unlockedChosen ? `${chosen.days} day${chosen.days === 1 ? '' : 's'} · unlocked` : `Reach a ${chosen.days}-day streak`}
            </div>
          </div>
        </section>
        <div class="jgrid">
          <section class="jcard stats" aria-label="Streak and completed tasks">
            <Meter big={<Flame height={50} deep />} value={streak} label="DAY STREAK" fraction={next ? streak / next.days : 1} color="var(--accent)" caption={next ? `${streak}/${next.days} days` : 'All milestones reached'} />
            <div class="vline" />
            <Meter big={<LivingOrb size={47} tone="teal" />} value={done} label="COMPLETED" fraction={done / goal} color="#4FB3AE" caption={`${done}/${goal} task${goal === 1 ? '' : 's'}`} />
          </section>
          <section class="jcard" aria-label="Your week">
            <div class="jhead">
              <h2>Your week</h2>
              <span>{counts.reduce((a, b) => a + b, 0)} done · {duration(focusWeek)} focus</span>
            </div>
            <div class="bars">
              {week.map((d, i) => (
                <div key={dayKey(d)} class={`wbar ${isToday(d) ? "today" : ""}`}>
                  <small>{counts[i] || ''}</small>
                  <span style={{ height: Math.max(6, (counts[i] / most) * 70), animationDelay: `${0.2 + i * 0.05}s` }} />
                  <b>{weekdayShort(d)[0]}</b>
                </div>
              ))}
            </div>
          </section>
          <section class="jcard" aria-label="Moods this week">
            <div class="jhead"><h2>Mood and reflection</h2><span>Best streak {store.data.bestStreak} day{store.data.bestStreak === 1 ? '' : 's'}</span></div>
            <div class="moods">
              {week.map((d) => {
                const m = store.mood(dayKey(d));
                const today = isToday(d);
                const future = dayKey(d) > dayKey(new Date());
                return (
                  <div key={dayKey(d)} class={`moodday ${today ? 'today' : ''}`}>
                    <button disabled={future} title={m ? MOOD_LABELS[m.mood] : undefined} aria-label={`${weekdayLong(d)}: ${m ? MOOD_LABELS[m.mood] : future ? 'not yet' : 'add a reflection'}`} onClick={() => ui.set({ reflect: dayKey(d) })}>
                      {m ? MOOD_EMOJIS[m.mood] : future ? '' : <IconPlus size={12} />}
                    </button>
                    <b>{weekdayShort(d)[0]}</b>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Meter({ big, value, label, fraction, color, caption }: { big: preact.JSX.Element; value: number; label: string; fraction: number; color: string; caption: string }) {
  return (
    <div class="meter">
      <div class="mtop">
        <span class="micon">{big}</span>
        <span class="mval">{value}</span>
      </div>
      <div class="mlabel">{label}</div>
      <div class="mtrack"><span style={{ width: `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`, background: color }} /></div>
      <div class="mcap">{caption}</div>
    </div>
  );
}
