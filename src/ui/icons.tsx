// Line icons in the mockup's style (1.8px strokes, round caps).
import type { TimeOfDay } from '../model/types';

type P = { size?: number; stroke?: number };

const S = ({ size = 16, stroke = 1.8, children }: P & { children: preact.ComponentChildren }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const IconPlan = (p: P) => <S {...p}><rect x="3" y="5" width="18" height="16" rx="3" /><path d="M3 10h18M8 3v4M16 3v4" /></S>;
export const IconLists = (p: P) => <S {...p}><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" /></S>;
export const IconProgress = (p: P) => <S {...p}><path d="M4 20V10M10 20V4M16 20v-7M21 20H3" /></S>;
export const IconSettings = (p: P) => (
  <S {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </S>
);
export const IconLeft = (p: P) => <S {...p} stroke={2}><path d="M15 18l-6-6 6-6" /></S>;
export const IconRight = (p: P) => <S {...p} stroke={2}><path d="M9 18l6-6-6-6" /></S>;
export const IconDown = (p: P) => <S {...p} stroke={2}><path d="M6 9l6 6 6-6" /></S>;
export const IconPlus = (p: P) => <S {...p} stroke={2}><path d="M12 5v14M5 12h14" /></S>;
export const IconMore = (p: P) => <S {...p} stroke={2.6}><path d="M5 12h.01M12 12h.01M19 12h.01" /></S>;
export const IconPause = (p: P) => <S {...p} stroke={2.2}><path d="M8 5v14M16 5v14" /></S>;
export const IconPlay = (p: P) => <svg width={p.size ?? 14} height={p.size ?? 14} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" /></svg>;
export const IconCheck = (p: P) => <S {...p} stroke={2.4}><path d="M5 12l4 4 10-10" /></S>;
export const IconX = (p: P) => <S {...p} stroke={2}><path d="M6 6l12 12M18 6L6 18" /></S>;
export const IconTrash = (p: P) => <S {...p}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></S>;
export const IconEdit = (p: P) => <S {...p}><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" /></S>;
export const IconTomorrow = (p: P) => <S {...p}><path d="M5 12h12M13 6l6 6-6 6" /></S>;
export const IconFocus = (p: P) => <S {...p}><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M9 2h6" /></S>;
export const IconSkip = (p: P) => <S {...p}><path d="M5 5l9 7-9 7V5zM19 5v14" /></S>;
export const IconClaude = (p: P) => <S {...p}><path d="M4 13l4-9h8l4 9-8 7-8-7z" /><path d="M8 4l4 9 4-9M4 13h16" /></S>;
export const IconInbox = (p: P) => <S {...p}><path d="M4 13l2-8h12l2 8M4 13v6h16v-6M4 13h5l1 3h4l1-3h5" /></S>;
export const IconSmile = (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01" /></S>;
export const IconExternal = (p: P) => <S {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></S>;
export const IconRefresh = (p: P) => <S {...p}><path d="M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4" /></S>;
export const IconMini = (p: P) => <S {...p}><rect x="3" y="4" width="18" height="16" rx="3" /><rect x="12" y="12" width="7" height="6" rx="1.5" /></S>;
export const IconSound = (p: P) => <S {...p}><path d="M9 18V6l11-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></S>;
export const IconClock = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></S>;
export const IconRepeat = (p: P) => <S {...p}><path d="M17 3l3.5 3.5L17 10M20.5 6.5H8A4.5 4.5 0 0 0 3.5 11v.5M7 21l-3.5-3.5L7 14M3.5 17.5H16a4.5 4.5 0 0 0 4.5-4.5v-.5" /></S>;
export const IconStart = (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M10 8.6v6.8l5.4-3.4z" /></S>;
export const IconNot = (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></S>;
export const IconUndo = (p: P) => <S {...p}><path d="M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3" /></S>;
export const IconAlarm = (p: P) => <S {...p}><circle cx="12" cy="13" r="7.5" /><path d="M12 9v4l2.5 1.7M3.5 6.5L6.5 4M20.5 6.5L17.5 4" /></S>;
export const IconUp = (p: P) => <S {...p} stroke={2.4}><path d="M12 19V5M6 11l6-6 6 6" /></S>;
export const IconVoice = (p: P) => <S {...p} stroke={2.4}><path d="M4 10.5v3M8 7v10M12 4v16M16 8v8M20 10.5v3" /></S>;
export const IconMic = (p: P) => <S {...p}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></S>;
export const IconPhoto = (p: P) => <S {...p}><rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="8.5" cy="9.5" r="1.6" /><path d="M4 17l5-4.5 3.5 3L16 12l4.5 4" /></S>;
export const IconCalendar = (p: P) => <S {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 2.8V7M16 2.8V7" /></S>;
export const IconEye = (p: P) => <S {...p}><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="2.8" /></S>;
export const IconBell = (p: P) => <S {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4" /></S>;
export const IconShare = (p: P) => <S {...p}><path d="M12 15V4M8 7.5L12 3.5l4 4M5 12v7a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7" /></S>;
export const IconKey = (p: P) => <S {...p}><circle cx="8" cy="15" r="4" /><path d="M11 12l8.5-8.5M16 7l2.5 2.5" /></S>;
export const IconSpark = (p: P) => <S {...p}><path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9zM19 16v4M17 18h4" /></S>;
export const IconSteps = (p: P) => <S {...p}><path d="M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2" /></S>;

export const IconPlanet = (p: P) => <S {...p}><circle cx="12" cy="12" r="5.6" /><path d="M17.3 9.4c2.7-.6 4.6-.5 5 .5.6 1.5-3.5 4.3-9.1 6.3s-10.7 2.4-11.3.9c-.4-1 1-2.5 3.5-4" /></S>;
export const IconProbe = (p: P) => <S {...p}><path d="M12 3.5c2.6 2 3.8 4.6 3.8 7.5 0 2-.5 3.7-1.3 5h-5c-.8-1.3-1.300-3-1.300-5 0-2.900 1.200-5.500 3.800-7.500zM8.6 12.5L5.5 15v3.5l3.4-1.6M15.4 12.5l3.1 2.500v3.500l-3.400-1.600M12 19v2" /><circle cx="12" cy="9.8" r="1.5" /></S>;
export const IconFlag = (p: P) => <S {...p}><path d="M6 21V4M6 5c4-2.500 7 2 12 0v8c-5 2-8-2.500-12 0" /></S>;

export const IconCloud = ({ ok = true, size = 14 }: { ok?: boolean; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ok ? '#9A9AA0' : '#F2A7B5'} stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M7 18a5 5 0 0 1-.6-10A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z" />
    {ok ? <path d="M9.5 13l2 2 3.5-3.5" /> : <path d="M12 10v3M12 16h.01" />}
  </svg>
);

export function TodIcon({ tod, size = 11 }: { tod: TimeOfDay; size?: number }) {
  switch (tod) {
    case 'anytime':
      return <S size={size} stroke={2.2}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></S>;
    case 'morning':
      return <S size={size} stroke={2.2}><path d="M12 3v3M5.6 7.6l2 2M3 14h3M18 14h3M16.4 9.6l2-2M7 18a5 5 0 0 1 10 0M3 21h18" /></S>;
    case 'afternoon':
      return <S size={size} stroke={2.2}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></S>;
    case 'evening':
      return <S size={size} stroke={2.2}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></S>;
  }
}

export const WinMin = () => <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M0 5h10" stroke="currentColor" /></svg>;
export const WinMax = () => <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true"><rect x="0.5" y="0.5" width="9" height="9" stroke="currentColor" /></svg>;
export const WinRestore = () => <svg width="10" height="10" viewBox="0 0 10 10" fill="none" aria-hidden="true"><path d="M2.5 2.5V.5h7v7h-2M.5 2.5h7v7h-7z" stroke="currentColor" /></svg>;
export const WinClose = () => <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M0 0l10 10M10 0L0 10" stroke="currentColor" /></svg>;
