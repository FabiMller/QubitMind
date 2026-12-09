import type { MoodEntry, UUID } from '../../types/models';
import { uuid } from '../../utils/id';
import { createLocalCollection } from '../storage/localCollection';

/**
 * Gespeicherte Gefühle (MindSpace › InnerFeeling › „Gefühl speichern“).
 * Phase 1: LocalStorage, reaktiv über useMoods(). Phase 2: Supabase-Tabelle `moods`.
 */
const col = createLocalCollection<MoodEntry>('qubitmind:v1:moods');

/** Mindestabstand zwischen zwei gespeicherten Gefühlen */
export const MOOD_COOLDOWN_MS = 30 * 60_000;

/** Ab wann wieder gespeichert werden darf (ms seit 1970): letzter Eintrag + 30 Min. */
export function nextMoodAllowedAt(entries: MoodEntry[]): number {
  let last = 0;
  for (const e of entries) last = Math.max(last, new Date(e.created_at).getTime());
  return last ? last + MOOD_COOLDOWN_MS : 0;
}

export const moodStore = {
  /** Speichert ein Gefühl – oder gibt null zurück, solange die 30 Minuten seit dem letzten Eintrag nicht um sind */
  async add(value: number): Promise<MoodEntry | null> {
    if (Date.now() < nextMoodAllowedAt(col.get())) return null;
    const entry: MoodEntry = { id: uuid(), user_id: null, value, created_at: new Date().toISOString() };
    col.set([entry, ...col.get()]);
    return entry;
  },

  async remove(id: UUID): Promise<void> {
    col.set(col.get().filter((e) => e.id !== id));
  },

  /** Entfernt alle Einträge, auf die `pred` zutrifft (z. B. Aufräumen alter Beispieldaten) */
  removeWhere(pred: (e: MoodEntry) => boolean): void {
    const next = col.get().filter((e) => !pred(e));
    if (next.length !== col.get().length) col.set(next);
  },

};

/** Alle Einträge (reaktiv), neueste zuerst */
export const useMoods = col.use;
