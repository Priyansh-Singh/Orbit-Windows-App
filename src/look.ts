// How Orbit looks and sounds on this PC: light or dark, the font, the app icon and the sound of finishing something.
import { setAppIcon } from './bridge';
import type { AppSettings } from './model/types';

export const THEMES: [AppSettings['theme'], string][] = [['dark', 'Dark'], ['light', 'Light'], ['auto', 'Like Windows']];
export const FONTS: [AppSettings['font'], string][] = [['orbit', 'Orbit'], ['lexend', 'Lexend'], ['dyslexic', 'OpenDyslexic']];
export const SOUNDS: [AppSettings['doneSound'], string][] = [['off', 'Off'], ['chime', 'Chime'], ['pop', 'Pop'], ['sparkle', 'Sparkle']];
export const APP_ICONS: [string, string][] = [
  ['full-orbit', 'Full Orbit'], ['spark', 'Spark'], ['ember', 'Ember'], ['moonrise', 'Moonrise'], ['comet', 'Comet'],
  ['nebula', 'Nebula'], ['aurora', 'Aurora'], ['supernova', 'Supernova'], ['classic', 'Classic'],
];

const light = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : undefined;
let now: Pick<AppSettings, 'theme' | 'font' | 'appIcon'> | undefined;

function paint() {
  const root = document.documentElement;
  const wantsLight = now?.theme === 'light' || (now?.theme === 'auto' && !!light?.matches);
  root.dataset.theme = wantsLight ? 'light' : 'dark';
  root.dataset.font = now?.font ?? 'orbit';
}
light?.addEventListener?.('change', paint);

/** Call whenever the settings may have changed. `icon` is for the main window, which speaks for the taskbar and the tray. */
export function applyLook(s: Pick<AppSettings, 'theme' | 'font' | 'appIcon'>, icon = false) {
  if (icon && now?.appIcon !== s.appIcon && (now || s.appIcon !== 'full-orbit')) void setAppIcon(s.appIcon).catch((e) => console.error('the app icon', e));
  if (now && now.theme === s.theme && now.font === s.font && now.appIcon === s.appIcon) return;
  now = { theme: s.theme, font: s.font, appIcon: s.appIcon };
  paint();
}

// MARK: Sounds, made on the spot like the focus noise (DoneSound.swift plays the same notes)

/** [when it starts, pitch, pitch it slides to, how long it rings, how loud], in seconds and hertz. */
export type Note = [number, number, number, number, number];
export const DONE_NOTES: Record<Exclude<AppSettings['doneSound'], 'off'>, Note[]> = {
  chime: [[0, 1046.5, 1046.5, 0.55, 0.5], [0.09, 1568, 1568, 0.8, 0.42]],
  pop: [[0, 420, 860, 0.11, 0.8], [0.055, 980, 1180, 0.09, 0.3]],
  sparkle: [[0, 1318.5, 1318.5, 0.28, 0.32], [0.06, 1568, 1568, 0.28, 0.32], [0.12, 2093, 2093, 0.32, 0.3], [0.19, 2637, 2637, 0.6, 0.26]],
};

let ctx: AudioContext | undefined;

export function playDone(kind: AppSettings['doneSound']) {
  if (kind === 'off' || typeof AudioContext === 'undefined') return;
  ctx ??= new AudioContext();
  void ctx.resume();
  const at = ctx.currentTime + 0.01;
  for (const [start, from, to, ring, loud] of DONE_NOTES[kind]) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(from, at + start);
    if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + start + ring);
    gain.gain.setValueAtTime(0.0001, at + start);
    gain.gain.exponentialRampToValueAtTime(loud * 0.35, at + start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + start + ring);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at + start);
    osc.stop(at + start + ring + 0.02);
  }
}
