// First run: restore from GitHub (the usual case, since the iPhone already has the data) or start fresh.
import { useState } from 'preact/hooks';
import { catalogItems, LIST_TEMPLATES, SUGGESTED_ROUTINE } from '../model/catalog';
import { timeString } from '../model/day';
import { store } from '../model/store';
import { SCHEDULED_TIMES, TIME_LABEL } from '../model/types';
import { engine } from '../sync/engine';
import { LivingOrb, OrbitLogo } from './art';
import { GitHubConnect } from './GitHubConnect';
import { TodIcon } from './icons';
import { useSubscribe } from './state';

type Step = 'start' | 'restore' | 'fresh';

export function Welcome() {
  useSubscribe(engine, store);
  const [step, setStep] = useState<Step>('start');
  const [waiting, setWaiting] = useState(false);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Set<string>>(() => new Set(Object.values(SUGGESTED_ROUTINE).flat()));
  const [lists, setLists] = useState<Set<string>>(() => new Set(['groceries']));

  const restoring = waiting && engine.isOn && engine.phase !== 'failed';
  const failed = waiting && engine.phase === 'failed';

  const toggle = (set: Set<string>, id: string, update: (s: Set<string>) => void) => {
    const next = new Set(set);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    update(next);
  };

  const finish = () => {
    const routine = SCHEDULED_TIMES.flatMap((t) => catalogItems(t)).filter((i) => picked.has(i.id));
    store.completeOnboarding(name, routine, [...lists]);
  };

  return (
    <div class="body" style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div class="panel rise" style={{ flex: '0 1 640px', maxHeight: '100%' }}>
        <div class="toolbar">
          <div class="group">
            <OrbitLogo size={26} />
            <h1>{step === 'fresh' ? 'Your routine' : 'Welcome to Orbit'}</h1>
          </div>
          {step !== 'start' && !restoring && <button class="btn" onClick={() => (setStep('start'), setWaiting(false))}>Back</button>}
        </div>
        <div class="scroll" style={{ padding: 18 }}>
          {step === 'start' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'center', padding: '18px 0 22px' }}>
                <span class="fo" style={{ display: 'flex' }}><LivingOrb size={84} /></span>
              </div>
              <button class="btn primary big" style={{ height: 42 }} onClick={() => setStep('restore')}>Sync with GitHub</button>
              <button class="btn big" style={{ height: 42 }} onClick={() => setStep('fresh')}>Start fresh</button>
            </div>
          )}
          {step === 'restore' && (
            restoring ? (
              <div class="row" style={{ justifyContent: 'center', padding: 30, gap: 12 }}>
                <span class="fo" style={{ display: 'flex' }}><LivingOrb size={28} /></span>
                <span class="muted">Getting your plan from {engine.repoName}…</span>
              </div>
            ) : (
              <>
                {failed && <div class="error" role="alert" style={{ marginBottom: 12 }}>{engine.message}</div>}
                <GitHubConnect purpose="restore" onDone={() => setWaiting(true)} />
              </>
            )
          )}
          {step === 'fresh' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span class="label" style={{ margin: 0 }}>Your name</span>
                <input class="field" style={{ height: 36 }} value={name} ref={(el) => el?.focus()} onInput={(e) => setName((e.target as HTMLInputElement).value)} />
              </label>
              {SCHEDULED_TIMES.map((t) => (
                <div key={t}>
                  <span class={`todpill tod-${t}`} style={{ marginBottom: 8 }}><TodIcon tod={t} />{TIME_LABEL[t]}</span>
                  <div class="sugg" style={{ marginTop: 8 }}>
                    {catalogItems(t).map((i) => (
                      <button key={i.id} class={`chip ${picked.has(i.id) ? 'on' : ''}`} aria-pressed={picked.has(i.id)} title={timeString(i.start)} onClick={() => toggle(picked, i.id, setPicked)}>{i.emoji} {i.title}</button>
                    ))}
                  </div>
                </div>
              ))}
              <div>
                <div class="cap" style={{ marginBottom: 8 }}>Lists</div>
                <div class="sugg">
                  {LIST_TEMPLATES.map((t) => (
                    <button key={t.id} class={`chip ${lists.has(t.id) ? 'on' : ''}`} aria-pressed={lists.has(t.id)} onClick={() => toggle(lists, t.id, setLists)}>{t.emoji} {t.name}</button>
                  ))}
                </div>
              </div>
              <button class="btn accent big" style={{ height: 40 }} onClick={finish}>Start my orbit</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
