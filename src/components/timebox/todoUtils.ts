import type { Todo } from '../../types/models';
import { addDays, dayKey, startOfDay } from '../../utils/date';
import { TIMEBOX_COLORS } from './timeboxUtils';

/* ---------- Tags ---------- */

/** Tags säubern: „#“ vorne weg, trimmen, ohne Duplikate (Groß-/Kleinschreibung egal) */
export function normalizeTags(tags: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().replace(/^#+/, '').trim();
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
  }
  return out;
}

/** Schnelleingabe: „Mathe lernen #uni #wichtig“ → Titel + Tags */
export function parseQuickAdd(text: string): { title: string; tags: string[] } {
  const tags: string[] = [];
  const title = text
    .replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, pre: string, tag: string) => {
      tags.push(tag);
      return pre;
    })
    .replace(/\s+/g, ' ')
    .trim();
  return { title: title || text.trim(), tags: normalizeTags(tags) };
}

const TAG_COLORS = TIMEBOX_COLORS.filter((c) => c.name !== 'Grau').map((c) => c.value);

/** Feste Farbe je Tag (aus dem Namen abgeleitet) */
export function tagColor(tag: string): string {
  let h = 0;
  for (const ch of tag.toLowerCase()) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TAG_COLORS[h % TAG_COLORS.length];
}

/** Alle verwendeten Tags, alphabetisch */
export function allTags(todos: Todo[]): string[] {
  return normalizeTags(todos.flatMap((t) => t.tags)).sort((a, b) => a.localeCompare(b, 'de'));
}

/* ---------- Fälligkeit ---------- */

export const parseDayKey = (key: string): Date => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

/** Sortierschlüssel: ganztägige zuerst, dann nach Uhrzeit */
const dueKey = (t: Todo) => (t.due_date ? `${t.due_date} ${t.due_time ?? ''}` : '');

export function isOverdue(t: Todo, now = new Date()): boolean {
  if (!t.due_date || t.done) return false;
  const today = dayKey(now);
  if (t.due_date !== today) return t.due_date < today;
  if (!t.due_time) return false;
  const [h, m] = t.due_time.split(':').map(Number);
  return h * 60 + m < now.getHours() * 60 + now.getMinutes();
}

/** Überfällig oder heute fällig (wie „Heute“ in Erinnerungen) */
export const isDueToday = (t: Todo, now = new Date()) => !!t.due_date && t.due_date <= dayKey(now);

const weekdayFmt = new Intl.DateTimeFormat('de-DE', { weekday: 'long' });
const shortDateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short' });
const longDateFmt = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });

/** „Heute“, „Morgen, 14:30“, „Freitag“, „12. Dez.“ … */
export function dueLabel(t: Todo, now = new Date()): string | null {
  if (!t.due_date) return null;
  const day = parseDayKey(t.due_date);
  const diff = Math.round((day.getTime() - startOfDay(now).getTime()) / 86_400_000);
  const date =
    diff === 0
      ? 'Heute'
      : diff === 1
        ? 'Morgen'
        : diff === -1
          ? 'Gestern'
          : diff > 1 && diff < 7
            ? weekdayFmt.format(day)
            : day.getFullYear() === now.getFullYear()
              ? shortDateFmt.format(day)
              : longDateFmt.format(day);
  return t.due_time ? `${date}, ${t.due_time}` : date;
}

/* ---------- Sortieren & Gruppieren ---------- */

export type TodoSort = 'due' | 'created' | 'title';

export function sortTodos(todos: Todo[], sort: TodoSort): Todo[] {
  const list = [...todos];
  if (sort === 'title') return list.sort((a, b) => a.title.localeCompare(b.title, 'de'));
  if (sort === 'created') return list.sort((a, b) => b.created_at.localeCompare(a.created_at));
  // Fälligkeit: nächste zuerst, ohne Datum ans Ende (dort neueste zuerst)
  return list.sort((a, b) => {
    const ka = dueKey(a);
    const kb = dueKey(b);
    if (ka && kb) return ka.localeCompare(kb) || b.created_at.localeCompare(a.created_at);
    if (ka || kb) return ka ? -1 : 1;
    return b.created_at.localeCompare(a.created_at);
  });
}

export interface TodoGroup {
  key: string;
  label: string;
  /** Hervorhebung des Abschnitts */
  tone?: 'danger' | 'accent';
  items: Todo[];
}

/**
 * Nach Fälligkeit gruppieren (wie „Geplant“ in Erinnerungen):
 * Überfällig · Heute · Morgen · die nächsten Wochentage · Später · Ohne Datum
 */
export function groupByDue(todos: Todo[], now = new Date()): TodoGroup[] {
  const today = startOfDay(now);
  const groups: TodoGroup[] = [
    { key: 'overdue', label: 'Überfällig', tone: 'danger', items: [] },
    { key: 'today', label: 'Heute', tone: 'accent', items: [] },
    { key: 'tomorrow', label: 'Morgen', items: [] },
  ];
  // Die nächsten 5 Tage nach „morgen“ einzeln
  const dayGroups = new Map<string, TodoGroup>();
  for (let i = 2; i < 7; i++) {
    const d = addDays(today, i);
    const g: TodoGroup = { key: dayKey(d), label: `${weekdayFmt.format(d)}, ${shortDateFmt.format(d)}`, items: [] };
    dayGroups.set(g.key, g);
    groups.push(g);
  }
  const later: TodoGroup = { key: 'later', label: 'Später', items: [] };
  const none: TodoGroup = { key: 'none', label: 'Ohne Deadline', items: [] };
  groups.push(later, none);

  const todayKey = dayKey(today);
  const tomorrowKey = dayKey(addDays(today, 1));
  for (const t of sortTodos(todos, 'due')) {
    if (!t.due_date) none.items.push(t);
    else if (isOverdue(t, now)) groups[0].items.push(t);
    else if (t.due_date === todayKey) groups[1].items.push(t);
    else if (t.due_date === tomorrowKey) groups[2].items.push(t);
    else (dayGroups.get(t.due_date) ?? later).items.push(t);
  }
  return groups.filter((g) => g.items.length > 0);
}
