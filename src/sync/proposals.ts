// Claude's suggestions (Orbit-proposals.json, docs/sync-v2.md). Only the MCP server writes that file.
// The apps show the suggestions and record what happened to each one as `proposal/<proposal id>/<task id>`.
import { guessEmoji } from '../model/catalog';
import { isoNow, newId, timeOfDayFromMinute, uuid, type AppData, type PlanTask } from '../model/types';

export interface ProposalTask {
  id: string;
  title: string;
  emoji: string;
  minutes: number;
  day?: string;
  startMinute?: number;
  subtasks: { id: string; title: string }[];
}

export interface Proposal {
  id: string;
  createdAt: number;
  source: string;
  tasks: ProposalTask[];
  flags: { taskId: string; reason: string }[];
}

export function decodeProposals(raw: unknown): Proposal[] {
  const o = raw as { format?: unknown; proposals?: unknown };
  if (!o || typeof o !== 'object' || !Array.isArray(o.proposals)) return [];
  if (typeof o.format === 'number' && o.format > 2) return [];
  const out: Proposal[] = [];
  for (const p of o.proposals as Record<string, unknown>[]) {
    if (!p || typeof p.id !== 'string' || !Array.isArray(p.tasks)) continue;
    const tasks: ProposalTask[] = [];
    for (const t of p.tasks as Record<string, unknown>[]) {
      const id = uuid(t?.id);
      if (!id || typeof t.title !== 'string' || !t.title.trim()) continue;
      const subtasks = Array.isArray(t.subtasks)
        ? (t.subtasks as unknown[])
            .map((s) => {
              if (typeof s === 'string') return { id: newId(), title: s };
              const so = s as { id?: unknown; title?: unknown };
              return typeof so?.title === 'string' ? { id: uuid(so.id) ?? newId(), title: so.title } : undefined;
            })
            .filter((s): s is { id: string; title: string } => !!s)
        : [];
      const task: ProposalTask = {
        id,
        title: t.title.trim(),
        emoji: typeof t.emoji === 'string' && t.emoji ? t.emoji : guessEmoji(t.title),
        minutes: typeof t.minutes === 'number' && t.minutes > 0 ? Math.round(t.minutes) : 15,
        subtasks,
      };
      if (typeof t.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.day)) task.day = t.day;
      if (typeof t.startMinute === 'number' && t.startMinute >= 0 && t.startMinute < 24 * 60) task.startMinute = Math.round(t.startMinute);
      tasks.push(task);
    }
    const flags = Array.isArray(p.flags)
      ? (p.flags as Record<string, unknown>[])
          .filter((f) => f && typeof f.taskId === 'string' && typeof f.reason === 'string')
          .map((f) => ({ taskId: String(f.taskId).toUpperCase(), reason: String(f.reason) }))
      : [];
    const created = typeof p.createdAt === 'string' ? Date.parse(p.createdAt) : NaN;
    out.push({ id: p.id, createdAt: Number.isNaN(created) ? 0 : created, source: typeof p.source === 'string' ? p.source : '', tasks, flags });
  }
  return out;
}

/** Suggestions nobody has answered yet, on any device, and that aren't already in the plan. */
export function pendingProposals(proposals: Proposal[], data: AppData): Proposal[] {
  const ids = new Set(data.tasks.map((t) => t.id));
  return proposals
    .map((p) => ({ ...p, tasks: p.tasks.filter((t) => !data.proposals[`${p.id}/${t.id}`] && !ids.has(t.id)) }))
    .filter((p) => p.tasks.length > 0)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export function taskFromProposal(t: ProposalTask, today: string, color: number): PlanTask {
  const day = t.day ?? today;
  const task: PlanTask = {
    id: t.id,
    title: t.title,
    emoji: t.emoji,
    color,
    minutes: t.minutes,
    timeOfDay: t.startMinute !== undefined ? timeOfDayFromMinute(t.startMinute) : 'anytime',
    repeatDays: [],
    date: day,
    startDate: day,
    excludedDates: [],
    notes: '',
    subtasks: t.subtasks.map((s) => ({ ...s })),
    createdAt: isoNow(),
  };
  if (t.startMinute !== undefined) task.startMinute = t.startMinute;
  return task;
}
