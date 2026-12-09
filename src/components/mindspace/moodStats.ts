import type { MoodEntry } from '../../types/models';
import { addDays, dayKey, startOfDay } from '../../utils/date';
import { FEELINGS, nearestFeeling } from './feelings';

/** Stimmung als Note 1–5 (Slider 0–4 + 1), deutsch formatiert: „3,6“ */
export const fmtScore = (v: number) => (v + 1).toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const feelingLabel = (v: number) => nearestFeeling(v).label;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export interface DayPoint {
  day: Date;
  avg: number | null;
  entries: MoodEntry[];
}

export interface Bucket {
  label: string;
  avg: number | null;
  count: number;
}

export interface MoodSummary {
  entries: MoodEntry[];
  days: DayPoint[];
  avg: number | null;
  /** Durchschnitt im gleich langen Zeitraum davor (für den Trend) */
  prevAvg: number | null;
  daysTracked: number;
  /** Anzahl je Stufe (Index = FEELINGS-Index) */
  distribution: number[];
  byTimeOfDay: Bucket[];
  byWeekday: Bucket[];
}

export const TIME_OF_DAY: Array<{ label: string; from: number; to: number }> = [
  { label: 'Morgens', from: 5, to: 11 },
  { label: 'Mittags', from: 11, to: 14 },
  { label: 'Nachmittags', from: 14, to: 18 },
  { label: 'Abends', from: 18, to: 22 },
  { label: 'Nachts', from: 22, to: 29 }, // 22–5 Uhr (über Mitternacht)
];

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Kennzahlen für die letzten `rangeDays` Tage (inkl. heute) */
export function summarize(all: MoodEntry[], rangeDays: number, now = new Date()): MoodSummary {
  const today = startOfDay(now);
  const start = addDays(today, -(rangeDays - 1));
  const prevStart = addDays(start, -rangeDays);
  const inRange = all.filter((e) => new Date(e.created_at) >= start);
  const prev = all.filter((e) => {
    const t = new Date(e.created_at);
    return t >= prevStart && t < start;
  });

  const byDay = new Map<string, MoodEntry[]>();
  for (const e of inRange) {
    const k = dayKey(new Date(e.created_at));
    byDay.set(k, [...(byDay.get(k) ?? []), e]);
  }
  const days: DayPoint[] = Array.from({ length: rangeDays }, (_, i) => {
    const day = addDays(start, i);
    const entries = (byDay.get(dayKey(day)) ?? []).sort((a, b) => a.created_at.localeCompare(b.created_at));
    return { day, entries, avg: mean(entries.map((e) => e.value)) };
  });

  const distribution = FEELINGS.map(() => 0);
  for (const e of inRange) distribution[Math.round(Math.max(0, Math.min(FEELINGS.length - 1, e.value)))]++;

  const byTimeOfDay = TIME_OF_DAY.map(({ label, from, to }) => {
    const xs = inRange
      .filter((e) => {
        const h = new Date(e.created_at).getHours();
        const hh = h < 5 ? h + 24 : h;
        return hh >= from && hh < to;
      })
      .map((e) => e.value);
    return { label, avg: mean(xs), count: xs.length };
  });

  const byWeekday = WEEKDAYS.map((label, i) => {
    const xs = inRange.filter((e) => (new Date(e.created_at).getDay() + 6) % 7 === i).map((e) => e.value);
    return { label, avg: mean(xs), count: xs.length };
  });

  return {
    entries: inRange,
    days,
    avg: mean(inRange.map((e) => e.value)),
    prevAvg: mean(prev.map((e) => e.value)),
    daysTracked: days.filter((d) => d.entries.length > 0).length,
    distribution,
    byTimeOfDay,
    byWeekday,
  };
}
