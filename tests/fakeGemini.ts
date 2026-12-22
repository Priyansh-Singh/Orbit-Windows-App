// A stand-in for Google's Gemini API, for the tests. The iPhone app has the same one (Orbit/App/FakeGemini.swift).
export const FAKE_KEY = 'fake-gemini-key';

const day = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export class FakeGemini {
  /** What it does with the next requests: a status code each, or 200 for a proper answer. Empty means 200. */
  script: number[] = [];
  /** Models that answer 404, as retired ones do. */
  retired = new Set<string>();
  /** Replaces the model's own words. */
  says?: string;
  asked: { model: string; body: any }[] = [];

  respond(url: string, headers: Headers, body?: string): { status: number; text: string } {
    const json = (status: number, o: unknown) => ({ status, text: JSON.stringify(o) });
    const error = (code: number, status: string, message: string, reason?: string) =>
      json(code, { error: { code, message, status, details: reason ? [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason, domain: 'googleapis.com' }] : [] } });
    if (headers.get('x-goog-api-key') !== FAKE_KEY) return error(400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.', 'API_KEY_INVALID');
    const path = new URL(url).pathname.replace('/v1beta/', '');
    if (path === 'models') {
      return json(200, { models: ['gemini-9.1-flash', 'gemini-9.2-pro', 'gemini-9.0-flash', 'gemini-9.5-flash-image'].map((n) => ({ name: `models/${n}`, supportedGenerationMethods: ['generateContent'] })) });
    }
    const model = /^models\/(.+):generateContent$/.exec(path)?.[1] ?? '';
    this.asked.push({ model, body: JSON.parse(body ?? '{}') });
    if (this.retired.has(model)) return error(404, 'NOT_FOUND', 'This model is no longer available.');
    const status = this.script.shift() ?? 200;
    if (status === 400) return error(400, 'INVALID_ARGUMENT', 'Request contains an invalid argument.');
    if (status === 412) return error(400, 'FAILED_PRECONDITION', 'Gemini API free tier is not available in your country.');
    if (status === 429) return error(429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota.');
    if (status !== 200) return error(status, 'UNAVAILABLE', 'The model is overloaded.');
    const wantsSteps = body?.includes('Task: ');
    const text = this.says ?? JSON.stringify(wantsSteps ? { steps: ['Open your notes app', 'Write down three questions', "Find the clinic's number", 'Press call'] } : {
      tasks: [
        { title: 'Find your passport', emoji: '🛂', date: day(0), time: null, part: 'anytime', minutes: 15, priority: 'high', steps: ['Check the desk drawer', 'Check the travel bag', 'Put it by the door'] },
        { title: 'Pack for the trip', emoji: '🧳', date: day(0), time: null, part: 'evening', minutes: 45, priority: 'medium', steps: ['Put the bag on the bed', 'Lay out three outfits', 'Pack chargers'] },
        { title: 'Call Mom', emoji: '📞', date: day(1), time: '17:00', part: 'evening', minutes: 20, priority: 'none', steps: [] },
        { title: 'Sort out the garage', emoji: '🧹', date: day(1), time: null, part: 'anytime', minutes: 60, priority: 'low', steps: ['Clear one shelf', 'Fill one bin bag'] },
      ],
    });
    return json(200, { candidates: [{ content: { role: 'model', parts: [{ text: 'Let me think.', thought: true }, { text }] }, finishReason: 'STOP' }] });
  }

  fetch: typeof fetch = async (url, init) => {
    init?.signal?.throwIfAborted();
    const r = this.respond(String(url), new Headers(init?.headers), init?.body as string | undefined);
    return new Response(r.text, { status: r.status });
  };
}
