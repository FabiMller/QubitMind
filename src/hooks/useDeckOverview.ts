import { useMemo } from 'react';
import { useRepoQuery } from '../services/repository/RepositoryProvider';
import type { Card, Deck, Folder } from '../types/models';
import { computeDeckStats, type DeckStats } from '../utils/deckStats';
import { startOfDay } from '../utils/date';
import { buildTree, type LibraryTree } from '../utils/folderTree';
import { deadlineIndex, type EffectiveDeadline } from '../utils/deadline';

export interface DeckOverview {
  deck: Deck;
  stats: DeckStats;
  cards: Card[];
}

export interface Library {
  folders: Folder[];
  decks: DeckOverview[];
  statsById: Map<string, DeckStats>;
  tree: LibraryTree;
  /** Effektive Deadlines (inkl. geerbter) je Ordner- und Deck-ID */
  deadlines: Map<string, EffectiveDeadline>;
}

/** Lädt Ordner, Decks inkl. Karten und berechnet Tagesstatistiken */
export function useLibrary() {
  const query = useRepoQuery(async (repo) => {
    const [folders, decks, cards, logs] = await Promise.all([
      repo.listFolders(),
      repo.listDecks(),
      repo.listCards(),
      repo.listReviewLogs({ since: startOfDay() }),
    ]);
    const byDeck = new Map<string, Card[]>();
    for (const c of cards) {
      const list = byDeck.get(c.deck_id) ?? [];
      list.push(c);
      byDeck.set(c.deck_id, list);
    }
    const overview = decks.map<DeckOverview>((deck) => {
      const deckCards = byDeck.get(deck.id) ?? [];
      return { deck, cards: deckCards, stats: computeDeckStats(deck, deckCards, logs) };
    });
    return { folders, decks: overview };
  });

  const data = useMemo<Library | undefined>(() => {
    if (!query.data) return undefined;
    const { folders, decks } = query.data;
    return {
      folders,
      decks,
      statsById: new Map(decks.map((d) => [d.deck.id, d.stats])),
      tree: buildTree(folders, decks.map((d) => d.deck)),
      deadlines: deadlineIndex(folders, decks.map((d) => d.deck)),
    };
  }, [query.data]);

  return { ...query, data };
}
