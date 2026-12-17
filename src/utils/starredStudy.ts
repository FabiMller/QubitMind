import type { Card, Deck } from '../types/models';
import type { Library } from '../hooks/useDeckOverview';
import { descendantIds, type FolderNode } from './folderTree';
import { sortCards } from './cardOrder';

/**
 * „Markierte lernen“: freies Üben ausgewählter Karten – unabhängig von Fälligkeit,
 * ohne Einfluss auf den Lernplan (SRS) oder die Statistik.
 *
 *  - Modus „decks“: alle Karten der markierten Decks und der Decks in markierten Ordnern (inkl. Unterordner), gemischt
 *  - Modus „cards“: nur markierte Karten, gefiltert nach Ordnern
 */
export type StarredStudyMode = 'decks' | 'cards';

/** Schlüssel für Decks direkt in der Bibliothek (ohne Ordner) im Ordnerfilter */
export const ROOT_KEY = '__root__';

export interface StudyCandidate {
  card: Card;
  deck: Deck;
}

/** Markierte Decks + Decks in markierten Ordnern (samt Unterordnern) */
export function starredDecks(data: Library): Deck[] {
  const folderIds = new Set<string>();
  for (const f of data.folders) if (f.starred_at) for (const id of descendantIds(data.folders, f.id)) folderIds.add(id);
  return data.decks.map((d) => d.deck).filter((d) => d.starred_at || (d.folder_id && folderIds.has(d.folder_id)));
}

/** Kandidaten für den Modus – in Deck-Reihenfolge (Bibliothek), Karten in Deck-Reihenfolge */
export function candidates(data: Library, mode: StarredStudyMode, folderKeys?: Set<string>): StudyCandidate[] {
  const order = deckOrder(data);
  const byDeck = new Map(data.decks.map((d) => [d.deck.id, d]));
  const decks =
    mode === 'decks'
      ? starredDecks(data)
      : data.decks.map((d) => d.deck).filter((d) => !folderKeys || folderKeys.has(d.folder_id ?? ROOT_KEY));
  return decks
    .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
    .flatMap((deck) => {
      const cards = sortCards(byDeck.get(deck.id)?.cards ?? []);
      return (mode === 'cards' ? cards.filter((c) => c.starred_at) : cards).map((card) => ({ card, deck }));
    });
}

/** Reihenfolge der Decks wie in der Bibliothek (Tiefensuche) */
function deckOrder(data: Library): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (nodes: FolderNode[]) => {
    for (const n of nodes) {
      walk(n.children);
      for (const d of n.decks) out.set(d.id, out.size);
    }
  };
  walk(data.tree.roots);
  for (const d of data.tree.rootDecks) out.set(d.id, out.size);
  return out;
}

export interface FolderFilterOption {
  /** Ordner-ID oder ROOT_KEY */
  key: string;
  name: string;
  depth: number;
  node?: FolderNode;
  /** Markierte Karten direkt in diesem Ordner */
  own: number;
  /** Alle Schlüssel dieses Eintrags inkl. Unterordner, die markierte Karten enthalten */
  subtree: string[];
}

/** Ordner, die (auch in Unterordnern) markierte Karten enthalten – eingerückt für den Filter */
export function folderFilterOptions(data: Library): FolderFilterOption[] {
  const own = new Map<string, number>();
  for (const d of data.decks) {
    const n = d.cards.filter((c) => c.starred_at).length;
    if (n) own.set(d.deck.folder_id ?? ROOT_KEY, (own.get(d.deck.folder_id ?? ROOT_KEY) ?? 0) + n);
  }
  const out: FolderFilterOption[] = [];
  /** Gibt die Schlüssel des Teilbaums mit markierten Karten zurück */
  const walk = (node: FolderNode, depth: number): string[] => {
    const entry: FolderFilterOption = { key: node.folder.id, name: node.folder.name, depth, node, own: own.get(node.folder.id) ?? 0, subtree: [] };
    const at = out.length;
    out.push(entry);
    const keys = [...(entry.own ? [entry.key] : []), ...node.children.flatMap((c) => walk(c, depth + 1))];
    if (!keys.length) out.splice(at, 1);
    entry.subtree = keys;
    return keys;
  };
  for (const r of data.tree.roots) walk(r, 0);
  const rootCount = own.get(ROOT_KEY) ?? 0;
  if (rootCount) out.push({ key: ROOT_KEY, name: 'Ohne Ordner', depth: 0, own: rootCount, subtree: [ROOT_KEY] });
  return out;
}

export function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ---------- Übergabe Dialog → Sitzung (übersteht ein Neuladen der Seite) ---------- */

const SESSION_KEY = 'qm_starred_study_v1';

export interface StarredStudyPlan {
  mode: StarredStudyMode;
  /** Karten in Abfrage-Reihenfolge */
  cardIds: string[];
}

export function saveStudyPlan(plan: StarredStudyPlan) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(plan));
}

export function loadStudyPlan(): StarredStudyPlan | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    const plan = raw ? (JSON.parse(raw) as StarredStudyPlan) : null;
    return plan && Array.isArray(plan.cardIds) ? plan : null;
  } catch {
    return null;
  }
}
