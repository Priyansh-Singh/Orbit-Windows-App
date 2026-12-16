// A fake GitHub contents API, the same as the iPhone app's FakeGitHub.swift, as a fetch function.
export class FakeGitHub {
  static token = 'fake-token';
  static owner = 'me';
  static repo = 'orbit-data';

  files = new Map<string, { sha: string; text: string }>();
  private blobs = new Map<string, string>();
  private hasCommits = false;
  private counter = 0;
  listings = 0;
  notModified = 0;
  blobReads = 0;
  writes = 0;
  commitMessages: string[] = [];
  rateLimitNext = false;
  conflictNextWrite = false;

  static target() {
    return { owner: FakeGitHub.owner, repo: FakeGitHub.repo };
  }

  put(name: string, text: string) {
    const sha = this.nextSha();
    this.files.set(name, { sha, text });
    this.blobs.set(sha, text);
    this.hasCommits = true;
  }

  text(name: string) {
    return this.files.get(name)?.text;
  }

  names() {
    return [...this.files.keys()].sort();
  }

  private nextSha() {
    this.counter += 1;
    return this.counter.toString(16).padStart(40, '0');
  }

  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const headers = new Headers(init?.headers);
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? init.body : undefined;
    const { status, headers: out, text } = this.respond(url.pathname, method, headers, body);
    return new Response(status === 304 ? null : text, { status, headers: out });
  };

  respond(path: string, method: string, headers: Headers, body?: string): { status: number; headers: Record<string, string>; text: string } {
    const json = (status: number, object: unknown, extra: Record<string, string> = {}) => ({
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...extra },
      text: JSON.stringify(object),
    });
    if (headers.get('Authorization') !== 'Bearer ' + FakeGitHub.token) return json(401, { message: 'Bad credentials' });
    const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
    if (parts.length < 3 || parts[0] !== 'repos' || parts[1] !== FakeGitHub.owner || parts[2] !== FakeGitHub.repo) return json(404, { message: 'Not Found' });
    const rest = parts.slice(3);

    if (method === 'GET' && rest.length === 0) return json(200, { full_name: `${FakeGitHub.owner}/${FakeGitHub.repo}`, private: true, default_branch: 'main' });

    if (method === 'GET' && rest.length === 1 && rest[0] === 'contents') {
      if (this.rateLimitNext) {
        this.rateLimitNext = false;
        const reset = Math.floor(Date.now() / 1000) + 120;
        return json(403, { message: 'API rate limit exceeded' }, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) });
      }
      this.listings++;
      if (!this.hasCommits) return json(404, { message: 'This repository is empty.' });
      const names = this.names();
      const etag = '"' + names.map((n) => `${n}=${this.files.get(n)!.sha}`).join(',') + '"';
      if (headers.get('If-None-Match') === etag) {
        this.notModified++;
        return { status: 304, headers: { ETag: etag }, text: '' };
      }
      const items = names.map((name) => ({ name, path: name, sha: this.files.get(name)!.sha, size: this.files.get(name)!.text.length, type: 'file' }));
      return json(200, items, { ETag: etag });
    }

    if (method === 'GET' && rest.length === 3 && rest[0] === 'git' && rest[1] === 'blobs') {
      const text = this.blobs.get(rest[2]);
      if (text === undefined) return json(404, { message: 'Not Found' });
      this.blobReads++;
      const b64 = Buffer.from(text, 'utf8').toString('base64').replace(/(.{64})/g, '$1\n');
      return json(200, { sha: rest[2], size: text.length, encoding: 'base64', content: b64 + '\n' });
    }

    if (method === 'PUT' && rest.length === 2 && rest[0] === 'contents') {
      const name = rest[1];
      let object: { message?: string; content?: string; sha?: string };
      try {
        object = JSON.parse(body ?? '');
      } catch {
        return json(422, { message: 'Invalid request.' });
      }
      if (typeof object.message !== 'string' || typeof object.content !== 'string') return json(422, { message: 'Invalid request.' });
      const text = Buffer.from(object.content, 'base64').toString('utf8');
      if (this.conflictNextWrite) {
        this.conflictNextWrite = false;
        this.put(name, '{}');
        return json(409, { message: `${name} does not match ${object.sha ?? ''}` });
      }
      const existing = this.files.get(name);
      if (existing) {
        if (!object.sha) return json(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' });
        if (object.sha !== existing.sha) return json(409, { message: `${name} does not match ${object.sha}` });
      }
      const created = !existing;
      const sha = this.nextSha();
      this.files.set(name, { sha, text });
      this.blobs.set(sha, text);
      this.hasCommits = true;
      this.writes++;
      this.commitMessages.push(object.message);
      return json(created ? 201 : 200, { content: { name, path: name, sha }, commit: { sha: this.nextSha(), message: object.message } });
    }

    return json(404, { message: 'Not Found' });
  }
}
