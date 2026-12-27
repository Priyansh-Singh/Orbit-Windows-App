// Planning help from Gemini: where the key is pasted, and the button that breaks a task into tiny steps.
import { useEffect, useRef, useState } from 'preact/hooks';
import { openUrl } from '../bridge';
import { gemini } from '../gemini';
import { GEMINI_KEY_PAGE, GeminiError } from '../model/gemini';
import { newId, type Subtask } from '../model/types';
import { IconExternal, IconSpark, IconUndo } from './icons';
import { useAutoFocus, useSubscribe } from './state';

export const describeGemini = (e: unknown) => (e instanceof GeminiError ? e.message : typeof e === 'string' ? e : "That didn't work.");

export function GeminiConnect({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const field = useAutoFocus<HTMLInputElement>();
  const save = async () => {
    if (!key.trim() || busy) return;
    setBusy(true);
    setProblem('');
    try {
      await gemini.turnOn(key.trim());
      onDone();
    } catch (e) {
      setProblem(describeGemini(e));
      setBusy(false);
    }
  };
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span class="row" style={{ justifyContent: 'space-between' }}>
          <span class="label" style={{ margin: 0 }}>Gemini key</span>
          <button type="button" class="btn link" style={{ height: 18, fontSize: 11.5 }} onClick={() => void openUrl(GEMINI_KEY_PAGE)}>Make a free key <IconExternal size={11} /></button>
        </span>
        <input ref={field} class="field" type="password" placeholder="Paste your key" value={key} disabled={busy} spellcheck={false} autocomplete="off"
          onInput={(e) => setKey((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            void save();
          }} />
        <span class="hintline">In Google AI Studio, sign in and choose Create API key. It doesn't need a payment card. The key stays in Windows Credential Manager on this PC.</span>
      </label>
      <div class="hintline">
        <b style={{ color: 'var(--fg)', fontWeight: 600 }}>What Google gets.</b> Orbit sends only what you ask about: the brain dump or photo to plan, with the names of your tags; the name, length and steps of a task you break down; the name of a goal it drafts; and what you wrote about a task you did part of. If you let it guess points, it also gets the name and length of each new task, and Claude's short guide to your prices. On the free tier, Google can use what you send to improve its products, and people there may read it. Leave out anything private.
      </div>
      {problem && <div class="error" role="alert">{problem}</div>}
      <div class="row">
        <button type="button" class="btn primary big" style={{ flex: 1 }} disabled={!key.trim() || busy} onClick={() => void save()}>{busy ? 'Checking the key…' : 'Turn on Gemini'}</button>
        <button type="button" class="btn big" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}

/** Asks Gemini for a few tiny steps, and adds them. Shown only when Gemini is on. */
export function BreakItDown({ title, minutes, steps, onAdd, onUndo }: { title: string; minutes?: number; steps: Subtask[]; onAdd: (steps: Subtask[]) => void; onUndo: (ids: Set<string>) => void }) {
  useSubscribe(gemini);
  const [busy, setBusy] = useState(false);
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [problem, setProblem] = useState('');
  const work = useRef<AbortController>();
  // What to call once the steps arrive: the task may have changed by then.
  const add = useRef(onAdd);
  add.current = onAdd;
  useEffect(() => () => work.current?.abort(), []);
  const canUndo = steps.some((s) => added.has(s.id));
  const client = gemini.client;
  if (!client || title.trim().length < 2 || (steps.length >= 12 && !canUndo)) return null;

  const start = async () => {
    const mine = (work.current = new AbortController());
    setBusy(true);
    setProblem('');
    try {
      const found = (await client.steps(title.trim(), minutes, steps.map((s) => s.title), mine.signal)).map((t): Subtask => ({ id: newId(), ...t }));
      if (mine.signal.aborted) return;
      setAdded(new Set(found.map((s) => s.id)));
      add.current(found);
    } catch (e) {
      if (mine.signal.aborted) return;
      setProblem(`${describeGemini(e)} Try again in a little while.`);
    }
    setBusy(false);
  };
  return (
    <div class="breakdown">
      <button type="button" class="btn link" disabled={busy} title={canUndo ? undefined : "Sends the task's name to Gemini"} onClick={() => (canUndo ? (onUndo(added), setAdded(new Set())) : void start())}>
        {canUndo && !busy ? <IconUndo size={14} /> : <span class={busy ? 'twinkle' : ''} style={{ display: 'flex' }}><IconSpark size={14} /></span>}
        {busy ? 'Finding tiny steps…' : canUndo ? 'Undo these steps' : steps.length ? 'Suggest more steps' : 'Break it down for me'}
      </button>
      {problem && <div class="error" role="alert">{problem}</div>}
    </div>
  );
}
