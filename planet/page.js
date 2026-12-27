// The planet on its own page, for both apps: an iframe on Windows, a web view on the iPhone.
// The app says what to show; the page draws it, lets you turn it, and lets you pick where a probe lands.
// It keeps nothing: what a probe finds goes back to the app, which saves it (docs/game.md).
'use strict';
window.OrbitPlanet = (() => {
  const { dna, Planet, luck, hash, turn } = PlanetMaker, { KINDS, PLACES, PROBES, fits, craft, nameOf } = ProbeFinds, { off, norm } = Shapes;
  const $ = (id) => document.getElementById(id), world = $('world'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  const tell = (msg) => { try { window.webkit?.messageHandlers?.orbit?.postMessage(msg); } catch { /* not on an iPhone */ } if (parent !== window) parent.postMessage({ orbitPlanet: 1, ...msg }, '*'); };

  const now = { word: '', grown: 0, quiet: false, finds: [], still: false };
  let planet = null, broken = false, genes = null, shown = 0, yaw = 0, pitch = 0, push = 0, hold = null, time = 3, last = 0, live = true, dirty = true, rest = 0, easier = 0, slow = 0, frames = 0, since = 0, kept = null, drawn = false;
  const EASIER = [[2, 1], [1.5, 0.75], [1.25, 0.5], [1, 0.35]], still = () => now.still || frozen || calm.matches;
  /** Pictures in a row that took far too long. Without a real graphics card the planet gets simpler at once, and then holds still, so the app around it stays quick. */
  let crawl = 0, frozen = false;
  /** Makes the planet, once its graphics are ready. `waits` is how many are still on their way. */
  let waits = 0;
  const build = () => { if (broken || !genes) return; const mine = ++waits, g = genes; Planet.warm(world, g.form, () => {
    if (mine !== waits) return; waits = 0;
    if (!planet) try { planet = new Planet(world, { detail: 384, mesh: matchMedia('(pointer:coarse)').matches ? 112 : 140 }); planet.thin = EASIER[easier][1]; planet.snap = true; planet.quiet = now.quiet ? 1 : 0; } catch (e) { console.warn(e); planet = null; broken = true; tell({ type: 'failed' }); }
    dirty = true; settle(); last = performance.now(); }); };
  const size = () => { const d = Math.min(EASIER[easier][0], devicePixelRatio || 1), w = Math.round(world.clientWidth * d), h = Math.round(world.clientHeight * d); if (w && h && (world.width !== w || world.height !== h)) { world.width = w; world.height = h; dirty = true; } };

  const mine = () => now.finds, awake = () => now.grown >= 38, young = () => now.grown < 14, key = () => now.word.trim().toLowerCase();
  const take = (list) => list.map((f) => ({ k: f.k, d: f.d, n: f.n, s: f.s, a: f.a || 0, p: f.p, z: f.z ?? -1, at: f.at || 0 })).filter((f) => KINDS[f.k]);
  const settle = () => { if (!planet || !genes || waits) return; planet.finds = mine(); planet.settle(genes); rest = 0; dirty = true; };

  /** What to show. `from` makes it grow there from an earlier age. */
  const show = (o) => {
    now.still = !!o.still; document.documentElement.dataset.theme = o.dark ? 'dark' : 'light';
    if (flight) { kept = o; return; }
    const fresh = o.word !== now.word || !genes; now.word = o.word; now.grown = o.grown;
    const finds = take(o.finds || []), other = JSON.stringify(finds) !== JSON.stringify(mine().map(({ g, wait, ...f }) => f)); if (fresh || other) now.finds = finds;
    if (o.quiet !== now.quiet || fresh) { now.quiet = !!o.quiet; world.classList.toggle('quiet', now.quiet); if (planet) planet.quiet = now.quiet ? 1 : 0; dirty = true; rest = 0; }
    if (fresh) { cancel(); aim = null; near = 0; genes = dna(now.word); shown = o.from ?? now.grown; yaw = o.yaw ?? 0; pitch = 0; document.documentElement.style.setProperty('--air', genes.air.map((x) => Math.round(x * 255)).join(' ')); drawn = false; build(); } else if (o.from !== undefined) shown = o.from;
    if (other && !fresh) settle();
    dirty = true; rest = 0;
  };

  const frame = (t) => {
    requestAnimationFrame(frame); const gap = t - last, dt = Math.min(0.05, gap / 1000 || 0); last = t; if (!planet || !genes || (!live && drawn) || waits) return; // the first picture is drawn even out of sight: the small ones wait for it
   
    follow(dt); const moving = Math.abs(shown - now.grown) > 0.05;
    if (moving) { shown += still() ? now.grown - shown : Math.sign(now.grown - shown) * Math.min(Math.abs(now.grown - shown), dt * Math.max(5, Math.abs(now.grown - shown) * 1.4)); rest = 0; dirty = true; } else { shown = now.grown; rest += dt; }
    if (!still()) time += dt * (now.quiet ? 0.35 : 1); if (spots.length) yaw -= still() ? 0 : dt * (now.quiet ? 0.35 : 1) * genes.spin; if (!hold && !aim) { yaw += push * dt; push *= Math.exp(-dt * 2.4); pitch += (0.12 - pitch) * Math.min(1, dt * 1.2); }
    if (still() && !dirty && !hold && Math.abs(push) < 0.01) return;
    if (dirty || rest < 1) planet.grow(genes, shown, rest < 0.18); if (rest >= 0.18) dirty = false; planet.draw(time, yaw, pitch); place();
    if (!drawn) { drawn = true; tell({ type: 'drawn' }); world.classList.add('here'); }
    crawl = gap > 220 ? crawl + 1 : 0; if (crawl > 2) { crawl = 0; if (easier < 3) { planet.thin = EASIER[easier = 3][1]; size(); } else frozen = true; }
    frames++; if (gap > 400 || moving || flight) { since = t; frames = 0; } else if (t - since > 1500) { const rate = frames * 1000 / (t - since); since = t; frames = 0; slow = rate < 40 ? slow + 1 : 0; if (slow > 1 && easier < 3 && !still()) { slow = 0; planet.thin = EASIER[++easier][1]; size(); } }
  };

  // ---- reading the ground: what's sea, coast, high or flat, and which biome it is
  let book = null;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), toPlanet = (v) => { const R = planet.last.rot; return [0, 1, 2].map((i) => R[i * 3] * v[0] + R[i * 3 + 1] * v[1] + R[i * 3 + 2] * v[2]); };
  const around = (d, w) => Array.from({ length: 8 }, (_, a) => off(d, Math.cos(a * 0.785) * w, Math.sin(a * 0.785) * w));
  const reader = () => {
    const id = genes.word + '/' + genes.type; if (book?.id === id) return book; const h = planet.survey(), land = [], shore = ['land', 'atoll', 'canyon'].includes(genes.form), rough = genes.form === 'land' || genes.form === 'atoll' ? 0.26 : 0.42, some = Array.from({ length: 700 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 700, a = i * 2.39996, s = Math.sqrt(1 - y * y); return [Math.cos(a) * s, y, Math.sin(a) * s]; });
    for (const d of some) { const v = h(d); if (v > 0.02) land.push(v); } land.sort((a, b) => a - b); const hi = land[Math.floor(land.length * 0.82)] ?? 1;
    const read = (d) => { const zone = genes.zones[h.zone(d)]; if (genes.gas) return { place: 'cloud', zone }; const m = h(d), hs = around(d, 0.13).map(h), low = Math.min(...hs, m, ...around(d, 0.06).map(h)), top = Math.max(...hs, m); if (top < -0.012) return { place: 'sea', zone }; if (shore && m > 0.03 && m < 0.30 && low < -0.02) return { place: 'coast', zone }; if (m > hi && m > 0.08) return { place: 'high', zone }; return low > 0.02 && top - low < rough ? { place: 'flat', zone } : null; };
    book = { id, read }; return book;
  };

  // ---- probes: pick a glowing spot, watch it land, and that place changes for good
  let spots = [], aim = null, near = 0, flight = null, last2 = null;
  /** The iPhone app draws the spots itself and hands over the finger that turns the planet: touches are its own there. `told` is where it last heard they are. */
  let own = false, told = '';
  const cancel = () => { spots = []; $('spots').replaceChildren(); };
  const options = (everywhere) => {
    const list = mine(), r = luck([hash(key())[0], list.reduce((a, f) => a + f.n, 0) * 7 + Math.floor(everywhere ? 0 : yaw * 5) + 1]), mix = (l) => l.map((x) => [r(), x]).sort((a, b) => a[0] - b[0]).map((x) => x[1]), has = (k) => list.find((f) => f.k === k), out = [], sky = mix(Object.keys(KINDS).filter((k) => KINDS[k].sky && (has(k)?.n ?? 0) < 3)), seen = (d) => { if (everywhere) return true; const v = planet.project(d).v; return v[2] > 0.48 && v[1] > -0.55 && v[1] < 0.72; }, yours = (k) => 'Your ' + KINDS[k].short.toLowerCase(), hidden = !awake();
    const heaven = (k, x) => ({ k, sky: true, place: 'sky', d: k === 'aurora' ? [0, 1, 0] : toPlanet(norm([x, 0.66, 0.42])), up: has(k), label: has(k) ? yours(k) : PLACES.sky(genes) });
    if (young()) return sky.slice(0, 3).map((k, i) => ({ ...heaven(k, 0), d: toPlanet(norm([[-0.6, 0.62, 0.05][i], [0.35, 0.2, -0.55][i], 0.5])), label: has(k) ? yours(k) : ['Something bright', 'A faint flicker', 'A slow glimmer'][i] }));
    const B = reader(), h = planet.survey(), again = (f) => ({ k: f.k, d: f.d, up: f, place: f.p || 'flat', zone: genes.zones[h.zone(f.d)], label: hidden ? 'Something asleep' : yours(f.k) });
    // Far enough apart on the screen to tap one and not the other, with room for what's written under it.
    const apart = (d, up, dx, dy) => { const a = spotAt(d, up), q = out.map((o) => spotAt(o.d, o.sky)); return everywhere || q.every((b) => Math.abs(a[0] - b[0]) > dx || Math.abs(a[1] - b[1]) > dy); };
    const old = mix(list.filter((f) => !KINDS[f.k].sky && f.n < 3 && seen(f.d))); if (old.length && (everywhere ? r() < 0.42 : r() < 0.75)) out.push(again(old[0]));
    if (sky.length && r() < (everywhere ? 0.20 : 0.36)) { const x = r() < 0.5 ? 0.66 : -0.66, h1 = heaven(sky[0], x); out.push(apart(h1.d, true, 118, 84) ? h1 : heaven(sky[0], -x)); }
    const used = new Set(out.map((o) => o.k)), names = new Set(), near2 = out.filter((o) => !o.sky).map((o) => o.d);
    for (let round = 0; round < 2 && out.length < 3; round++) for (let i = 0; i < 300 && out.length < 3; i++) {
      let d = everywhere ? norm([r() - 0.5, (r() - 0.5) * 0.92, r() - 0.5]) : toPlanet(norm([(r() - 0.5) * 1.5, (r() - 0.42) * 1.15, 0.75])); if (Math.abs(d[1]) > 0.88 || !seen(d)) continue; const p = B.read(d); if (!p) continue; const label = (PLACES[p.place] || (() => p.zone.name))(genes); if (!round && names.has(label)) continue; let a = 0;
      if (p.place === 'coast') { const ring = Array.from({ length: 16 }, (_, q) => [q * 0.3927, h(off(d, Math.cos(q * 0.3927) * 0.11, Math.sin(q * 0.3927) * 0.11))]).sort((x, y) => x[1] - y[1]); a = ring[0][0]; for (let q = 0; q < 12; q++) { const e = off(d, Math.cos(a) * 0.010, Math.sin(a) * 0.010); if (h(e) < 0.045) break; d = e; } } // walk down to the shore, facing the water
      if (list.some((f) => !KINDS[f.k].sky && dist(f.d, d) < 0.17 + 0.62 * Math.max(KINDS[f.k].wide[f.n - 1], 0.08)) || near2.some((q) => dist(q, d) < (everywhere ? 0.26 : 0.50)) || !apart(d, false, round ? 84 : 118, round ? 66 : 84)) continue;
      const k = mix(Object.keys(KINDS).filter((k) => !KINDS[k].sky && !has(k) && !used.has(k) && fits(k, p.place, p.zone, genes)))[0]; if (!k) continue; used.add(k); names.add(label); near2.push(d); out.push({ k, d, a, place: p.place, zone: p.zone, label: hidden ? ['Bare ground', 'A quiet crater', 'Open rock'][out.length] || 'Bare ground' : label }); }
    if (!out.length && old.length) out.push(again(old[0])); if (!out.length && sky.length) out.push(heaven(sky[0], 0.6)); return out;
  };
  const spotAt = (d, sky) => { const q = planet.project(d, sky ? (young() ? 1.2 : 0.28) : 0.015), W = world.clientWidth, H = world.clientHeight; return [Math.max(66, Math.min(W - 66, q.x * W)), Math.max(30, Math.min(H - 76, q.y * H)), q.z]; };
  /** Puts the spots where they are on the screen now, and says whether any can be seen. */
  const place = () => {
    const at = spots.map((s) => { const [x, y, z] = spotAt(s.d, s.sky); return s.sky || z > 0.14 ? [+x.toFixed(1), +y.toFixed(1)] : null; });
    if (!own) spots.forEach((s, i) => { s.el.style.visibility = at[i] ? '' : 'hidden'; if (at[i]) s.el.style.transform = `translate(${at[i][0]}px,${at[i][1]}px)`; });
    else if (spots.length && told !== JSON.stringify(at)) { told = JSON.stringify(at); tell({ type: 'places', at }); }
    return at.some(Boolean);
  };
  // Turn the planet so a spot sits at the front, seen a little from the side.
  const facing = (d, tilt) => { let best = -9, a = 0, b = 0; for (let i = 0; i < 120; i++) for (let j = -14; j <= 16; j++) { const R = turn(j / 10, tilt, i / 120 * 2 * Math.PI), v = [0, 1, 2].map((k) => R[k] * d[0] + R[3 + k] * d[1] + R[6 + k] * d[2]), q = v[2] * 0.5 - Math.abs(v[1] - 0.60) * 1.2 - Math.abs(v[0]) - Math.abs(j) * 0.006; if (q > best) { best = q; a = i / 120 * 2 * Math.PI; b = j / 10; } } return [a, b]; };
  const look = (d, secs, zoom = 0.44, high = 0.05, room = 0) => { const [a, b] = facing(d, genes.tilt); aim = { d, a, b, zoom, high, room, left: secs }; push = 0; dirty = true; if (still()) { yaw = a - time * genes.spin; pitch = b; near = 1; } };
  const follow = (dt) => {
    if (aim) { const k = 1 - Math.exp(-dt * 3), want = aim.a - time * genes.spin; if (!aim.free) { yaw += (((want - yaw) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI) * k - Math.PI * k; pitch += (aim.b - pitch) * k; } near += (1 - near) * k; aim.left -= dt; last2 = aim; if (!flight && aim.left <= 0 && !still()) aim = null; dirty = true; } else if (near > 0.002) { near *= Math.exp(-dt * 2.6); dirty = true; } else near = 0;
    const A = aim || last2; if (A && near > 0 && planet.last) { const q = planet.project(A.d, 0.02 + (A.high ?? 0.05)), bx = q.x * 2 - 1 - planet.shift[0], by = 1 - q.y * 2 - planet.shift[1]; planet.zoom = 1 + (A.zoom - 1) * near; planet.shift = A.free ? [0, 0] : [-bx * near, (-0.10 - by) * near]; planet.focus = { d: A.d, k: A.free ? 0 : near, room: A.room }; } else { planet.zoom = 1; planet.shift = [0, 0]; planet.focus = null; }
    if (flight) { flight.t += dt; planet.flight = flight; if (flight.t > 2.55 && !flight.done) { flight.done = true; arrive(flight.spot); } if (flight.t > 3.6) { flight = null; tell({ type: 'free' }); if (kept) { const o = kept; kept = null; show(o); } } dirty = true; } else planet.flight = null;
    for (const f of planet.finds) if (f.g !== undefined && f.g !== f.n) { f.wait = (f.wait ?? 0) - dt; if (f.wait > 0) continue; f.g = Math.min(f.n, f.g + dt / 1.25); if (f.g >= f.n) { delete f.g; delete f.wait; } rest = 0; dirty = true; }
  };
  /** What a spot will bring: kept by the app the moment it's picked, so nothing is lost if the app closes on the way. */
  const findOf = (s) => ({ k: s.k, d: s.d.map((v) => +v.toFixed(4)), s: hash(key() + s.k)[0], a: +(s.a || 0).toFixed(3), p: s.place, z: s.zone ? genes.zones.indexOf(s.zone) : -1 });
  const add = (s) => { const list = mine(); let f = list.find((x) => x.k === s.k); if (f) { f.g = f.g ?? f.n; f.n = Math.min(3, f.n + 1); } else { f = { ...findOf(s), n: 1, g: 0 }; list.push(f); } f.at = list.reduce((a, x) => Math.max(a, x.at || 0), 0) + 1; if (still()) delete f.g; else f.wait = 0; return f; };
  const arrive = (s) => { const had = !!s.up, f = add(s); settle(); const asleep = !s.sky && !awake(); tell({ type: 'landed', name: asleep ? 'Something is asleep here' : nameOf(f), grew: had && !asleep, asleep, craft: PROBES[s.probe] }); };
  const launch = (s) => {
    if (!spots.includes(s)) return; // one tap, one probe
    cancel(); s.probe = craft(s.place, s.zone?.tags); const K = KINDS[s.k]; tell({ type: 'picked', find: findOf(s), craft: PROBES[s.probe] });
    if (still()) { if (!s.sky) look(s.d, 9, K.up ? 0.44 : 0.36, K.up, K.wide[(s.up?.n || 0)] + 0.05); arrive(s); tell({ type: 'free' }); return; }
    if (s.sky) aim = { d: s.d, free: true, zoom: 1.12, left: 4.5 }; else look(s.d, 8, K.up ? 0.44 : 0.36, K.up, K.wide[Math.min(2, s.up?.n || 0)] + 0.05); flight = { d: s.d, t: -0.35, sky: s.sky, spot: s, probe: s.probe }; dirty = true;
  };
  /** A tap goes by the finger itself, so it counts even when the page is busy moving the planet. */
  const press = (b, go) => {
    let at = null;
    b.onpointerdown = (e) => { at = e.button ? null : [e.clientX, e.clientY]; };
    b.onpointercancel = () => { at = null; };
    b.onpointerup = (e) => { if (at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) < 30) go(); at = null; };
    b.onclick = go; // the keyboard, VoiceOver and Narrator
  };
  /** Shows up to three glowing spots to choose from. */
  const probe = () => {
    if (!planet || !genes || flight || waits || !planet.last) return tell({ type: 'spots', labels: [] }); if (spots.length) return tell({ type: 'spots', labels: spots.map((s) => s.label) }); aim = null;
    const go = () => {
      spots = options(false); if (!spots.length) spots = options(true).slice(0, 1); tell({ type: 'spots', labels: spots.map((s) => s.label) });
      if (!own) $('spots').replaceChildren(...spots.map((s, i) => { const b = document.createElement('button'), t = document.createElement('span'); b.type = 'button'; b.className = 'spot'; b.id = 's' + i; t.textContent = s.label; b.append(document.createElement('i'), t); press(b, () => launch(s)); s.el = b; return b; }));
      told = ''; dirty = true; if (!place() && spots.length) look(spots[0].d, 4, 0.9);
    };
    if (near > 0.05) { near = 0; setTimeout(go, 60); } else go();
  };

  /** A small still picture of another planet, for the list. With `look`, a close one of something that was found on it. */
  const closeUp = (p, g, f) => {
    // As close as the camera gets, and from that only the middle.
    const K = KINDS[f.k], [a, b] = facing(f.d, g.tilt), yaw = a - 3 * g.spin, up = K.up || 0, flies = !K.wide[f.n - 1] && up > 0; p.zoom = 0.31 + (flies ? 0.35 * up : 0); p.shift = [0, 0]; p.focus = null; p.draw(3, yaw, b); const q = p.project(f.d, 0.03 + (flies ? up : up * (0.75 + 0.25 * f.n)));
    p.shift = [1 - q.x * 2, q.y * 2 - 1]; p.focus = flies ? null : { d: f.d, k: 1, room: K.wide[f.n - 1] + 0.05 }; p.draw(3, yaw, b); p.zoom = 1; p.shift = [0, 0]; p.focus = null;
    const W = p.canvas.width, cut = W * Math.max(0.34, Math.min(0.80, 3.4 * Math.max(K.wide[f.n - 1] || 0.07 + 0.03 * f.n, flies ? 0 : up * (0.85 + 0.25 * f.n)))), out = document.createElement('canvas'); out.width = out.height = 176; out.getContext('2d').drawImage(p.canvas, (W - cut) / 2, (W - cut) / 2, cut, cut, 0, 0, 176, 176); return out;
  };
  let small = null; const pictures = [];
  const paper = document.createElement('canvas');
  const picture = () => { const o = pictures[0]; if (!o) return; if (waits || (genes && !drawn && !broken)) return setTimeout(picture, 60); if (!small) paper.width = paper.height = o.size || 240; Planet.warm(paper, dna(o.word).form, () => { pictures.shift(); paint(o); if (pictures.length) setTimeout(picture, 30); }); };
  const paint = (o) => { try { if (!small) { small = new Planet(paper, { detail: 192, mesh: 72, lush: 0.75 }); small.snap = true; } const g = dna(o.word), what = JSON.stringify([o.word, o.grown, o.finds]); small.quiet = o.quiet ? 1 : 0; if (small.what !== what) { small.what = what; small.finds = take(o.finds || []); small.settle(g); small.grow(g, o.grown); } const f = o.look && small.finds.find((x) => x.k === o.look); let drawn = small.canvas; if (f && !KINDS[f.k].sky) drawn = closeUp(small, g, f); else small.draw(3, 0, 0.12); tell({ type: 'picture', id: o.id, data: drawn.toDataURL('image/png') }); } catch (e) { console.warn(e); tell({ type: 'picture', id: o.id, data: '' }); } };

  world.onpointerdown = (e) => { if (flight) return; aim = null; hold = { x: e.clientX, y: e.clientY }; push = 0; world.setPointerCapture(e.pointerId); };
  const turnBy = (dx) => { const x = dx / world.clientHeight * 3.2; yaw += x; push = push * 0.6 + x * 60 * 0.4; dirty = true; };
  world.onpointermove = (e) => { if (!hold) return; const y = (e.clientY - hold.y) / world.clientHeight * 2; turnBy(e.clientX - hold.x); hold = { x: e.clientX, y: e.clientY }; if (e.pointerType === 'mouse') pitch = Math.max(-1.1, Math.min(1.1, pitch + y)); dirty = true; };
  world.onpointerup = world.onpointercancel = () => { hold = null; };
  world.onkeydown = (e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { push = k * 1.6; if (still()) { yaw += k * 0.3; push = 0; } dirty = true; e.preventDefault(); } };
  world.addEventListener('webglcontextlost', (e) => { e.preventDefault(); planet = null; world.begun = null; }); world.addEventListener('webglcontextrestored', () => { drawn = false; build(); });
  addEventListener('resize', size); new ResizeObserver(size).observe(world); document.addEventListener('visibilitychange', () => { last = performance.now(); });
  size(); requestAnimationFrame(frame); setTimeout(() => { broken = !document.createElement('canvas').getContext('webgl2'); tell({ type: broken ? 'failed' : 'ready' }); }, 0);

  return {
    show, probe, cancel: () => { cancel(); dirty = true; },
    /** Flies to something that was found. */
    look: (k) => { const f = mine().find((x) => x.k === k), K = f && KINDS[f.k]; if (!K || flight) return; cancel(); if (K.sky) { aim = null; dirty = true; } else look(f.d, 6, K.up ? 0.44 : 0.36, K.up, K.wide[f.n - 1] + 0.05); },
    back: () => { aim = null; },
    /** For an app that takes the touches itself: it draws the spots (`places` says where), and passes on how far a finger turns the planet. */
    native: () => { own = true; },
    grab: (on) => { if (on && !flight) { aim = null; push = 0; hold = {}; } else hold = null; },
    turn: (dx) => { if (hold && !flight) turnBy(dx); },
    pause: (on) => { live = !on; last = performance.now(); since = last; frames = 0; dirty = true; },
    picture: (o) => { pictures.push(o); if (pictures.length === 1) setTimeout(picture, 0); },
    get easier() { return easier; }, get broken() { return broken; }, get flying() { return !!flight; }, spots: () => spots, tap: (i) => spots[i] && launch(spots[i]),
  };
})();
