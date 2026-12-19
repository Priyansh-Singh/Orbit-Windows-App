// Progress: milestone orbs, streak, completed tasks, this week's moods and focus time,
// with the daily reflection in the side panel.
import { useEffect, useState } from 'preact/hooks';
import { addDays, dayKey, duration, isToday, monthName, startOfWeek, weekdayLong, weekdayShort } from '../model/day';
import { store } from '../model/store';
import { isoNow, MILESTONES, MOOD_EMOJIS, MOOD_LABELS, nextCompletionGoal, nextMilestone } from '../model/types';
import { Flame, LivingOrb, MilestoneOrb } from './art';
import { IconLeft, IconRight, IconSmile } from './icons';
import { useSubscribe } from './state';

export function JourneyScreen() {
  useSubscribe(store);
  const streak = store.streak;
  const [sel, setSel] = useState(() => (nextMilestone(streak) ?? MILESTONES[MILESTONES.length - 1]).days);
  const [weekOffset, setWeekOffset] = useState(0);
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
      </div>
      <div class="scroll glow-silver">
        <section aria-label="Milestone orbs" style={{ padding: '18px 14px 20px' }}>
          <div class="orbrow">
            {MILESTONES.map((m) => {
              const unlocked = store.data.unlockedMilestones.includes(m.days) || streak >= m.days;
              const isSel = m.days === sel;
              return (
                <button key={m.days} class="orbbtn" aria-pressed={isSel} aria-label={`${m.name}, ${unlocked ? 'unlocked' : 'locked'}`} onClick={() => setSel(m.days)}>
                  <span class={isSel && unlocked ? 'fo' : ''} style={{ display: 'flex' }}>
                    <MilestoneOrb palette={m.palette} size={isSel ? 80 : 52} unlocked={unlocked} selected={isSel} />
                  </span>
                </button>
              );
            })}
          </div>
          <div style={{ textAlign: 'center' }}>
            <div class="serif" style={{ fontSize: 22 }}>{chosen.name}</div>
            <div style={{ marginTop: 4, fontSize: 12.5, fontWeight: 500, letterSpacing: '.1em', color: 'var(--text-3)' }}>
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
            <div class="jhead"><h2>Mood</h2><span>Best streak {store.data.bestStreak} day{store.data.bestStreak === 1 ? '' : 's'}</span></div>
            <div class="moods">
              {week.map((d) => {
                const m = store.mood(dayKey(d));
                const today = isToday(d);
                return (
                  <div key={dayKey(d)} class={`moodday ${today ? 'today' : ''}`} title={m ? MOOD_LABELS[m.mood] : undefined}>
                    <span>{m ? MOOD_EMOJIS[m.mood] : ''}</span>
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

export function ReflectionPanel() {
  useSubscribe(store);
  const today = new Date();
  const key = dayKey(today);
  const saved = store.mood(key);
  const [mood, setMood] = useState<number | undefined>(saved?.mood);
  const [well, setWell] = useState(saved?.wentWell ?? '');
  const [tomorrow, setTomorrow] = useState(saved?.tomorrow ?? '');
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    // Pick up a reflection saved on another device.
    if (saved) {
      setMood(saved.mood);
      setWell(saved.wentWell);
      setTomorrow(saved.tomorrow);
    }
  }, [saved?.updatedAt]);
  const changed = mood !== undefined && (!saved || saved.mood !== mood || saved.wentWell !== well.trim() || saved.tomorrow !== tomorrow.trim());
  const save = () => {
    if (mood === undefined) return;
    store.setMood({ mood, wentWell: well.trim(), tomorrow: tomorrow.trim(), updatedAt: isoNow() }, key);
    setJustSaved(true);
    setTimeout(() => setJustSaved(false), 1600);
  };
  return (
    <aside class="aside" aria-label="Daily reflection">
      <div class="asidehead">
        <span class="asideicon"><IconSmile size={16} /></span>
        <div style={{ flex: 1 }}>
          <h2>Daily reflection</h2>
          <div style={{ fontSize: 11, color: 'var(--text-3)' }}>{weekdayLong(today)} {today.getDate()} {monthName(today)}</div>
        </div>
      </div>
      <div role="group" aria-label="Mood" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 6 }}>
        {MOOD_EMOJIS.map((e, i) => (
          <button key={e} class={`moodbtn ${mood === i ? 'on' : ''}`} style={{ height: 52 }} aria-pressed={mood === i} aria-label={MOOD_LABELS[i]} onClick={() => setMood(i)}>
            <span style={{ display: 'inline-block', transform: `scale(${mood === i ? 1.15 : 1})`, transition: 'transform .25s cubic-bezier(.3,1.6,.5,1)' }}>{e}</span>
          </button>
        ))}
      </div>
      <div style={{ fontSize: 12, fontWeight: 500, textAlign: 'center', color: '#d9d2fa', minHeight: 15 }}>{mood !== undefined ? MOOD_LABELS[mood] : ''}</div>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-2)' }}>
        What went well?
        <textarea class="field" rows={3} style={{ resize: 'none' }} value={well} onInput={(e) => setWell((e.target as HTMLTextAreaElement).value)} />
      </label>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12, color: 'var(--text-2)' }}>
        One thing for tomorrow
        <textarea class="field" rows={2} style={{ resize: 'none' }} value={tomorrow} onInput={(e) => setTomorrow((e.target as HTMLTextAreaElement).value)} />
      </label>
      <button class="btn accent big" disabled={!changed && !justSaved} onClick={save}>{justSaved ? 'Saved ✨' : 'Save reflection'}</button>
    </aside>
  );
}
