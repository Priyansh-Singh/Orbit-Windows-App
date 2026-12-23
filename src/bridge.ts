// Everything that needs Windows goes through here. Inside the Tauri app it calls the Rust side;
// in a plain browser (the dev preview and the screenshot tests) it falls back to localStorage
// and a BroadcastChannel, so the whole app can run and be looked at without Windows.
import type { UnlistenFn } from '@tauri-apps/api/event';

export const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;

export type WindowKind = 'main' | 'mini' | 'quick' | 'tray' | 'toast';

export function windowKind(): WindowKind {
  const route = location.hash.replace(/^#\/?/, '').split('?')[0];
  return (['mini', 'quick', 'tray', 'toast'] as WindowKind[]).includes(route as WindowKind) ? (route as WindowKind) : 'main';
}

export function routeParams(): URLSearchParams {
  const q = location.hash.split('?')[1] ?? '';
  return new URLSearchParams(q);
}

async function core() {
  return import('@tauri-apps/api/core');
}

async function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T> {
  const { invoke } = await core();
  return invoke<T>(cmd, args);
}

// MARK: Files in the app's data folder (%APPDATA%\app.orbit.windows)

const LS = 'orbit:file:';

export async function readFile(name: string): Promise<string | null> {
  if (isTauri) return invoke<string | null>('read_data_file', { name });
  return localStorage.getItem(LS + name);
}

export async function writeFile(name: string, contents: string): Promise<void> {
  if (isTauri) return invoke('write_data_file', { name, contents });
  localStorage.setItem(LS + name, contents);
}

export async function removeFile(name: string): Promise<void> {
  if (isTauri) return invoke('remove_data_file', { name });
  localStorage.removeItem(LS + name);
}

// MARK: The GitHub token, in Windows Credential Manager

export async function getToken(): Promise<string | null> {
  if (isTauri) return invoke<string | null>('token_get');
  return localStorage.getItem('orbit:token');
}

export async function setToken(token: string): Promise<void> {
  if (isTauri) return invoke('token_set', { token });
  localStorage.setItem('orbit:token', token);
}

export async function deleteToken(): Promise<void> {
  if (isTauri) return invoke('token_delete');
  localStorage.removeItem('orbit:token');
}

// MARK: The Gemini key, kept the same way

export async function getGeminiKey(): Promise<string | null> {
  if (isTauri) return invoke<string | null>('gemini_key_get');
  return localStorage.getItem('orbit:gemini-key');
}

export async function setGeminiKey(key: string): Promise<void> {
  if (isTauri) return invoke('gemini_key_set', { key });
  localStorage.setItem('orbit:gemini-key', key);
}

export async function deleteGeminiKey(): Promise<void> {
  if (isTauri) return invoke('gemini_key_delete');
  localStorage.removeItem('orbit:gemini-key');
}

export async function deviceName(): Promise<string> {
  if (isTauri) return invoke<string>('device_name');
  return 'Browser preview';
}

// MARK: Windows

export async function openWindow(kind: Exclude<WindowKind, 'main'>, params: Record<string, string> = {}): Promise<void> {
  const query = new URLSearchParams(params).toString();
  if (isTauri) return invoke('open_window', { kind, query });
  window.dispatchEvent(new CustomEvent('orbit-preview-window', { detail: { kind, query } }));
}

/** The icon in the title bar, the taskbar and the tray. The file on disk keeps its own. */
export async function setAppIcon(name: string): Promise<void> {
  if (isTauri) return invoke('set_app_icon', { name });
}

export async function showMain(): Promise<void> {
  if (isTauri) return invoke('show_main');
  window.focus();
}

export async function hideSelf(): Promise<void> {
  if (!isTauri) {
    window.dispatchEvent(new CustomEvent('orbit-preview-close'));
    return;
  }
  // The reminder pop-up is shown without taking the focus, which Tauri's own show and hide can't do.
  if (windowKind() === 'toast') return invoke('hide_popup');
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().hide();
}

export async function minimizeSelf(): Promise<void> {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().minimize();
}

export async function toggleMaximizeSelf(): Promise<void> {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().toggleMaximize();
}

export async function startDragging(): Promise<void> {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().startDragging();
}

/** Closes this window. What that means for the main window (tray or quit) is decided in lib.rs. */
export async function closeSelf(): Promise<void> {
  if (!isTauri) return;
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  await getCurrentWindow().close();
}

/** Tells you now, and on every change, whether this window is maximised. Returns a cleanup function. */
export async function onMaximized(handler: (maximized: boolean) => void): Promise<() => void> {
  if (!isTauri) return () => {};
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  const win = getCurrentWindow();
  const tell = () => void win.isMaximized().then(handler, () => {});
  tell();
  return win.onResized(tell);
}

export async function quitApp(): Promise<void> {
  if (isTauri) return invoke('quit_app');
}

export async function setCloseToTray(on: boolean): Promise<void> {
  if (isTauri) await invoke('set_close_to_tray', { on }).catch((e) => console.error('close to tray', e));
}

export async function onFocusChanged(handler: (focused: boolean) => void): Promise<() => void> {
  if (!isTauri) {
    const focus = () => handler(true);
    window.addEventListener('focus', focus);
    return () => window.removeEventListener('focus', focus);
  }
  const { getCurrentWindow } = await import('@tauri-apps/api/window');
  return getCurrentWindow().onFocusChanged(({ payload }) => handler(payload));
}

/** Shows focus progress on Orbit's taskbar button. Null clears it. */
export async function setTaskbarProgress(fraction: number | null, paused = false): Promise<void> {
  if (!isTauri) return;
  const { getCurrentWindow, ProgressBarStatus } = await import('@tauri-apps/api/window');
  try {
    await getCurrentWindow().setProgressBar(
      fraction === null ? { status: ProgressBarStatus.None } : { status: paused ? ProgressBarStatus.Paused : ProgressBarStatus.Normal, progress: Math.round(Math.max(0, Math.min(1, fraction)) * 100) },
    );
  } catch {
    // Not every Windows shell supports it.
  }
}

export async function setTrayTooltip(text: string): Promise<void> {
  if (isTauri) await invoke('set_tray_tooltip', { text }).catch(() => {});
}

// MARK: Calendars other apps publish

/** The text at a calendar's address. Windows fetches it: a web page isn't allowed to read other sites. */
export async function fetchCalendar(url: string): Promise<string> {
  if (isTauri) return invoke<string>('fetch_calendar', { url });
  const res = await fetch(url);
  if (!res.ok) throw new Error(String(res.status));
  return res.text();
}

// MARK: Events between Orbit's windows

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('orbit') : undefined;

export async function emit(event: string, payload: unknown): Promise<void> {
  if (isTauri) {
    const { emit } = await import('@tauri-apps/api/event');
    await emit(event, payload);
    return;
  }
  channel?.postMessage({ event, payload });
  // BroadcastChannel doesn't deliver to its own window; the preview runs every window in one page.
  window.dispatchEvent(new CustomEvent('orbit-event', { detail: { event, payload } }));
}

export async function listen<T>(event: string, handler: (payload: T) => void): Promise<UnlistenFn> {
  if (isTauri) {
    const { listen } = await import('@tauri-apps/api/event');
    return listen<T>(event, (e) => handler(e.payload));
  }
  const onMessage = (e: MessageEvent) => {
    if (e.data?.event === event) handler(e.data.payload as T);
  };
  const onLocal = (e: Event) => {
    const detail = (e as CustomEvent).detail;
    if (detail?.event === event) handler(detail.payload as T);
  };
  channel?.addEventListener('message', onMessage);
  window.addEventListener('orbit-event', onLocal);
  return () => {
    channel?.removeEventListener('message', onMessage);
    window.removeEventListener('orbit-event', onLocal);
  };
}

// MARK: Notifications, links, start-up and the quick-add shortcut

export async function notify(title: string, body: string): Promise<void> {
  if (isTauri) {
    const n = await import('@tauri-apps/plugin-notification');
    let granted = await n.isPermissionGranted();
    if (!granted) granted = (await n.requestPermission()) === 'granted';
    if (granted) n.sendNotification({ title, body });
    return;
  }
  console.info('[notification]', title, body);
}

export async function openUrl(url: string): Promise<void> {
  if (isTauri) return invoke('open_link', { url });
  window.open(url, '_blank', 'noopener');
}

export async function setLaunchAtLogin(on: boolean): Promise<void> {
  if (!isTauri) return;
  const a = await import('@tauri-apps/plugin-autostart');
  if (on) await a.enable();
  else await a.disable();
}

export async function isLaunchAtLogin(): Promise<boolean> {
  if (!isTauri) return false;
  const a = await import('@tauri-apps/plugin-autostart');
  return a.isEnabled();
}

let registered: string | null = null;

/** Registers the system-wide quick-add shortcut. Returns false if another app already uses it. */
export async function setQuickAddShortcut(accelerator: string, handler: () => void): Promise<boolean> {
  if (!isTauri) return true;
  const gs = await import('@tauri-apps/plugin-global-shortcut');
  try {
    if (registered) await gs.unregister(registered);
  } catch {
    // ignore
  }
  registered = null;
  if (!accelerator || accelerator === 'off') return true;
  try {
    // Still ours from before a reload.
    if (await gs.isRegistered(accelerator)) await gs.unregister(accelerator);
    await gs.register(accelerator, (e) => {
      if (e.state === 'Pressed') handler();
    });
    registered = accelerator;
    return true;
  } catch {
    return false;
  }
}

/** Opens Windows voice typing, which types into whatever text box has the focus. */
export async function startVoiceTyping(): Promise<void> {
  if (!isTauri) throw new Error('Voice typing needs the Windows app');
  return invoke('start_voice_typing');
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Not focused, or not allowed: use the older way.
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

export async function appVersion(): Promise<string> {
  if (!isTauri) return 'preview';
  const { getVersion } = await import('@tauri-apps/api/app');
  return getVersion();
}
