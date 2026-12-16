// Settings, in the same boxed panel as every other screen.
import { useEffect, useState } from 'preact/hooks';
import { appVersion, isLaunchAtLogin, openUrl, setLaunchAtLogin } from '../bridge';
import { focus, NOISE_LABEL, type NoiseKind } from '../focus';
import { store } from '../model/store';
import type { AppSettings } from '../model/types';
import { registerQuickAdd } from '../shell';
import { engine } from '../sync/engine';
import { GitHubConnect } from './GitHubConnect';
import { IconCloud, IconRefresh } from './icons';
import { useSubscribe } from './state';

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
  if (!engine.isOn) {
    return (
      <div class="sgroup">
        <h3>Sync</h3>
        <div class="srow" style={{ borderRadius: 10, flexDirection: 'column', alignItems: 'stretch', padding: 14 }}>
          {connecting ? (
            <GitHubConnect purpose="setUp" onDone={() => setConnecting(false)} onCancel={() => setConnecting(false)} />
          ) : (
            <div class="row" style={{ flexWrap: 'nowrap' }}>
              <div class="sl" style={{ flex: 1 }}><b>Sync with GitHub</b><small>Off</small></div>
              <button class="btn primary" onClick={() => setConnecting(true)}>Set up</button>
            </div>
          )}
        </div>
      </div>
    );
  }
  const failed = engine.phase === 'failed';
  return (
    <div class="sgroup">
      <h3>Sync</h3>
      <div class="srow">
        <IconCloud ok={!failed} size={18} />
        <div class="sl">
          <b>{engine.repoName}</b>
          <small style={failed ? { color: '#f2c9d0' } : undefined}>{engine.statusText}</small>
        </div>
        <button class="btn" disabled={engine.phase === 'syncing'} onClick={() => engine.sync()}><IconRefresh size={13} />Sync now</button>
      </div>
      <div class="srow">
        <div class="sl"><b>Open the repository</b></div>
        <button class="btn" onClick={() => void openUrl(`https://github.com/${engine.repoName}`)}>Open</button>
      </div>
      <div class="srow">
        <div class="sl"><b>Stop syncing</b>{confirmOff && <small>Your data stays on this PC and in GitHub.</small>}</div>
        {confirmOff ? (
          <span class="row">
            <button class="btn" onClick={() => setConfirmOff(false)}>Cancel</button>
            <button class="btn danger" onClick={() => (setConfirmOff(false), void engine.disconnect())}>Stop syncing</button>
          </span>
        ) : (
          <button class="btn danger" onClick={() => setConfirmOff(true)}>Disconnect</button>
        )}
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
  const [shortcutFailed, setShortcutFailed] = useState(false);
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

          <SyncGroup />

          <div class="sgroup">
            <h3>Reminders</h3>
            <Row title="Task reminders"><Toggle on={s.notifications} label="Task reminders" onChange={(v) => set({ notifications: v })} /></Row>
            {s.notifications && (
              <>
                <Row title="Remind me">
                  <select class="field" value={String(s.leadMinutes)} aria-label="Remind me" onChange={(e) => set({ leadMinutes: Number((e.target as HTMLSelectElement).value) })}>
                    {[0, 5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{m === 0 ? 'When it starts' : `${m} min before`}</option>)}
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
            <Row title="Evening check-in"><Toggle on={s.eveningCheckIn} label="Evening check-in" onChange={(v) => set({ eveningCheckIn: v })} /></Row>
          </div>

          <div class="sgroup">
            <h3>Plan</h3>
            <Row title="Gentle streaks"><Toggle on={s.gentleStreaks} label="Gentle streaks" onChange={(v) => set({ gentleStreaks: v })} /></Row>
            <Row title="Show finished tasks"><Toggle on={s.showCompleted} label="Show finished tasks" onChange={(v) => set({ showCompleted: v })} /></Row>
          </div>

          <div class="sgroup">
            <h3>Focus</h3>
            <Row title="Background noise">
              <div class="seg">
                {(['off', 'brown', 'pink', 'white'] as NoiseKind[]).map((k) => (
                  <button key={k} class={s.noise === k ? 'on' : ''} onClick={() => (set({ noise: k }), focus.setNoise(k))}>{NOISE_LABEL[k]}</button>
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
            <Row title="Keep running in the tray when closed"><Toggle on={s.closeToTray} label="Keep running in the tray when closed" onChange={(v) => set({ closeToTray: v })} /></Row>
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
            <h3>About</h3>
            <Row title="Orbit for Windows" sub={version ? `Version ${version}` : undefined} />
          </div>
        </div>
      </div>
    </>
  );
}
