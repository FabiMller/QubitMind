import { useSyncExternalStore } from 'react';
import { supabase } from '../supabase/client';
import { onWrite, reloadKey } from '../storage/writeHooks';
import { REPO_KEYS } from '../repository/LocalStorageRepository';
import { IndexedDBMediaStorage } from '../media/IndexedDBMediaStorage';

/**
 * Cloud-Synchronisierung (Supabase), offline-first.
 *
 * - Die App liest und schreibt weiterhin nur lokal (LocalStorage / IndexedDB) → schnell und offline nutzbar.
 * - Jede lokale Änderung wird per Diff erkannt (notifyWrite) und in eine Warteschlange (Outbox) gelegt,
 *   die im Hintergrund nach Supabase hochgeladen wird. Die Outbox überlebt Neuladen und Offline-Phasen.
 * - Beim Start, beim Zurückkehren in den Tab und regelmäßig werden alle Daten abgeholt; die Cloud gilt,
 *   außer für Einträge, deren lokale Änderung noch nicht hochgeladen ist.
 * - Erste Anmeldung eines Kontos in diesem Browser (oder Kontowechsel): Lokale Daten aus der Zeit davor
 *   (lokaler Modus, Testdaten, anderes Konto) werden verworfen, NICHT hochgeladen. In die Cloud kommt nur,
 *   was nach der Anmeldung in der App angelegt wird.
 *
 * Tabellen: je Datensatz eine Zeile (user_id, id, data jsonb, updated_at), RLS auf user_id – siehe supabase/schema.sql.
 */

type Kind = 'array' | 'record';
interface Dataset {
  table: string;
  key: string;
  kind: Kind;
  /** Neue Einträge stehen in dieser Liste vorne (neueste zuerst) */
  newFirst?: boolean;
}

export const DATASETS: Dataset[] = [
  { table: 'folders', key: REPO_KEYS.folders, kind: 'array' },
  { table: 'decks', key: REPO_KEYS.decks, kind: 'array' },
  { table: 'cards', key: REPO_KEYS.cards, kind: 'array' },
  { table: 'review_logs', key: REPO_KEYS.logs, kind: 'array' },
  { table: 'app_meta', key: REPO_KEYS.meta, kind: 'record' },
  { table: 'todos', key: 'qubitmind:v1:todos', kind: 'array', newFirst: true },
  { table: 'time_blocks', key: 'qubitmind:v1:timeBlocks', kind: 'array' },
  { table: 'moods', key: 'qubitmind:v1:moods', kind: 'array', newFirst: true },
  { table: 'journal_entries', key: 'qubitmind:v1:journal', kind: 'array', newFirst: true },
];
const BY_KEY = new Map(DATASETS.map((d) => [d.key, d]));
const MEDIA = '__media';
const BUCKET = 'media';

const USER_KEY = 'qubitmind:sync:user';
const OUTBOX_KEY = 'qubitmind:sync:outbox';
const PULL_EVERY_MS = 2 * 60_000;
const PULL_ON_FOCUS_AFTER_MS = 20_000;
const RETRY_MS = 15_000;

/** Lokaler Medien-Speicher (geteilt mit SyncedMediaStorage) */
export const localMedia = new IndexedDBMediaStorage();

/* ---------------- Status (für die Oberfläche) ---------------- */

export interface SyncStatus {
  state: 'off' | 'syncing' | 'synced' | 'offline' | 'error';
  lastSync: number | null;
  pending: number;
  error: string | null;
}
let status: SyncStatus = { state: 'off', lastSync: null, pending: 0, error: null };
const statusListeners = new Set<() => void>();
function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch, pending: countPending() };
  statusListeners.forEach((l) => l());
}
export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (cb) => (statusListeners.add(cb), () => statusListeners.delete(cb)),
    () => status,
  );
}

const pulledListeners = new Set<(keys: Set<string>) => void>();
/** Wird nach dem Abholen mit den geänderten LocalStorage-Schlüsseln aufgerufen */
export function onPulled(fn: (keys: Set<string>) => void): () => void {
  pulledListeners.add(fn);
  return () => pulledListeners.delete(fn);
}

/* ---------------- Outbox ---------------- */

type Op = 'up' | 'del';
let outbox: Record<string, Record<string, Op>> = readJson(OUTBOX_KEY, {});
/** Zähler je Eintrag – erkennt Änderungen, die während eines Uploads passieren */
const seq = new Map<string, number>();

function mark(table: string, id: string, op: Op) {
  (outbox[table] ??= {})[id] = op;
  const k = `${table}:${id}`;
  seq.set(k, (seq.get(k) ?? 0) + 1);
}
function saveOutbox() {
  localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox));
}
function countPending() {
  return Object.values(outbox).reduce((a, t) => a + Object.keys(t).length, 0);
}

/** Medien für Upload/Löschen vormerken (von SyncedMediaStorage) */
export function queueMedia(id: string, op: Op) {
  if (!userId) return;
  mark(MEDIA, id, op);
  saveOutbox();
  scheduleFlush();
}

/* ---------------- Lokale Daten ---------------- */

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function entriesOf(ds: Dataset, value: unknown): Array<[string, unknown]> {
  if (ds.kind === 'record') return Object.entries((value ?? {}) as Record<string, unknown>);
  return ((value ?? []) as Array<{ id: string }>).filter((x) => x && x.id != null).map((x) => [String(x.id), x]);
}

/** Letzter bekannter lokaler Stand je Schlüssel: id → JSON */
const snapshots = new Map<string, Map<string, string>>();
function snapshotOf(ds: Dataset, value: unknown) {
  return new Map(entriesOf(ds, value).map(([id, data]) => [id, JSON.stringify(data)]));
}

function handleWrite(key: string, value: unknown) {
  const ds = BY_KEY.get(key);
  if (!ds || !userId) return;
  const before = snapshots.get(key) ?? new Map<string, string>();
  const after = snapshotOf(ds, value);
  let changed = false;
  for (const [id, json] of after) {
    if (before.get(id) !== json) (mark(ds.table, id, 'up'), (changed = true));
  }
  for (const id of before.keys()) {
    if (!after.has(id)) (mark(ds.table, id, 'del'), (changed = true));
  }
  snapshots.set(key, after);
  if (!changed) return;
  saveOutbox();
  setStatus({});
  scheduleFlush();
}

/* ---------------- Hochladen ---------------- */

let userId: string | null = null;
let generation = 0;
let flushTimer: number | undefined;
let flushing: Promise<void> | null = null;

function scheduleFlush(delay = 800) {
  window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(() => void flush().catch(() => undefined), delay);
}

const chunk = <T,>(arr: T[], n: number) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

async function flush(): Promise<void> {
  if (flushing) return flushing;
  flushing = doFlush().finally(() => (flushing = null));
  return flushing;
}

async function doFlush() {
  const db = supabase;
  const uid = userId;
  if (!db || !uid || countPending() === 0) return;
  const gen = generation;

  // Medien zuletzt: Ein Problem mit einer Datei darf Karten, Einträge usw. nicht aufhalten
  for (const table of Object.keys(outbox).sort((a, b) => Number(a === MEDIA) - Number(b === MEDIA))) {
    const ops = outbox[table];
    const ids = Object.keys(ops);
    if (!ids.length) continue;
    const sent = new Map(ids.map((id) => [id, seq.get(`${table}:${id}`) ?? 0]));

    if (table === MEDIA) {
      for (const id of ids) {
        const path = `${uid}/${id}`;
        if (ops[id] === 'del') {
          const { error } = await db.storage.from(BUCKET).remove([path]);
          if (error) throw fail(error.message);
        } else {
          const blob = await localMedia.get(id);
          // Fehlende oder leere Datei (0 Byte) kann nicht hochgeladen werden → überspringen statt ewig neu zu versuchen
          if (blob && blob.size > 0) {
            const { error } = await db.storage.from(BUCKET).upload(path, blob, { upsert: true, contentType: blob.type || undefined });
            if (error && /no content/i.test(error.message)) console.warn('[QubitMind] Leere Datei übersprungen', id);
            else if (error) throw fail(error.message);
          } else console.warn('[QubitMind] Datei fehlt lokal oder ist leer – übersprungen', id);
        }
        if (gen !== generation) return;
        settle(table, [id], sent);
      }
      continue;
    }

    const ds = DATASETS.find((d) => d.table === table);
    if (!ds) {
      delete outbox[table];
      continue;
    }
    const current = new Map(entriesOf(ds, readJson(ds.key, null)));
    const now = new Date().toISOString();
    const ups = ids.filter((id) => ops[id] === 'up' && current.has(id));
    const dels = ids.filter((id) => !current.has(id));

    for (const part of chunk(ups, 500)) {
      const rows = part.map((id) => ({ user_id: uid, id, data: current.get(id), updated_at: now }));
      const { error } = await db.from(table).upsert(rows, { onConflict: 'user_id,id' });
      if (error) throw fail(error.message);
      if (gen !== generation) return;
      settle(table, part, sent);
    }
    for (const part of chunk(dels, 200)) {
      const { error } = await db.from(table).delete().eq('user_id', uid).in('id', part);
      if (error) throw fail(error.message);
      if (gen !== generation) return;
      settle(table, part, sent);
    }
  }
  setStatus({});
}

/** Erfolgreich übertragene Einträge aus der Outbox nehmen – außer sie wurden inzwischen erneut geändert */
function settle(table: string, ids: string[], sent: Map<string, number>) {
  const ops = outbox[table];
  if (!ops) return;
  for (const id of ids) if ((seq.get(`${table}:${id}`) ?? 0) === sent.get(id)) delete ops[id];
  if (!Object.keys(ops).length) delete outbox[table];
  saveOutbox();
}

function fail(message: string) {
  const offline = !navigator.onLine || /fetch|network/i.test(message);
  setStatus({ state: offline ? 'offline' : 'error', error: offline ? null : message });
  window.clearTimeout(flushTimer);
  flushTimer = window.setTimeout(() => void syncNow(), RETRY_MS);
  return new Error(message);
}

/* ---------------- Abholen ---------------- */

async function fetchAll(table: string): Promise<Map<string, unknown>> {
  const out = new Map<string, unknown>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase!.from(table).select('id,data').order('id').range(from, from + 999);
    if (error) throw fail(error.message);
    for (const r of data as Array<{ id: string; data: unknown }>) out.set(r.id, r.data);
    if (data.length < 1000) return out;
  }
}

const createdAt = (x: unknown) => String((x as { created_at?: string })?.created_at ?? '');

async function pull() {
  const gen = generation;
  const remote = await Promise.all(DATASETS.map((ds) => fetchAll(ds.table)));
  if (gen !== generation) return;

  const changed = new Set<string>();
  DATASETS.forEach((ds, i) => {
    const rem = remote[i];
    const pending = outbox[ds.table] ?? {};
    const local = entriesOf(ds, readJson(ds.key, null));
    const localIds = new Set(local.map(([id]) => id));

    const merged: Array<[string, unknown]> = [];
    for (const [id, data] of local) {
      if (pending[id] === 'up') merged.push([id, data]);
      else if (rem.has(id) && pending[id] !== 'del') merged.push([id, rem.get(id)]);
      // sonst: auf einem anderen Gerät gelöscht
    }
    const added = [...rem]
      .filter(([id]) => !localIds.has(id) && pending[id] !== 'del')
      .sort((a, b) => createdAt(a[1]).localeCompare(createdAt(b[1])));
    if (ds.newFirst) merged.unshift(...added.reverse());
    else merged.push(...added);

    const value = ds.kind === 'record' ? Object.fromEntries(merged) : merged.map(([, d]) => d);
    const json = JSON.stringify(value);
    if (json !== (localStorage.getItem(ds.key) ?? JSON.stringify(ds.kind === 'record' ? {} : []))) {
      localStorage.setItem(ds.key, json);
      changed.add(ds.key);
    }
    snapshots.set(ds.key, snapshotOf(ds, value));
  });

  changed.forEach((k) => reloadKey(k));
  if (changed.size) pulledListeners.forEach((l) => l(changed));
}

let lastPull = 0;
let syncing: Promise<void> | null = null;

/** Hochladen und danach alles abholen */
export function syncNow(): Promise<void> {
  if (!supabase || !userId) return Promise.resolve();
  if (syncing) return syncing;
  setStatus({ state: 'syncing', error: null });
  syncing = (async () => {
    try {
      await flush();
      await pull();
      await flush();
      lastPull = Date.now();
      setStatus({ state: 'synced', lastSync: lastPull, error: null });
    } catch {
      /* Status wurde in fail() gesetzt, erneuter Versuch ist geplant */
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

/* ---------------- Start / Stopp ---------------- */

let cleanup: (() => void) | null = null;

/** Erste Synchronisierung dieses Kontos in diesem Browser? (dann wird vorher geladen) */
export function isFirstSync(uid: string) {
  return localStorage.getItem(USER_KEY) !== uid;
}

/**
 * Startet die Synchronisierung für das angemeldete Konto.
 * Gibt das Promise der ersten Synchronisierung zurück.
 */
export async function startSync(uid: string): Promise<void> {
  if (!supabase) return;
  stopSync();
  const gen = ++generation;
  const previous = localStorage.getItem(USER_KEY);

  if (previous !== uid) {
    // Erste Anmeldung dieses Kontos hier: lokale Altdaten verwerfen, danach nur Cloud-Daten laden
    outbox = {};
    saveOutbox();
    for (const ds of DATASETS) {
      localStorage.removeItem(ds.key);
      reloadKey(ds.key);
    }
    pulledListeners.forEach((l) => l(new Set(DATASETS.map((d) => d.key))));
    await localMedia.clear().catch(() => undefined);
  }
  if (gen !== generation) return;
  localStorage.setItem(USER_KEY, uid);

  userId = uid;
  for (const ds of DATASETS) snapshots.set(ds.key, snapshotOf(ds, readJson(ds.key, null)));

  const offWrite = onWrite(handleWrite);
  const maybePull = () => {
    if (document.visibilityState === 'visible' && Date.now() - lastPull > PULL_ON_FOCUS_AFTER_MS) void syncNow();
  };
  const onOnline = () => void syncNow();
  window.addEventListener('focus', maybePull);
  document.addEventListener('visibilitychange', maybePull);
  window.addEventListener('online', onOnline);
  const timer = window.setInterval(maybePull, PULL_EVERY_MS);
  cleanup = () => {
    offWrite();
    window.removeEventListener('focus', maybePull);
    document.removeEventListener('visibilitychange', maybePull);
    window.removeEventListener('online', onOnline);
    window.clearInterval(timer);
  };

  await syncNow();
}

export function stopSync() {
  cleanup?.();
  cleanup = null;
  generation++;
  userId = null;
  window.clearTimeout(flushTimer);
  setStatus({ state: 'off' });
}

/** Für SyncedMediaStorage: Datei aus der Cloud laden */
export async function downloadMedia(id: string): Promise<Blob | null> {
  if (!supabase || !userId) return null;
  const { data, error } = await supabase.storage.from(BUCKET).download(`${userId}/${id}`);
  return error ? null : data;
}

/** Vor dem Abmelden: ausstehende Änderungen noch hochladen (max. ein paar Sekunden) */
export async function flushBeforeSignOut() {
  await Promise.race([flush().catch(() => undefined), new Promise((r) => setTimeout(r, 4000))]);
}
