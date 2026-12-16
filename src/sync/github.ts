// Keeps the sync files at the top of a GitHub repository, through the REST API (docs/sync-v2.md, "Storage").
// A port of GitHubStorage in Orbit/Model/SyncStorage.swift. Each save is one commit.

export type GitHubErrorKind = 'badToken' | 'noRepo' | 'noWriteAccess' | 'rateLimited' | 'offline' | 'server' | 'badResponse';

export class GitHubError extends Error {
  constructor(
    public kind: GitHubErrorKind,
    public repo = '',
    public until = 0,
    public status = 0,
    public serverMessage = '',
  ) {
    super(describeGitHub(kind, repo, until, status, serverMessage));
  }
}

function describeGitHub(kind: GitHubErrorKind, repo: string, until: number, status: number, message: string): string {
  switch (kind) {
    case 'badToken':
      return "GitHub didn't accept the token. It may have expired. Paste a new one in Settings.";
    case 'noRepo':
      return `Orbit can't find ${repo} on GitHub. Check the name, and that the token was given access to it.`;
    case 'noWriteAccess':
      return `The token can read ${repo} but can't save to it. Give it Contents: Read and write.`;
    case 'rateLimited':
      return `GitHub asked Orbit to slow down. It'll try again at ${new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
    case 'offline':
      return "Couldn't reach GitHub. Orbit will try again when you're online.";
    case 'server':
      return message ? `GitHub said: ${message} (${status})` : `GitHub had a problem (${status}). Orbit will try again.`;
    case 'badResponse':
      return "GitHub sent back something Orbit didn't understand. Nothing was changed.";
  }
}

export interface StorageEntry {
  name: string;
  /** A blob SHA: changes whenever the file does. */
  version: string;
}

export interface SyncStorage {
  readonly displayName: string;
  list(): Promise<StorageEntry[]>;
  read(entry: StorageEntry): Promise<string | undefined>;
  write(name: string, text: string, message: string): Promise<void>;
  signature(fresh: boolean): Promise<string | undefined>;
}

export const SYNC_FILES = {
  legacy: 'Orbit.json',
  proposals: 'Orbit-proposals.json',
  prefix: 'Orbit-',
  isDeviceFile: (name: string) => name.startsWith('Orbit-') && name.endsWith('.json') && name !== 'Orbit-proposals.json',
  isSyncFile: (name: string) => SYNC_FILES.isDeviceFile(name) || name === 'Orbit.json',
  deviceFileName: (id: string) => `Orbit-${id}.json`,
};

export interface GitHubTarget {
  owner: string;
  repo: string;
}

export const fullName = (t: GitHubTarget) => `${t.owner}/${t.repo}`;

/** Takes "owner/repo", "github.com/owner/repo" or a full URL, with or without ".git". */
export function parseTarget(text: string): GitHubTarget | undefined {
  let s = text.trim();
  for (const prefix of ['https://', 'http://', 'www.', 'github.com/', 'github.com:', 'git@github.com:']) {
    if (s.toLowerCase().startsWith(prefix)) s = s.slice(prefix.length);
  }
  if (s.endsWith('/')) s = s.slice(0, -1);
  if (s.toLowerCase().endsWith('.git')) s = s.slice(0, -4);
  const parts = s.split('/');
  if (parts.length < 2) return undefined;
  const [owner, repo] = parts;
  const ok = (x: string) => x.length > 0 && /^[\p{L}\p{N}\-_.]+$/u.test(x);
  return ok(owner) && ok(repo) ? { owner, repo } : undefined;
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function fromBase64(b64: string): string {
  const binary = atob(b64.replace(/[^A-Za-z0-9+/=]/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

interface Response {
  status: number;
  body: unknown;
  headers: Headers;
}

export class GitHubStorage implements SyncStorage {
  static apiBase = 'https://api.github.com';

  private entries = new Map<string, string>();
  private listed = false;
  private etag: string | undefined;
  /** blob SHA -> text. A SHA always means the same bytes, so these never go stale. */
  private blobs = new Map<string, string>();
  requestCount = 0;

  constructor(
    public readonly target: GitHubTarget,
    private readonly token: string,
    private readonly fetcher: typeof fetch = (...args) => fetch(...args),
    private readonly apiBase = GitHubStorage.apiBase,
  ) {
    this.token = token.trim();
  }

  get displayName() {
    return fullName(this.target);
  }

  private get repoPath() {
    return `/repos/${encodeURIComponent(this.target.owner)}/${encodeURIComponent(this.target.repo)}`;
  }

  /** Checks that the repository is there and the token can see it. */
  async check(): Promise<void> {
    const r = await this.send('GET', this.repoPath);
    if (r.status !== 200) throw this.problem(r, false);
  }

  async list(): Promise<StorageEntry[]> {
    await this.refreshListing();
    return [...this.entries.keys()].sort().map((name) => ({ name, version: this.entries.get(name) ?? '' }));
  }

  async read(entry: StorageEntry): Promise<string | undefined> {
    const cached = this.blobs.get(entry.version);
    if (cached !== undefined) return cached;
    const r = await this.send('GET', `${this.repoPath}/git/blobs/${entry.version}`);
    if (r.status === 404) return undefined;
    if (r.status !== 200) throw this.problem(r, false);
    const o = r.body as { content?: unknown; encoding?: unknown };
    if (!o || typeof o.content !== 'string') throw new GitHubError('badResponse');
    let text: string;
    try {
      text = (o.encoding ?? 'base64') === 'base64' ? fromBase64(o.content) : o.content;
    } catch {
      throw new GitHubError('badResponse');
    }
    this.blobs.set(entry.version, text);
    return text;
  }

  async write(name: string, text: string, message: string): Promise<void> {
    if (!this.listed) await this.refreshListing();
    for (let attempt = 0; attempt < 2; attempt++) {
      const body: Record<string, string> = { message, content: toBase64(text) };
      const sha = this.entries.get(name);
      if (sha) body.sha = sha;
      const r = await this.send('PUT', `${this.repoPath}/contents/${encodeURIComponent(name)}`, body);
      if (r.status === 200 || r.status === 201) {
        const newSha = (r.body as { content?: { sha?: unknown } })?.content?.sha;
        if (typeof newSha !== 'string') throw new GitHubError('badResponse');
        this.entries.set(name, newSha);
        this.blobs.set(newSha, text);
        return;
      }
      if ((r.status === 409 || r.status === 422) && attempt === 0) {
        // The file changed since Orbit last looked (or wasn't there yet): look again and retry once.
        this.etag = undefined;
        await this.refreshListing();
        continue;
      }
      throw this.problem(r, true);
    }
    throw new GitHubError('server', '', 0, 409, 'The sync file kept changing while Orbit saved it');
  }

  async signature(fresh: boolean): Promise<string | undefined> {
    if (fresh || !this.listed) await this.refreshListing();
    const names = [...this.entries.keys()].filter((n) => SYNC_FILES.isSyncFile(n) || n === SYNC_FILES.proposals).sort();
    if (!names.length) return undefined;
    return names.map((n) => `${n}:${this.entries.get(n) ?? ''}`).join('|');
  }

  /** Lists the top of the repository. Asks "has it changed?" first, so an unchanged repo costs nothing. */
  private async refreshListing(): Promise<void> {
    const r = await this.send('GET', `${this.repoPath}/contents`, undefined, this.listed ? this.etag : undefined);
    if (r.status === 304) return;
    if (r.status === 200) {
      if (!Array.isArray(r.body)) throw new GitHubError('badResponse');
      const found = new Map<string, string>();
      for (const item of r.body as { type?: unknown; name?: unknown; sha?: unknown }[]) {
        if (item?.type === 'file' && typeof item.name === 'string' && typeof item.sha === 'string') found.set(item.name, item.sha);
      }
      this.entries = found;
      this.etag = r.headers.get('etag') ?? undefined;
      this.listed = true;
      const live = new Set(found.values());
      for (const sha of [...this.blobs.keys()]) if (!live.has(sha)) this.blobs.delete(sha);
      return;
    }
    if (r.status === 404 && message(r.body).toLowerCase().includes('empty')) {
      // A brand-new repository with no files yet.
      this.entries = new Map();
      this.etag = undefined;
      this.listed = true;
      return;
    }
    throw this.problem(r, false);
  }

  private async send(method: string, path: string, json?: unknown, etag?: string): Promise<Response> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (etag) headers['If-None-Match'] = etag;
    if (json !== undefined) headers['Content-Type'] = 'application/json';
    let res: globalThis.Response;
    try {
      res = await this.fetcher(this.apiBase + path, {
        method,
        headers,
        body: json === undefined ? undefined : JSON.stringify(json),
        cache: 'no-store',
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      throw new GitHubError('offline');
    } finally {
      this.requestCount++;
    }
    let body: unknown = undefined;
    if (res.status !== 304) {
      const text = await res.text().catch(() => '');
      try {
        body = text ? JSON.parse(text) : undefined;
      } catch {
        body = undefined;
      }
    }
    return { status: res.status, body, headers: res.headers };
  }

  private problem(r: Response, writing: boolean): GitHubError {
    const msg = message(r.body);
    const remaining = r.headers.get('x-ratelimit-remaining');
    const retry = r.headers.get('retry-after');
    const limited = r.status === 429 || (r.status === 403 && (remaining === '0' || retry !== null || msg.toLowerCase().includes('rate limit')));
    if (limited) {
      let until = Date.now() + 60_000;
      const reset = r.headers.get('x-ratelimit-reset');
      if (retry !== null && !Number.isNaN(Number(retry))) until = Date.now() + Math.max(Number(retry), 1) * 1000;
      else if (reset !== null && !Number.isNaN(Number(reset))) until = Math.max(Number(reset) * 1000, Date.now() + 5000);
      return new GitHubError('rateLimited', fullName(this.target), until);
    }
    switch (r.status) {
      case 401:
        return new GitHubError('badToken');
      case 403:
        return new GitHubError(writing ? 'noWriteAccess' : 'noRepo', fullName(this.target));
      case 404:
        return new GitHubError('noRepo', fullName(this.target));
      default:
        return new GitHubError('server', fullName(this.target), 0, r.status, msg);
    }
  }
}

function message(body: unknown): string {
  return body && typeof body === 'object' && typeof (body as { message?: unknown }).message === 'string' ? (body as { message: string }).message : '';
}

/** Files in memory, for tests and for the browser preview. */
export class MemoryStorage implements SyncStorage {
  files = new Map<string, string>();
  writes = 0;
  displayName = 'memory';
  private version = 0;
  private versions = new Map<string, string>();

  async list() {
    return [...this.files.keys()].sort().map((name) => ({ name, version: this.versions.get(name) ?? '' }));
  }
  async read(entry: StorageEntry) {
    return this.files.get(entry.name);
  }
  async write(name: string, text: string) {
    this.files.set(name, text);
    this.versions.set(name, String(++this.version));
    this.writes++;
  }
  async signature() {
    const names = [...this.files.keys()].filter(SYNC_FILES.isSyncFile).sort();
    return names.length ? names.map((n) => `${n}:${this.versions.get(n)}`).join('|') : undefined;
  }
}
