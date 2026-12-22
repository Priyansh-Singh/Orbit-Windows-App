// TEMP: how Google's real server reacts to Orbit's requests, without a working key.
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { GeminiClient } from '../src/model/gemini';
const log = (t: string) => appendFileSync('wire.log', t + '\n');
it.runIf(process.env.WIRE)('wire', async () => {
const show = async (what: string, r: Response) => log(`WIRE ${what}: ${r.status} ${(await r.text()).replace(/\s+/g, ' ').slice(0, 420)}`);
const sent: [string, RequestInit][] = [];
const client = new GeminiClient('made-up-key', async (u, i) => { sent.push([String(u), i!]); return fetch(u, i); });
for (const f of [() => client.check(), () => client.plan('call mom', 'organize'), () => client.steps('Call the dentist', 10, [])]) await f().then(() => log('WIRE accepted?!'), (e) => log(['WIRE client says', e.kind, e.message)].join(' '));
for (const [u, i] of sent) await show(`${i.method} ${u.split('v1beta/')[1]}`, await fetch(u, { ...i, signal: undefined }));
const [u, i] = sent[1];
const body = JSON.parse(i.body as string);
await show('a field that does not exist', await fetch(u, { ...i, signal: undefined, body: JSON.stringify({ ...body, generationConfig: { ...body.generationConfig, noSuchField: 1 } }) }));
await show('a thinking level that does not exist', await fetch(u, { ...i, signal: undefined, body: JSON.stringify({ ...body, generationConfig: { ...body.generationConfig, thinkingConfig: { thinkingLevel: 'nonsense' } } }) }));
const d = await (await fetch('https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta')).json();
const S = d.schemas ?? {};
log(['WIRE config fields:', Object.keys(S.GenerationConfig?.properties ?? {}).join(' ')].join(' '));
log(['WIRE responseJsonSchema:', String(S.GenerationConfig?.properties?.responseJsonSchema?.description).slice(0, 900)].join(' '));
log(['WIRE thinkingLevel:', JSON.stringify(S.ThinkingConfig?.properties?.thinkingLevel).slice(0, 700)].join(' '));
log(['WIRE request fields:', Object.keys(S.GenerateContentRequest?.properties ?? {}).join(' ')].join(' '));
}, 120_000);
