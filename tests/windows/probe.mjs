// Released app: click the title bar by position, open the floating focus timer, click the title bar again.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
const EXE = process.argv[2];
const DATA = join(process.env.APPDATA, 'app.orbit.windows');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = spawn('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', resolve('tests/windows/desktop.ps1')], { stdio: ['pipe', 'pipe', 'inherit'] });
const answers = [];
createInterface({ input: ps.stdout }).on('line', (l) => answers.shift()?.(JSON.parse(l)));
const desk = (cmd, a = {}) => new Promise((r) => (answers.push(r), ps.stdin.write(JSON.stringify({ cmd, ...a }) + '\n')));
rmSync(DATA, { recursive: true, force: true }); mkdirSync(DATA, { recursive: true });
writeFileSync(join(DATA, 'orbit-data.json'), JSON.stringify({ userName: 'Sam', onboarded: true, settings: { eveningCheckIn: false } }));
const app = spawn(EXE, [], { stdio: 'ignore' });
await sleep(9000);
const win = async () => (await desk('windows', { pid: app.pid })).windows.find((w) => w.title === 'Orbit');
let w = await win();
await desk('move', { handle: w.handle, x: 0, y: 0, w: 1000, h: 700 }); await sleep(800);
const bar = async (label) => {
  w = await win();
  await desk('click', { x: w.x + w.w - 69, y: w.y + 17 }); await sleep(1200);
  const max = (await win()).maximized;
  w = await win();
  if (max) { await desk('click', { x: w.x + w.w - 69, y: w.y + 17 }); await sleep(1200); }
  const back = !(await win()).maximized;
  w = await win();
  await desk('click', { x: w.x + w.w - 115, y: w.y + 17 }); await sleep(1200);
  const min = (await win()).minimized;
  if (min) { await desk('show', { handle: w.handle, how: 9 }); await sleep(800); }
  console.log(`PROBE ${label}: maximise ${max ? 'works' : 'DEAD'}, restore ${max && back ? 'works' : 'DEAD'}, minimise ${min ? 'works' : 'DEAD'}`);
};
const shot = async (n) => { await desk('shot', { path: resolve(n + '.jpg') }); console.log(`SHOT ${n} ${readFileSync(n + '.jpg').toString('base64')}`); };
await bar('before opening the focus timer');
w = await win();
await desk('click', { x: w.x + 60, y: w.y + 280 }); // the dial in the side menu
await sleep(5000);
await shot('probe-after-focus');
console.log('PROBE windows', JSON.stringify((await desk('windows', { pid: app.pid })).windows.map((x) => [x.title, x.visible])));
await bar('after opening the focus timer');
w = await win();
await desk('click', { x: w.x + w.w - 23, y: w.y + 17 }); await sleep(2000);
console.log(`PROBE close ${(await win())?.visible ? 'DEAD' : 'works'}`);
await shot('probe-end');
spawnSync('taskkill', ['/PID', String(app.pid), '/T', '/F']); ps.kill(); process.exit(0);
