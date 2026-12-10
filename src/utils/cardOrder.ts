import type { Card } from '../types/models';
import type { IDataRepository } from '../services/repository/IDataRepository';

/**
 * Reihenfolge der Karten in einem Deck.
 * Sortierschlüssel = `position` (per Drag & Drop gesetzt), sonst der Erstellungszeitpunkt in ms –
 * neue Karten landen so automatisch am Ende, alte Decks behalten ihre bisherige Reihenfolge.
 * Beim Verschieben bekommt nur die bewegte Karte einen neuen Schlüssel (zwischen ihren Nachbarn).
 */
const STEP = 1000;
const MIN_GAP = 1e-3;

export const cardKey = (c: Card) => c.position ?? Date.parse(c.created_at);

export function sortCards<T extends Card>(cards: T[]): T[] {
  return [...cards].sort((a, b) => cardKey(a) - cardKey(b));
}

/**
 * Karte `id` an die Stelle `toIndex` der sortierten Liste `ordered` (alle Karten des Decks) verschieben.
 * Liegen die Nachbarn zu dicht beieinander, werden alle Positionen neu vergeben.
 */
export async function moveCard(repo: IDataRepository, ordered: Card[], id: string, toIndex: number): Promise<void> {
  const rest = ordered.filter((c) => c.id !== id);
  if (rest.length === ordered.length) return;
  const i = Math.max(0, Math.min(rest.length, toIndex));
  const prev = rest[i - 1];
  const next = rest[i];
  const lo = prev ? cardKey(prev) : null;
  const hi = next ? cardKey(next) : null;

  if (lo !== null && hi !== null && hi - lo < MIN_GAP) {
    const final = [...rest.slice(0, i), ordered.find((c) => c.id === id)!, ...rest.slice(i)];
    for (const [k, c] of final.entries()) {
      const position = (k + 1) * STEP;
      if (c.position !== position) await repo.updateCard(c.id, { position });
    }
    return;
  }
  const position = lo === null && hi === null ? STEP : lo === null ? hi! - STEP : hi === null ? lo + STEP : (lo + hi) / 2;
  await repo.updateCard(id, { position });
}
