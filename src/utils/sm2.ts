/**
 * SM-2 (SuperMemo 2) – reine, testbare Funktionen.
 *
 * Bewertungen:
 *  1 Nochmal – Karte zurücksetzen, erneute Abfrage nach < 1 Min
 *  2 Schwer  – Intervall-Multiplikator leicht reduziert (×1.2), Ease −0.15
 *  3 Gut     – klassische SM-2 Berechnung (1 → 6 → I·EF)
 *  4 Leicht  – Bonus-Multiplikator (×1.3), Ease +0.15
 */
import type { CardState, Rating, SrsState } from '../types/models';

export const MIN_EASE = 1.3;
export const MAX_EASE = 3.5;
export const DEFAULT_EASE = 2.5;

const MINUTE = 60_000;
const DAY = 86_400_000;

/** Lernschritte in Minuten (für new / learning / relearning) */
export const AGAIN_STEP_MIN = 1;
export const HARD_STEP_MIN = 10;
export const GRADUATING_INTERVAL = 1;
export const EASY_INTERVAL = 4;
export const HARD_MULTIPLIER = 1.2;
export const EASY_BONUS = 1.3;

export interface ScheduleResult {
  srs: SrsState;
  /** Abstand bis zur nächsten Fälligkeit in Millisekunden */
  delayMs: number;
}

export function createInitialSrs(startingEase = DEFAULT_EASE, now: Date = new Date()): SrsState {
  return {
    ease_factor: clampEase(startingEase),
    interval_days: 0,
    repetitions: 0,
    due_date: now.toISOString(),
    state: 'new',
    lapses: 0,
  };
}

export function clampEase(ease: number): number {
  return Math.min(MAX_EASE, Math.max(MIN_EASE, Math.round(ease * 100) / 100));
}

function isLearningState(state: CardState): boolean {
  return state === 'new' || state === 'learning' || state === 'relearning';
}

/** Tageswerte auf lokale Tagesgrenze (04:00 Uhr wäre Anki-Stil; hier: Startzeit + n Tage) */
function addDays(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY);
}

export function schedule(current: SrsState, rating: Rating, now: Date = new Date()): ScheduleResult {
  const ease = current.ease_factor;

  // ---------- 1: Nochmal ----------
  if (rating === 1) {
    const wasReview = current.state === 'review' || current.state === 'relearning';
    const nextState: CardState = wasReview ? 'relearning' : 'learning';
    const delayMs = AGAIN_STEP_MIN * MINUTE;
    return {
      delayMs,
      srs: {
        ...current,
        ease_factor: current.state === 'review' ? clampEase(ease - 0.2) : ease,
        interval_days: 0,
        repetitions: 0,
        lapses: current.state === 'review' ? current.lapses + 1 : current.lapses,
        state: nextState,
        due_date: new Date(now.getTime() + delayMs).toISOString(),
      },
    };
  }

  // ---------- Lernphase (neu / lernen / neu lernen) ----------
  if (isLearningState(current.state)) {
    if (rating === 2) {
      const delayMs = HARD_STEP_MIN * MINUTE;
      return {
        delayMs,
        srs: {
          ...current,
          state: current.state === 'new' ? 'learning' : current.state,
          interval_days: 0,
          due_date: new Date(now.getTime() + delayMs).toISOString(),
        },
      };
    }
    const interval = rating === 4 ? EASY_INTERVAL : GRADUATING_INTERVAL;
    return {
      delayMs: interval * DAY,
      srs: {
        ...current,
        ease_factor: rating === 4 ? clampEase(ease + 0.15) : ease,
        interval_days: interval,
        repetitions: rating === 4 ? 2 : 1,
        state: 'review',
        due_date: addDays(now, interval).toISOString(),
      },
    };
  }

  // ---------- Wiederholung (review) ----------
  const prev = Math.max(1, current.interval_days);
  const goodInterval = current.repetitions <= 1 ? 6 : Math.round(prev * ease);

  let interval: number;
  let nextEase = ease;
  if (rating === 2) {
    interval = Math.max(prev + 1, Math.round(prev * HARD_MULTIPLIER));
    nextEase = clampEase(ease - 0.15);
  } else if (rating === 3) {
    interval = Math.max(prev + 1, goodInterval);
  } else {
    interval = Math.max(goodInterval + 1, Math.round(goodInterval * EASY_BONUS));
    nextEase = clampEase(ease + 0.15);
  }
  interval = Math.min(interval, 36500);

  return {
    delayMs: interval * DAY,
    srs: {
      ...current,
      ease_factor: nextEase,
      interval_days: interval,
      repetitions: current.repetitions + 1,
      state: 'review',
      due_date: addDays(now, interval).toISOString(),
    },
  };
}

export interface IntervalPreview {
  rating: Rating;
  delayMs: number;
  label: string;
}

/** Vorschau der nächsten Intervalle für alle vier Bewertungsstufen */
export function previewIntervals(current: SrsState, now: Date = new Date()): Record<Rating, IntervalPreview> {
  const ratings: Rating[] = [1, 2, 3, 4];
  const out = {} as Record<Rating, IntervalPreview>;
  for (const r of ratings) {
    const { delayMs } = schedule(current, r, now);
    out[r] = { rating: r, delayMs, label: formatInterval(delayMs) };
  }
  return out;
}

export function formatInterval(ms: number): string {
  const minutes = ms / MINUTE;
  if (minutes < 1.5) return '< 1 Min';
  if (minutes < 60) return `${Math.round(minutes)} Min`;
  const hours = minutes / 60;
  if (hours < 24) return `${Math.round(hours)} Std`;
  const days = Math.round(ms / DAY);
  if (days === 1) return '1 Tag';
  if (days < 31) return `${days} Tage`;
  const months = days / 30.4;
  if (months < 12) {
    const m = Math.round(months * 10) / 10;
    return `${formatNumber(m)} Mon`;
  }
  const years = Math.round((days / 365) * 10) / 10;
  return `${formatNumber(years)} J`;
}

function formatNumber(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',');
}

export function isDue(srs: SrsState, now: Date = new Date()): boolean {
  return srs.state !== 'new' && new Date(srs.due_date).getTime() <= now.getTime();
}

/** Beherrschungsgrad einer Karte (0–1) – reife Karten (≥ 21 Tage) zählen voll */
export function masteryOf(srs: SrsState): number {
  if (srs.state === 'new') return 0;
  if (srs.state !== 'review') return 0.1;
  return Math.min(1, srs.interval_days / 21);
}
