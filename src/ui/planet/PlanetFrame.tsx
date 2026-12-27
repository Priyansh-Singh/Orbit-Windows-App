// The 3D planet (public/planet.html), the same page the iPhone app shows in a web view.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Find, PlanetView } from '../../game/rules';

export interface PlanetApi {
  show(o: { word: string; grown: number; finds: Find[]; quiet: boolean; dark: boolean; from?: number }): void;
  probe(): void;
  cancel(): void;
  look(kind: string): void;
  back(): void;
  pause(on: boolean): void;
  picture(o: { id: string; word: string; grown: number; finds: Find[]; quiet: boolean; size: number; look?: string }): void;
}
export type PlanetMessage =
  | { type: 'ready' | 'drawn' | 'failed' | 'free' }
  | { type: 'spots'; labels: string[] }
  | { type: 'picked'; find: Record<string, unknown>; craft: string }
  | { type: 'landed'; name: string; grew: boolean; asleep: boolean; craft: string }
  | { type: 'picture'; id: string; data: string };

const isDark = () => document.documentElement.dataset.theme !== 'light';

/** Small pictures of planets, drawn once each. */
const pictures = new Map<string, string>();
const waiting = new Map<string, (() => void)[]>();
let painter: PlanetApi | null = null;
const pictureKey = (p: PlanetView) => [p.word, Math.round(p.grown), p.finds.reduce((n, f) => n + f.n, 0), p.quiet ? 'q' : ''].join('|');

export function PlanetFrame({ planet, from, api, onMessage }: { planet: PlanetView; from?: number; api: { current: PlanetApi | null }; onMessage: (m: PlanetMessage) => void }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [failed, setFailed] = useState(false);
  const [here, setHere] = useState(false);
  const latest = useRef({ planet, onMessage, from });
  latest.current = { planet, onMessage, from };
  const show = (grownFrom?: number) => {
    const p = latest.current.planet;
    api.current?.show({ word: p.word, grown: p.grown, finds: p.finds, quiet: p.quiet, dark: isDark(), ...(grownFrom !== undefined ? { from: grownFrom } : {}) });
  };

  useEffect(() => {
    const hear = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.orbitPlanet) return;
      const m = e.data as PlanetMessage;
      if (m.type === 'ready') {
        painter = api.current = (frame.current!.contentWindow as unknown as { OrbitPlanet: PlanetApi }).OrbitPlanet;
        show(latest.current.from);
        for (const list of waiting.values()) for (const go of list) go();
      } else if (m.type === 'failed') setFailed(true);
      else if (m.type === 'drawn') setHere(true);
      else if (m.type === 'picture') {
        if (m.data) pictures.set(m.id, m.data);
        waiting.delete(m.id);
        window.dispatchEvent(new CustomEvent('orbit-picture', { detail: m.id }));
        return;
      }
      latest.current.onMessage(m);
    };
    window.addEventListener('message', hear);
    return () => {
      window.removeEventListener('message', hear);
      painter = api.current = null;
    };
  }, []);
  useEffect(() => show(), [planet.word, planet.grown, planet.quiet, JSON.stringify(planet.finds), isDark()]);

  return (
    <>
      <iframe ref={frame} class={`pframe ${here ? 'here' : ''}`} src="planet.html" title="Your planet" />
      {!here && !failed && <div class="pwait" role="status"><i /><span>Coming into view…</span></div>}
      {failed && <div class="pnone">This PC can't draw the planet. It keeps growing all the same.</div>}
    </>
  );
}

/** A planet as a small still picture, or a close one of something that was found on it. */
export function PlanetPicture({ planet, size, look }: { planet: PlanetView; size: number; look?: Find }) {
  const key = look ? `${planet.word}|${Math.round(planet.grown / 10)}|${look.k}${look.n}` : pictureKey(planet);
  const [, redraw] = useState(0);
  useEffect(() => {
    if (pictures.has(key)) return;
    const seen = (e: Event) => (e as CustomEvent).detail === key && redraw((n) => n + 1);
    window.addEventListener('orbit-picture', seen);
    const go = () => painter?.picture({ id: key, word: planet.word, grown: planet.grown, finds: planet.finds, quiet: planet.quiet, size: 240, ...(look ? { look: look.k } : {}) });
    if (!waiting.has(key)) {
      waiting.set(key, [go]);
      go();
    }
    return () => window.removeEventListener('orbit-picture', seen);
  }, [key]);
  const src = pictures.get(key);
  return <span class={`ppic ${planet.quiet || planet.state === 'asleep' ? 'quiet' : ''}`} style={{ width: size, height: size }}>{src ? <img src={src} alt="" width={size} height={size} /> : null}</span>;
}
