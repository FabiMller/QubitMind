import type { TimeBlock } from '../../types/models';
import { addDays, startOfDay } from '../../utils/date';

/** Farben für Zeitblöcke (passen zum Dark Theme) */
export const TIMEBOX_COLORS: Array<{ name: string; value: string }> = [
  { name: 'Blau', value: '#5b93ec' },
  { name: 'Violett', value: '#b46ad0' },
  { name: 'Pink', value: '#e868a8' },
  { name: 'Rot', value: '#ef5350' },
  { name: 'Orange', value: '#f0954a' },
  { name: 'Gelb', value: '#e3c14a' },
  { name: 'Grün', value: '#5fd16f' },
  { name: 'Türkis', value: '#38c2b4' },
  { name: 'Grau', value: '#a1a1aa' },
];
export const DEFAULT_TIMEBOX_COLOR = TIMEBOX_COLORS[0].value;

/** Raster: Minuten werden auf dieses Intervall gerundet */
export const SNAP_MIN = 15;
export const MIN_DURATION = 15;
export const DAY_MIN = 24 * 60;

export const snap = (min: number) => Math.max(0, Math.min(DAY_MIN, Math.round(min / SNAP_MIN) * SNAP_MIN));

/** Minuten seit Tagesbeginn */
export const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

export function atMinutes(day: Date, min: number): Date {
  const d = startOfDay(day);
  d.setMinutes(min);
  return d;
}

/** Tag um n Tage verschieben (kalendarisch, auch über Sommer-/Winterzeitwechsel korrekt), Ergebnis um 0:00 */
export function shiftDays(d: Date, n: number): Date {
  const x = startOfDay(d);
  x.setDate(x.getDate() + n);
  return x;
}

/** Montag der Woche */
export function startOfWeek(d: Date): Date {
  const x = startOfDay(d);
  const wd = (x.getDay() + 6) % 7; // Mo = 0
  return addDays(x, -wd);
}

export const fmtTime = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

export interface PlacedBlock {
  block: TimeBlock;
  startMin: number;
  endMin: number;
  lane: number;
  lanes: number;
}

/**
 * Überlappende Blöcke eines Tages nebeneinander anordnen:
 * Gruppen überlappender Blöcke bilden, darin Spuren (lanes) vergeben.
 */
export function layoutDay(blocks: TimeBlock[], day: Date): PlacedBlock[] {
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(startOfDay(day), 1).getTime();
  const items = blocks
    .map((b) => ({ b, s: new Date(b.start).getTime(), e: new Date(b.end).getTime() }))
    .filter((x) => x.e > dayStart && x.s < dayEnd)
    .map((x) => ({
      block: x.b,
      startMin: Math.max(0, (x.s - dayStart) / 60_000),
      endMin: Math.min(DAY_MIN, (x.e - dayStart) / 60_000),
    }))
    .sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const out: PlacedBlock[] = [];
  let group: PlacedBlock[] = [];
  let groupEnd = -1;
  const flush = () => {
    const lanes = Math.max(1, ...group.map((g) => g.lane + 1));
    group.forEach((g) => (g.lanes = lanes));
    out.push(...group);
    group = [];
  };
  for (const it of items) {
    if (it.startMin >= groupEnd && group.length) flush();
    const laneEnds: number[] = [];
    group.forEach((g) => (laneEnds[g.lane] = Math.max(laneEnds[g.lane] ?? 0, g.endMin)));
    let lane = laneEnds.findIndex((end) => end <= it.startMin);
    if (lane === -1) lane = laneEnds.length;
    group.push({ ...it, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, it.endMin);
  }
  if (group.length) flush();
  return out;
}

/** Drag & Drop: MIME-Typ, unter dem ein Todo (id + Titel als JSON) ins Raster gezogen wird */
export const TODO_DRAG_TYPE = 'application/x-qubitmind-todo';

/** Belegte Spannen eines Tages (Minuten), überlappende zusammengefasst und sortiert */
export function busySpans(blocks: TimeBlock[], day: Date): Array<[number, number]> {
  const spans = layoutDay(blocks, day)
    .map((p): [number, number] => [p.startMin, p.endMin])
    .sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const [s, e] of spans) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

/** Verplante Minuten eines Tages (Überschneidungen nur einmal gezählt) */
export const plannedMinutes = (blocks: TimeBlock[], day: Date) =>
  busySpans(blocks, day).reduce((sum, [s, e]) => sum + e - s, 0);

/** Freie Lücken eines Tages zwischen from und to (Minuten), mindestens minLen lang */
export function freeSlots(blocks: TimeBlock[], day: Date, from: number, to: number, minLen = 30): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  let cursor = from;
  for (const [s, e] of busySpans(blocks, day)) {
    if (e <= cursor) continue;
    if (s >= to) break;
    if (s - cursor >= minLen) out.push([cursor, s]);
    cursor = Math.max(cursor, e);
  }
  if (to - cursor >= minLen) out.push([cursor, to]);
  return out;
}

const hoursFmt = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });
/** Minuten als „1,5 h“ bzw. „45 min“ */
export const fmtDuration = (min: number) => (min < 60 ? `${Math.round(min)} min` : `${hoursFmt.format(min / 60)} h`);
