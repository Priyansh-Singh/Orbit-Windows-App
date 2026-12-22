// Brain dump: type everything on your mind, Orbit turns it into tasks (the iPhone's planner).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { gemini } from '../../gemini';
import { addDays, dayKey, duration, shortTitle, timeString, weekdayLong } from '../../model/day';
import { parseBrainDump, PLANNER_MODES, type ParsedTask, type PlannerMode } from '../../model/brainDump';
import { store } from '../../model/store';
import { isoNow, newId, TIME_LABEL, type PlanTask, type Subtask, type TodoItem } from '../../model/types';
import { Check, EmojiBadge, PlannerOrb } from '../art';
import { describeGemini, GeminiConnect } from '../GeminiSetup';
import { IconMic, IconPhoto, IconSpark, IconX } from '../icons';
import { Dialog } from '../menu';
import { useSpeak } from '../sheet';
import { ui, useAutoFocus, useEscape, useSubscribe } from '../state';

const SHORT: Record<PlannerMode, string> = { organize: 'Organize', prioritize: 'Prioritize', planDay: 'Plan my day' };

function meta(t: ParsedTask): string {
  const date = addDays(new Date(), t.dayOffset);
  const day = t.dayOffset > 1 && t.dayOffset < 7 ? weekdayLong(date) : shortTitle(date);
  const steps = t.steps?.length ?? 0;
  return [day, t.startMinute !== undefined ? timeString(t.startMinute) : TIME_LABEL[t.timeOfDay], duration(t.minutes), steps ? `${steps} step${steps === 1 ? '' : 's'}` : '', (t.tags ?? []).map((x) => `#${x}`).join(' ')].filter(Boolean).join(' · ');
}

const toSteps = (t: ParsedTask): Subtask[] => (t.steps ?? []).map((s) => ({ id: newId(), ...s }));

/** Small enough to send, big enough to read: at most 1600 pixels, as a JPEG. */
export async function shrinkPhoto(file: Blob): Promise<{ mimeType: string; data: string }> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const c = canvas.getContext('2d')!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { mimeType: 'image/jpeg', data: canvas.toDataURL('image/jpeg', 0.82).split(',')[1] };
}

type Photo = { mimeType: string; data: string };

export function BrainDump() {
  const [text, setText] = useState('');
  const [mode, setMode] = useState<PlannerMode>('planDay');
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const area = useAutoFocus<HTMLTextAreaElement>();
  useSubscribe(gemini);
  /** Gemini's plan, and what it was made from. */
  const [plan, setPlan] = useState<{ tasks: ParsedTask[]; text: string; mode: PlannerMode; photo: Photo | null } | null>(null);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [work, setWork] = useState<AbortController | null>(null);
  const [problem, setProblem] = useState('');
  const [setUp, setSetUp] = useState(false);
  const typed = useMemo(() => parseBrainDump(text, mode, new Date()), [text, mode]);
  // Gemini's plan stays while you go on typing, until you ask for a new one or clear the text.
  const fromGemini = !!plan && (!!text.trim() || !!photo);
  const results = fromGemini ? plan.tasks : typed;
  const stale = fromGemini && (plan.text !== text || plan.mode !== mode || plan.photo !== photo);
  const chosen = results.filter((r) => !excluded.has(r.title.toLowerCase()));
  const close = () => ui.set({ brainDump: false });

  useEscape(() => (setUp ? setSetUp(false) : work ? stop() : close()));

  const stop = () => {
    work?.abort();
    setWork(null);
    area.current?.focus();
  };
  useEffect(() => () => work?.abort(), [work]);

  const askGemini = async () => {
    const client = gemini.client;
    if (!client || (!text.trim() && !photo) || work) return;
    const mine = new AbortController();
    setWork(mine);
    setProblem('');
    try {
      const tasks = await client.plan(text, mode, new Date(), mine.signal, { tags: store.tags, ...(photo ? { photo } : {}) });
      if (mine.signal.aborted) return;
      setExcluded(new Set());
      setPlan({ tasks, text, mode, photo });
    } catch (e) {
      if (mine.signal.aborted) return;
      setPlan(null);
      setProblem(`${describeGemini(e)}${text.trim() ? ' Orbit made this plan by itself.' : ''}`);
    }
    setWork(null);
  };
  const usePhoto = async (file?: Blob | null) => {
    if (!file) return;
    // Orbit can't read pictures by itself.
    if (!gemini.isOn) return setSetUp(true);
    try {
      setPhoto(await shrinkPhoto(file));
      setProblem('');
    } catch {
      setProblem("Orbit couldn't open that picture.");
    }
  };
  /** Ctrl + Enter: plan first, then add. */
  const next = () => {
    if (gemini.isOn && !problem && (!fromGemini || stale)) void askGemini();
    else if (chosen.length) addToPlan();
  };

  const [speak, voiceError] = useSpeak(area);

  const toggle = (t: ParsedTask) => {
    const k = t.title.toLowerCase();
    const next = new Set(excluded);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    setExcluded(next);
  };

  const addToPlan = () => {
    const tasks = chosen.map((p, i) => {
      const day = dayKey(addDays(new Date(), p.dayOffset));
      const task = {
        id: newId(), title: p.title, emoji: p.emoji, color: (i * 3 + [...p.title].length) % 10, minutes: p.minutes, timeOfDay: p.timeOfDay,
        repeatDays: [], date: day, startDate: day, excludedDates: [], notes: '', subtasks: toSteps(p), createdAt: isoNow(),
      } as PlanTask;
      if (p.startMinute !== undefined) task.startMinute = p.startMinute;
      if (p.tags?.length) task.tags = p.tags;
      return task;
    });
    store.addTasks(tasks);
    ui.say(`Added ${tasks.length} to your plan ✨`);
    // Show the first day something was added to.
    const first = Math.min(...chosen.map((p) => p.dayOffset));
    ui.set({ brainDump: false, screen: 'plan', planMode: 'day', cursor: addDays(new Date(), first) });
  };

  const addToList = () => {
    const list = store.defaultList;
    if (!list) return;
    for (const p of chosen) {
      const item: TodoItem = { id: newId(), title: p.title, emoji: p.emoji, priority: p.priority, done: false, createdAt: isoNow() };
      // The built-in rules only guess a length, so that isn't kept on a list.
      if (fromGemini) item.minutes = p.minutes;
      if (p.steps?.length) item.subtasks = toSteps(p);
      if (p.tags?.length) item.tags = p.tags;
      store.putItem(item, list.id);
    }
    ui.say(`Saved ${chosen.length} to ${list.name} ✨`);
    close();
  };

  const prompt = PLANNER_MODES.find((m) => m.id === mode)!.prompt;

  return (
    <div class="scrim" onMouseDown={(e) => !text.trim() && !photo && e.target === e.currentTarget && close()}>
      <div class="dialog rise" style={{ width: 'min(820px, calc(100vw - 48px))' }} role="dialog" aria-label="Brain dump">
        <div class="dhead">
          <PlannerOrb size={22} />
          <h2>Brain dump</h2>
          <button class="iconbtn" aria-label="Close" onClick={close}><IconX size={14} /></button>
        </div>
        <div class="dbody" style={{ flexDirection: 'row', alignItems: 'stretch', gap: 16 }}>
          <div style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
            <div class="seg" style={{ alignSelf: 'flex-start' }}>
              {PLANNER_MODES.map((m) => (
                <button key={m.id} class={mode === m.id ? 'on' : ''} onClick={() => setMode(m.id)}>{m.emoji} {SHORT[m.id]}</button>
              ))}
            </div>
            <textarea ref={area} class="field" style={{ flex: 1, minHeight: 260, fontSize: 13.5 }} placeholder={prompt} value={text}
              onInput={(e) => (setProblem(''), setText((e.target as HTMLTextAreaElement).value))}
              onPaste={(e) => {
                const picture = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
                if (picture) (e.preventDefault(), void usePhoto(picture));
              }}
              onKeyDown={(e) => e.ctrlKey && e.key === 'Enter' && next()} aria-label="Everything on your mind" />
            {photo && (
              <div class="photo">
                <img src={`data:${photo.mimeType};base64,${photo.data}`} alt="Your photo" />
                <span class="hintline">{fromGemini && !stale ? 'Gemini read this photo.' : gemini.isOn ? 'Press Plan with Gemini to read it. The photo goes to Google.' : ''}</span>
                <button class="iconbtn" aria-label="Remove the photo" title="Remove" onClick={() => setPhoto(null)}><IconX size={13} /></button>
              </div>
            )}
            <div class="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
              <button class="btn" title="Windows voice typing (Windows + H)" onClick={speak}><IconMic size={14} />Speak</button>
              <button class="btn" title="Turn a photo of a list, a letter or a whiteboard into tasks. You can paste one too." onClick={() => (gemini.isOn ? picker.current?.click() : setSetUp(true))}><IconPhoto size={14} />Photo</button>
              <input ref={picker} type="file" accept="image/*" hidden aria-label="Choose a photo" onChange={(e) => {
                const input = e.target as HTMLInputElement;
                void usePhoto(input.files?.[0]);
                input.value = '';
              }} />
              {gemini.isOn && (
                <button class={`btn ${fromGemini && !stale ? '' : 'accent'}`} style={{ flex: 'none' }} disabled={!text.trim() && !photo && !work} title="Ctrl + Enter. What you wrote goes to Google." onClick={() => (work ? stop() : void askGemini())}>
                  <span class={work ? 'twinkle' : ''} style={{ display: 'flex' }}><IconSpark size={14} /></span>{work ? 'Stop' : stale ? 'Plan again' : 'Plan with Gemini'}
                </button>
              )}
            </div>
            <span class={voiceError ? 'error' : 'muted'} style={{ fontSize: 12, lineHeight: 1.45 }}>{voiceError || (gemini.isOn ? 'Messy is fine. It goes to Google only when you press Plan.' : 'Messy is fine. Try: "call mom, laundry tonight, finish report asap, gym at 6pm"')}</span>
            {!gemini.isOn && <button class="btn link" style={{ alignSelf: 'flex-start' }} onClick={() => setSetUp(true)}><IconSpark size={13} />Get a smarter plan with Gemini, free</button>}
          </div>
          <div style={{ flex: '1 1 0', display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0, maxHeight: 360, overflowY: 'auto' }}>
            <div class="row" style={{ justifyContent: 'space-between', height: 28 }}>
              <span class="cap">{work ? 'Gemini is planning…' : fromGemini ? 'Planned by Gemini' : 'Tasks'}</span>
              {results.length > 0 && <span class="count">{chosen.length}</span>}
            </div>
            {problem && <div class="hintline" role="status" style={{ padding: '0 2px 6px' }}>{problem}</div>}
            {stale && !work && <div class="hintline" role="status" style={{ padding: '0 2px 6px' }}>You've changed something since. Press Plan again to include it.</div>}
            {!results.length && <div class="muted" style={{ fontSize: 13, lineHeight: 1.5, padding: '8px 2px' }}>Tell me everything you need to do. I'll turn it into a plan.</div>}
            {results.map((t, i) => {
              const on = !excluded.has(t.title.toLowerCase());
              return (
                <button key={t.key} class={`task ${on ? '' : 'off'}`} style={{ minHeight: 46, opacity: work ? 0.45 : 1 }} disabled={!!work} onClick={() => toggle(t)} aria-pressed={on}>
                  <EmojiBadge emoji={t.emoji} color={(i * 3 + [...t.title].length) % 10} muted={!on} />
                  <span class="tt"><b>{t.title}</b><small>{meta(t)}</small></span>
                  {(t.priority === 'high' || t.priority === 'low') && <span class={`todpill prio-${t.priority}`} style={{ height: 20, padding: '0 8px' }}>{t.priority}</span>}
                  <Check state={on ? 'done' : undefined} />
                </button>
              );
            })}
          </div>
        </div>
        <div class="dfoot">
          <button class="btn" disabled={!chosen.length || !!work} onClick={addToList}>Add to {store.defaultList?.name ?? 'To-do'}</button>
          <button class="btn primary" disabled={!chosen.length || !!work} onClick={addToPlan}>{chosen.length ? `Add ${chosen.length} to my plan` : 'Add to my plan'}</button>
        </div>
      </div>
      {setUp && (
        <Dialog label="Plan with Gemini" width="min(460px, calc(100vw - 48px))" guard onClose={() => setSetUp(false)}>
          <div class="dhead"><h2>Plan with Gemini</h2></div>
          <div class="dbody">
            <div class="muted" style={{ fontSize: 13, lineHeight: 1.5 }}>Gemini is Google's AI. With your own free key, it turns a messy brain dump, or a photo of a list or a letter, into tasks with times, lengths and tiny steps.</div>
            <GeminiConnect onDone={() => setSetUp(false)} onCancel={() => setSetUp(false)} />
          </div>
        </Dialog>
      )}
    </div>
  );
}
