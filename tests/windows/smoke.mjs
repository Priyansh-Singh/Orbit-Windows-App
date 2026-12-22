// Runs the built Orbit on a real Windows desktop and uses it the way a person does: the title bar buttons are
// clicked with the real mouse, quick add is opened with the real shortcut. Needs no packages (Node 22).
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
const PORT = 9333;
const VK = { ctrl: 0x11, alt: 0x12, space: 0x20 };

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

// MARK: The app, over the DevTools protocol

let app;
const pages = new Map();

const NAME = basename(EXE, '.exe');
const running = async () => (await desk('pids', { name: NAME })).pids;

/** Starts Orbit as an ordinary user would. WebView2 ignores the DevTools switch in a process that runs as
 *  administrator, which everything on a GitHub runner does, so `runas` drops those rights first. */
async function launch() {
  const cmd = join(process.env.TEMP, 'orbit-smoke.cmd');
  writeFileSync(cmd, `@echo off\r\nset WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=${PORT} --remote-allow-origins=*\r\nstart "" "${EXE}"\r\n`);
  spawnSync('runas', ['/trustlevel:0x20000', cmd], { stdio: 'inherit' });
}

async function start() {
  await launch();
  const pid = await until('Orbit never started', async () => (await running())[0], 20_000);
  return { pid };
}

async function stop() {
  for (const p of pages.values()) p.ws.close();
  pages.clear();
  spawnSync('taskkill', ['/IM', basename(EXE), '/T', '/F']);
  await sleep(1500);
}

const targets = async () => (await fetch(`http://127.0.0.1:${PORT}/json/list`, { signal: AbortSignal.timeout(3000) })).json();

/** The web page inside one of Orbit's windows. `kind` is main, mini, quick, tray or toast. */
async function page(kind, ms = 20_000) {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    const list = await targets().catch(() => []);
    const t = list.find((x) => x.type === 'page' && /tauri\.localhost/.test(x.url) && (kind === 'main' ? !/#\/\w/.test(x.url) : x.url.includes(`#/${kind}`)));
    if (t) {
      const known = pages.get(t.id);
      if (known) return known;
      const ws = new WebSocket(t.webSocketDebuggerUrl);
      await within(new Promise((r, j) => ((ws.onopen = r), (ws.onerror = () => j(new Error('DevTools refused'))))), 5000, 'DevTools');
      let id = 0;
      const waiting = new Map();
      ws.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.id) waiting.get(m.id)?.(m);
      };
      const send = (method, params = {}) => {
        const n = ++id;
        const p = new Promise((r) => waiting.set(n, r));
        ws.send(JSON.stringify({ id: n, method, params }));
        return within(p, 8000, `${kind} window, ${method}`);
      };
      const js = async (expression) => {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'script error');
        return r.result?.result?.value;
      };
      const p = { ws, send, js };
      pages.set(t.id, p);
      return p;
    }
    await sleep(250);
  }
  const found = await targets().then((l) => l.map((x) => `${x.type} ${x.url}`).join(', ') || 'none', (e) => `${e.message} ${e.cause?.message ?? ''}`);
  const windows = (await desk('windows', { pid: app.pid })).windows.map((w) => `${w.title}${w.visible ? '' : ' (hidden)'}`).join(', ');
  throw new Error(`the ${kind} window has no page. Pages: ${found}. Windows: ${windows || 'none'}. ${(await running()).length ? 'Orbit is running.' : 'Orbit has quit.'}`);
}

async function until(what, f, ms = 8000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try {
      last = await f();
      if (last) return last;
    } catch (e) {
      last = e.message;
    }
    await sleep(200);
  }
  throw new Error(`${what} (last: ${JSON.stringify(last)})`);
}

const win = async (title) => (await desk('windows', { pid: app.pid })).windows.find((w) => w.title === title);

/** Clicks an element with the real mouse. */
async function realClick(title, p, selector, index = 0) {
  const w = await win(title);
  const r = await p.js(`(() => { const e = document.querySelectorAll(${JSON.stringify(selector)})[${index}]; if (!e) return null; const r = e.getBoundingClientRect(); const d = devicePixelRatio; return { x: (r.left + r.width / 2) * d, y: (r.top + r.height / 2) * d }; })()`);
  if (!r) throw new Error(`${selector} isn't there`);
  await desk('click', { x: Math.round(w.x + r.x), y: Math.round(w.y + r.y) });
}

// MARK: Checks

const results = [];
async function check(name, f) {
  try {
    await within(f(), 60_000, name);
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

function seed({ remindIn, settings = {} } = {}) {
  rmSync(DATA, { recursive: true, force: true });
  mkdirSync(DATA, { recursive: true });
  const now = new Date();
  const today = key(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  const task = (n, title, emoji, extra) => ({ id: uuid(n), title, emoji, color: n, minutes: 25, timeOfDay: 'anytime', repeatDays: [], date: today, startDate: today, excludedDates: [], notes: '', subtasks: [], createdAt: new Date(now - n * 60_000).toISOString(), ...extra });
  const tasks = [task(1, 'Water the plants', '🪴'), task(2, 'Write report', '📝', { notes: 'Two pages is enough', subtasks: [{ id: uuid(20), title: 'Open the file' }, { id: uuid(21), title: 'Write one line' }] })];
  // Due for a reminder as soon as Orbit starts.
  if (remindIn !== undefined) tasks.push(task(3, 'Stand up', '🗓️', { startMinute: Math.min(1439, minute + remindIn), timeOfDay: 'evening' }));
  writeFileSync(join(DATA, 'orbit-data.json'), JSON.stringify({
    userName: 'Sam', onboarded: true, tasks, activeDays: [today], unlockedMilestones: [1], bestStreak: 1, dismissedTips: [],
    settings: { leadMinutes: 10, eveningCheckIn: false, closeToTray: true, quickAddShortcut: 'CommandOrControl+Alt+Space', ...settings },
  }));
}

/** Maximise, restore, minimise, all with the mouse. */
async function titleBarWorks(when) {
  const main = await page('main');
  await check(`Maximise works ${when}`, async () => {
    await realClick('Orbit', main, '.titlebar .winbtn', 1);
    await until('the window never maximised', async () => (await win('Orbit')).maximized);
  });
  await check(`Restore works ${when}`, async () => {
    await sleep(400);
    await realClick('Orbit', main, '.titlebar .winbtn', 1);
    await until('the window never went back', async () => !(await win('Orbit')).maximized);
  });
  await check(`Minimise works ${when}`, async () => {
    await sleep(400);
    await realClick('Orbit', main, '.titlebar .winbtn', 0);
    const w = await until('the window never minimised', async () => {
      const x = await win('Orbit');
      return x.minimized && x;
    });
    await desk('show', { handle: w.handle, how: 9 });
    await until('the window never came back', async () => !(await win('Orbit')).minimized);
  });
}

async function mainReady() {
  const main = await page('main', 60_000);
  await until('Orbit never drew its plan', () => main.js(`document.body.innerText.includes('Water the plants')`), 30_000);
  await until('the window never showed', async () => (await win('Orbit'))?.visible);
  await sleep(800);
  return main;
}

const run = {
  async window() {
    console.log('\nThe main window');
    seed();
    app = await start();
    const main = await mainReady();
    await screenshot('start');
    await check('The whole window, title bar included, fits on the screen', async () => {
      const [w, s] = [await win('Orbit'), await desk('screen')];
      if (w.x < s.x - 1 || w.y < s.y - 1 || w.x + w.w > s.x + s.w + 1 || w.y + w.h > s.y + s.h + 1) throw new Error(`window ${w.w}x${w.h} at ${w.x},${w.y} on a ${s.w}x${s.h} screen`);
    });
    const w = await win('Orbit');
    const s = await desk('screen');
    if (w.y < 0 || w.x < 0 || w.x + w.w > s.w) await desk('move', { handle: w.handle, x: 0, y: 0, w: 1000, h: 700 });
    await sleep(500);
    await titleBarWorks('at first');

    console.log('\nThe small windows');
    await check('The floating focus timer opens', async () => {
      await main.js(`document.querySelector('[aria-label="Open the focus window"]').click()`);
      await until('no focus window', async () => (await win('Orbit focus'))?.visible);
      const mini = await page('mini');
      await until('the focus window stayed empty', () => mini.js(`!!document.querySelector('.mini svg') && document.body.innerText.length > 5`));
    });
    await screenshot('focus-window');
    await titleBarWorks('with the focus timer open');
    await check('The focus timer starts from its window', async () => {
      const mini = await page('mini', 3000);
      await realClick('Orbit focus', mini, '[aria-label="Start"]');
      await until('it never started', () => mini.js(`!!document.querySelector('[aria-label="Pause"]')`));
    });
    await check('The focus window closes', async () => {
      const mini = await page('mini', 3000);
      await realClick('Orbit focus', mini, '[aria-label="Close"]');
      await until('it stayed open', async () => !(await win('Orbit focus')).visible);
    });
    await check('Ctrl + Alt + Space opens quick add', async () => {
      await desk('keys', { keys: [VK.ctrl, VK.alt, VK.space] });
      await until('no quick add window', async () => (await win('Orbit quick add'))?.visible, 12_000);
      const quick = await page('quick');
      await until('quick add stayed empty', () => quick.js(`!!document.querySelector('.quick input')`));
      await sleep(600);
    });
    await check('Quick add puts a task on the plan', async () => {
      const quick = await page('quick', 3000);
      await quick.js(`document.querySelector('.quick input').focus()`);
      await quick.send('Input.insertText', { text: 'Buy stamps' });
      await until('no preview', () => quick.js(`document.body.innerText.includes('Buy stamps')`));
      await screenshot('quick-add');
      for (const type of ['keyDown', 'keyUp']) await quick.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : undefined });
      await until('the task never reached the plan', () => main.js(`document.querySelector('main').innerText.includes('Buy stamps')`));
      await until('quick add stayed open', async () => !(await win('Orbit quick add')).visible);
    });
    await check('The plan is saved to disk', () => until('not in the file', async () => readFileSync(join(DATA, 'orbit-data.json'), 'utf8').includes('Buy stamps')));

    console.log('\nClosing');
    await check('Close hides Orbit in the tray', async () => {
      await realClick('Orbit', main, '.titlebar .winbtn.close');
      await until('the window stayed open', async () => !(await win('Orbit')).visible);
      await sleep(1000);
      if (!(await running()).includes(app.pid)) throw new Error('Orbit quit');
    });
    await check('Timers keep time while Orbit is in the tray', async () => {
      const n = await main.js(`new Promise((r) => { let n = 0; const t = setInterval(() => n++, 100); setTimeout(() => (clearInterval(t), r(n)), 4000); })`);
      if (n < 30) throw new Error(`a 100 ms timer ran ${n} times in 4 seconds`);
    });
    await check('Opening Orbit again brings the window back', async () => {
      await launch();
      await until('the window never came back', async () => (await win('Orbit')).visible, 12_000);
    });
    await stop();
  },

  async reminder() {
    console.log('\nA reminder pops up');
    seed({ remindIn: 5 });
    app = await start();
    await mainReady();
    const w = await win('Orbit');
    const s = await desk('screen');
    if (w.y < 0 || w.x < 0 || w.x + w.w > s.w) await desk('move', { handle: w.handle, x: 0, y: 0, w: 1000, h: 700 });
    await check('The reminder pop-up shows its task', async () => {
      await until('no reminder window', async () => (await win('Orbit reminder'))?.visible, 30_000);
      const toast = await page('toast');
      await until('the reminder stayed empty', () => toast.js(`document.body.innerText.includes('Stand up')`));
    });
    await screenshot('reminder');
    await titleBarWorks('after a reminder');
    await stop();
  },

  async quitOnClose() {
    console.log('\nWith "keep running in the tray" off');
    seed({ settings: { closeToTray: false } });
    app = await start();
    const main = await mainReady();
    const w = await win('Orbit');
    const s = await desk('screen');
    if (w.y < 0 || w.x < 0 || w.x + w.w > s.w) await desk('move', { handle: w.handle, x: 0, y: 0, w: 1000, h: 700 });
    await sleep(500);
    await check('Close quits Orbit', async () => {
      await realClick('Orbit', main, '.titlebar .winbtn.close');
      await until('Orbit is still running', async () => !(await running()).length, 12_000);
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
    await stop();
  }
}

const failed = results.filter(([, ok]) => !ok).length;
console.log(`\n${results.length - failed} of ${results.length} passed`);
ps.stdin.end();
ps.kill();
process.exit(failed ? 1 : 0);
