// The Gemini client, with the same cases as the iPhone app's logic tests.
import { beforeEach, describe, expect, it } from 'vitest';
import { guessEmoji } from '../src/model/catalog';
import { GEMINI_MODELS, GeminiClient, newestFlash, planInstructions } from '../src/model/gemini';
import { FAKE_KEY, FakeGemini } from './fakeGemini';

let google: FakeGemini;
let gemini: GeminiClient;
beforeEach(() => {
  google = new FakeGemini();
  gemini = new GeminiClient(FAKE_KEY, google.fetch);
});
const now = new Date(2026, 11, 22, 14, 7);
const models = () => google.asked.map((a) => a.model);
const T = (o: object) => ({ emoji: '🌀', date: '2026-12-22', time: null, part: 'anytime', minutes: 5, priority: 'low', steps: [], ...o });
const MESS = JSON.stringify({
  tasks: [
    T({ title: ' Finish   the report ', emoji: '📄', minutes: 60, priority: 'high', steps: ['Open the file', { title: 'open the file', minutes: 3 }, { title: 'Write one line', minutes: 900 }, { title: 'Send it', minutes: 'x' }, ''], tags: ['work', '#Deep  focus', 'Work', 'third'] }),
    T({ title: 'Gym', emoji: 'not an emoji', time: '18:00', part: 'morning', minutes: 45, priority: 'none' }),
    T({ title: 'Do laundry', emoji: '🧺', part: 'evening', minutes: 9000, priority: 'odd' }),
    T({ title: 'Pay rent', emoji: '💳', date: '2027-01-02', time: '25:99', priority: 'medium' }),
    T({ title: 'Old thing', emoji: '🕰️', date: '2020-01-01' }),
    T({ title: '' }),
  ],
});

describe('Gemini', () => {
  it('tells a good key from a bad one', async () => {
    await expect(gemini.check()).resolves.toBeUndefined();
    await expect(new GeminiClient('wrong', google.fetch).check()).rejects.toMatchObject({ kind: 'badKey' });
    expect(google.asked).toEqual([]);
  });

  it('keeps what the model says within reason', async () => {
    google.says = MESS;
    const tasks = await gemini.plan('a mess', 'organize', now);
    expect(tasks.map((t) => t.title)).toEqual(['Finish the report', 'Gym', 'Do laundry', 'Pay rent', 'Old thing']);
    expect(tasks[0].steps).toEqual([{ title: 'Open the file' }, { title: 'Write one line', minutes: 60 }, { title: 'Send it' }]);
    expect([tasks[0].tags, tasks[1].tags]).toEqual([['work', 'deep focus'], undefined]);
    expect([tasks[1].startMinute, tasks[1].timeOfDay, tasks[1].emoji]).toEqual([1080, 'evening', guessEmoji('Gym')]);
    expect(tasks.map((t) => t.dayOffset)).toEqual([0, 0, 0, 11, 0]);
    expect([tasks[2].minutes, tasks[2].priority, tasks[3].startMinute, tasks[4].emoji]).toEqual([600, 'none', undefined, '🕰️']);
  });

  it('lays out a day from now on', async () => {
    google.says = MESS;
    const tasks = await gemini.plan('a mess', 'planDay', now);
    expect(tasks.map((t) => t.title)).toEqual(['Finish the report', 'Old thing', 'Gym', 'Do laundry', 'Pay rent']);
    expect([tasks[0].startMinute, tasks[3].startMinute]).toEqual([14 * 60 + 15, undefined]);
  });

  it('sends only what was written, and says what day it is', async () => {
    expect(planInstructions('planDay', now)).toContain('14:07 on Tuesday 2026-12-22. The next days are Wednesday 2026-12-23');
    await gemini.plan('call mom', 'organize', now);
    const { body } = google.asked[0];
    expect(models()).toEqual([GEMINI_MODELS[0]]);
    expect(body.contents).toEqual([{ role: 'user', parts: [{ text: 'call mom' }] }]);
    expect(body.generationConfig.responseMimeType).toBe('application/json');
    expect(body.generationConfig.responseJsonSchema.required).toEqual(['tasks']);
  });

  it("offers the tags already in use, and keeps the way they're written", async () => {
    expect(planInstructions('organize', now)).toContain('at most one broad one');
    const tasks = await gemini.plan('a trip', 'organize', now, undefined, { tags: ['Travel', 'Work'] });
    expect(google.asked[0].body.systemInstruction.parts[0].text).toContain('Use these when you can: "Travel", "Work".');
    expect(tasks.map((t) => t.tags)).toEqual([['Travel'], ['Travel'], ['family'], undefined]);
  });

  it('reads a photo, with or without words', async () => {
    const photo = { mimeType: 'image/jpeg', data: 'AAAA' };
    await gemini.plan('  ', 'organize', now, undefined, { photo });
    await gemini.plan('only the top half', 'organize', now, undefined, { photo });
    const said = google.asked.map((a) => a.body.contents[0].parts);
    expect(said).toEqual([[{ text: 'Everything is in the photo.' }, { inlineData: photo }], [{ text: 'only the top half' }, { inlineData: photo }]]);
    expect(planInstructions('organize', now, { photo })).toContain('There is a photo too.');
    expect(planInstructions('organize', now)).not.toContain('photo');
  });

  it('goes on to the next model when one is used up or busy', async () => {
    google.script = [429, 503];
    await gemini.plan('call mom', 'organize');
    expect(models()).toEqual(GEMINI_MODELS);
    google.script = [503, 429, 503];
    await expect(gemini.plan('call mom', 'organize')).rejects.toMatchObject({ kind: 'limit' });
  });

  it('stops when the key has no free use', async () => {
    google.script = [412];
    await expect(gemini.plan('call mom', 'organize')).rejects.toMatchObject({ kind: 'notAllowed' });
    expect(google.asked.length).toBe(1);
  });

  it('asks again more plainly when a setting is refused', async () => {
    google.script = [400];
    await gemini.plan('call mom', 'organize');
    expect(models()).toEqual([GEMINI_MODELS[0], GEMINI_MODELS[0]]);
    expect(Object.keys(google.asked[1].body.generationConfig)).toEqual(['responseMimeType']);
  });

  it('finds a newer model once these are retired', async () => {
    google.retired = new Set(GEMINI_MODELS);
    await gemini.plan('call mom', 'organize');
    expect(models().at(-1)).toBe('gemini-9.1-flash');
    expect(newestFlash(['models/gemini-3.8-flash', 'models/gemini-10-flash', 'models/gemini-11-flash-lite'])).toBe('gemini-10-flash');
  });

  it('refuses an answer that is not a plan', async () => {
    google.says = "Sorry, I can't help with that.";
    await expect(gemini.plan('call mom', 'organize')).rejects.toMatchObject({ kind: 'badReply' });
    google.says = '{"tasks":[]}';
    await expect(gemini.plan('hello', 'organize')).rejects.toMatchObject({ kind: 'badReply' });
  });

  it('says so when there is no internet', async () => {
    const offline = new GeminiClient(FAKE_KEY, async () => { throw new TypeError('Failed to fetch'); });
    await expect(offline.plan('call mom', 'organize')).rejects.toMatchObject({ kind: 'offline' });
  });

  it('suggests steps the task does not have yet', async () => {
    expect(await gemini.steps('Call the dentist', 10, ['open your notes app'])).toEqual([{ title: 'Write down three questions', minutes: 3 }, { title: "Find the clinic's number", minutes: 2 }, { title: 'Press call', minutes: 5 }]);
  });
});
