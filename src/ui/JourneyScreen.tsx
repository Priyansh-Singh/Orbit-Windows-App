// Progress: milestone orbs, streak, completed tasks, this week's moods and focus time,
// with the daily reflection in the side panel.
import { useEffect, useState } from 'preact/hooks';
import { addDays, dayKey, duration, isToday, monthName, startOfWeek, weekdayLong, weekdayShort } from '../model/day';
import { store } from '../model/store';
import { isoNow, MILESTONES, MOOD_EMOJIS, MOOD_LABELS, nextCompletionGoal, nextMilestone } from '../model/types';
import { Flame, LivingOrb, MilestoneOrb } from './art';
import { IconSmile } from './icons';
import { useSubscribe } from './state';

export function JourneyScreen() {
  useSubscribe(store);
  const streak = store.streak;
  const [sel, setSel] = useState(() => (nextMilestone(streak) ?? MILESTONES[MILESTONES.length - 1]).days);
  const chosen = MILESTONES.find((m) => m.days === sel) ?? MILESTONES[0];
  const unlockedChosen = store.data.unlockedMilestones.includes(chosen.days) || streak >= chosen.days;
  const next = nextMilestone(streak);
  const prev = [...MILESTONES].reverse().find((m) => m.days <= streak)?.days ?? 0;
  const streakFrac = next ? (streak - prev) / (next.days - prev) : 1;
  const done = store.data.totalCompleted;
  const goal = nextCompletionGoal(done);
  const week = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(new Date()), i));
  const focusWeek = week.reduce((sum, d) => sum + store.focusMinutes(dayKey(d)), 0);
  const now = new Date();

  return (
    <>
      <div class="toolbar">
        <div class="group">
          <h1>Journey</h1>
          <span class="muted" style={{ fontSize: 12 }}>{monthName(now)} {now.getFullYear()}</span>
        </div>
      </div>
      <div class="scroll" style={{ display: 'flex', flexDirection: 'column' }}>
        <section aria-label="Milestone orbs" style={{ padding: '16px 14px 18px', borderBottom: '1px solid var(--line-soft)' }}>
          <div class="cap">Milestones</div>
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
            <div class="serif" style={{ fontSize: 20 }}>{chosen.name}</div>
            <div style={{ marginTop: 3, fontSize: 11, fontWeight: 500, letterSpacing: '.1em', color: 'var(--text-2)' }}>
              {unlockedChosen ? `${chosen.days} DAY${chosen.days === 1 ? '' : 'S'} · UNLOCKED` : `REACH A ${chosen.days}-DAY STREAK`}
            </div>
          </div>
        </section>
        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <section aria-label="Streak and completed tasks" style={{ padding: '16px 14px', borderRight: '1px solid var(--line-soft)' }}>
            <div class="cap">Streak</div>
            <div style={{ marginTop: 12, display: 'flex', alignItems: 'center' }}>
              <Meter big={<Flame height={54} deep />} value={streak} label="DAY STREAK" fraction={streakFrac} color="var(--accent)" caption={next ? `${streak}/${next.days} days` : 'Full Orbit'} />
              <div style={{ width: 1, height: 130, background: 'var(--line)' }} />
              <Meter big={<LivingOrb size={50} tone="teal" />} value={done} label="COMPLETED" fraction={done / goal} color="#4FB3AE" caption={`${done}/${goal} tasks`} />
            </div>
          </section>
          <section aria-label="This week" style={{ padding: '16px 14px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div class="cap">This week</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6 }}>
              {week.map((d) => {
                const m = store.mood(dayKey(d));
                const today = isToday(d);
                return (
                  <div key={dayKey(d)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }} title={m ? MOOD_LABELS[m.mood] : undefined}>
                    <span style={{ width: 36, height: 36, borderRadius: '50%', background: m ? '#1c1c1e' : 'transparent', border: today ? '1.5px solid var(--arc)' : m ? '1px solid var(--line-strong)' : '1px dashed #2c2c2e', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 17, lineHeight: 1 }}>
                      {m ? MOOD_EMOJIS[m.mood] : ''}
                    </span>
                    <span style={{ fontSize: 11, color: today ? '#fff' : '#b3b0c2' }}>{weekdayShort(d)}</span>
                  </div>
                );
              })}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              <div class="stat"><div class="v">{focusWeek ? duration(focusWeek) : '0 min'}</div><div class="k">Focus time this week</div></div>
              <div class="stat"><div class="v">{store.data.bestStreak} day{store.data.bestStreak === 1 ? '' : 's'}</div><div class="k">Best streak</div></div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Meter({ big, value, label, fraction, color, caption }: { big: preact.JSX.Element; value: number; label: string; fraction: number; color: string; caption: string }) {
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
      <div style={{ height: 70, display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 8 }}>
        {big}
      </div>
      <div class="serif" style={{ fontSize: 34, lineHeight: 1.1, marginTop: 2 }}>{value}</div>
      <div style={{ marginTop: 5, fontSize: 11, fontWeight: 500, letterSpacing: '.06em' }}>{label}</div>
      <div style={{ marginTop: 14, width: 96, height: 6, borderRadius: 3, background: '#2a2a2d' }}>
        <div style={{ width: `${Math.round(Math.max(0, Math.min(1, fraction)) * 100)}%`, height: 6, borderRadius: 3, background: color }} />
      </div>
      <div style={{ marginTop: 7, fontSize: 12, fontWeight: 500, letterSpacing: '.08em', color: 'var(--text-2)' }}>{caption}</div>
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
