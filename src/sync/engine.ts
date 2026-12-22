// Keeps Orbit in step with the private GitHub repository the iPhone app uses (SyncEngine in Orbit/Model/Sync.swift).
// Each device writes only its own file and reads the others' (sync format 2).
import { deleteToken, deviceName, getToken, readFile, removeFile, setToken, writeFile } from '../bridge';
import type { AppStore } from '../model/store';
import { emptyData } from '../model/types';
import { GitHubError, GitHubStorage, fullName, type GitHubTarget } from './github';
import { mergeV1 } from './syncMerge';
import { decodeState, encodeState, SyncFormatError, type ConnectChoice, type SyncLocalState } from './syncV2';
import { runCycle, snapshot, type Snapshot } from './runner';
import { jsonEqual } from './json';
import type { Proposal } from './proposals';

const CONFIG_FILE = 'sync-config.json';
const STATE_FILE = 'sync-state.json';
const DEVICE_FILE = 'device.json';
export const APP_NAME = 'Orbit for Windows';

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'failed';

interface Config {
  owner: string;
  repo: string;
  lastSynced?: number;
}

type Listener = () => void;

export function describeError(e: unknown): string {
  if (e instanceof GitHubError || e instanceof SyncFormatError) return e.message;
  return `Couldn't sync: ${e instanceof Error ? e.message : String(e)}`;
}

export class SyncEngine {
  phase: SyncPhase = 'off';
  message = '';
  target: GitHubTarget | undefined;
  lastSynced: number | undefined;
  proposals: Proposal[] = [];

  private store: AppStore | undefined;
  private storage: GitHubStorage | undefined;
  private deviceId = '';
  private device = '';
  private savedState: SyncLocalState | undefined;
  private pending: ReturnType<typeof setTimeout> | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private running = false;
  private rerun = false;
  private nextChoice: ConnectChoice | undefined;
  private syncedChangeCount = -1;
  private remoteSignature: string | undefined;
  private pausedUntil: number | undefined;
  private lastWriteAt: number | undefined;
  private listeners = new Set<Listener>();
  private waiters: (() => void)[] = [];

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private changed() {
    for (const l of this.listeners) l();
  }

  get isOn() {
    return !!this.storage;
  }

  /** Sync was set up here, but Windows no longer has the token. */
  get lostToken() {
    return !this.storage && !!this.target;
  }

  get statusText(): string {
    switch (this.phase) {
      case 'off':
        return 'Not syncing';
      case 'syncing':
        return 'Syncing…';
      case 'failed':
        return this.message;
      case 'idle': {
        if (!this.lastSynced) return 'Synced with GitHub · waiting';
        const s = Math.round((Date.now() - this.lastSynced) / 1000);
        if (s < 45) return 'Synced with GitHub · just now';
        const m = Math.round(s / 60);
        if (m < 60) return `Synced with GitHub · ${m} min ago`;
        const h = Math.round(m / 60);
        return `Synced with GitHub · ${h} h ago`;
      }
    }
  }

  private async ensureDevice() {
    if (this.deviceId) return;
    try {
      const raw = await readFile(DEVICE_FILE);
      const o = raw ? JSON.parse(raw) : undefined;
      if (o && typeof o.id === 'string') this.deviceId = o.id;
    } catch {
      // make a new one
    }
    if (!this.deviceId) {
      this.deviceId = crypto.randomUUID().toLowerCase();
      await writeFile(DEVICE_FILE, JSON.stringify({ id: this.deviceId }));
    }
    this.device = await deviceName().catch(() => 'Windows PC');
  }

  // MARK: Setup

  /** Hooks the engine to the store and, if sync was set up before, reopens it. */
  async attach(store: AppStore) {
    this.store = store;
    store.onLocalChange = () => this.scheduleSync();
    await this.ensureDevice();
    let config: Config | undefined;
    try {
      const raw = await readFile(CONFIG_FILE);
      config = raw ? JSON.parse(raw) : undefined;
    } catch {
      config = undefined;
    }
    if (!config?.owner || !config.repo) return;
    const token = await getToken().catch(() => null);
    this.target = { owner: config.owner, repo: config.repo };
    this.lastSynced = config.lastSynced;
    if (!token) {
      this.phase = 'failed';
      this.message = 'Orbit lost the GitHub token. Paste it again in Settings.';
      this.changed();
      return;
    }
    try {
      const raw = await readFile(STATE_FILE);
      this.savedState = raw ? decodeState(JSON.parse(raw)) : undefined;
    } catch {
      this.savedState = undefined;
    }
    this.storage = new GitHubStorage(this.target, token);
    this.phase = 'idle';
    this.startTimer();
    this.changed();
    this.sync();
  }

  /** Looks at a repository before syncing with it: checks it can be reached and finds any Orbit data. */
  async inspect(target: GitHubTarget, token: string): Promise<Snapshot | undefined> {
    await this.ensureDevice();
    const storage = new GitHubStorage(target, token);
    await storage.check();
    return snapshot(storage, this.deviceId, this.store?.data ?? emptyData());
  }

  /** Starts syncing with a repository. */
  async connect(target: GitHubTarget, token: string, choice: ConnectChoice): Promise<void> {
    await this.ensureDevice();
    this.target = target;
    this.storage = new GitHubStorage(target, token);
    await setToken(token.trim());
    await writeFile(CONFIG_FILE, JSON.stringify({ owner: target.owner, repo: target.repo } satisfies Config));
    this.savedState = undefined;
    await removeFile(STATE_FILE).catch(() => {});
    this.nextChoice = choice;
    this.remoteSignature = undefined;
    this.pausedUntil = undefined;
    this.lastWriteAt = undefined;
    this.phase = 'idle';
    this.startTimer();
    this.changed();
    await new Promise<void>((resolve) => this.sync(resolve));
  }

  /** Swaps in a new token for the repository Orbit already syncs with (the old one expired, say) and carries on. */
  async changeToken(token: string): Promise<void> {
    if (!this.target) return;
    await setToken(token.trim());
    this.storage = new GitHubStorage(this.target, token);
    if (!this.savedState) {
      try {
        const raw = await readFile(STATE_FILE);
        this.savedState = raw ? decodeState(JSON.parse(raw)) : undefined;
      } catch {
        this.savedState = undefined;
      }
    }
    this.pausedUntil = undefined;
    this.remoteSignature = undefined;
    this.phase = 'idle';
    this.message = '';
    this.startTimer();
    this.changed();
    await new Promise<void>((resolve) => this.sync(resolve));
  }

  /** Stops syncing. Data stays on this PC and in the repository. */
  async disconnect() {
    clearInterval(this.timer);
    clearTimeout(this.pending);
    this.timer = undefined;
    this.pending = undefined;
    this.storage = undefined;
    this.target = undefined;
    this.savedState = undefined;
    this.lastSynced = undefined;
    this.remoteSignature = undefined;
    this.nextChoice = undefined;
    this.pausedUntil = undefined;
    this.proposals = [];
    this.phase = 'off';
    this.message = '';
    await deleteToken().catch(() => {});
    await removeFile(CONFIG_FILE).catch(() => {});
    await removeFile(STATE_FILE).catch(() => {});
    this.changed();
  }

  // MARK: Scheduling

  private scheduleSync() {
    if (!this.storage) return;
    clearTimeout(this.pending);
    // Each save is a commit: wait for a pause in editing, and keep saves at least 20 seconds apart.
    let delay = 5000;
    if (this.lastWriteAt) delay = Math.max(delay, 20_000 - (Date.now() - this.lastWriteAt));
    if (this.pausedUntil) delay = Math.max(delay, this.pausedUntil - Date.now());
    this.pending = setTimeout(() => this.sync(), delay);
  }

  /** Sends anything not yet synced right away (when Orbit is about to quit). Resolves when it has been sent. */
  flush(): Promise<void> {
    if (!this.storage || !this.store) return Promise.resolve();
    if (this.pausedUntil && this.pausedUntil > Date.now()) return Promise.resolve();
    if (!this.running && !this.pending && this.store.changeCount === this.syncedChangeCount) return Promise.resolve();
    return new Promise((resolve) => this.sync(resolve));
  }

  private startTimer() {
    clearInterval(this.timer);
    this.timer = setInterval(() => void this.poll(), 30_000);
  }

  /** Cheap check for changes made on another device. An unchanged repository answers "not modified". */
  async poll() {
    const storage = this.storage;
    if (!storage || this.running) return;
    if (this.pausedUntil) {
      if (this.pausedUntil > Date.now()) return;
      this.pausedUntil = undefined;
      this.sync();
      return;
    }
    if (this.phase === 'failed' && !this.pending && this.store && this.store.changeCount !== this.syncedChangeCount) {
      this.sync();
      return;
    }
    try {
      const signature = await storage.signature(true);
      if (signature !== this.remoteSignature) this.sync();
      else this.changed();
    } catch {
      // The next poll tries again.
    }
  }

  // MARK: Sync

  sync(completion?: () => void) {
    if (completion) this.waiters.push(completion);
    clearTimeout(this.pending);
    this.pending = undefined;
    const store = this.store;
    const storage = this.storage;
    if (!store || !storage) return this.finishWaiters();
    if (this.pausedUntil && this.pausedUntil > Date.now()) return this.finishWaiters();
    if (this.running) {
      this.rerun = true;
      return;
    }
    this.running = true;
    this.phase = 'syncing';
    this.changed();
    const local = store.snapshot();
    const changeCount = store.changeCount;
    const choice = this.nextChoice;
    this.nextChoice = undefined;
    const device = { id: this.deviceId, name: this.device, app: APP_NAME };

    runCycle(storage, local, choice, device, this.savedState)
      .then(async (result) => {
        if (this.storage !== storage) return;
        this.savedState = result.state;
        await writeFile(STATE_FILE, JSON.stringify(encodeState(result.state))).catch(() => {});
        if (store.changeCount === changeCount) {
          if (!jsonEqual(result.merged, local)) store.applySynced(result.merged);
          this.syncedChangeCount = store.changeCount;
        } else {
          // Something changed while this round ran: keep both, then sync again.
          store.applySynced(mergeV1(local, store.snapshot(), result.merged));
          this.rerun = true;
        }
        if (result.wrote) this.lastWriteAt = Date.now();
        this.remoteSignature = result.signature;
        this.proposals = result.proposals;
        this.lastSynced = Date.now();
        if (this.target) await writeFile(CONFIG_FILE, JSON.stringify({ owner: this.target.owner, repo: this.target.repo, lastSynced: this.lastSynced } satisfies Config)).catch(() => {});
        this.phase = 'idle';
        this.message = '';
      })
      .catch((error) => {
        if (this.storage !== storage) return;
        if (choice) this.nextChoice = choice;
        if (error instanceof GitHubError && error.kind === 'rateLimited') this.pausedUntil = error.until;
        this.phase = 'failed';
        this.message = describeError(error);
      })
      .finally(() => {
        this.running = false;
        this.changed();
        if (this.rerun && this.storage) {
          this.rerun = false;
          this.sync();
        } else {
          this.rerun = false;
          this.finishWaiters();
        }
      });
  }

  private finishWaiters() {
    const list = this.waiters;
    this.waiters = [];
    list.forEach((w) => w());
  }

  get repoName(): string {
    return this.target ? fullName(this.target) : '';
  }
}

export const engine = new SyncEngine();
