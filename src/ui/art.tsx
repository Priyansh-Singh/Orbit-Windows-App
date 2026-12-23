// Orbit's living pictures, redrawn from the iPhone app (Motion.swift, OrbView.swift, Components.swift):
// the lavender streak flame, the silver and teal orbs, the planner orb,
// the focus dial and the check-off confetti.
import { useMemo, useRef, useState } from 'preact/hooks';
import type { JSX } from 'preact';
import { CUSTOM_COLOR } from '../model/types';

let uid = 0;
const useId = (prefix: string) => useMemo(() => `${prefix}${++uid}`, []);

const OUTER = 'M50 100C16 100 1 90 1 70C1 46 8 25.6 20 11.6C26 14.6 39.6 33.9 49.6 35.9C59.6 33.9 71.4 10 81.4 0C93.4 12 99 42 99 68C99 90 84 100 50 100Z';
const INNER = 'M50 100C26.2 100 15.7 93.8 15.7 81.4C15.7 66.5 20.6 53.9 29 45.2C33.2 47.1 42.7 59 49.7 60.3C56.7 59 65 44.2 72 38C80.4 45.4 84.3 64 84.3 80.2C84.3 93.8 73.8 100 50 100Z';

/** A four-point sparkle. */
export function spark(cx: number, cy: number, r: number): string {
  const k = r * 0.18;
  const f = (v: number) => Number(v.toFixed(1));
  return `M${f(cx)} ${f(cy - r)}Q${f(cx + k)} ${f(cy - k)} ${f(cx + r)} ${f(cy)}Q${f(cx + k)} ${f(cy + k)} ${f(cx)} ${f(cy + r)}Q${f(cx - k)} ${f(cy + k)} ${f(cx - r)} ${f(cy)}Q${f(cx - k)} ${f(cy - k)} ${f(cx)} ${f(cy - r)}Z`;
}

/** The living streak flame. `deep` is the big Journey flame. */
export function Flame({ height = 21, deep = false }: { height?: number; deep?: boolean }) {
  const id = useId('fl');
  const w = height * 1.2;
  const h = height * 1.5;
  return (
    <svg width={w} height={h} viewBox="-10 -50 120 150" aria-hidden="true" style={{ flex: 'none' }}>
      <defs>
        <linearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1">
          {deep ? (
            <>
              <stop offset="0" stop-color="#2B2066" />
              <stop offset=".27" stop-color="#4A3BA8" />
              <stop offset=".48" stop-color="#9784F2" />
              <stop offset=".66" stop-color="#C3B5FF" />
              <stop offset=".86" stop-color="#A897F0" stop-opacity=".55" />
              <stop offset="1" stop-color="#8E7EDC" stop-opacity="0" />
            </>
          ) : (
            <>
              <stop offset="0" stop-color="#6650D4" />
              <stop offset=".38" stop-color="#927DF0" />
              <stop offset=".74" stop-color="#C2B5FB" />
              <stop offset="1" stop-color="#E4DDFF" stop-opacity=".55" />
            </>
          )}
        </linearGradient>
        <linearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1">
          {deep ? (
            <>
              <stop offset="0" stop-color="#C2B3FF" stop-opacity=".95" />
              <stop offset=".5" stop-color="#E4DCFF" stop-opacity=".8" />
              <stop offset="1" stop-color="#FFFFFF" stop-opacity="0" />
            </>
          ) : (
            <>
              <stop offset="0" stop-color="#D9D0FF" />
              <stop offset=".6" stop-color="#F1EDFF" />
              <stop offset="1" stop-color="#FFFFFF" stop-opacity=".3" />
            </>
          )}
        </linearGradient>
      </defs>
      <g class="fl">
        <path fill={`url(#${id}o)`} d={OUTER} />
        <path fill={`url(#${id}i)`} d={INNER} />
        <circle class="gl" cx="80" cy="36" r="4.5" fill="#FFFFFF" />
      </g>
      <circle class="em" cx="36" cy="10" r="5.5" fill="#9D89F6" />
      <circle class="em em2" cx="68" cy="10" r="5" fill="#9D89F6" />
    </svg>
  );
}

/** The completed-count orb: silver for the badge, teal on Journey. */
export function LivingOrb({ size = 17, tone = 'silver', twinkles = true }: { size?: number; tone?: 'silver' | 'teal'; twinkles?: boolean }) {
  const silver = tone === 'silver';
  const g = silver ? '#F1F6F6 0%, #D2E0E1 13%, #9FB7BA 34%, #6C8C91 61%, #46646A 82%' : '#E4F6F2 0%, #A6D9D3 11%, #5BA3A1 33%, #2C787C 59%, #1A4A50 82%';
  const star = silver ? '#2F5F66' : '#1C585C';
  const tw = silver ? '#DCEBEC' : '#BDEBE6';
  return (
    <span style={{ position: 'relative', width: size, height: size, flex: 'none', display: 'inline-block' }} aria-hidden="true">
      <span style={{ position: 'absolute', inset: 0, borderRadius: '50%', overflow: 'hidden', background: `radial-gradient(circle at 50% 50%, rgba(17,57,64,0) 48%, rgba(17,57,64,0.55) 71%), radial-gradient(circle at 57% 60%, ${g})` }}>
        <span class="hl" style={{ position: 'absolute', left: '42%', top: '50%', width: '44%', height: '35%', borderRadius: '50%', background: `rgba(255,255,255,${silver ? 0.5 : 0.38})`, filter: `blur(${Math.max(1, size * 0.08)}px)` }} />
        <svg viewBox="0 0 100 100" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
          <path class="tw" d={spark(40, 42, 15)} fill={star} opacity=".7" />
          <path class="tw tw2" d={spark(68, 52, 10)} fill={star} opacity=".5" />
        </svg>
      </span>
      {twinkles && (
        <svg viewBox="0 0 100 100" style={{ position: 'absolute', left: '-40%', top: '-40%', width: '180%', height: '180%', overflow: 'visible' }}>
          <path class="tw" d={spark(85, 22, 7)} fill={tw} />
          <path class="tw tw2" d={spark(12, 70, 5.5)} fill={tw} />
          <path class="tw tw3" d={spark(88, 86, 5)} fill={tw} />
        </svg>
      )}
    </span>
  );
}

export function StreakBadges({ streak, completed }: { streak: number; completed: number }) {
  return (
    <div class="badges" aria-label={`${streak} day streak, ${completed} tasks completed`}>
      <span>
        <Flame height={21} />
        <span>{streak}</span>
      </span>
      <span style={{ gap: 9 }}>
        <LivingOrb size={17} />
        <span>{completed}</span>
      </span>
    </div>
  );
}

/** The glowing brain-dump orb. */
export function PlannerOrb({ size = 20 }: { size?: number }) {
  const s = Math.round(size * 0.6);
  return (
    <span class="pg" style={{ width: size, height: size, borderRadius: '50%', flex: 'none', background: 'radial-gradient(circle at 36% 32%, #EDE7FF 0%, #A58EFA 45%, #6A4FE0 85%)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }} aria-hidden="true">
      <svg width={s} height={s} viewBox="0 0 24 24">
        <path d={spark(10, 13, 8)} fill="#FFFFFF" />
        <path d={spark(18.5, 5.5, 4)} fill="#FFFFFF" />
      </svg>
    </span>
  );
}

const TICKS = Array.from({ length: 12 }, (_, k) => {
  const a = (k * Math.PI) / 6;
  return `M${(100 + 78 * Math.sin(a)).toFixed(1)} ${(100 - 78 * Math.cos(a)).toFixed(1)}L${(100 + 92 * Math.sin(a)).toFixed(1)} ${(100 - 92 * Math.cos(a)).toFixed(1)}`;
}).join('');

/** The time-timer dial: a 60-minute face whose arc shrinks as time runs out.
 *  With `onMinutes` it can be set by dragging the ring, or with the arrow keys. */
export function Dial({ size, fraction, value, unit = 'MINS', label, glow = true, minutes = 0, onMinutes }: {
  size: number;
  fraction: number;
  value: string;
  unit?: string;
  label?: string;
  glow?: boolean;
  minutes?: number;
  onMinutes?: (minutes: number) => void;
}) {
  const id = useId('dl');
  const dragged = useRef<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const dash = (Math.max(0, Math.min(1, fraction)) * 534.07).toFixed(1);
  const a = Math.max(0, Math.min(1, fraction)) * Math.PI * 2;

  const drag = (e: JSX.TargetedPointerEvent<SVGSVGElement>, fresh = false) => {
    const next = dialMinutes(e, fresh ? null : dragged.current);
    if (next === dragged.current) return;
    dragged.current = next;
    onMinutes?.(next);
  };
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
    if (!step) return;
    e.preventDefault();
    e.stopPropagation();
    onMinutes?.(Math.max(1, Math.min(60, minutes + step)));
  };
  const set = onMinutes ? {
    role: 'slider' as const, tabindex: 0, 'aria-valuemin': 1, 'aria-valuemax': 60, 'aria-valuenow': minutes, 'aria-label': label ?? 'Focus minutes',
    onKeyDown: keys,
    onPointerDown: (e: JSX.TargetedPointerEvent<SVGSVGElement>) => {
      // Keep following the pointer when it leaves the ring.
      e.currentTarget.setPointerCapture(e.pointerId);
      setDragging(true);
      drag(e, true);
    },
    onPointerMove: (e: JSX.TargetedPointerEvent<SVGSVGElement>) => e.buttons === 1 && dragged.current !== null && drag(e),
    onPointerUp: () => ((dragged.current = null), setDragging(false)),
    onPointerCancel: () => ((dragged.current = null), setDragging(false)),
  } : { role: 'img' as const, 'aria-label': label ?? `Focus timer, ${value} ${unit.toLowerCase()}` };

  return (
    <svg width={size} height={size} viewBox="-30 -30 260 260" class="dial" style={{ flex: 'none', overflow: 'visible', touchAction: 'none', cursor: onMinutes ? (dragging ? 'grabbing' : 'grab') : undefined }} {...set}>
      <defs>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--dial-a)" />
          <stop offset="1" stop-color="var(--dial-b)" />
        </linearGradient>
        <radialGradient id={`${id}g`}>
          <stop offset=".66" stop-color="#9B88F6" stop-opacity=".45" />
          <stop offset="1" stop-color="#9B88F6" stop-opacity="0" />
        </radialGradient>
      </defs>
      {glow && <circle class="br" cx="100" cy="100" r="128" fill={`url(#${id}g)`} pointer-events="none" />}
      <circle cx="100" cy="100" r="100" fill={`url(#${id}r)`} />
      <circle cx="100" cy="100" r="70" fill="var(--dial-face)" />
      {fraction > 0.001 && <circle cx="100" cy="100" r="85" fill="none" stroke="var(--dial-arc)" stroke-width="26.8" stroke-linecap="round" stroke-dasharray={`${dash} 600`} transform="rotate(-90 100 100)" style={{ transition: dragging ? 'none' : 'stroke-dasharray .4s ease' }} />}
      <path d={TICKS} stroke="var(--dial-tick)" stroke-width="2" />
      {onMinutes && fraction > 0.04 && (
        <g transform={`translate(${(100 + 85 * Math.sin(a)).toFixed(2)} ${(100 - 85 * Math.cos(a)).toFixed(2)}) rotate(${((a * 180) / Math.PI).toFixed(1)})`}>
          <path d="M-5 0H5M1.5 -4L5.5 0L1.5 4" stroke="#5A47B8" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
        </g>
      )}
      <g font-family="Segoe UI Variable Text, Segoe UI, system-ui, sans-serif" font-size="14" font-weight="500" fill="#8A8A90" text-anchor="middle">
        <text x="100" y="52">60</text>
        <text x="152" y="105">15</text>
        <text x="100" y="158">30</text>
        <text x="48" y="105">45</text>
      </g>
      <text x="100" y="114" text-anchor="middle" font-family="Orbit Serif Display, Georgia, serif" font-size="44" fill="var(--dial-text)">{value}</text>
      <text x="100" y="134" text-anchor="middle" font-family="Segoe UI Variable Text, Segoe UI, system-ui, sans-serif" font-size={unit.length > 5 ? 10.5 : 13} font-weight="500" letter-spacing="1" fill="var(--dial-text)">{unit}</text>
    </svg>
  );
}

/** Minutes for a pointer position on the dial (top = 0/60, clockwise). Dragging past the top stops there
 *  instead of jumping between 60 and 1 (FocusDial in FocusView.swift). `current` is null for a fresh press. */
export function dialMinutes(e: { clientX: number; clientY: number; currentTarget: Element }, current: number | null): number {
  const r = e.currentTarget.getBoundingClientRect();
  const x = e.clientX - (r.left + r.width / 2);
  const y = e.clientY - (r.top + r.height / 2);
  let a = Math.atan2(x, -y);
  if (a < 0) a += Math.PI * 2;
  let m = Math.round((a / (Math.PI * 2)) * 60);
  if (m === 0) m = current === null || current > 30 ? 60 : 1;
  if (current !== null && current >= 50 && m <= 10) m = 60;
  if (current !== null && current <= 10 && m >= 50) m = 1;
  return Math.max(1, Math.min(60, m));
}

export function CheckMark({ size = 9, color = 'var(--on-ink)' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M5 12l4 4 10-10" />
    </svg>
  );
}

export function SkipMark({ size = 8 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

/** A round check that pops, with a ring, when it becomes done. */
export function Check({ state, small = false, ring = false }: { state?: 'done' | 'skipped'; small?: boolean; ring?: boolean }) {
  return (
    <span class={`check ${small ? 'sm' : ''} ${state ?? ''}`}>
      {state === 'done' && <CheckMark size={small ? 9 : 10} />}
      {state === 'skipped' && <SkipMark />}
      {ring && state === 'done' && <span class="ring" />}
    </span>
  );
}

const CONFETTI_COLORS = ['#9E8CF7', '#7866DB', '#C7BDFA', '#5C4FB3'];

function ConfettiShape({ kind }: { kind: number }) {
  switch (kind) {
    case 0:
      return <svg width="11" height="11" viewBox="0 0 22 22"><circle cx="11" cy="11" r="6" fill="currentColor" /></svg>;
    case 1:
      return <svg width="11" height="11" viewBox="0 0 22 22" fill="none"><path d="M17.4 14.4A7 7 0 1 1 13.5 4.4" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" /></svg>;
    case 2:
      return <svg width="11" height="11" viewBox="0 0 22 22" fill="none"><path d="M4 15C8 3 13 20 18 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>;
    default:
      return <svg width="11" height="11" viewBox="0 0 22 22"><ellipse cx="11" cy="11" rx="8" ry="4" fill="currentColor" /></svg>;
  }
}

/** Lavender confetti, falling once. Change `burst` to play it again. */
export function Confetti({ burst }: { burst: number }) {
  if (!burst) return null;
  return (
    <div class="confetti" key={burst} aria-hidden="true">
      {Array.from({ length: 34 }, (_, i) => (
        <span key={i} style={{ left: `${(i * 37 + burst * 13) % 100}%`, color: CONFETTI_COLORS[(i * 3) % 4], '--d': `${(2.2 + ((i * 7) % 10) / 6).toFixed(2)}s`, '--w': `${(((i * 5) % 9) / 26).toFixed(2)}s`, '--fall': `${window.innerHeight + 40}px` } as JSX.CSSProperties}>
          <ConfettiShape kind={i % 4} />
        </span>
      ))}
    </div>
  );
}

export function OrbitLogo({ size = 24, stroke = 1.5 }: { size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" aria-hidden="true">
      <circle cx="14" cy="14" r="5" fill="#9B88F6" />
      <ellipse cx="14" cy="14" rx="12" ry="5.5" stroke="#BCB2E6" stroke-width={stroke} transform="rotate(-25 14 14)" />
    </svg>
  );
}

/** Pastel colours (Theme.swift), by index. */
export const PASTELS: [number, number, number][] = [
  [188, 178, 230], [237, 245, 169], [243, 238, 211], [200, 110, 128], [154, 140, 242],
  [93, 138, 172], [168, 216, 205], [211, 226, 244], [242, 197, 166], [210, 221, 179],
];
export const PASTEL_NAMES = ['Lavender', 'Lime', 'Cream', 'Rose', 'Periwinkle', 'Steel', 'Mint', 'Sky', 'Peach', 'Sage'];

/** One of the pastels, or the colour someone picked themselves (CUSTOM_COLOR in types.ts). */
export function rgbOf(color: number): [number, number, number] {
  if (color >= CUSTOM_COLOR) return [(color >> 16) & 255, (color >> 8) & 255, color & 255];
  return PASTELS[Math.max(0, Math.min(9, color | 0))] ?? PASTELS[0];
}

export const hexOf = (color: number) => `#${rgbOf(color).map((n) => n.toString(16).padStart(2, '0')).join('')}`;

export function pastel(index: number, alpha = 1): string {
  const c = rgbOf(index);
  return alpha >= 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${alpha})`;
}

/** The emoji in a pastel circle (EmojiBadge in Components.swift); dimmed once the task is done or skipped. */
export function EmojiBadge({ emoji, color, size = 30, muted = false }: { emoji: string; color: number; size?: number; muted?: boolean }) {
  const c = rgbOf(color);
  return (
    <span class={`badge ${muted ? 'muted' : ''}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.5), background: muted ? `color-mix(in srgb, rgb(${c.join(',')}) 50%, var(--mute))` : `rgb(${c.join(',')})` }}>
      <span>{emoji}</span>
    </span>
  );
}

/** A to-do item's badge colour, picked from its id the way the iPhone app does. */
export function itemColor(id: string): number {
  let sum = 0;
  for (const ch of id.toUpperCase()) sum += ch.codePointAt(0) ?? 0;
  return sum % PASTELS.length;
}

/** A running session (FocusRing in FocusView.swift): the ring fills as time passes, round the task's emoji. */
export function FocusRing({ size, fraction, emoji, color, resting }: { size: number; fraction: number; emoji: string; color: string; resting: boolean }) {
  const id = useId('fr');
  const done = Math.max(0, Math.min(1, fraction));
  return (
    <svg width={size} height={size} viewBox="-30 -30 260 260" class={`dial fring ${resting ? 'resting' : ''}`} style={{ flex: 'none', overflow: 'visible' }} role="img" aria-label={`${Math.floor(done * 100)} percent done`}>
      <defs>
        <radialGradient id={`${id}g`}>
          <stop offset=".66" stop-color="#9B88F6" stop-opacity=".45" />
          <stop offset="1" stop-color="#9B88F6" stop-opacity="0" />
        </radialGradient>
      </defs>
      {!resting && <circle class="br" cx="100" cy="100" r="128" fill={`url(#${id}g)`} />}
      <circle cx="100" cy="100" r="85" fill="none" stroke="var(--dial-ring)" stroke-width="30" />
      <circle cx="100" cy="100" r="70.5" fill={color} />
      <foreignObject x="40" y="40" width="120" height="120"><div class="femoji">{emoji}</div></foreignObject>
      <circle cx="100" cy="100" r="85" fill="none" stroke="var(--dial-arc)" stroke-width="30" stroke-linecap="round" stroke-dasharray={`${Math.max(0.1, done * 534.07).toFixed(1)} 600`} transform="rotate(-90 100 100)" style={{ transition: 'stroke-dasharray .5s linear' }} />
      <g style={{ transform: `rotate(${(done * 360).toFixed(2)}deg)`, transformOrigin: '100px 100px', transition: 'transform .5s linear' }}>
        <path d="M95 15H105M101 11L105 15L101 19" stroke="#4B38A6" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </g>
    </svg>
  );
}

/** What the ring shows: the task's emoji on its colour, or a planet when there's no task. */
export const focusFace = (f: { taskId?: string; emoji: string; color: number }) => (f.taskId ? { emoji: f.emoji, color: pastel(f.color) } : { emoji: '🪐', color: pastel(0) });
