// A milestone icon on screen. All of them share one animation loop, which rests when nobody can see it.
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { paintIcon, settled, STREAK_ICONS, type StreakIconArt } from './streakIcons';

interface Live {
  icon: StreakIconArt;
  /** When it was unlocked, on the loop's clock. */
  born: number;
  seen: boolean;
  light: boolean;
}

const live = new Map<HTMLCanvasElement, Live>();
const calm = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
const now = () => performance.now() / 1000;
let running = false;
let last = 0;

/** The page behind the icon is light. The trophy and the intro stay night in both modes. */
const onLight = (canvas: HTMLCanvasElement) => document.documentElement.dataset.theme === 'light' && !canvas.closest('.night');

/** Icons that stand still, and how to draw them again when the mode changes. */
const stills = new Map<HTMLCanvasElement, () => void>();
if (typeof MutationObserver === 'function' && typeof document !== 'undefined')
  new MutationObserver(() => {
    for (const [canvas, it] of live) it.light = onLight(canvas);
    for (const paint of stills.values()) paint();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

function frame() {
  if (!live.size) {
    running = false;
    return;
  }
  // In the tray the window still ticks, but nobody is looking.
  if (document.documentElement.hasAttribute('data-asleep')) {
    setTimeout(frame, 1000);
    return;
  }
  const t = now();
  if (t - last > 1 / 50) {
    last = t;
    for (const [canvas, it] of live) if (it.seen) paintIcon(canvas, it.icon, it.icon.still + t, t - it.born, it.light);
  }
  requestAnimationFrame(frame);
}

function start() {
  if (running) return;
  running = true;
  requestAnimationFrame(frame);
}

const eye =
  typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
        for (const e of entries) {
          const it = live.get(e.target as HTMLCanvasElement);
          if (it) it.seen = e.isIntersecting;
        }
      })
    : undefined;

interface Props {
  /** Milestone.palette */
  icon: number;
  /** Width of the whole picture, glow included. */
  size: number;
  /** Locked icons are grey and stand still, so you can see the shape of what's next. */
  locked?: boolean;
  /** Change this to play the unlock animation again. 0 shows the icon already unlocked. */
  play?: number;
}

export function StreakIcon({ icon, size, locked = false, play = 0 }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  const art = STREAK_ICONS[Math.max(0, Math.min(STREAK_ICONS.length - 1, icon))];
  const pixels = Math.round(size * Math.min(2, (typeof devicePixelRatio === 'number' && devicePixelRatio) || 1));
  const still = locked || !!calm?.matches;

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    if (canvas.width !== pixels) canvas.width = canvas.height = pixels;
    const it = live.get(canvas);
    // Draw at once, so nothing blinks when the size changes.
    if (it && !still) paintIcon(canvas, art, art.still + now(), now() - it.born, it.light);
    else paintIcon(canvas, art, art.still, settled(art), onLight(canvas));
    if (!still) return;
    stills.set(canvas, () => paintIcon(canvas, art, art.still, settled(art), onLight(canvas)));
    return () => void stills.delete(canvas);
  }, [art, pixels, still]);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || still) return;
    live.set(canvas, { icon: art, born: play ? now() : now() - settled(art), seen: true, light: onLight(canvas) });
    eye?.observe(canvas);
    start();
    return () => {
      live.delete(canvas);
      eye?.unobserve(canvas);
    };
  }, [art, still, play]);

  return <canvas ref={ref} class={`sicon ${locked ? 'locked' : ''}`} style={{ width: size, height: size }} aria-hidden="true" />;
}
