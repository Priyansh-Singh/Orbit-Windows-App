// Runs the built Orbit on a real Windows desktop and uses it the way a person does: real mouse, real keyboard,
// finding things on the screen through Windows' accessibility tree. Needs no packages (Node 22).
//
//   node tests/windows/smoke.mjs [path to orbit.exe]
//
// It writes its own data to %APPDATA%\app.orbit.windows, so it refuses to run where Orbit already has data,
// unless ORBIT_SMOKE=1 (GitHub Actions sets it).
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const EXE = resolve(process.argv[2] ?? 'src-tauri/target/release/orbit.exe');
const SHOTS = resolve('smoke');
const DATA = join(process.env.APPDATA ?? '', 'app.orbit.windows');
const VK = { ctrl: 0x11, alt: 0x12, space: 0x20, enter: 0x0d, escape: 0x1b, tab: 0x09, end: 0x23, f4: 0x73 };

if (process.platform !== 'win32') throw new Error('This test needs Windows.');
if (existsSync(join(DATA, 'orbit-data.json')) && process.env.ORBIT_SMOKE !== '1') throw new Error(`Orbit already has data in ${DATA}. Set ORBIT_SMOKE=1 to replace it.`);
mkdirSync(SHOTS, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const within = (p, ms, what) => Promise.race([p, sleep(ms).then(() => Promise.reject(new Error(`${what}: no answer in ${ms / 1000} s`)))]);

// MARK: The desktop (desktop.ps1)

const ps = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', resolve('tests/windows/desktop.ps1')], { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = [];
createInterface({ input: ps.stdout }).on('line', (l) => answers.shift()?.(JSON.parse(l)));
async function desk(cmd, args = {}) {
  const answer = new Promise((r) => answers.push(r));
  ps.stdin.write(JSON.stringify({ cmd, ...args }) + '\n');
  const out = await within(answer, 60_000, cmd);
  if (!out.ok) throw new Error(out.error);
  return out;
}

let shot = 0;
async function screenshot(name) {
  const path = join(SHOTS, `${String(++shot).padStart(2, '0')}-${name}.jpg`);
  try {
    await desk('shot', { path });
    // With ORBIT_SMOKE_SHOTS=log the picture also goes in the log, for when the artifact can't be downloaded.
    if (process.env.ORBIT_SMOKE_SHOTS === 'log') console.log(`SHOT ${name} ${readFileSync(path).toString('base64')}`);
  } catch (e) {
    console.log('  (no screenshot)', e.message);
  }
}

async function until(what, f, ms = 10_000) {
  const end = Date.now() + ms;
  let last;
  do {
    try {
      last = await f();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(200);
  } while (Date.now() < end);
  throw new Error(`${what} (last: ${JSON.stringify(last)})`);
}

// MARK: The app

let app;

function start() {
  const child = spawn(EXE, [], { stdio: 'ignore' });
  child.on('exit', () => (child.gone = true));
  return child;
}

async function stop() {
  spawnSync('taskkill', ['/IM', basename(EXE), '/T', '/F']);
  await sleep(1500);
}

const windows = async () => (await desk('windows', { pid: app.pid })).windows;
const win = async (title) => (await windows()).find((w) => w.title === title);
const shown = async (title) => {
  const w = await win(title);
  return w?.visible ? w : undefined;
};

/** Everything named in a window. */
async function things(title) {
  const w = await win(title);
  if (!w) throw new Error(`there's no "${title}" window`);
  return (await desk('things', { handle: w.handle })).things;
}
const named = (list, name) => list.find((t) => (name instanceof RegExp ? name.test(t.name) : t.name === name) && t.seen);

/** Waits for something to appear in a window. */
const see = (title, name, ms) => until(`never saw ${name} in "${title}"`, async () => named(await things(title), name), ms);
const gone = (title, name, ms) => until(`${name} is still in "${title}"`, async () => !named(await things(title), name), ms);

/** Clicks something with the real mouse. `last` picks the one on top when a dialog repeats a name from the page behind it. */
async function click(title, name, { last = false } = {}) {
  let t = await see(title, name);
  if (last) t = named((await things(title)).reverse(), name);
  await desk('click', { x: t.x, y: t.y });
  await sleep(350);
}
/** Clicks Orbit's tray icon, opening the "hidden icons" corner first if Windows put it there. */
async function clickTray(right = false) {
  const inside = async (cls) => {
    const { handle } = await desk('find', { class: cls });
    return handle ? (await desk('things', { handle })).things : [];
  };
  const icon = (list) => list.find((t) => t.seen && /^Orbit( ·|$)/.test(t.name) && /Button|ListItem|Custom/.test(t.type) && !/running window/.test(t.name));
  const corner = 'TopLevelWindowForOverflowXamlIsland';
  let t = icon(await inside(corner));
  if (!t) {
    const more = (await inside('Shell_TrayWnd')).find((x) => x.seen && /hidden icons/i.test(x.name));
    if (!more) throw new Error(`no hidden icons button: ${JSON.stringify((await inside('Shell_TrayWnd')).map((x) => x.name))}`);
    await desk('click', { x: more.x, y: more.y });
    t = await until('Orbit has no tray icon', async () => icon(await inside(corner)));
  }
  await desk('click', { x: t.x, y: t.y, right });
}
const press = (...keys) => desk('keys', { keys: keys.map((k) => VK[k]) });
const saved = () => JSON.parse(readFileSync(join(DATA, 'orbit-data.json'), 'utf8'));

// MARK: Checks

const results = [];
async function check(name, f) {
  try {
    await within(f(), 120_000, name);
    results.push([name, true]);
    console.log(`  ok    ${name}`);
  } catch (e) {
    results.push([name, false]);
    console.log(`  FAIL  ${name}\n        ${e.message}`);
    await screenshot(`fail-${name.replace(/\W+/g, '-').slice(0, 40)}`);
  }
}

const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const minuteNow = () => new Date().getHours() * 60 + new Date().getMinutes();

function seed({ timed = [], settings = {} } = {}) {
  rmSync(DATA, { recursive: true, force: true });
  mkdirSync(DATA, { recursive: true });
  const now = new Date();
  const today = key(now);
  const task = (n, title, emoji, extra) => ({ id: uuid(n), title, emoji, color: n, minutes: 25, timeOfDay: 'anytime', repeatDays: [], date: today, startDate: today, excludedDates: [], notes: '', subtasks: [], createdAt: new Date(now - (99 - n) * 60_000).toISOString(), ...extra });
  const tasks = [
    task(1, 'Water the plants', '🪴', { minutes: 1 }),
    task(2, 'Write report', '📝', { notes: 'Two pages is enough', subtasks: [{ id: uuid(20), title: 'Open the file' }, { id: uuid(21), title: 'Write one line' }] }),
    ...timed.map(([title, startMinute], i) => task(3 + i, title, '🗓️', { startMinute: Math.min(1439, startMinute), timeOfDay: 'evening' })),
  ];
  writeFileSync(join(DATA, 'orbit-data.json'), JSON.stringify({
    userName: 'Sam', onboarded: true, tasks, activeDays: [today], unlockedMilestones: [1], bestStreak: 1, dismissedTips: [],
    settings: { leadMinutes: 10, eveningCheckIn: false, closeToTray: true, quickAddShortcut: 'CommandOrControl+Alt+Space', ...settings },
  }));
}

async function ready() {
  app = start();
  await until('the window never showed', () => shown('Orbit'), 40_000);
  await see('Orbit', 'Open Water the plants', 40_000);
  await sleep(500);
}

/** Maximise, restore, minimise, all with the mouse. */
async function titleBarWorks(when) {
  await check(`Maximise, restore and minimise work ${when}`, async () => {
    await click('Orbit', 'Maximise');
    await until('the window never maximised', async () => (await win('Orbit')).maximized);
    await click('Orbit', 'Restore');
    await until('the window never went back', async () => !(await win('Orbit')).maximized);
    await click('Orbit', 'Minimise');
    const w = await until('the window never minimised', async () => {
      const x = await win('Orbit');
      return x.minimized && x;
    });
    await desk('show', { handle: w.handle, how: 9 });
    await until('the window never came back', async () => !(await win('Orbit')).minimized);
    await sleep(400);
  });
}

const run = {
  async github() {
    seed(); await ready();
    await check('Orbit reaches the real GitHub, which turns down a made-up token', async () => {
      await click('Orbit', 'Settings');
      await click('Orbit', 'Set up');
      await sleep(400);
      await desk('type', { text: 'octocat/hello-world' });
      await press('tab'); await press('tab');
      await desk('type', { text: 'not-a-real-token' });
      await screenshot('github-form');
      await click('Orbit', 'Connect');
      await see('Orbit', /didn.t accept the token/, 20000);
      await screenshot('github-answer');
    });
    await stop();
  },
  async startup() {
    seed(); await ready();
    await check('Start with Windows can be turned on and off', async () => {
      await click('Orbit', 'Settings'); const w = await win('Orbit'); await desk('wheel', { x: w.x + 600, y: w.y + 450, clicks: -30 }); await sleep(900);
      await screenshot('settings-end');
      const reg = () => ['HKCU', 'HKLM'].map((h) => spawnSync('reg', ['query', h + '\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'], { encoding: 'utf8' })).map((r) => r.stdout + r.stderr).join('');
      await click('Orbit', 'Start with Windows', { last: true }); await sleep(1000); console.log(reg().trim());
      if (!/--hidden/.test(reg())) throw new Error('not in the registry');
      await click('Orbit', 'Start with Windows', { last: true }); await sleep(1000); if (/--hidden/.test(reg())) throw new Error('still in the registry');
    });
    await stop();
  },
};

for (const part of Object.values(run)) {
  try {
    await part();
  } catch (e) {
    results.push([part.name, false]);
    console.log(`  FAIL  ${part.name}: ${e.message}`);
    await screenshot(`stopped-${part.name}`);
    const list = await things('Orbit').catch((x) => x.message);
    console.log('        On the screen:', JSON.stringify(Array.isArray(list) ? list.slice(0, 40).map((t) => t.name) : list));
    await stop();
  }
}

const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
ps.stdin.end();
ps.kill();
process.exit(failed ? 1 : 0);
