// Puts the planet's page together in one file, and the game's rules in another, for every place that uses them.
//   node planet/build.mjs [folder of the iPhone repository] [folder of the planner skill]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const [phone, skill] = process.argv.slice(2);
const put = (path, text) => (mkdirSync(dirname(path), { recursive: true }), writeFileSync(path, text), console.log(path, Math.round(text.length / 1024) + ' KB'));

const parts = ['shapes', 'worlds', 'forms', 'finds', 'planet', 'page'].map((n) => readFileSync(join(here, n + '.js'), 'utf8'));
const page = readFileSync(join(here, 'page.html'), 'utf8');
// The Windows app's rules don't allow scripts inside a page, so there they're in a file next to it. On the iPhone it's all one page.
put(join(root, 'public/planet.html'), page.replace('<!--scripts-->', '<script src="planet.js"></script>'));
put(join(root, 'public/planet.js'), parts.join('\n'));
if (phone) put(join(phone, 'Orbit/Resources/Game/planet.html'), page.replace('<!--scripts-->', () => parts.map((s) => `<script>\n${s.replaceAll('</script', '<\\/script')}\n</script>`).join('\n')));

const out = await build({ root, configFile: false, logLevel: 'error', build: { write: false, minify: false, target: 'es2020', lib: { entry: join(root, 'src/game/index.ts'), name: 'OrbitGame', formats: ['iife'], fileName: () => 'game.js' } } });
const code = `// Made from src/game in Orbit-Windows-App (node planet/build.mjs). Change it there, not here.\n${(Array.isArray(out) ? out[0] : out).output[0].code}\nif (typeof module !== 'undefined') module.exports = OrbitGame;\n`;
if (phone) put(join(phone, 'Orbit/Resources/Game/game.js'), code);
if (skill) put(join(skill, 'scripts/game.js'), code);
