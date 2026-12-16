// One sync round, whatever the storage (SyncRunner in Orbit/Model/SyncStorage.swift).
import { decodeAppData, type AppData } from '../model/types';
import { dayKey } from '../model/day';
import { SYNC_FILES, type SyncStorage } from './github';
import { stableStringify } from './json';
import {
  connect, cycle, decodeDeviceFile, decodeLegacy, encodeDeviceFile, legacyFile, newState, ownFile, view,
  SyncFormatError, type ConnectChoice, type LegacyEnvelope, type SyncDeviceFile, type SyncDeviceInfo, type SyncLocalState,
} from './syncV2';
import { jsonEqual } from './json';
import { decodeProposals, type Proposal } from './proposals';

export interface Contents {
  devices: SyncDeviceFile[];
  legacy?: LegacyEnvelope;
  proposals: Proposal[];
}

export async function readContents(storage: SyncStorage): Promise<Contents> {
  const contents: Contents = { devices: [], proposals: [] };
  const entries = await storage.list();
  for (const entry of entries) {
    if (!SYNC_FILES.isDeviceFile(entry.name)) continue;
    const text = await storage.read(entry);
    if (text === undefined) continue;
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new SyncFormatError('unreadable', entry.name);
    }
    contents.devices.push(decodeDeviceFile(raw, entry.name));
  }
  const legacy = entries.find((e) => e.name === SYNC_FILES.legacy);
  if (legacy) {
    const text = await storage.read(legacy);
    if (text !== undefined) {
      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        throw new SyncFormatError('unreadable', SYNC_FILES.legacy);
      }
      contents.legacy = decodeLegacy(raw, (v) => decodeAppData(v, dayKey(new Date())));
    }
  }
  const proposals = entries.find((e) => e.name === SYNC_FILES.proposals);
  if (proposals) {
    // Claude's suggestions are a bonus: a file Orbit can't read is skipped, never a reason to stop syncing.
    try {
      const text = await storage.read(proposals);
      if (text !== undefined) contents.proposals = decodeProposals(JSON.parse(text));
    } catch {
      contents.proposals = [];
    }
  }
  return contents;
}

export interface Snapshot {
  deviceName: string;
  updatedAt: number;
  data: AppData;
}

/** What the other devices have saved there, for the "already has Orbit data" question. Undefined when there's nothing. */
export async function snapshot(storage: SyncStorage, deviceId: string, template: AppData): Promise<Snapshot | undefined> {
  const contents = await readContents(storage);
  const files = contents.devices.filter((f) => f.device.id !== deviceId);
  if (contents.legacy) files.push(legacyFile(contents.legacy));
  if (!files.length) return undefined;
  const newest = files.reduce((a, b) => (b.savedAt > a.savedAt ? b : a));
  return { deviceName: newest.device.name, updatedAt: newest.savedAt, data: view(files, template).data };
}

export interface CycleResult {
  merged: AppData;
  signature?: string;
  wrote: boolean;
  proposals: Proposal[];
  state: SyncLocalState;
}

/** Read every device file, record this device's changes, merge, save this device's file. */
export async function runCycle(
  storage: SyncStorage,
  local: AppData,
  choice: ConnectChoice | undefined,
  device: SyncDeviceInfo,
  savedState: SyncLocalState | undefined,
  now = Date.now(),
): Promise<CycleResult> {
  const contents = await readContents(storage);
  const ownOnDisk = contents.devices.find((f) => f.device.id === device.id);
  const others = contents.devices.filter((f) => f.device.id !== device.id);
  if (contents.legacy) others.push(legacyFile(contents.legacy));

  let data = local;
  let state: SyncLocalState;
  if (choice) {
    state = newState(device.id);
    data = connect(choice, local, state, others, now);
  } else if (savedState && savedState.deviceId === device.id) {
    state = structuredClone(savedState);
  } else if (ownOnDisk) {
    // This PC's notes are gone but its file is there: keep its records and take the others' view.
    state = newState(device.id);
    data = connect('useFolderCopy', local, state, others, now);
    state.own = structuredClone(ownOnDisk.records);
  } else {
    state = newState(device.id);
  }

  const before = structuredClone(state.own);
  const merged = cycle(data, state, others, now);

  let wrote = false;
  if (!ownOnDisk || !jsonEqual(ownOnDisk.records, state.own) || !jsonEqual(state.own, before)) {
    const file = ownFile(state, device.name, device.app, now);
    await storage.write(SYNC_FILES.deviceFileName(device.id), stableStringify(encodeDeviceFile(file), true), `Orbit: saved from ${device.name}`);
    wrote = true;
  }
  let signature: string | undefined;
  try {
    signature = await storage.signature(false);
  } catch {
    signature = undefined;
  }
  return { merged, signature, wrote, proposals: contents.proposals, state };
}
