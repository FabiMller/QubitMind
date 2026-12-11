/**
 * Deadlines für Ordner und Decks.
 * - Gespeichert als Tag `YYYY-MM-DD` (`deadline`), leer = vom Überordner erben.
 * - Effektive Deadline = eigene, sonst die des nächsten Überordners mit Deadline.
 * - Sortierung überall: Deadline zuerst (früheste oben), dann markiert, dann alphabetisch.
 *   Abgelaufene bleiben noch GRACE_DAYS Tage oben (rot), danach zählen sie nicht mehr.
 */
import type { Deck, Folder } from '../types/models';

/** Tage nach Ablauf, in denen eine Deadline noch oben einsortiert wird */
export const GRACE_DAYS = 3;
/** Ab so wenigen Tagen Rest wird die Anzeige orange */
export const SOON_DAYS = 3;

export interface EffectiveDeadline {
  /** YYYY-MM-DD */
  date: string;
  /** Ordner, von dem geerbt wird – fehlt bei eigener Deadline */
  from?: Folder;
}

const DAY = 86_400_000;

function parseDay(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).getTime();
}
function today(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
}

/** Tage bis zur Deadline (0 = heute, negativ = überfällig) */
export function daysUntil(date: string, now = new Date()): number {
  return Math.round((parseDay(date) - today(now)) / DAY);
}

/** Gültiger Tag (YYYY-MM-DD) oder null */
export function normalizeDeadline(value: string | null | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** Effektive Deadline eines Ordners (inkl. Vererbung) */
export function folderDeadline(folders: Folder[] | Map<string, Folder>, folderId: string | null | undefined): EffectiveDeadline | null {
  const byId = folders instanceof Map ? folders : new Map(folders.map((f) => [f.id, f]));
  let cur = folderId ? byId.get(folderId) : undefined;
  const seen = new Set<string>();
  const start = cur;
  while (cur && !seen.has(cur.id)) {
    seen.add(cur.id);
    const own = normalizeDeadline(cur.deadline);
    if (own) return cur === start ? { date: own } : { date: own, from: cur };
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return null;
}

/** Geerbte Deadline (vom Überordner) – für den Platzhalter im leeren Feld */
export function inheritedDeadline(folders: Folder[] | Map<string, Folder>, parentId: string | null | undefined): EffectiveDeadline | null {
  const d = folderDeadline(folders, parentId);
  if (!d) return null;
  const byId = folders instanceof Map ? folders : new Map(folders.map((f) => [f.id, f]));
  return { date: d.date, from: d.from ?? (parentId ? byId.get(parentId) : undefined) };
}

export function deckDeadline(folders: Folder[] | Map<string, Folder>, deck: Deck): EffectiveDeadline | null {
  const own = normalizeDeadline(deck.deadline);
  return own ? { date: own } : inheritedDeadline(folders, deck.folder_id);
}

/** Alle effektiven Deadlines (Ordner- und Deck-IDs) */
export function deadlineIndex(folders: Folder[], decks: Deck[]): Map<string, EffectiveDeadline> {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const out = new Map<string, EffectiveDeadline>();
  for (const f of folders) {
    const d = folderDeadline(byId, f.id);
    if (d) out.set(f.id, d);
  }
  for (const deck of decks) {
    const d = deckDeadline(byId, deck);
    if (d) out.set(deck.id, d);
  }
  return out;
}

/** Sortierschlüssel: früher = kleiner; ohne (bzw. länger als GRACE_DAYS abgelaufen) = Infinity */
export function deadlineRank(d: EffectiveDeadline | null | undefined, now = new Date()): number {
  if (!d) return Infinity;
  const days = daysUntil(d.date, now);
  return days < -GRACE_DAYS ? Infinity : days;
}

/** Vergleich: Deadline zuerst, dann markiert – 0 wenn gleich (dann weitere Kriterien) */
export function comparePriority(
  a: { deadline: EffectiveDeadline | null | undefined; starred?: boolean },
  b: { deadline: EffectiveDeadline | null | undefined; starred?: boolean },
  now = new Date(),
): number {
  const ra = deadlineRank(a.deadline, now);
  const rb = deadlineRank(b.deadline, now);
  if (ra !== rb) return ra === Infinity ? 1 : rb === Infinity ? -1 : ra - rb;
  return Number(!!b.starred) - Number(!!a.starred);
}

export type DeadlineTone = 'overdue' | 'soon' | 'normal' | 'past';

export function deadlineTone(date: string, now = new Date()): DeadlineTone {
  const days = daysUntil(date, now);
  if (days < -GRACE_DAYS) return 'past';
  if (days < 0) return 'overdue';
  if (days <= SOON_DAYS) return 'soon';
  return 'normal';
}

const dateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric' });
const dateFmtYear = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'numeric', year: 'numeric' });

/** „20.12.“ (mit Jahr, wenn nicht dieses Jahr) */
export function formatDeadlineDate(date: string, now = new Date()): string {
  const t = new Date(parseDay(date));
  return (t.getFullYear() === now.getFullYear() ? dateFmt : dateFmtYear).format(t);
}

/** „heute“, „morgen“, „in 5 Tagen“, „seit gestern überfällig“, „vor 3 Tagen“ … */
export function relativeDeadline(date: string, now = new Date()): string {
  const days = daysUntil(date, now);
  if (days === 0) return 'heute';
  if (days === 1) return 'morgen';
  if (days > 1 && days <= 30) return `in ${days} Tagen`;
  if (days > 30) return formatDeadlineDate(date, now);
  if (days === -1) return 'seit gestern';
  if (days >= -30) return `seit ${-days} Tagen`;
  return formatDeadlineDate(date, now);
}
