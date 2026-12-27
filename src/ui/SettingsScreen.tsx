// Settings, in the same boxed panel as every other screen.
import { useEffect, useState } from 'preact/hooks';
import { appVersion, isLaunchAtLogin, openUrl, setCloseToTray, setLaunchAtLogin } from '../bridge';
import { calendars } from '../calendars';
import { focus, NOISE_KINDS, NOISE_LABEL } from '../focus';
import { gemini } from '../gemini';
import { APP_ICONS, FONTS, playDone, SOUNDS, THEMES } from '../look';
import { store } from '../model/store';
import type { AppSettings } from '../model/types';
import { quickAddShortcut, registerQuickAdd } from '../shell';
import { engine } from '../sync/engine';
import { CalendarGroup } from './CalendarSettings';
import { setNoise } from './FocusScreen';
import { GeminiConnect } from './GeminiSetup';
import { GitHubConnect } from './GitHubConnect';
import { IconCloud, IconKey, IconRefresh, IconSpark, IconTrash } from './icons';
import { Confirm } from './menu';
import { ui, useSubscribe } from './state';

const SHORTCUTS: [string, string][] = [
  ['CommandOrControl+Alt+Space', 'Ctrl + Alt + Space'],
  ['CommandOrControl+Shift+Space', 'Ctrl + Shift + Space'],
  ['Alt+Shift+O', 'Alt + Shift + O'],
  ['off', 'Off'],
];

function Toggle({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return <button class={`toggle ${on ? 'on' : ''}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />;
}

function Row({ title, sub, children }: { title: string; sub?: string; children?: preact.ComponentChildren }) {
  return (
    <div class="srow">
      <div class="sl"><b>{title}</b>{sub && <small>{sub}</small>}</div>
      {children}
    </div>
  );
}

function SyncGroup() {
  useSubscribe(engine);
  const [connecting, setConnecting] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const failed = engine.phase === 'failed';
  const done = () => setConnecting(false);

  if (connecting || (!engine.isOn && !engine.lostToken)) {
    return (
      <div class="sgroup">
        <h3>Sync</h3>
        <div class="srow" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 14 }}>
          {connecting ? (
            <GitHubConnect purpose={engine.target ? 'change' : 'setUp'} onDone={done} onCancel={done} />
          ) : (
            <div class="row" style={{ flexWrap: 'nowrap' }}>
              <div class="sl" style={{ flex: 1 }}><b>Sync with GitHub</b><small>Keeps this PC and your iPhone in step through a private repository.</small></div>
              <button class="btn primary" onClick={() => setConnecting(true)}>Set up</button>
            </div>
          )}
        </div>
      </div>
    );
  }
  return (
    <div class="sgroup">
      <h3>Sync</h3>
      <div class="srow">
        <IconCloud ok={!failed} size={18} />
        <div class="sl">
          <b>{engine.repoName}</b>
          <small style={failed ? { color: 'var(--error)' } : undefined}>{engine.statusText}</small>
        </div>
        {engine.isOn && <button class="btn" disabled={engine.phase === 'syncing'} onClick={() => engine.sync()}><IconRefresh size={13} />Sync now</button>}
      </div>
      <div class="srow">
        <div class="sl"><b>Repository and token</b>{failed && <small>If the token expired, make a new one and paste it here.</small>}</div>
        <button class={`btn ${failed ? 'primary' : ''}`} onClick={() => setConnecting(true)}><IconKey size={13} />Change</button>
        <button class="btn" onClick={() => void openUrl(`https://github.com/${engine.repoName}`)}>Open on GitHub</button>
      </div>
      <div class="srow">
        <div class="sl"><b>Turn off sync</b><small>Your data stays on this PC and in GitHub.</small></div>
        <button class="btn danger" onClick={() => setConfirmOff(true)}>Turn off</button>
      </div>
      {confirmOff && <Confirm title="Turn off sync?" text={`Your data stays on this PC and in ${engine.repoName}.`} action="Turn off sync" onClose={() => setConfirmOff(false)} onConfirm={() => void engine.disconnect()} />}
    </div>
  );
}

function GeminiGroup() {
  useSubscribe(gemini);
  const [connecting, setConnecting] = useState(false);
  const done = () => setConnecting(false);
  return (
    <div class="sgroup">
      <h3>Planning help</h3>
      {connecting ? (
        <div class="srow" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 14 }}><GeminiConnect onDone={done} onCancel={done} /></div>
      ) : (
        <div class="srow">
          <IconSpark size={18} />
          <div class="sl">
            <b>{gemini.isOn ? 'Gemini is on' : 'Plan with Gemini'}</b>
            <small>{gemini.isOn ? 'It plans your brain dumps, drafts goals and breaks tasks down. Only what you ask it about is sent to Google.' : "Google's AI plans your brain dumps and breaks tasks into tiny steps, with your own free key."}</small>
          </div>
          <button class={`btn ${gemini.isOn ? '' : 'primary'}`} aria-label={gemini.isOn ? 'Change the Gemini key' : 'Set up Gemini'} onClick={() => setConnecting(true)}>{gemini.isOn ? <><IconKey size={13} />Change key</> : 'Set up'}</button>
          {gemini.isOn && <button class="btn danger" aria-label="Turn off Gemini" title="Turns Gemini off and forgets the key" onClick={() => void gemini.turnOff()}>Turn off</button>}
        </div>
      )}
      {gemini.isOn && !connecting && (
        <Row title="Guess points for new tasks" sub="Sends Google the name and length of each new task that isn't on the price list, without asking each time. Claude checks the guesses later.">
          <Toggle on={store.settings.geminiPoints === 'yes'} label="Guess points for new tasks" onChange={(v) => store.updateSettings({ geminiPoints: v ? 'yes' : 'no' })} />
        </Row>
      )}
    </div>
  );
}

const ICONS = import.meta.glob<string>('../appicons/*.png', { eager: true, import: 'default' });

function LookGroup() {
  const s = store.settings;
  const set = (change: Partial<AppSettings>) => store.updateSettings(change);
  return (
    <div class="sgroup">
      <h3>Look and sound</h3>
      <Row title="Appearance">
        <div class="seg">{THEMES.map(([v, l]) => <button key={v} class={s.theme === v ? 'on' : ''} aria-pressed={s.theme === v} onClick={() => set({ theme: v })}>{l}</button>)}</div>
      </Row>
      <Row title="Font" sub="Lexend and OpenDyslexic are made to be easier to read.">
        <div class="seg">{FONTS.map(([v, l]) => <button key={v} class={`font-${v} ${s.font === v ? 'on' : ''}`} aria-pressed={s.font === v} onClick={() => set({ font: v })}>{l}</button>)}</div>
      </Row>
      <Row title="When you finish something">
        <div class="seg">{SOUNDS.map(([v, l]) => <button key={v} class={s.doneSound === v ? 'on' : ''} aria-pressed={s.doneSound === v} onClick={() => (set({ doneSound: v }), playDone(v))}>{l}</button>)}</div>
      </Row>
      <div class="srow" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10, padding: '12px 14px 14px' }}>
        <div class="sl"><b>App icon</b><small>Changes the taskbar and the tray. The Start menu keeps Full Orbit.</small></div>
        <div class="iconpick">
          {APP_ICONS.map(([v, l]) => (
            <button key={v} class={s.appIcon === v ? 'on' : ''} aria-pressed={s.appIcon === v} onClick={() => set({ appIcon: v })}>
              <img src={ICONS[`../appicons/${v}.png`]} alt="" width={52} height={52} />
              <span>{l}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsScreen() {
  useSubscribe(store, focus);
  const s = store.settings;
  const set = (change: Partial<AppSettings>) => store.updateSettings(change);
  const [name, setName] = useState(store.data.userName);
  const [version, setVersion] = useState('');
  const [startup, setStartup] = useState(s.launchAtLogin);
  const [shortcutFailed, setShortcutFailed] = useState(quickAddShortcut.taken);
  const [resetting, setResetting] = useState(false);
  const [clearing, setClearing] = useState(false);
  useEffect(() => {
    void appVersion().then(setVersion);
    void isLaunchAtLogin().then(setStartup).catch(() => {});
  }, []);

  return (
    <>
      <div class="toolbar">
        <div class="group"><h1>Settings</h1></div>
      </div>
      <div class="scroll">
        <div class="settings">
          <div class="sgroup">
            <h3>You</h3>
            <div class="srow">
              <div class="sl"><b>Name</b></div>
              <input class="field" style={{ width: 220 }} value={name} aria-label="Name" onInput={(e) => setName((e.target as HTMLInputElement).value)}
                onBlur={() => name.trim() !== store.data.userName && store.setName(name)} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} />
            </div>
          </div>

          <LookGroup />
          <SyncGroup />
          <CalendarGroup />
          <GeminiGroup />

          <div class="sgroup">
            <h3>Reminders</h3>
            <Row title="Task reminders"><Toggle on={s.notifications} label="Task reminders" onChange={(v) => set({ notifications: v })} /></Row>
            {s.notifications && (
              <>
                <Row title="Remind me">
                  <select class="field" value={String(s.leadMinutes)} aria-label="Remind me" onChange={(e) => set({ leadMinutes: Number((e.target as HTMLSelectElement).value) })}>
                    {[0, 5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m === 0 ? 'At start time' : `${m} min before`}</option>)}
                  </select>
                </Row>
                <Row title="Style">
                  <div class="seg">
                    <button class={s.reminderStyle === 'toast' ? 'on' : ''} onClick={() => set({ reminderStyle: 'toast' })}>Orbit pop-up</button>
                    <button class={s.reminderStyle === 'windows' ? 'on' : ''} onClick={() => set({ reminderStyle: 'windows' })}>Windows notification</button>
                  </div>
                </Row>
              </>
            )}
            <Row title="Evening check-in" sub="Asks how your day was at 9 PM."><Toggle on={s.eveningCheckIn} label="Evening check-in" onChange={(v) => set({ eveningCheckIn: v })} /></Row>
          </div>

          <div class="sgroup">
            <h3>Plan</h3>
            <Row title="Gentle streaks" sub="One missed day won't break your streak. Life happens."><Toggle on={s.gentleStreaks} label="Gentle streaks" onChange={(v) => set({ gentleStreaks: v })} /></Row>
            <Row title="Show finished tasks"><Toggle on={s.showCompleted} label="Show finished tasks" onChange={(v) => set({ showCompleted: v })} /></Row>
            <Row title="Group routines" sub="Folds repeating tasks into morning, afternoon and night routines."><Toggle on={s.groupRoutines} label="Group routines" onChange={(v) => set({ groupRoutines: v })} /></Row>
          </div>

          <div class="sgroup">
            <h3>Focus</h3>
            <Row title="Background noise">
              <div class="seg">
                {NOISE_KINDS.map((k) => (
                  <button key={k} class={s.noise === k ? 'on' : ''} onClick={() => setNoise(k)}>{NOISE_LABEL[k]}</button>
                ))}
              </div>
            </Row>
          </div>

          <div class="sgroup">
            <h3>Windows</h3>
            <Row title="Start with Windows">
              <Toggle on={startup} label="Start with Windows" onChange={(v) => {
                setStartup(v);
                set({ launchAtLogin: v });
                void setLaunchAtLogin(v).catch(() => setStartup(!v));
              }} />
            </Row>
            <Row title="Keep running in the tray when closed"><Toggle on={s.closeToTray} label="Keep running in the tray when closed" onChange={(v) => (set({ closeToTray: v }), void setCloseToTray(v))} /></Row>
            <Row title="Quick add" sub={shortcutFailed ? 'Another app is using that shortcut' : undefined}>
              <select class="field" value={s.quickAddShortcut} aria-label="Quick add shortcut" onChange={async (e) => {
                const v = (e.target as HTMLSelectElement).value;
                set({ quickAddShortcut: v });
                setShortcutFailed(!(await registerQuickAdd(v)));
              }}>
                {SHORTCUTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </Row>
          </div>

          <div class="sgroup">
            <h3>Start over</h3>
            <Row title="Replay the intro" sub="Pick routines and lists again. What you have stays."><button class="btn" onClick={() => ui.set({ intro: true, screen: 'plan' })}><IconSpark size={13} />Replay</button></Row>
            <Row title="Clear points and planets" sub="Points, goals, planets and what Claude wrote about them. Your tasks and lists stay."><button class="btn danger" onClick={() => setClearing(true)}><IconTrash size={13} />Clear</button></Row>
            <Row title="Reset everything" sub="Erases all tasks, lists and streaks on this PC."><button class="btn danger" onClick={() => setResetting(true)}><IconTrash size={13} />Reset</button></Row>
          </div>

          <div class="sgroup">
            <h3>About</h3>
            <Row title="Orbit for Windows" sub={version ? `Version ${version}` : undefined} />
          </div>
        </div>
      </div>
      {clearing && (
        <Confirm title="Clear points and planets?" action="Clear points, goals and planets" onClose={() => setClearing(false)}
          text="Points, levels, goals, planets and what Claude wrote about them go away, on every device that syncs. Your tasks and lists stay."
          onConfirm={() => (store.clearGame(), ui.say('Cleared. Today starts from nothing.'))} />
      )}
      {resetting && (
        <Confirm title="Reset everything?" action="Erase all tasks, lists and streaks" onClose={() => setResetting(false)}
          text={engine.target ? `This can't be undone. Sync turns off first, so the copy in ${engine.repoName} stays.` : "This can't be undone."}
          onConfirm={async () => {
            focus.reset();
            focus.detach();
            await engine.disconnect();
            await gemini.turnOff();
            await calendars.forgetAll();
            await store.resetEverything();
            ui.set({ screen: 'plan', planMode: 'day', cursor: new Date(), listId: null });
          }} />
      )}
    </>
  );
}
