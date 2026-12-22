// TEMP: how Google's real server reacts to Orbit's requests, without a working key.
import { appendFileSync } from 'node:fs';
import { it } from 'vitest';
import { GeminiClient } from '../src/model/gemini';

const log = (...t: unknown[]) => appendFileSync('wire.log', `WIRE ${t.join(' ')}\n`);
const show = async (what: string, r: Response) => log(what, r.status, (await r.text()).replace(/\s+/g, ' ').slice(0, 420));

it.runIf(process.env.WIRE)('wire', async () => {
  const sent: [string, RequestInit][] = [];
  const client = new GeminiClient('made-up-key', async (u, i) => {
    sent.push([String(u), i!]);
    return fetch(u, i);
  });
  for (const f of [() => client.check(), () => client.plan('call mom', 'organize'), () => client.steps('Call the dentist', 10, [])]) {
    await f().then(() => log('accepted?!'), (e) => log('client says', e.kind, e.message));
  }
  for (const [u, i] of sent) await show(`${i.method} ${u.split('v1beta/')[1]}`, await fetch(u, { ...i, signal: undefined }));
  const [u, i] = sent[1];
  const body = JSON.parse(i.body as string);
  const variant = (config: object) => fetch(u, { ...i, signal: undefined, body: JSON.stringify({ ...body, generationConfig: { ...body.generationConfig, ...config } }) });
  await show('a field that does not exist:', await variant({ noSuchField: 1 }));
  await show('a thinking level that does not exist:', await variant({ thinkingConfig: { thinkingLevel: 'nonsense' } }));
  await show('thinking level LOW:', await variant({ thinkingConfig: { thinkingLevel: 'LOW' } }));
  const d = await (await fetch('https://generativelanguage.googleapis.com/$discovery/rest?version=v1beta')).json();
  const S = d.schemas ?? {};
  const config = S.GenerationConfig?.properties ?? {};
  log('config fields:', Object.keys(config).join(' '));
  log('responseJsonSchema:', String(config.responseJsonSchema?.description).slice(0, 900));
  log('thinkingLevel:', JSON.stringify(S.ThinkingConfig?.properties?.thinkingLevel ?? null).slice(0, 700));
  log('request fields:', Object.keys(S.GenerateContentRequest?.properties ?? {}).join(' '));
}, 120_000);
