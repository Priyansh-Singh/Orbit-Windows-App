// The eight milestone icons. Each one is a plain function of time, drawn in a box from -BOX to BOX:
//   draw(c, t, a, px)   t = seconds, a = seconds since it was unlocked, px = one screen pixel in box units.
// Nothing is kept between frames. The iPhone app draws the same maths (StreakIcons.swift).
//
// At night the icons are made of light: every glow adds to what's behind it. On a white page there's nothing left to add,
// so by day they're painted in deeper colours instead. `ink(night, day)` picks the colour for the page that's showing.

type Ctx = CanvasRenderingContext2D;
type Pt = [number, number];
type Stop = [number, string];

const TAU = Math.PI * 2,
  { sin, cos, pow, floor, abs, max, min, sqrt, PI } = Math;
const BOX = 1.55;
const clamp = (x: number, a = 0, b = 1) => min(b, max(a, x));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const fr = (x: number) => x - floor(x);
const ss = (a: number, b: number, x: number) => {
  x = clamp((x - a) / (b - a));
  return x * x * (3 - 2 * x);
};
const out = (x: number) => 1 - pow(1 - clamp(x), 3);
const back = (x: number) => {
  x = clamp(x) - 1;
  return 1 + 2.7 * x * x * x + 1.7 * x * x;
};
const hash = (i: number, k = 0) => fr(sin(i * 127.1 + k * 311.7 + 1.3) * 43758.5453);
const noise = (x: number, k = 0) => {
  const i = floor(x),
    f = x - i;
  return mix(hash(i, k), hash(i + 1, k), f * f * (3 - 2 * f));
};
const small = (px: number) => px > 0.03;
/** Set by paintIcon for the picture it's drawing. */
let day = false;
const ink = <T>(night: T, byDay: T): T => (day ? byDay : night);

// Soft round light, cached per colour.
const dots: Record<string, HTMLCanvasElement> = {};
function dot(c: Ctx, x: number, y: number, r: number, rgb: string, a: number) {
  if (a <= 0.004 || r <= 0) return;
  let s = dots[rgb];
  if (!s) {
    s = dots[rgb] = document.createElement('canvas');
    s.width = s.height = 128;
    const g = s.getContext('2d')!,
      d = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 10; i++) d.addColorStop(i / 10, `rgba(${rgb},${pow(1 - i / 10, 2.2).toFixed(3)})`);
    g.fillStyle = d;
    g.fillRect(0, 0, 128, 128);
  }
  c.globalAlpha = min(1, a);
  c.drawImage(s, x - r, y - r, r * 2, r * 2);
  c.globalAlpha = 1;
}
const lin = (c: Ctx, x0: number, y0: number, x1: number, y1: number, ...st: Stop[]) => {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  st.forEach(([o, k]) => g.addColorStop(o, k));
  return g;
};
const rad = (c: Ctx, x: number, y: number, r0: number, r1: number, ...st: Stop[]) => {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  st.forEach(([o, k]) => g.addColorStop(o, k));
  return g;
};
function star4(c: Ctx, x: number, y: number, r: number, w = 0.16, rot = 0) {
  c.beginPath();
  for (let k = 0; k < 4; k++) {
    const a = rot + (k * PI) / 2,
      b = a + PI / 4;
    const X = x + cos(a) * r,
      Y = y + sin(a) * r,
      n = a + PI / 2;
    if (!k) c.moveTo(X, Y);
    c.quadraticCurveTo(x + cos(b) * r * w, y + sin(b) * r * w, x + cos(n) * r, y + sin(n) * r);
  }
  c.closePath();
  c.fill();
}
function smooth(c: Ctx, p: Pt[], start = true) {
  if (start) c.moveTo(p[0][0], p[0][1]);
  for (let i = 1; i < p.length - 1; i++) c.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
  c.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
}
const add = (c: Ctx) => {
  c.globalCompositeOperation = day ? 'source-over' : 'lighter';
};
const over = (c: Ctx) => {
  c.globalCompositeOperation = 'source-over';
};
function twinkles(c: Ctx, t: number, list: [number, number, number][], rgb: string, a = 1) {
  add(c);
  list.forEach(([x, y, r], i) => {
    const k = pow(0.5 + 0.5 * sin(t * 1.7 + i * 2.4), 2) * a;
    c.globalAlpha = k;
    c.fillStyle = `rgb(${rgb})`;
    star4(c, x, y, r * (0.6 + 0.4 * k));
    c.globalAlpha = 1;
  });
  over(c);
}

// 1 day. A cut crystal star, struck like a match.
function spark(c: Ctx, t: number, a: number, px: number) {
  const e = back(a / 0.55),
    flick = noise(t * 9, 1),
    beat = pow(0.5 + 0.5 * sin(t * 2.4), 4),
    burst = 1 - ss(0, 1.1, a);
  add(c);
  dot(c, 0, 0, 1.35 + burst, '132,108,255', (0.42 + 0.22 * beat + burst * 0.6) * min(1, e) * ink(1, 0.8));
  const n = small(px) ? 12 : 20;
  c.lineCap = 'round';
  for (let i = 0; i < n * (1 + burst); i++) {
    const life = 0.6 + hash(i, 1) * 0.8,
      q = t / life + hash(i, 2),
      p = fr(q),
      id = i + floor(q) * 37;
    const an = TAU * hash(id, 3),
      len = 0.75 + 0.6 * hash(id, 4),
      r = 0.24 + out(p) * len,
      f = (1 - p) * min(1, a * 3);
    const x = cos(an),
      y = sin(an),
      tail = 0.34 * (1 - p) + 0.05;
    c.strokeStyle = `rgba(${hash(id, 5) > 0.45 ? ink('205,192,255', '122,96,236') : ink('255,240,214', '246,160,40')},${f})`;
    c.lineWidth = max(0.022, px * 1.1);
    c.beginPath();
    c.moveTo(x * (r - tail), y * (r - tail));
    c.lineTo(x * r, y * r);
    c.stroke();
    if (p > 0.2) {
      c.fillStyle = c.strokeStyle;
      star4(c, x * r, y * r, (0.05 + 0.07 * hash(id, 6)) * (0.5 + f), 0.14, an);
    }
  }
  over(c);
  c.save();
  c.rotate(sin(t * 0.8) * 0.09 + (1 - e) * 2.4);
  const S = e * (0.97 + 0.05 * beat + 0.03 * flick);
  c.scale(S, S);
  const arms = (R: number, W: number, off: number, tone: string[]) => {
    for (let k = 0; k < 4; k++)
      for (const s of [-1, 1]) {
        const an = off + (k * PI) / 2 - PI / 2,
          L = R * (k % 2 ? 0.8 : 1),
          b = an + (s * PI) / 4;
        const lit = 0.5 + 0.5 * cos(an + s * 0.8 + 2.2 + sin(t * 1.2) * 0.5);
        c.fillStyle = lin(c, 0, 0, cos(an) * L, sin(an) * L, [0, tone[lit > 0.5 ? 0 : 1]], [0.25, tone[lit > 0.5 ? 0 : 1]], [1, tone[lit > 0.5 ? 2 : 3]]);
        c.beginPath();
        c.moveTo(0, 0);
        c.lineTo(cos(b) * W, sin(b) * W);
        c.quadraticCurveTo(cos(an) * L * 0.3 + cos(b) * W * 0.4, sin(an) * L * 0.3 + sin(b) * W * 0.4, cos(an) * L, sin(an) * L);
        c.closePath();
        c.fill();
      }
  };
  arms(0.62, 0.2, PI / 4, ink(['#a48ffb', '#6a50dc', '#8f78f5', '#4a36b0'], ['#7a5df0', '#452ab4', '#6a4ce6', '#301c84']));
  arms(1.2, 0.3, 0, ink(['#f1ecff', '#9d86f8', '#d4caff', '#6a4fe0'], ['#b3a0ff', '#5636d2', '#7f62f6', '#35209a']));
  c.restore();
  add(c);
  dot(c, 0, 0, (0.2 + 0.06 * beat + 0.5 * burst) * e, '255,255,255', 0.8 + 0.2 * flick);
  dot(c, 0, 0, 0.6 * e, ink('170,150,255', '255,255,255'), (0.3 + 0.3 * beat) * ink(1, 0.5) + burst);
  over(c);
}

// 3 days. A coal that has caught.
function tongue(c: Ctx, x: number, y: number, w: number, h: number, t: number, k: number) {
  const L: Pt[] = [],
    R: Pt[] = [],
    N = 12;
  for (let i = 0; i <= N; i++) {
    const v = i / N,
      wd = w * pow(v + 0.02, 0.42) * pow(1 - v, 0.95) * 1.75;
    const cx = x + (sin(v * 3.4 - t * 4.6 + k) * 0.13 * v + sin(v * 8 - t * 8.3 + k * 2) * 0.045 * v) * h;
    L.push([cx - wd, y - h * v]);
    R.unshift([cx + wd, y - h * v]);
  }
  c.beginPath();
  smooth(c, L);
  smooth(c, R, false);
  c.closePath();
  c.fill();
}
const COAL: Pt[] = [
  [-0.7, 0.02],
  [-0.56, -0.27],
  [-0.24, -0.4],
  [0.12, -0.35],
  [0.45, -0.38],
  [0.72, -0.1],
  [0.66, 0.2],
  [0.34, 0.4],
  [-0.1, 0.44],
  [-0.52, 0.32],
];
const CRACKS: Pt[][] = [
  [
    [-0.62, -0.02],
    [-0.34, 0.03],
    [-0.16, -0.1],
    [0.05, 0.02],
    [0.3, -0.06],
    [0.64, 0.04],
  ],
  [
    [-0.16, -0.1],
    [-0.24, -0.36],
  ],
  [
    [0.05, 0.02],
    [0.0, 0.2],
    [0.1, 0.4],
  ],
  [
    [0.3, -0.06],
    [0.42, -0.34],
  ],
  [
    [-0.34, 0.03],
    [-0.42, 0.28],
  ],
  [
    [0.0, 0.2],
    [0.36, 0.24],
    [0.5, 0.28],
  ],
];
function ember(c: Ctx, t: number, a: number, px: number) {
  const heat = ss(0, 0.7, a),
    e = back((a - 0.45) / 0.8) * Number(a > 0.45),
    surge = 0.9 + 0.2 * noise(t * 1.6, 4),
    Y = 0.72;
  add(c);
  dot(c, 0, 0.15, 1.5, ink('255,92,40', '255,132,70'), (0.3 + 0.15 * noise(t * 5, 2)) * heat);
  dot(c, 0, 0.6, 1.1, ink('255,60,60', '255,110,80'), 0.4 * heat);
  over(c);
  if (e > 0.01) {
    const H = e * surge,
      base = Y + 0.1;
    const F = (x: number, w: number, h: number, k: number, ...cs: Stop[]) => {
      c.fillStyle = lin(c, 0, base, 0, base - h * H, ...cs);
      tongue(c, x, base, w, h * H, t, k);
    };
    F(-0.34, 0.27, 1.3, 1, [0, '#ff7a2f'], [0.5, '#f0432f'], [1, 'rgba(168,24,60,.25)']);
    F(0.36, 0.26, 1.42, 4, [0, '#ff7a2f'], [0.5, '#f0432f'], [1, 'rgba(168,24,60,.25)']);
    F(0.0, 0.47, 2.05, 2.2, [0, '#ff8b32'], [0.45, '#ff5a2c'], [0.8, '#e0304a'], [1, 'rgba(190,30,90,.3)']);
    F(-0.05, 0.34, 1.5, 2.9, [0, '#ffc04a'], [0.6, '#ff8a30'], [1, 'rgba(255,100,40,.5)']);
    F(0.05, 0.22, 1.02, 3.6, [0, '#fff3c4'], [0.6, '#ffd65c'], [1, 'rgba(255,190,70,.6)']);
  }
  c.save();
  c.translate(0, Y);
  const mid: Pt = [0.02, 0.02];
  COAL.forEach((p, i) => {
    const q = COAL[(i + 1) % COAL.length],
      up = clamp(0.5 - (p[1] + q[1]) * 0.9),
      h = hash(i, 8) * 0.12;
    const k = clamp(up * 0.75 + h),
      hot = heat * (0.55 + 0.3 * up);
    c.fillStyle = `rgb(${mix(28, 74 + 92 * hot, k) | 0},${mix(18, 34 + 22 * hot, k) | 0},${mix(22, 36, k) | 0})`;
    c.beginPath();
    c.moveTo(...mid);
    c.lineTo(...p);
    c.lineTo(...q);
    c.closePath();
    c.fill();
    c.strokeStyle = c.fillStyle;
    c.lineWidth = 0.012;
    c.stroke();
  });
  add(c);
  c.lineJoin = c.lineCap = 'round';
  CRACKS.forEach((l, i) => {
    const g = heat * (0.55 + 0.45 * noise(t * 2.2 + i * 3, 6));
    for (const [w, col] of [
      [0.13, `rgba(255,70,20,${0.32 * g})`],
      [0.055, `rgba(255,140,40,${0.9 * g})`],
      [0.02, `rgba(255,240,190,${g})`],
    ] as [number, string][]) {
      c.strokeStyle = col;
      c.lineWidth = max(w, px * 0.9);
      c.beginPath();
      l.forEach((p, k) => (k ? c.lineTo(...p) : c.moveTo(...p)));
      c.stroke();
    }
  });
  c.restore();
  const n = small(px) ? 7 : 16;
  for (let i = 0; i < n; i++) {
    const life = 1.5 + hash(i, 1) * 1.6,
      p = fr(t / life + hash(i, 2)),
      x = (hash(i, 3) - 0.5) * 1.1 + sin(t * 2 + i * 1.9) * 0.14 * p,
      y = 0.45 - p * 1.85;
    const f = min(1, p * 5) * (1 - p) * e;
    dot(c, x, y, 0.13, '255,120,40', 0.6 * f);
    dot(c, x, y, max(0.05, px * 2), ink('255,226,160', '240,84,20'), 1.2 * f);
  }
  over(c);
}

// 7 days. The moon climbs out of the sea and runs through its phases.
const CRATERS = [
  [0.28, -0.3, 0.17],
  [-0.2, -0.42, 0.1],
  [-0.36, 0.02, 0.2],
  [0.12, 0.12, 0.12],
  [0.45, 0.14, 0.09],
  [-0.05, 0.42, 0.15],
  [0.02, -0.12, 0.06],
  [-0.5, -0.32, 0.07],
  [0.36, 0.42, 0.08],
];
function moonrise(c: Ctx, t: number, a: number, px: number) {
  const e = out(a / 1.7),
    R = 0.86,
    sea = 0.6,
    my = mix(sea + R + 0.1, -0.16, e) + sin(t * 0.9) * 0.025,
    ph = 0.5 + 0.34 * sin(t * 0.5 - 0.3);
  const full = 1 - abs(ph - 0.5) / 0.5;
  add(c);
  dot(c, 0, my, 1.55, '120,152,255', (0.32 + 0.28 * full) * e * ink(1, 0.75));
  over(c);
  twinkles(
    c,
    t,
    small(px)
      ? [
          [-1.12, -0.86, 0.16],
          [1.14, -0.62, 0.13],
        ]
      : [
          [-1.12, -0.9, 0.15],
          [1.16, -0.66, 0.12],
          [0.94, -1.14, 0.08],
          [-1.24, -0.12, 0.08],
          [1.26, 0.12, 0.07],
          [-0.72, -1.24, 0.07],
        ],
    ink('214,226,255', '96,124,222'),
    e,
  );
  c.save();
  c.beginPath();
  c.rect(-2, -2, 4, 2 + sea);
  c.clip();
  c.translate(0, my);
  c.rotate(-0.42);
  c.fillStyle = rad(c, 0.1, 0.1, 0.1, R, [0, ink('#0d1126', '#5470cf')], [0.86, ink('#141a36', '#4661c2')], [1, ink('#2c3768', '#3650ae')]);
  c.beginPath();
  c.arc(0, 0, R, 0, TAU);
  c.fill();
  const k = cos(TAU * ph),
    right = ph < 0.5;
  c.save();
  c.scale(right ? 1 : -1, 1);
  c.beginPath();
  c.arc(0, 0, R, -PI / 2, PI / 2);
  c.ellipse(0, 0, abs(k) * R, R, 0, PI / 2, -PI / 2, k > 0);
  c.closePath();
  c.restore();
  c.save();
  c.clip();
  c.fillStyle = rad(c, -0.2, -0.3, 0.05, 1.5, [0, '#ffffff'], [0.35, ink('#eaf0ff', '#fffaf0')], [0.7, ink('#b9c8f4', '#ffe9b8')], [1, ink('#7f93dc', '#f6c667')]);
  c.fillRect(-1, -1, 2, 2);
  CRATERS.forEach(([x, y, r]) => {
    c.fillStyle = ink('rgba(112,132,200,.42)', 'rgba(222,160,70,.42)');
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
    c.fillStyle = ink('rgba(214,224,255,.75)', 'rgba(255,246,222,.8)');
    c.beginPath();
    c.arc(x + r * 0.16, y + r * 0.18, r * 0.84, 0, TAU);
    c.fill();
    c.fillStyle = ink('rgba(150,168,226,.45)', 'rgba(244,204,130,.45)');
    c.beginPath();
    c.arc(x + r * 0.05, y + r * 0.05, r * 0.68, 0, TAU);
    c.fill();
  });
  c.restore();
  c.rotate(0.42);
  // Clouds crossing the face.
  c.globalAlpha = 1;
  [
    [0.15, 0.2, 0.52],
    [0.62, 0.42, 0.42],
  ].forEach(([o, y, w], i) => {
    const x = mix(-1.35, 1.35, fr(t * (0.04 + i * 0.014) + o)),
      f = ss(1.3, 0.75, abs(x));
    c.fillStyle = lin(
      c,
      x - w,
      0,
      x + w,
      0,
      [0, ink('rgba(30,38,84,0)', 'rgba(168,188,248,0)')],
      [0.3, `rgba(${ink('36,45,98', '168,188,248')},${0.9 * f})`],
      [0.7, `rgba(${ink('36,45,98', '168,188,248')},${0.9 * f})`],
      [1, ink('rgba(30,38,84,0)', 'rgba(168,188,248,0)')],
    );
    c.beginPath();
    c.ellipse(x, y, w, 0.055, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.ellipse(x - w * 0.15, y - 0.06, w * 0.5, 0.06, 0, 0, TAU);
    c.fill();
    c.beginPath();
    c.ellipse(x + w * 0.22, y - 0.035, w * 0.36, 0.045, 0, 0, TAU);
    c.fill();
  });
  c.restore();
  // The path of light on the water.
  add(c);
  dot(c, 0, sea + 0.06, 0.95, '150,180,255', 0.38 * e);
  c.lineCap = 'round';
  const rows = small(px) ? 4 : 7;
  for (let j = 0; j < rows; j++) {
    const v = j / (rows - 1 || 1),
      y = sea + 0.04 + v * 0.74,
      wob = sin(t * 1.9 + j * 1.7),
      W = (0.98 - 0.72 * v) * (0.82 + 0.18 * wob) * e,
      x = sin(t * 1.1 + j * 2.3) * 0.07;
    c.lineWidth = max(mix(0.045, 0.075, v), px);
    c.strokeStyle = `rgba(${j % 2 ? ink('176,196,255', '120,150,244') : ink('236,242,255', '70,100,206')},${mix(0.95, 0.4, v) * (0.75 + 0.25 * wob)})`;
    const gap = 0.12 + 0.09 * sin(t * 1.4 + j * 3.1),
      cut = (hash(j, 3) - 0.5) * 0.9 * W;
    c.beginPath();
    c.moveTo(x - W, y);
    if (j && W > 0.3) {
      c.lineTo(x + cut - gap, y);
      c.moveTo(x + cut + gap, y);
    }
    c.lineTo(x + W, y);
    c.stroke();
  }
  over(c);
}

// 14 days. A comet at full speed, with both of its tails.
function comet(c: Ctx, t: number, a: number, px: number) {
  const e = out(a / 0.9),
    surge = pow(0.5 + 0.5 * sin(t * 0.95), 6),
    v = 1 + surge * 0.6;
  c.save();
  c.rotate(-PI / 4);
  add(c);
  c.lineCap = 'round';
  for (let i = 0; i < (small(px) ? 4 : 9); i++) {
    const p = fr(t * (0.7 + hash(i, 1) * 0.7) + hash(i, 2)),
      x = mix(-1.4, 1.5, p),
      y = (hash(i, 3) - 0.5) * 2.1,
      r = sqrt(x * x + y * y);
    c.strokeStyle = `rgba(${ink('170,215,255', '60,150,214')},${0.5 * ss(1.5, 0.9, r) * e})`;
    c.lineWidth = max(0.014, px * 0.8);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 0.28 + 0.2 * surge, y);
    c.stroke();
  }
  c.translate(mix(2.6, -0.82, e) + sin(t * 13) * 0.008 * v, sin(t * 1.7) * 0.03);
  const L = 2.25 * e;
  dot(c, 0.25, 0, 1.15, '60,190,235', ink(0.5, 0.34));
  dot(c, 0.9, 0, 0.95, '70,110,255', ink(0.28, 0.16));
  // Dust tail, broad and curling; then the ion tail, straight and thin. Every edge is held inside the ball's own width (0.37) and narrows from there.
  const hold = (y: number, u: number) => {
    const l = 0.345 * (1 - 0.28 * u);
    return l * Math.tanh(y / l);
  };
  const T = (dy: number, w: number, bend: number, sp: number, k: number, ...cs: Stop[]) => {
    const A: Pt[] = [],
      B: Pt[] = [],
      N = 14;
    for (let i = 0; i <= N; i++) {
      const u = i / N,
        x = u * L,
        cy = dy * (0.25 + u) + bend * u * u + sin(u * 7 - t * sp + k) * 0.075 * u,
        h = w * (1 - u * 0.96) * (0.9 + 0.25 * sin(u * 12 - t * sp * 1.6 + k));
      A.push([x, hold(cy - h, u)]);
      B.unshift([x, hold(cy + h, u)]);
    }
    c.fillStyle = lin(c, 0, 0, L, 0, ...cs);
    c.beginPath();
    smooth(c, A);
    smooth(c, B, false);
    c.closePath();
    c.fill();
  };
  if (L > 0.05) {
    T(0.0, 0.4, 0.14, 5, 0, ...ink<Stop[]>([[0, 'rgba(38,170,196,.75)'], [0.5, 'rgba(38,120,220,.35)'], [1, 'rgba(80,60,220,0)']], [[0, 'rgba(16,140,196,.85)'], [0.5, 'rgba(44,104,224,.55)'], [1, 'rgba(92,70,230,0)']]));
    T(0.16, 0.17, 0.12, 6, 2, ...ink<Stop[]>([[0, 'rgba(80,235,225,.8)'], [0.6, 'rgba(50,170,220,.3)'], [1, 'rgba(40,120,220,0)']], [[0, 'rgba(20,190,206,.9)'], [0.6, 'rgba(24,150,216,.5)'], [1, 'rgba(40,120,220,0)']]));
    T(-0.17, 0.14, -0.08, 7, 4, ...ink<Stop[]>([[0, 'rgba(120,170,255,.8)'], [0.6, 'rgba(120,110,255,.4)'], [1, 'rgba(140,90,255,0)']], [[0, 'rgba(66,120,240,.85)'], [0.6, 'rgba(100,84,240,.55)'], [1, 'rgba(140,90,255,0)']]));
    T(-0.03, 0.2, 0.02, 8, 1, ...ink<Stop[]>([[0, 'rgba(225,255,255,.95)'], [0.45, 'rgba(120,230,255,.5)'], [1, 'rgba(110,150,255,0)']], [[0, 'rgba(214,248,255,.95)'], [0.45, 'rgba(110,214,246,.7)'], [1, 'rgba(110,150,255,0)']]));
  }
  const n = small(px) ? 8 : 26;
  for (let i = 0; i < n; i++) {
    const p = fr(t * (0.45 + 0.5 * hash(i, 1)) * 1.1 + hash(i, 2)),
      x = 0.2 + p * 2.0,
      y = (hash(i, 3) - 0.5) * 0.58 * (1 - 0.25 * p),
      f = (1 - p) * min(1, p * 6) * e;
    c.strokeStyle = `rgba(${hash(i, 4) > 0.5 ? ink('235,255,255', '255,255,255') : ink('150,235,255', '18,120,196')},${f})`;
    c.lineWidth = max(0.026 * (1.2 - p), px);
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 0.09 * v, y + 0.01);
    c.stroke();
  }
  // Bow shock.
  for (let i = 0; i < 3; i++) {
    const r = 0.47 + i * 0.1 + 0.025 * sin(t * 6 + i),
      s = 1.15 - i * 0.18;
    c.strokeStyle = `rgba(${i ? ink('110,215,255', '66,176,232') : ink('225,255,255', '26,140,208')},${(0.75 - i * 0.24) * (0.75 + 0.25 * surge)})`;
    c.lineWidth = max(0.04 - i * 0.01, px * 0.8);
    c.beginPath();
    c.arc(0.04, 0, r, PI - s, PI + s);
    c.stroke();
  }
  over(c);
  c.fillStyle = rad(c, -0.12, -0.06, 0.02, 0.42, [0, '#ffffff'], [0.4, '#d3fbff'], [0.72, '#5fd0ee'], [1, '#1d6fbf']);
  c.beginPath();
  c.arc(0, 0, 0.37, 0, TAU);
  c.fill();
  c.save();
  c.beginPath();
  c.arc(0, 0, 0.37, 0, TAU);
  c.clip();
  c.rotate(t * 1.3);
  c.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const b = i * 1.32,
      d = 0.06 + 0.24 * hash(i, 8);
    c.strokeStyle = i % 2 ? 'rgba(16,92,170,.5)' : 'rgba(255,255,255,.8)';
    c.lineWidth = i % 2 ? 0.05 : 0.026;
    c.beginPath();
    c.arc(0, 0, d + 0.05, b, b + 0.7 + 0.9 * hash(i, 9));
    c.stroke();
  }
  c.restore();
  add(c);
  dot(c, -0.2, 0, 0.5, ink('190,250,255', '255,255,255'), (0.22 + 0.4 * surge) * ink(1, 0.6));
  over(c);
  c.restore();
}

// 30 days. A butterfly nebula: gas pours out of a dying star and new stars light up in it.
const wing = (s: number, q: number, r: number, t: number): Pt => {
  const flare = 0.07 + 1.02 * pow(r, 0.9) * (1 - 0.3 * r * r),
    sw = 0.05 * sin(r * 6 - t * 1.5 + q * 4 + s);
  return [s * r * 1.32 * (1 - 0.16 * q * q * r), (q * flare + sw * r) * 0.98];
};
function nebula(c: Ctx, t: number, a: number, px: number) {
  const e = out((a - 0.15) / 1.5),
    breathe = 1 + 0.035 * sin(t * 0.9),
    lo = small(px);
  c.save();
  c.rotate(-0.5 + 0.05 * sin(t * 0.4));
  c.scale(breathe, breathe);
  add(c);
  dot(c, 0, 0, 1.5, ink('150,60,220', '214,110,232'), 0.3 * e);
  const puffs = lo ? 26 : 60,
    tone = ink(['110,190,255', '128,110,255', '205,80,235', '255,84,160', '255,120,120'], ['74,140,255', '112,84,246', '196,60,224', '244,62,150', '255,112,130']);
  for (let i = 0; i < puffs; i++) {
    const p = fr(t * (0.05 + 0.04 * hash(i, 1)) + hash(i, 2)),
      q = (hash(i, 3) - 0.5) * 1.8,
      [x, y] = wing(i % 2 ? 1 : -1, q, p * e, t);
    const k = min(4, floor(p * 3.6 + abs(q) * 1.4));
    dot(c, x, y, 0.16 + 0.3 * p, tone[k], ink(0.55, 0.62) * min(1, p * 5) * ss(1, 0.6, p));
  }
  c.lineCap = 'round';
  const N = lo ? 7 : 17;
  for (const s of [-1, 1]) {
    const g = rad(
      c,
      0,
      0,
      0.05,
      1.4 * max(0.1, e),
      [0, ink('rgba(235,245,255,.95)', 'rgba(70,96,230,.95)')],
      [0.22, ink('rgba(140,200,255,.7)', 'rgba(96,70,228,.85)')],
      [0.55, ink('rgba(214,110,255,.62)', 'rgba(168,38,206,.8)')],
      [0.84, ink('rgba(255,90,165,.5)', 'rgba(222,34,126,.7)')],
      [1, 'rgba(255,90,140,0)'],
    );
    for (let i = 0; i < N; i++) {
      const q = mix(-1, 1, i / (N - 1)),
        edge = abs(q) > 0.9,
        P: Pt[] = [];
      for (let k = 0; k <= 9; k++) P.push(wing(s, q + 0.05 * sin(k * 0.9 + i * 2 - t * 1.2), (k / 9) * e, t));
      c.strokeStyle = g;
      c.globalAlpha = edge ? 1 : 0.22 + 0.4 * noise(t * 0.8 + i * 1.7, s + 3);
      c.lineWidth = max(edge ? 0.045 : 0.022, px);
      c.beginPath();
      smooth(c, P);
      c.stroke();
    }
    // Bright knots flowing down the streams.
    for (let i = 0; i < (lo ? 5 : 16); i++) {
      const p = fr(t * (0.12 + 0.1 * hash(i, 5)) + hash(i, 6)),
        [x, y] = wing(s, (hash(i, 7) - 0.5) * 1.9, p * e, t);
      c.globalAlpha = 1;
      dot(c, x, y, max(0.055, px * 2), ink('255,235,250', '255,255,255'), 1.1 * min(1, p * 6) * (1 - p));
    }
  }
  c.globalAlpha = 1;
  // Star births.
  for (let i = 0; i < (lo ? 3 : 7); i++) {
    const T = 2.6 + hash(i, 1) * 2,
      q = t / T + hash(i, 2),
      p = fr(q),
      id = i + floor(q) * 11,
      [x, y] = wing(i % 2 ? 1 : -1, (hash(id, 3) - 0.5) * 1.5, 0.35 + 0.5 * hash(id, 4), t);
    const f = ss(0, 0.12, p) * ss(1, 0.45, p) * e;
    if (day) dot(c, x, y, 0.2, '120,30,190', 0.8 * f);
    c.fillStyle = `rgba(255,255,255,${f})`;
    star4(c, x, y, (0.07 + 0.09 * hash(id, 5)) * (0.5 + f * 0.5) * (lo ? 1.4 : 1), 0.16, 0.5);
    if (!day) dot(c, x, y, 0.2, '200,190,255', 0.7 * f);
    if (p < 0.5) {
      c.strokeStyle = `rgba(${ink('220,210,255', '150,60,210')},${(0.5 - p) * 1.3 * e})`;
      c.lineWidth = max(0.012, px * 0.7);
      c.beginPath();
      c.arc(x, y, p * 0.5, 0, TAU);
      c.stroke();
    }
  }
  over(c);
  // The dust ring round its waist.
  c.lineWidth = 0.085;
  c.strokeStyle = 'rgba(40,12,44,.8)';
  c.beginPath();
  c.ellipse(0, 0, 0.12, 0.35 * e, 0, 0, TAU);
  c.stroke();
  add(c);
  c.lineWidth = max(0.022, px);
  c.strokeStyle = ink('rgba(255,176,130,.85)', 'rgba(255,150,70,.95)');
  c.beginPath();
  c.ellipse(0, 0, 0.155, 0.39 * e, 0, 0, TAU);
  c.stroke();
  for (let i = 0; i < 6; i++) {
    const b = t * 1.6 + (i * TAU) / 6;
    dot(c, cos(b) * 0.155, sin(b) * 0.39 * e, 0.07, '255,214,170', 0.55 + 0.4 * cos(b));
  }
  c.rotate(0.5);
  const pulse = 0.85 + 0.15 * sin(t * 3.4) + (1 - ss(0.1, 0.9, a)) * 1.4;
  dot(c, 0, 0, 0.55 * pulse, ink('170,200,255', '86,64,226'), ink(0.7, 0.9));
  c.fillStyle = '#fff';
  star4(c, 0, 0, 0.42 * pulse, 0.05);
  star4(c, 0, 0, 0.17 * pulse, 0.08, PI / 4);
  dot(c, 0, 0, 0.2, '255,255,255', 1);
  over(c);
  c.restore();
}

// 60 days. A crown of northern lights over a small night planet.
const curtains: Record<string, HTMLCanvasElement> = {};
function curtain(key: string, st: Stop[]) {
  if (curtains[key]) return curtains[key];
  const s = document.createElement('canvas');
  s.width = 16;
  s.height = 128;
  const g = s.getContext('2d')!;
  g.fillStyle = lin(g, 0, 128, 0, 0, ...st);
  g.fillRect(0, 0, 16, 128);
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = lin(g, 0, 0, 16, 0, [0, 'rgba(0,0,0,0)'], [0.5, '#000'], [1, 'rgba(0,0,0,0)']);
  g.fillRect(0, 0, 16, 128);
  return (curtains[key] = s);
}
function aurora(c: Ctx, t: number, a: number, px: number) {
  const e = out(a / 0.7),
    lo = small(px),
    green = curtain(ink('g', 'G'), ink<Stop[]>([
      [0, 'rgba(120,255,180,0)'],
      [0.05, 'rgba(130,255,185,.6)'],
      [0.2, 'rgba(30,232,130,.5)'],
      [0.5, 'rgba(16,170,150,.34)'],
      [0.78, 'rgba(90,70,230,.24)'],
      [1, 'rgba(150,70,240,0)'],
    ], [
      [0, 'rgba(0,196,112,0)'],
      [0.05, 'rgba(0,190,108,.9)'],
      [0.22, 'rgba(0,204,124,.8)'],
      [0.48, 'rgba(0,184,190,.55)'],
      [0.76, 'rgba(70,110,250,.36)'],
      [1, 'rgba(120,70,250,0)'],
    ]));
  const violet = curtain(ink('v', 'V'), ink<Stop[]>([
    [0, 'rgba(200,120,255,0)'],
    [0.06, 'rgba(190,110,255,.42)'],
    [0.25, 'rgba(160,60,245,.42)'],
    [0.6, 'rgba(240,60,170,.28)'],
    [1, 'rgba(255,80,160,0)'],
  ], [
    [0, 'rgba(0,170,190,0)'],
    [0.08, 'rgba(0,176,196,.5)'],
    [0.3, 'rgba(40,130,244,.5)'],
    [0.62, 'rgba(126,70,246,.46)'],
    [1, 'rgba(190,60,230,0)'],
  ]));
  twinkles(
    c,
    t,
    lo
      ? [
          [-1.2, -0.5, 0.12],
          [1.2, -0.75, 0.13],
        ]
      : [
          [-1.26, -0.5, 0.1],
          [1.24, -0.8, 0.12],
          [-1.05, -1.16, 0.08],
          [1.32, 0.1, 0.07],
          [-1.36, 0.34, 0.07],
        ],
    ink('210,255,240', '30,170,130'),
    e,
  );
  c.save();
  c.rotate(-0.13 + 0.04 * sin(t * 0.5));
  const PY = 0.72,
    R = 0.68 * back(a / 0.6);
  add(c);
  dot(c, 0, 0.1, 1.5, ink('40,220,160', '70,214,160'), 0.3 * e);
  dot(c, 0, -0.5, 1.2, ink('130,70,240', '160,130,250'), ink(0.26, 0.2) * e);
  const ring = (front: boolean, img: HTMLCanvasElement, rx: number, ry: number, y0: number, H: number, k: number, w: number) => {
    const n = lo ? 34 : 84;
    for (let i = 0; i < n; i++) {
      const b = (i / n) * TAU,
        s = sin(b);
      if (s >= 0 !== front) continue;
      const grow = back((a - 0.45 - 0.7 * fr(i / n + 0.25)) / 0.8) * Number(a > 0.45);
      if (grow <= 0) continue;
      const fold = 1 + 0.13 * sin(b * 3 + t * 0.9 + k) + 0.07 * sin(b * 7 - t * 1.6 + k),
        x = cos(b) * rx * fold,
        y = y0 + s * ry * fold;
      const beam = noise(b * 3.5 + t * 0.9 + k * 7, k),
        quick = noise(b * 9 - t * 2.4, k + 5);
      const h = H * (0.42 + 0.75 * beam) * grow * (front ? 0.86 : 1),
        al = (0.25 + 0.75 * quick) * (front ? 0.85 : 0.7) * min(1, 0.35 + beam);
      const lean = cos(b) * 0.3 * h + sin(t * 0.8 + b * 2) * 0.05;
      c.save();
      c.globalAlpha = al;
      c.transform(w * (lo ? 2.3 : 1), 0, -lean, h, x + lean, y - h);
      c.drawImage(img, -0.5, 0, 1, 1);
      c.restore();
    }
  };
  const rays = (front: boolean) => {
    ring(front, violet, 0.66, 0.2, 0.34, 1.25, 2, 0.12);
    ring(front, green, 0.5, 0.14, 0.3, 1.45, 1, 0.1);
  };
  rays(false);
  over(c);
  if (R > 0.01) {
    c.fillStyle = rad(c, -0.12, PY - R * 0.75, 0.05, R * 1.7, ...ink<Stop[]>([[0, '#2f8f86'], [0.35, '#14504f'], [0.75, '#0a2a38'], [1, '#071526']], [[0, '#6fe0c0'], [0.35, '#22a58e'], [0.75, '#0f6f78'], [1, '#0b4a62']]));
    c.beginPath();
    c.arc(0, PY, R, 0, TAU);
    c.fill();
    c.save();
    c.beginPath();
    c.arc(0, PY, R, 0, TAU);
    c.clip();
    for (let i = 0; i < 6; i++) {
      // Continents turning past.
      const u = fr(i / 6 + t * 0.03),
        x = -cos(u * PI) * R,
        sq = sin(u * PI);
      c.fillStyle = `rgba(${ink('120,240,200', '214,255,226')},${ink(0.16, 0.34) * sq})`;
      c.beginPath();
      c.ellipse(x, PY + (hash(i, 2) - 0.4) * R * 1.1, 0.2 * sq * (0.6 + hash(i, 3)), 0.09 + 0.08 * hash(i, 4), 0.3, 0, TAU);
      c.fill();
      c.beginPath();
      c.ellipse(x + 0.1 * sq, PY + (hash(i, 2) - 0.25) * R * 1.1, 0.12 * sq, 0.06, -0.5, 0, TAU);
      c.fill();
    }
    c.restore();
    add(c);
    c.lineWidth = max(0.03, px);
    c.strokeStyle = lin(c, 0, PY - R, 0, PY + R * 0.7, [0, 'rgba(170,255,225,.95)'], [0.5, 'rgba(70,210,190,.4)'], [1, 'rgba(60,120,220,0)']);
    c.beginPath();
    c.arc(0, PY, R, 0, TAU);
    c.stroke();
    dot(c, 0, PY - R * 0.72, 0.6, '60,240,150', 0.22 * e);
  }
  add(c);
  rays(true);
  over(c);
  c.restore();
}

// 100 days. It swallows its own light, then detonates. Again and again.
function supernova(c: Ctx, t: number, a: number, px: number) {
  const T = 5,
    lo = small(px),
    first = a < T,
    q = fr(a / T) * T,
    C = 0.85,
    boom = q - C,
    p = clamp(boom / (T - C)),
    hit = boom > 0 ? pow(1 - clamp(boom / 0.55), 2) : 0,
    charge = boom < 0 ? ss(0, C, q) : 0;
  const started = !first || boom > 0,
    cyc = floor(a / T) % 40,
    R = 0.22 + out(pow(p, 0.62)) * 0.94,
    fade = boom > 0 ? ss(1, 0.55, p) : 0;
  c.save();
  if (hit > 0) c.translate(sin(t * 71) * 0.05 * hit, cos(t * 83) * 0.05 * hit);
  add(c);
  dot(c, 0, 0, 1.5, ink('255,120,40', '255,170,60'), (started ? 0.38 : 0.1) * (1 - 0.65 * charge) + hit * ink(0.7, 0.4));
  dot(c, 0, 0, 1.55, ink('255,60,140', '255,110,150'), 0.2 * fade);
  // Rays.
  const n = lo ? 12 : 22,
    rl = (1 - 0.72 * charge) * (started ? 1 : charge * 0.5);
  for (let i = 0; i < n; i++) {
    const b = (i / n) * TAU + t * 0.1 + hash(i, 1) * 0.2,
      l = (i % 2 ? 0.72 : 1.12) * (0.75 + 0.35 * noise(t * 2.6 + i * 5, 2)) * rl * (1 + 0.35 * hit),
      w = i % 2 ? 0.045 : 0.075;
    c.fillStyle = lin(c, 0, 0, cos(b) * l, sin(b) * l, ...ink<Stop[]>([[0, 'rgba(255,250,225,.95)'], [0.4, 'rgba(255,190,80,.6)'], [1, 'rgba(255,90,60,0)']], [[0, 'rgba(255,214,90,1)'], [0.4, 'rgba(255,160,30,.9)'], [1, 'rgba(240,80,30,0)']]));
    c.beginPath();
    c.moveTo(cos(b + PI / 2) * w, sin(b + PI / 2) * w);
    c.lineTo(cos(b) * l, sin(b) * l);
    c.lineTo(cos(b - PI / 2) * w, sin(b - PI / 2) * w);
    c.fill();
  }
  // Light falling in before the blast.
  if (charge > 0)
    for (let i = 0; i < (lo ? 10 : 26); i++) {
      const b = hash(i, 4) * TAU,
        k = fr(hash(i, 5) + q * 1.5),
        r = mix(1.4, 0.12, k * k),
        l = 0.05 + 0.25 * k;
      c.strokeStyle = `rgba(${ink('170,210,255', '46,116,226')},${k * charge})`;
      c.lineWidth = max(0.018, px);
      c.beginPath();
      c.moveTo(cos(b) * r, sin(b) * r);
      c.lineTo(cos(b) * (r + l), sin(b) * (r + l));
      c.stroke();
    }
  if (boom > 0) {
    // Ragged shell: glowing gas, thin filaments and fingers of light, with a blue shock front ahead of it.
    const wob = (b: number, k: number) =>
      1 +
      0.2 * (0.35 + p) * (sin(b * 2 + cyc * 1.7) * 0.28 + sin(b * 3 - 1.1 + cyc * 2.3 + k * 0.4) * 0.34 + sin(b * 5 + 0.6 + cyc) * 0.3) +
      0.028 * sin(b * 11 + k * 2 + cyc) * p;
    const gas = lo ? 14 : 30;
    for (let i = 0; i < gas; i++) {
      const b = (i / gas) * TAU + hash(i, 3) * 0.2,
        rr = R * 0.88 * wob(b, 1);
      dot(c, cos(b) * rr, sin(b) * rr, 0.16 + 0.26 * p, ['255,70,70', ink('255,130,40', '255,140,30'), '255,60,140'][i % 3], fade * (0.35 + 0.4 * noise(i * 0.9 + t, 8)));
    }
    const F = lo ? 22 : 54;
    for (let i = 0; i < F; i++) {
      const b = (i / F) * TAU + hash(i, 6) * 0.1,
        rr = R * wob(b, 1),
        l = R * (0.1 + 0.34 * hash(i + cyc, 7)),
        w = 0.012 + 0.018 * hash(i, 8);
      c.fillStyle = `rgba(${i % 3 ? ink('255,176,84', '240,96,24') : ink('255,226,170', '255,190,60')},${fade * ink(0.75, 0.85)})`;
      c.beginPath();
      c.moveTo(cos(b) * rr * 1.03, sin(b) * rr * 1.03);
      c.lineTo(cos(b + w / rr) * (rr - l * 0.3), sin(b + w / rr) * (rr - l * 0.3));
      c.lineTo(cos(b) * (rr - l), sin(b) * (rr - l));
      c.lineTo(cos(b - w / rr) * (rr - l * 0.3), sin(b - w / rr) * (rr - l * 0.3));
      c.fill();
    }
    (
      [
        [0.93, ink('255,96,84', '230,50,60'), 0.05, 1],
        [1, ink('255,190,96', '248,130,20'), 0.032, 1],
        [1.05, ink('255,240,200', '255,186,50'), 0.018, 2],
      ] as [number, string, number, number][]
    ).forEach(([m, col, w, k]) => {
      c.strokeStyle = `rgba(${col},${fade * 0.8})`;
      c.lineWidth = max(w * (1.2 - 0.6 * p), px);
      c.beginPath();
      for (let i = 0; i <= 90; i++) {
        const b = (i / 90) * TAU,
          rr = R * m * wob(b, k);
        i ? c.lineTo(cos(b) * rr, sin(b) * rr) : c.moveTo(rr, 0);
      }
      c.closePath();
      c.stroke();
    });
    const S = 0.3 + out(pow(p, 0.5)) * 1.16;
    c.strokeStyle = `rgba(${ink('110,190,255', '50,140,246')},${0.9 * ss(0.62, 0.1, p)})`;
    c.lineWidth = max(0.05 * (1 - p), px);
    c.beginPath();
    c.arc(0, 0, S, 0, TAU);
    c.stroke();
    c.save();
    c.rotate(-0.38);
    c.strokeStyle = `rgba(${ink('255,246,220', '250,150,30')},${ss(0.9, 0.15, p)})`;
    c.lineWidth = max(0.045 * (1 - p * 0.7), px);
    c.beginPath();
    c.ellipse(0, 0, min(1.5, S * 1.05), S * 0.28, 0, 0, TAU);
    c.stroke();
    c.restore();
    for (let i = 0; i < (lo ? 14 : 40); i++) {
      const id = i + cyc * 53,
        b = hash(id, 1) * TAU,
        sp = 0.55 + 0.85 * hash(id, 2),
        d = 0.15 + out(pow(p, 0.7)) * sp * 1.05,
        x = cos(b) * d,
        y = sin(b) * d,
        f = ss(1, 0.5, p),
        l = 0.26 * (1 - p) * sp;
      c.strokeStyle = `rgba(${ink(['255,226,150', '255,130,90', '190,220,255'], ['246,150,20', '232,70,40', '60,130,236'])[i % 3]},${f * 0.8})`;
      c.lineWidth = max(0.022, px);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x - cos(b) * l, y - sin(b) * l);
      c.stroke();
      dot(c, x, y, max(0.06, px * 2), ink('255,240,205', '240,100,20'), f);
    }
  }
  const core = boom < 0 ? mix(started ? 0.34 : 0.05, 0.13, charge) + 0.03 * sin(t * 30) * charge : 0.2 + 0.22 * hit + 0.02 * sin(t * 4);
  dot(c, 0, 0, core * 3.1, boom < 0 ? ink('170,205,255', '255,120,30') : ink('255,190,90', '255,150,20'), 0.95);
  dot(c, 0, 0, core * 1.7, '255,255,255', 1);
  dot(c, 0, 0, core * 1.1, '255,255,255', 1);
  c.fillStyle = `rgba(255,255,255,${0.9})`;
  star4(c, 0, 0, core * (3.3 + hit * 0.8), 0.035);
  star4(c, 0, 0, core * 1.7, 0.05, PI / 4);
  if (hit > 0) dot(c, 0, 0, 1.55, ink('255,250,235', '255,226,120'), hit * ink(1.2, 0.9));
  over(c);
  c.restore();
}

// 365 days. Orbit's own planet and one bright ring, set with a light for each of the seven milestones before it.
const LIGHTS = ['255,255,255', '255,112,52', '96,140,255', '84,226,255', '255,96,204', '72,240,156', '255,196,72'];
const DAYLIGHTS = ['255,255,255', '250,86,30', '60,108,240', '20,180,226', '236,56,176', '16,190,110', '250,170,20'];
function fullOrbit(c: Ctx, t: number, a: number, px: number) {
  const lo = small(px),
    e = back(a / 0.8),
    TILT = -0.34,
    FLAT = 0.27,
    IN = 1.0,
    OUT = 1.4,
    MID = 1.2,
    drawn = ss(0.45, 1.7, a) * TAU,
    from = PI * 0.85;
  add(c);
  dot(c, 0, 0, 1.5, ink('112,86,245', '150,128,250'), (0.55 + 0.08 * sin(t * 1.1)) * min(1, e) * ink(1, 0.8));
  if (!day) dot(c, 0, 0, 1.1, '170,140,255', 0.3 * min(1, e));
  over(c);
  c.save();
  c.rotate(TILT);
  // Half of the ring: the far half is drawn before the planet, the near half after it.
  const half = (front: boolean) => {
    if (drawn <= 0) return;
    const h0 = front ? 0 : PI;
    for (const s0 of drawn >= TAU ? [0] : [from, from + TAU, from - TAU]) {
      // The ring draws itself on when it unlocks.
      const b0 = max(h0, s0),
        b1 = min(h0 + PI + 0.004, s0 + drawn);
      if (b1 <= b0) continue;
      const band = (r0: number, r1: number, fill: CanvasGradient) => {
        c.fillStyle = fill;
        c.beginPath();
        c.ellipse(0, 0, r1, r1 * FLAT, 0, b0, b1);
        c.ellipse(0, 0, r0, r0 * FLAT, 0, b1, b0, true);
        c.closePath();
        c.fill();
      };
      const Y = OUT * FLAT,
        sheen = (l: number) =>
          lin(c, 0.04, -Y, -0.04, Y, ...ink<Stop[]>([[0, `rgba(92,70,196,${l * 0.6})`], [0.5, `rgba(150,128,246,${l * 0.85})`], [1, `rgba(226,216,255,${l})`]], [[0, `rgba(150,130,236,${l * 0.7})`], [0.5, `rgba(120,96,232,${l * 0.9})`], [1, `rgba(98,70,220,${l})`]])); // Dim far side, bright near side.
      band(IN, 1.09, sheen(0.6));
      band(1.115, 1.285, sheen(0.96));
      band(1.31, OUT, sheen(0.62));
      c.strokeStyle = lin(c, 0, -Y, 0, Y, [0, ink('rgba(238,232,255,.4)', 'rgba(110,86,220,.5)')], [1, ink('rgba(246,242,255,.95)', 'rgba(60,34,170,.9)')]);
      c.lineWidth = max(0.014, px * 0.8);
      c.beginPath();
      c.ellipse(0, 0, OUT, OUT * FLAT, 0, b0, b1);
      c.stroke();
    }
  };
  const lights = (front: boolean) =>
    ink(LIGHTS, DAYLIGHTS).forEach((rgb, i) => {
      const f = (i / 7) * TAU + t * 0.32,
        z = sin(f);
      if (z >= 0 !== front) return;
      const at = 1.5 + i * 0.16,
        pop = a > at ? back((a - at) / 0.4) : 0;
      if (pop <= 0) return;
      const x = cos(f) * MID,
        y = z * MID * FLAT,
        r = 0.088 * (1 + 0.22 * z) * pop * (lo ? 1.25 : 1);
      add(c);
      dot(c, x, y, r * 2.8, day && !i ? '110,84,236' : rgb, front ? 0.75 : 0.45);
      over(c);
      c.fillStyle = rad(c, x - r * 0.3, y - r * 0.35, 0, r * 1.35, [0, '#fff'], [0.35, `rgb(${rgb})`], [1, `rgba(${rgb},.75)`]);
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    });
  half(false);
  lights(false);
  const R = 0.72 * e;
  if (R > 0.01) {
    c.save();
    c.beginPath();
    c.arc(0, 0, R, 0, TAU);
    c.clip();
    c.fillStyle = lin(c, -R * 0.4, -R, R * 0.4, R, [0, '#d9ccff'], [0.35, '#a48bfa'], [0.7, '#6c4ce4'], [1, '#35209a']);
    c.fillRect(-1, -1, 2, 2);
    for (let i = 0; i < 4; i++) {
      // A few slow, wide bands of cloud.
      const y = -0.5 + i * 0.3,
        P: Pt[] = [],
        Q: Pt[] = [];
      for (let k = 0; k <= 10; k++) {
        const x = -0.8 + k * 0.16;
        P.push([x, y + 0.022 * sin(x * 4 + t * (0.5 + i * 0.1) + i * 2)]);
        Q.unshift([x, y + 0.1 + 0.022 * sin(x * 4.6 + t * (0.55 + i * 0.1) + i * 2.6)]);
      }
      c.fillStyle = i % 2 ? 'rgba(66,36,176,.26)' : 'rgba(255,244,255,.2)';
      c.beginPath();
      smooth(c, P);
      smooth(c, Q, false);
      c.fill();
    }
    if (drawn > 0) {
      c.strokeStyle = `rgba(24,10,84,${(0.5 * drawn) / TAU})`;
      c.lineWidth = 0.17;
      c.beginPath();
      c.ellipse(0, 0.1, MID, MID * FLAT, 0, 0, PI);
      c.stroke();
    } // The ring's shadow.
    c.rotate(-TILT);
    c.fillStyle = rad(
      c,
      -0.26,
      -0.3,
      0.1,
      1.12,
      [0, 'rgba(255,255,255,.4)'],
      [0.4, 'rgba(255,255,255,0)'],
      [0.62, 'rgba(18,6,70,.12)'],
      [1, 'rgba(12,4,54,.88)'],
    );
    c.fillRect(-1, -1, 2, 2);
    c.restore();
    add(c);
    c.strokeStyle = lin(c, -R * 0.4, -R, R * 0.4, R, [0, 'rgba(255,250,255,.8)'], [0.5, 'rgba(190,160,255,.2)'], [1, 'rgba(120,90,255,0)']);
    c.lineWidth = max(0.02, px);
    c.beginPath();
    c.arc(0, 0, R, 0, TAU);
    c.stroke();
    over(c);
  }
  half(true);
  lights(true);
  c.restore();
  // When the seventh light is in place, one wave of light runs out.
  const w = (a - 2.7) / 1.3;
  if (w > 0 && w < 1) {
    add(c);
    dot(c, 0, 0, 1.5, '190,170,255', 0.5 * (1 - w));
    c.strokeStyle = `rgba(${ink('214,200,255', '110,80,236')},${0.8 * (1 - w)})`;
    c.lineWidth = max(0.06 * (1 - w), px);
    c.beginPath();
    c.arc(0, 0, mix(0.72, 1.5, out(w)), 0, TAU);
    c.stroke();
    over(c);
  }
}

export interface StreakIconArt {
  draw: (c: Ctx, t: number, a: number, px: number) => void;
  /** A good-looking moment, for when it stands still. */
  still: number;
  /** The glow at the top of Progress once it's reached, in dark mode. */
  night: string;
  /** The same glow in light mode. */
  day: string;
}

/** By Milestone.palette. */
export const STREAK_ICONS: StreakIconArt[] = [
  { draw: spark, still: 3.1, night: '#2f2a80', day: '#b9b1f3' },
  { draw: ember, still: 2.2, night: '#80261a', day: '#f5a28f' },
  { draw: moonrise, still: 10.4, night: '#24408a', day: '#a9bdf6' },
  { draw: comet, still: 2.0, night: '#0e5470', day: '#97d4eb' },
  { draw: nebula, still: 4.0, night: '#701f64', day: '#eda8e1' },
  { draw: aurora, still: 5.0, night: '#0d5f42', day: '#98dfbf' },
  { draw: supernova, still: 12.2, night: '#774b10', day: '#f7d093' },
  { draw: fullOrbit, still: 9.3, night: '#3e259c', day: '#bda8f9' },
];

/** The age of an icon that was unlocked long ago. */
export const settled = (icon: StreakIconArt) => 40 + icon.still;

/** `light`: the page behind it is light, so it's painted instead of lit. */
export function paintIcon(canvas: HTMLCanvasElement, icon: StreakIconArt, t: number, a: number, light = false) {
  const w = canvas.width,
    c = canvas.getContext('2d'),
    s = w / (BOX * 2);
  if (!c || !w) return;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  over(c);
  c.clearRect(0, 0, w, w);
  if (a < 0) return;
  c.setTransform(s, 0, 0, s, w / 2, w / 2);
  day = light;
  icon.draw(c, t, a, 1 / s);
  day = false;
  // The light fades out before the edge of the box, so nothing is ever cut off square.
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'destination-in';
  c.fillStyle = rad(c, 0, 0, 1.4, 1.55, [0, '#000'], [1, 'rgba(0,0,0,0)']);
  c.fillRect(-BOX, -BOX, BOX * 2, BOX * 2);
}
