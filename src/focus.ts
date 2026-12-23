// The visual focus timer (FocusTimer.swift) and the generated focus sounds (NoisePlayer / NoiseGenerator).
// It lives in the main window, so it keeps running when the window is hidden in the tray.
import { notify, setTaskbarProgress } from './bridge';
import { minuteOfDay, timeString } from './model/day';
import type { PlanTask, Subtask } from './model/types';

export type FocusPhase = 'idle' | 'running' | 'paused' | 'finished';
export type NoiseKind = 'off' | 'brown' | 'pink' | 'white';

export const NOISE_KINDS: NoiseKind[] = ['off', 'brown', 'pink', 'white'];
export const NOISE_LABEL: Record<NoiseKind, string> = { off: 'Off', brown: 'Brown', pink: 'Pink', white: 'White' };
export const NOISE_SUBTITLE: Record<NoiseKind, string> = { off: 'Silence', brown: 'Deep, like a waterfall', pink: 'Soft, like steady rain', white: 'Bright, like a fan' };

export interface FocusState {
  phase: FocusPhase;
  minutes: number;
  remaining: number;
  sessionTotal: number;
  taskId?: string;
  taskKey?: string;
  label: string;
  emoji: string;
  noise: NoiseKind;
  color: number;
  /** When the session started, in milliseconds. */
  startedAt: number;
  alarm: boolean;
  /** The timed step that's running, and how many come after it. */
  step?: string;
  stepsLeft: number;
}

/** What's left, as "24:07" or "1:02:30". */
export function clockText(remaining: number): string {
  const left = Math.ceil(remaining);
  const two = (n: number) => String(n).padStart(2, '0');
  const h = Math.floor(left / 3600);
  const m = Math.floor(left / 60) % 60;
  return h ? `${h}:${two(m)}:${two(left % 60)}` : `${m}:${two(left % 60)}`;
}

/** "2:04 PM → 2:29 PM", or when it started while it's paused. */
export function spanText(f: { phase: FocusPhase; startedAt: number }, remaining: number, now = Date.now()): string {
  const at = (ms: number) => timeString(minuteOfDay(new Date(ms)));
  return f.phase === 'paused' ? `Started ${at(f.startedAt)} · paused` : `${at(f.startedAt)} → ${at(now + remaining * 1000)}`;
}

/** How much of the session is over, 0 to 1. */
export const elapsed = (sessionTotal: number, remaining: number) => (sessionTotal > 0 ? Math.max(0, Math.min(1, 1 - remaining / sessionTotal)) : 0);

type Listener = () => void;

export class FocusTimer {
  phase: FocusPhase = 'idle';
  minutes = 15;
  endAt = 0;
  pausedRemaining = 0;
  sessionTotal = 15 * 60;
  taskId: string | undefined;
  taskKey: string | undefined;
  label = '';
  emoji = '';
  color = 0;
  startedAt = 0;
  /** Whether Windows says so when the time is up. */
  alarm = true;
  finishCount = 0;
  /** Timed steps still to come. The first one is the one that's running. */
  steps: Subtask[] = [];
  /** Called when a timed step is over, so it can be ticked off. */
  onStepDone?: (stepId: string, taskId: string, key: string) => void;
  /** Called with the whole minutes focused when a session ends. */
  onFocused?: (minutes: number) => void;
  /** Called when a session runs to its end. */
  onFinished?: () => void;
  private ticker: ReturnType<typeof setInterval> | undefined;
  private listeners = new Set<Listener>();
  readonly noise = new NoisePlayer();

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private changed() {
    for (const l of this.listeners) l();
    const total = this.sessionTotal || 1;
    if (this.phase === 'running' || this.phase === 'paused') void setTaskbarProgress(1 - this.remaining() / total, this.phase === 'paused');
    else void setTaskbarProgress(null);
  }

  /** Seconds left. */
  remaining(now = Date.now()): number {
    switch (this.phase) {
      case 'idle':
        return this.minutes * 60;
      case 'running':
        return Math.max(0, (this.endAt - now) / 1000);
      case 'paused':
        return this.pausedRemaining;
      case 'finished':
        return 0;
    }
  }

  get sessionMinutes() {
    return Math.max(1, Math.round(this.sessionTotal / 60));
  }

  setMinutes(m: number) {
    if (this.phase === 'running' || this.phase === 'paused') return;
    this.minutes = Math.max(1, Math.min(60, Math.round(m)));
    this.phase = 'idle';
    this.changed();
  }

  start() {
    this.sessionTotal = this.minutes * 60;
    this.startedAt = Date.now();
    this.endAt = this.startedAt + this.sessionTotal * 1000;
    this.phase = 'running';
    this.startTicking();
    this.noise.resume();
    this.changed();
  }

  /** Runs a task's timed steps one after the other. */
  startSteps(task: PlanTask, key: string, steps: Subtask[]) {
    const timed = steps.filter((s) => s.minutes);
    if (!timed.length) return;
    this.attach(task, key);
    this.steps = timed;
    this.minutes = Math.min(60, timed[0].minutes!);
    this.start();
  }

  /** Ticks off the step that's running and goes on to the next one, or ends with the last. */
  nextStep() {
    const step = this.steps[0];
    if (!step || !this.taskId || !this.taskKey) return;
    const spent = Math.floor((this.sessionTotal - this.remaining()) / 60);
    if (spent > 0) this.onFocused?.(spent);
    this.stepOver();
  }

  private stepOver() {
    const step = this.steps[0];
    this.onStepDone?.(step.id, this.taskId!, this.taskKey!);
    this.steps = this.steps.slice(1);
    const next = this.steps[0];
    if (!next) {
      this.end();
      return;
    }
    if (this.alarm) void notify(`Next: ${next.title}`, `${next.minutes} min${step ? ` · ${step.title} is done` : ''}`);
    this.minutes = Math.min(60, next.minutes!);
    this.start();
  }

  private end() {
    this.phase = 'finished';
    this.stopTicking();
    this.finishCount++;
    this.noise.suspend();
    if (this.alarm) void notify('Focus session done ✨', this.label ? `Nice work on ${this.label}. Take a breath.` : 'Nice work. Take a breath and stretch.');
    this.changed();
    this.onFinished?.();
  }

  pause() {
    if (this.phase !== 'running') return;
    this.pausedRemaining = this.remaining();
    this.phase = 'paused';
    this.stopTicking();
    this.noise.suspend();
    this.changed();
  }

  resume() {
    if (this.phase !== 'paused') return;
    this.endAt = Date.now() + this.pausedRemaining * 1000;
    this.phase = 'running';
    this.startTicking();
    this.noise.resume();
    this.changed();
  }

  toggle() {
    if (this.phase === 'running') this.pause();
    else if (this.phase === 'paused') this.resume();
    else this.start();
  }

  /** Gives the running or paused session a little longer. */
  addMinute() {
    if (this.phase === 'running') this.endAt += 60_000;
    else if (this.phase === 'paused') this.pausedRemaining += 60;
    else return;
    this.sessionTotal += 60;
    this.changed();
  }

  setAlarm(on: boolean) {
    this.alarm = on;
    this.changed();
  }

  /** Ends early. Returns whole minutes actually focused. */
  stop(): number {
    const elapsed = this.phase === 'running' || this.phase === 'paused' ? this.sessionTotal - this.remaining() : 0;
    this.reset();
    const minutes = Math.max(0, Math.floor(elapsed / 60));
    if (minutes > 0) this.onFocused?.(minutes);
    return minutes;
  }

  reset() {
    this.stopTicking();
    this.phase = 'idle';
    this.endAt = 0;
    this.pausedRemaining = 0;
    this.steps = [];
    this.noise.suspend();
    this.changed();
  }

  attach(task: PlanTask, key: string) {
    if (this.phase === 'running' || this.phase === 'paused') return;
    this.taskId = task.id;
    this.taskKey = key;
    this.label = task.title;
    this.emoji = task.emoji;
    this.color = task.color;
    this.minutes = Math.min(60, Math.max(1, task.minutes));
    this.steps = [];
    this.phase = 'idle';
    this.changed();
  }

  detach() {
    this.taskId = undefined;
    this.taskKey = undefined;
    this.label = '';
    this.emoji = '';
    this.steps = [];
    this.changed();
  }

  setNoise(kind: NoiseKind) {
    this.noise.play(kind, this.phase === 'running');
    this.changed();
  }

  state(): FocusState {
    return {
      phase: this.phase,
      minutes: this.minutes,
      remaining: this.remaining(),
      sessionTotal: this.sessionTotal,
      taskId: this.taskId,
      taskKey: this.taskKey,
      label: this.label,
      emoji: this.emoji,
      noise: this.noise.kind,
      color: this.color,
      startedAt: this.startedAt,
      alarm: this.alarm,
      step: this.steps[0]?.title,
      stepsLeft: Math.max(0, this.steps.length - 1),
    };
  }

  private startTicking() {
    this.stopTicking();
    this.ticker = setInterval(() => this.tick(), 500);
  }

  private stopTicking() {
    clearInterval(this.ticker);
    this.ticker = undefined;
  }

  private lastSecond = -1;

  private tick() {
    if (this.phase === 'running' && this.remaining() <= 0) {
      this.onFocused?.(this.sessionMinutes);
      if (this.steps.length) this.stepOver();
      else this.end();
      return;
    }
    const second = Math.ceil(this.remaining());
    if (second !== this.lastSecond) {
      this.lastSecond = second;
      this.changed();
    }
  }
}

/** Brown, pink or white noise, generated (no audio files). Same filters as the iPhone app. */
export class NoisePlayer {
  kind: NoiseKind = 'off';
  private ctx: AudioContext | undefined;
  private gain: GainNode | undefined;
  private source: AudioBufferSourceNode | undefined;
  private wanted = false;

  play(kind: NoiseKind, running: boolean) {
    this.kind = kind;
    this.stopSource();
    if (kind === 'off') return;
    if (running) this.resume();
  }

  resume() {
    if (this.kind === 'off') return;
    this.wanted = true;
    if (!this.ctx) this.ctx = new AudioContext();
    const ctx = this.ctx;
    void ctx.resume();
    if (!this.source) {
      this.gain = ctx.createGain();
      this.gain.gain.value = 0;
      this.gain.connect(ctx.destination);
      const source = ctx.createBufferSource();
      source.buffer = makeNoise(ctx, this.kind);
      source.loop = true;
      // The buffer's last quarter second is blended into its start, so loop just before it.
      source.loopEnd = source.buffer.duration - 0.25;
      source.connect(this.gain);
      source.start();
      this.source = source;
    }
    this.gain!.gain.cancelScheduledValues(ctx.currentTime);
    this.gain!.gain.setTargetAtTime(0.9, ctx.currentTime, 0.6);
  }

  suspend() {
    this.wanted = false;
    if (!this.ctx || !this.gain) return;
    const ctx = this.ctx;
    this.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    setTimeout(() => {
      if (!this.wanted) this.stopSource();
    }, 1500);
  }

  private stopSource() {
    try {
      this.source?.stop();
    } catch {
      // already stopped
    }
    this.source?.disconnect();
    this.gain?.disconnect();
    this.source = undefined;
    this.gain = undefined;
  }
}

function makeNoise(ctx: AudioContext, kind: NoiseKind): AudioBuffer {
  const seconds = 12;
  const length = ctx.sampleRate * seconds;
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const out = buffer.getChannelData(ch);
    let seed = 0x2545f491 + ch * 7919;
    let brown = 0;
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const w = (seed >>> 8) / (1 << 24) * 2 - 1;
      let sample: number;
      if (kind === 'pink') {
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856;
        b4 = 0.55 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.016898;
        sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.05;
        b6 = w * 0.115926;
      } else if (kind === 'brown') {
        brown = (brown + 0.02 * w) / 1.02;
        sample = brown * 2.6;
      } else {
        sample = w * 0.18;
      }
      out[i] = sample;
    }
    // Fade the loop's ends into each other so the seam can't be heard.
    const fade = Math.floor(ctx.sampleRate * 0.25);
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      out[i] = out[i] * t + out[length - fade + i] * (1 - t);
    }
  }
  return buffer;
}

export const focus = new FocusTimer();
