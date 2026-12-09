import type { Card, Deck, ReviewLog } from '../types/models';
import { masteryOf } from './sm2';
import { endOfDay, startOfDay } from './date';

export interface DeckStats {
  total: number;
  /** Neue Karten insgesamt */
  newTotal: number;
  /** Heute noch verfügbare neue Karten (Tageslimit berücksichtigt) */
  newAvailable: number;
  /** Fällige Wiederholungen (review) bis Tagesende, Tageslimit berücksichtigt */
  reviewDue: number;
  /** Karten in (Neu-)Lernphase, die heute fällig werden */
  learningDue: number;
  /** Durchschnittlicher Beherrschungsgrad 0–1 */
  mastery: number;
  /** Anzahl reifer Karten (Intervall ≥ 21 Tage) */
  mature: number;
}

export function todayCounts(logs: ReviewLog[], deckId: string, now = new Date()) {
  const start = startOfDay(now).toISOString();
  let newStudied = 0;
  let reviewsDone = 0;
  for (const l of logs) {
    if (l.deck_id !== deckId || l.reviewed_at < start) continue;
    if (l.previous_state === 'new') newStudied++;
    else if (l.previous_state === 'review') reviewsDone++;
  }
  return { newStudied, reviewsDone };
}

export function computeDeckStats(deck: Deck, cards: Card[], todayLogs: ReviewLog[], now = new Date()): DeckStats {
  const eod = endOfDay(now).getTime();
  let newTotal = 0;
  let reviewDue = 0;
  let learningDue = 0;
  let masterySum = 0;
  let mature = 0;
  for (const c of cards) {
    const s = c.srs_state;
    masterySum += masteryOf(s);
    if (s.state === 'review' && s.interval_days >= 21) mature++;
    if (s.state === 'new') {
      newTotal++;
      continue;
    }
    const due = new Date(s.due_date).getTime() <= eod;
    if (!due) continue;
    if (s.state === 'review') reviewDue++;
    else learningDue++;
  }
  const { newStudied, reviewsDone } = todayCounts(todayLogs, deck.id, now);
  return {
    total: cards.length,
    newTotal,
    newAvailable: Math.max(0, Math.min(newTotal, deck.settings.newCardsPerDay - newStudied)),
    reviewDue: Math.max(0, Math.min(reviewDue, deck.settings.maxReviewsPerDay - reviewsDone)),
    learningDue,
    mastery: cards.length ? masterySum / cards.length : 0,
    mature,
  };
}
