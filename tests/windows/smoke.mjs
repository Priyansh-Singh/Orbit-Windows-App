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
const VK = { ctrl: 0x11, alt: 0x12, n: 0x4e, space: 0x20, enter: 0x0d, escape: 0x1b, f4: 0x73 };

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
/** Turns the mouse wheel over the page until something is on screen. */
async function scrollTo(title, name) {
  const w = await win(title);
  const at = { x: Math.round(w.x + w.w * 0.6), y: Math.round(w.y + w.h * 0.6) };
  for (let i = 0; i < 25; i++) {
    if (named(await things(title), name)) return sleep(300);
    await desk('wheel', { ...at, clicks: -2 });
    await sleep(250);
  }
  throw new Error(`${name} isn't anywhere down the page in "${title}"`);
}
/** Clicks Orbit's tray icon, opening the "hidden icons" corner first if Windows put it there. */
async function clickTray(right = false) {
  const inside = async (cls) => {
    const { handle } = await desk('find', { class: cls });
    return handle ? (await desk('things', { handle, anywhere: true })).things : [];
  };
  // Its name is the tooltip: "Orbit", or "Orbit · 1 of 2 done today". The taskbar button says "Orbit - 1 running window".
  const icon = (list) => list.find((t) => t.seen && /^Orbit\b/.test(t.name) && !/running window|pinned/i.test(t.name));
  const corner = 'TopLevelWindowForOverflowXamlIsland';
  let t = icon(await inside(corner));
  if (!t) {
    const more = (await inside('Shell_TrayWnd')).find((x) => x.seen && /hidden icons/i.test(x.name));
    if (!more) throw new Error(`no hidden icons button: ${JSON.stringify((await inside('Shell_TrayWnd')).map((x) => x.name))}`);
    await desk('click', { x: more.x, y: more.y });
    t = await until('Orbit has no tray icon', async () => icon(await inside(corner))).catch(async (e) => {
      throw new Error(`${e.message}. The corner has: ${JSON.stringify((await inside(corner)).map((x) => [x.name, x.type, x.seen]))}`);
    });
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

function seed({ timed = [], routine = false, settings = {}, milestones = [1], tips = [] } = {}) {
  rmSync(DATA, { recursive: true, force: true });
  mkdirSync(DATA, { recursive: true });
  const now = new Date();
  const today = key(now);
  const task = (n, title, emoji, extra) => ({ id: uuid(n), title, emoji, color: n, minutes: 25, timeOfDay: 'anytime', repeatDays: [], date: today, startDate: today, excludedDates: [], notes: '', subtasks: [], createdAt: new Date(now - (99 - n) * 60_000).toISOString(), ...extra });
  const tasks = [
    task(1, 'Water the plants', '🪴', { minutes: 1 }),
    task(2, 'Write report', '📝', { notes: 'Two pages is enough', subtasks: [{ id: uuid(20), title: 'Open the file' }, { id: uuid(21), title: 'Write one line' }] }),
    ...(routine ? ['Wake up', 'Shower', 'Breakfast'] : []).map((title, i) => task(40 + i, title, '⏰', { timeOfDay: 'morning', startMinute: 420 + i * 20, repeatDays: [1, 2, 3, 4, 5, 6, 7], date: undefined })),
    ...timed.map(([title, startMinute], i) => task(3 + i, title, '🗓️', { startMinute: Math.min(1439, startMinute), timeOfDay: 'evening' })),
  ];
  writeFileSync(join(DATA, 'orbit-data.json'), JSON.stringify({
    userName: 'Sam', onboarded: true, tasks, activeDays: [today], unlockedMilestones: milestones, bestStreak: 1, dismissedTips: tips,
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
  async window() {
    console.log('\nThe main window');
    seed();
    await ready();
    await screenshot('start');
    await check('The whole window, title bar included, fits on the screen', async () => {
      const [w, s] = [await win('Orbit'), await desk('screen')];
      if (w.x < s.x - 1 || w.y < s.y - 1 || w.x + w.w > s.x + s.w + 1 || w.y + w.h > s.y + s.h + 1) throw new Error(`window ${w.w}x${w.h} at ${w.x},${w.y} on a ${s.w}x${s.h} screen`);
    });
    await titleBarWorks('at first');

    console.log('\nThe small windows');
    await check('The floating focus timer opens', async () => {
      await click('Orbit', 'Open the focus window');
      await until('no focus window', () => shown('Orbit focus'));
      await see('Orbit focus', 'Start');
    });
    await screenshot('focus-window');
    await titleBarWorks('with the focus timer open');
    await check('The floating timer starts, pauses and closes', async () => {
      await click('Orbit focus', 'Start');
      await click('Orbit focus', 'Pause');
      await see('Orbit focus', 'Resume');
      await screenshot('focus-window-paused');
      await click('Orbit focus', 'End');
      await see('Orbit focus', 'Start');
      await click('Orbit focus', 'Close');
      await until('it stayed open', async () => !(await shown('Orbit focus')));
    });
    await check('Ctrl + Alt + Space opens quick add, and it adds to the plan', async () => {
      await press('ctrl', 'alt', 'space');
      await until('no quick add window', () => shown('Orbit quick add'), 15_000);
      await see('Orbit quick add', 'Add anything');
      await sleep(700);
      await desk('type', { text: 'Buy stamps' });
      await see('Orbit quick add', 'Buy stamps');
      await screenshot('quick-add');
      await press('enter');
      await until('quick add stayed open', async () => !(await shown('Orbit quick add')));
      await see('Orbit', 'Open Buy stamps');
      await until('not saved to disk', () => saved().tasks.some((t) => t.title === 'Buy stamps'));
    });
    await check('Quick add opens a second time, and Escape closes it', async () => {
      await press('ctrl', 'alt', 'space');
      await until('no quick add window', () => shown('Orbit quick add'));
      await sleep(500);
      await press('escape');
      await until('it stayed open', async () => !(await shown('Orbit quick add')));
    });
    await titleBarWorks('after all that');

    console.log('\nA task, start to finish');
    await check('A task opens, with its steps and notes', async () => {
      const w = await win('Orbit');
      await desk('show', { handle: w.handle, how: 9 });
      await click('Orbit', 'Open Write report');
      const done = await see('Orbit', 'Done');
      await screenshot('task');
      // The steps and notes can be further down the card than the screen is tall.
      await desk('wheel', { x: done.x, y: done.y, clicks: -8 });
      await see('Orbit', 'Two pages is enough');
      await click('Orbit', 'Open the file');
      await until('the step was not saved', () => Object.values(saved().subtaskDone ?? {}).flat().includes(uuid(20)));
      await press('escape');
      await gone('Orbit', 'Two pages is enough');
    });
    await check('Ctrl + N opens the quick add bar, and its full page', async () => {
      await press('ctrl', 'n');
      await see('Orbit', "What's next?");
      await desk('type', { text: 'Post the parcel' });
      await see('Orbit', 'Add');
      await screenshot('quick-add-bar');
      await press('enter');
      await until('not saved to disk', () => saved().tasks.some((t) => t.title === 'Post the parcel'));
      await press('ctrl', 'n');
      await see('Orbit', "What's next?");
      await desk('type', { text: 'Plan the trip' });
      await click('Orbit', 'More options');
      await see('Orbit', 'Add task');
      await click('Orbit', /^Duration, /);
      await click('Orbit', '45m');
      await screenshot('add-task');
      await click('Orbit', 'Save');
      await until('not saved to disk', () => saved().tasks.some((t) => t.title === 'Plan the trip' && t.minutes === 45));
    });
    await check('Reschedule moves a task to tomorrow', async () => {
      const item = named(await things('Orbit'), 'Open Buy stamps');
      if (!item) await desk('wheel', { x: (await see('Orbit', 'Open Write report')).x, y: (await see('Orbit', 'Open Write report')).y, clicks: -3 });
      await click('Orbit', 'Open Buy stamps');
      // The button for Done stays on top of whatever is under it, so what's asked for has to come out from there first.
      const done = await see('Orbit', 'Done');
      await desk('wheel', { x: done.x, y: done.y - 120, clicks: -3 });
      await sleep(400);
      await click('Orbit', 'Reschedule');
      await see('Orbit', 'Next month');
      await screenshot('reschedule');
      await click('Orbit', 'Tomorrow');
      const next = new Date();
      next.setDate(next.getDate() + 1);
      await until('not saved to disk', () => saved().tasks.some((t) => t.title === 'Buy stamps' && t.date === key(next)));
    });

    console.log('\nIn the tray');
    await check('A focus session keeps going, and is counted, with Orbit closed to the tray', async () => {
      await click('Orbit', 'Open Water the plants');
      await click('Orbit', 'Start task');
      await see('Orbit', 'Tune in');
      await see('Orbit', 'Pause');
      await screenshot('focus-screen');
      await click('Orbit', 'Close');
      await until('the window stayed open', async () => !(await shown('Orbit')));
      const began = Date.now();
      await until('the minute never got counted', () => Object.values(saved().focusMinutes ?? {})[0] === 1, 75_000);
      const took = (Date.now() - began) / 1000;
      if (took > 66) throw new Error(`a one-minute session took ${took.toFixed(0)} s`);
      if (app.gone) throw new Error('Orbit quit');
    });
    await check('Opening Orbit again brings the window back', async () => {
      start();
      await until('the window never came back', () => shown('Orbit'), 15_000);
      await titleBarWorks('after the tray');
    });
    await check('The tray icon opens and closes its panel', async () => {
      await clickTray();
      await until('no tray panel', () => shown('Orbit tray'), 15_000);
      await see('Orbit tray', 'Open Orbit');
      await sleep(500);
      await screenshot('tray');
      const w = await win('Orbit');
      await desk('click', { x: w.x + 300, y: w.y + 17 });
      await until('the panel stayed open', async () => !(await shown('Orbit tray')));
      await clickTray();
      await until('no tray panel the second time', () => shown('Orbit tray'));
      await click('Orbit tray', 'Quick add');
      await until('no quick add window', () => shown('Orbit quick add'));
      await sleep(500);
      await press('escape');
    });
    await titleBarWorks('after using the tray icon');
    await check('Alt + F4 goes to the tray too', async () => {
      await desk('show', { handle: (await win('Orbit')).handle, how: 5 });
      await sleep(400);
      await press('alt', 'f4');
      await until('the window stayed open', async () => !(await shown('Orbit')));
      await sleep(800);
      if (app.gone) throw new Error('Orbit quit');
    });
    await check('Quit in the tray panel quits', async () => {
      await clickTray();
      await click('Orbit tray', 'Quit');
      await until('Orbit is still running', () => app.gone, 12_000);
    });
    await stop();
  },

  async reminder() {
    console.log('\nReminders');
    const now = minuteNow();
    seed({ timed: [['Stand up', now + 5], ['Call Mia', now + 6]] });
    await ready();
    await check('A reminder pops up and leaves the keyboard alone', async () => {
      await until('no reminder window', () => shown('Orbit reminder'), 30_000);
      await see('Orbit reminder', /^Stand up in/);
      if ((await win('Orbit reminder')).front) throw new Error('it took the focus');
    });
    await screenshot('reminder');
    await titleBarWorks('after a reminder');
    await check('The next reminder waits its turn', async () => {
      await click('Orbit reminder', 'Skip today');
      await see('Orbit reminder', /^Call Mia in/);
      if ((await win('Orbit reminder')).front) throw new Error('it took the focus');
      await until('the skip was not saved', () => Object.values(saved().status ?? {})[0]?.[uuid(3)] === 'skipped');
    });
    await check('Start on a reminder starts the timer', async () => {
      await click('Orbit reminder', 'Start');
      await until('no focus window', () => shown('Orbit focus'), 15_000);
      await see('Orbit focus', 'Pause');
    });
    await titleBarWorks('at the end');
    await stop();
  },

  async routines() {
    console.log('\nRoutines and milestones');
    seed({ routine: true, milestones: [1, 3, 7, 14, 30, 60], tips: ['reminders', 'braindump', 'focus', 'mood'] });
    await ready();
    await check('Repeating tasks fold into a morning routine that opens and remembers it', async () => {
      const folded = await see('Orbit', /^Morning routine, 3 tasks/);
      // The list can run past the bottom of the window, so look for its tasks anywhere on the page.
      const listed = async () => (await things('Orbit')).some((t) => t.name === 'Open Shower');
      if (await listed()) throw new Error('Shower is still in the open');
      await screenshot('routine-folded');
      await desk('click', { x: folded.x, y: folded.y });
      await until('the routine never opened', listed);
      await sleep(400);
      await screenshot('routine-open');
      await until('not saved to disk', () => saved().settings.openRoutines === 'morning');
    });
    await check('Progress shows every milestone, and one plays when clicked', async () => {
      await click('Orbit', 'Progress');
      await see('Orbit', 'Supernova, locked');
      await sleep(1800);
      await screenshot('milestones');
      await click('Orbit', 'Comet, unlocked');
      await see('Orbit', '14 days · unlocked');
      await sleep(900);
      await screenshot('milestone-comet');
    });
    await titleBarWorks('with the milestones moving');
    await stop();
  },
  async planet() {
    console.log('\nThe Planet tab');
    seed({ tips: ['reminders', 'braindump', 'focus', 'mood', 'tray'] });
    await ready();
    const game = () => Object.entries(saved().game ?? {});
    await check('Tasks have points', async () => {
      await see('Orbit', /^\d+ of \d+ points$/);
      await screenshot('points');
    });
    await check('A goal becomes a planet', async () => {
      await click('Orbit', 'Planet');
      await click('Orbit', 'Start my first planet');
      await sleep(700);
      await desk('type', { text: 'Learn the piano' });
      await sleep(300);
      await screenshot('new-goal');
      await click('Orbit', 'Save');
      // This machine has no graphics card, so everything waits while it draws the first planet.
      await until('not saved to disk', () => game().some(([k, v]) => k.startsWith('goal/') && v.title === 'Learn the piano' && v.kind === 'planet' && v.word), 45_000);
      await see('Orbit', /^A secret world/);
      await sleep(5000);
      await screenshot('planet');
    });
    await check('Finishing something pays, and the first level brings a probe', async () => {
      await click('Orbit', 'Plan');
      await click('Orbit', 'Finish Write report');
      await until('nothing was paid', () => game().some(([k]) => k.startsWith('earn/')));
      await see('Orbit', 'Level up', 20_000);
      await sleep(600);
      await screenshot('level-up');
    });
    await check('The probe lands where you say, and what it finds stays', async () => {
      await click('Orbit', 'Launch it');
      await see('Orbit', 'Something bright', 40_000);
      await screenshot('probe');
      await click('Orbit', 'Something bright');
      await until('the find was not saved', () => game().some(([k, v]) => k.startsWith('probe/') && v.k), 20_000);
      await see('Orbit', 'It stays here for good.', 40_000);
      await screenshot('found');
      await click('Orbit', 'Nice');
    });
    await titleBarWorks('with a planet turning');
    await stop();
  },
  async quitOnClose() {
    console.log('\nWith "keep running in the tray" off');
    seed({ settings: { closeToTray: false } });
    await ready();
    await check('A real Google calendar is read', async () => {
      await click('Orbit', 'Settings');
      await scrollTo('Orbit', 'Add a calendar');
      await click('Orbit', 'Add a calendar');
      await scrollTo('Orbit', 'Add calendar');
      await click('Orbit', 'Calendar address');
      await desk('type', { text: 'https://calendar.google.com/calendar/ical/en.indian%23holiday%40group.v.calendar.google.com/public/basic.ics' });
      await click('Orbit', 'Add calendar');
      await see('Orbit', 'Up to date', 40_000);
      await screenshot('calendar');
      const { sources } = JSON.parse(readFileSync(join(DATA, 'calendars.json'), 'utf8'));
      if (!/BEGIN:VEVENT/.test(sources[0]?.text ?? '')) throw new Error('the calendar has no events');
    });
    await check('Google is asked about a Gemini key, and a made-up one is refused', async () => {
      await scrollTo('Orbit', 'Set up Gemini');
      await click('Orbit', 'Set up Gemini');
      await sleep(300);
      await desk('type', { text: 'made-up-key' });
      await scrollTo('Orbit', 'Turn on Gemini');
      await click('Orbit', 'Turn on Gemini');
      // Nothing else gets past the web view's rules on which servers Orbit may talk to.
      await see('Orbit', /^Google didn't accept the key|^Gemini is busy/, 40_000);
      await screenshot('gemini-setup');
      await click('Orbit', 'Cancel');
    });
    await check('Close quits Orbit', async () => {
      await click('Orbit', 'Close');
      await until('Orbit is still running', () => app.gone, 12_000);
    });
    await stop();
  },
};

// Last of all, because Windows leaves its voice typing box on top of everything.
run.speak = async () => {
  console.log('\nSpeaking');
  seed();
  await ready();
  await check('Speak in quick add types into its window, which stays open', async () => {
    await press('ctrl', 'alt', 'space');
    await until('no quick add window', () => shown('Orbit quick add'), 15_000);
    await sleep(500);
    await click('Orbit quick add', 'Speak');
    await sleep(2500);
    await screenshot('speak-quick-add');
    await desk('type', { text: 'water ferns' });
    await see('Orbit quick add', 'Water ferns');
    await press('escape');
    await sleep(500);
    if (await shown('Orbit quick add')) await press('escape');
    await until('it stayed open', async () => !(await shown('Orbit quick add')));
  });
  await check('Speak opens Windows voice typing with the cursor in the box', async () => {
    await click('Orbit', 'Brain dump');
    await click('Orbit', 'Speak');
    await sleep(2500);
    await screenshot('speak');
    await desk('type', { text: 'call mom tomorrow' });
    await see('Orbit', 'Add 1 to my plan');
  });
  await stop();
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
