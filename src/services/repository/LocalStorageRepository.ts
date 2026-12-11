import type {
  Card,
  CardPatch,
  Deck,
  DeckPatch,
  Folder,
  FolderPatch,
  NewFolderInput,
  NewCardInput,
  NewDeckInput,
  NewReviewLogInput,
  ReviewLog,
  UUID,
} from '../../types/models';
import { DEFAULT_DECK_SETTINGS } from '../../types/models';
import { createInitialSrs } from '../../utils/sm2';
import { uuid } from '../../utils/id';
import { FolderCycleError, NotFoundError, type IDataRepository } from './IDataRepository';
import { notifyWrite } from '../storage/writeHooks';

const PREFIX = 'qubitmind:v1:';
const LEGACY_PREFIX = 'memoforge:v1:';
const KEYS = {
  folders: `${PREFIX}folders`,
  decks: `${PREFIX}decks`,
  cards: `${PREFIX}cards`,
  logs: `${PREFIX}reviewLogs`,
  meta: `${PREFIX}meta`,
} as const;

/** Übernimmt Daten aus der Zeit vor der Umbenennung (MemoForge → QubitMind) */
function migrateLegacyKeys() {
  try {
    for (const name of ['decks', 'cards', 'reviewLogs', 'meta']) {
      const legacy = localStorage.getItem(LEGACY_PREFIX + name);
      if (legacy !== null && localStorage.getItem(PREFIX + name) === null) {
        localStorage.setItem(PREFIX + name, legacy);
        localStorage.removeItem(LEGACY_PREFIX + name);
      }
    }
  } catch {
    /* ignore */
  }
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (err) {
    // QuotaExceededError – Medien liegen in IndexedDB, daher selten
    console.error('[QubitMind] LocalStorage-Schreibfehler', err);
    throw new Error('Speicher voll: LocalStorage-Limit erreicht.');
  }
  notifyWrite(key, value);
}

/** LocalStorage-Schlüssel der Karteikarten-Daten (für die Cloud-Synchronisierung) */
export const REPO_KEYS = KEYS;

const clone = <T,>(v: T): T => structuredClone(v);

/**
 * Aktive Implementierung für Phase 1. Hält einen In-Memory-Cache und schreibt
 * bei jeder Mutation synchron durch (write-through).
 */
export class LocalStorageRepository implements IDataRepository {
  readonly kind = 'local' as const;

  private folders!: Folder[];
  private decks!: Deck[];
  private cards!: Card[];
  private logs!: ReviewLog[];
  private meta!: Record<string, unknown>;

  constructor() {
    migrateLegacyKeys();
    this.reload();
  }

  /** Alles neu aus LocalStorage lesen (z. B. nach dem Abholen aus der Cloud) */
  reload() {
    this.folders = read<Folder[]>(KEYS.folders, []);
    this.decks = read<Deck[]>(KEYS.decks, []);
    this.cards = read<Card[]>(KEYS.cards, []);
    this.logs = read<ReviewLog[]>(KEYS.logs, []);
    this.meta = read<Record<string, unknown>>(KEYS.meta, {});
    // Migration: fehlende Felder älterer Datensätze ergänzen
    for (const d of this.decks) {
      d.settings = { ...DEFAULT_DECK_SETTINGS, ...d.settings };
      d.folder_id ??= null;
    }
    for (const c of this.cards) c.srs_state.lapses ??= 0;
  }

  private persistFolders() { write(KEYS.folders, this.folders); }
  private persistDecks() { write(KEYS.decks, this.decks); }
  private persistCards() { write(KEYS.cards, this.cards); }
  private persistLogs() { write(KEYS.logs, this.logs); }

  /* ---------------- Ordner ---------------- */

  async listFolders(): Promise<Folder[]> {
    return clone([...this.folders].sort((a, b) => a.name.localeCompare(b.name, 'de')));
  }

  private assertFolder(id: UUID | null | undefined) {
    if (id && !this.folders.some((f) => f.id === id)) throw new NotFoundError('Ordner', id);
  }

  async createFolder(input: NewFolderInput): Promise<Folder> {
    this.assertFolder(input.parent_id);
    const now = new Date().toISOString();
    const folder: Folder = {
      id: uuid(),
      user_id: input.user_id ?? null,
      parent_id: input.parent_id ?? null,
      name: input.name.trim() || 'Neuer Ordner',
      icon: input.icon ?? null,
      deadline: input.deadline ?? null,
      created_at: now,
      updated_at: now,
    };
    this.folders.push(folder);
    this.persistFolders();
    return clone(folder);
  }

  async updateFolder(id: UUID, patch: FolderPatch): Promise<Folder> {
    const f = this.folders.find((x) => x.id === id);
    if (!f) throw new NotFoundError('Ordner', id);
    if (patch.parent_id !== undefined && patch.parent_id !== null) {
      this.assertFolder(patch.parent_id);
      // Zyklus-Prüfung: neuer Elternordner darf nicht der Ordner selbst oder ein Nachfahre sein
      let cur: string | null = patch.parent_id;
      while (cur) {
        if (cur === id) throw new FolderCycleError();
        cur = this.folders.find((x) => x.id === cur)?.parent_id ?? null;
      }
    }
    if (patch.name !== undefined) patch = { ...patch, name: patch.name.trim() || f.name };
    Object.assign(f, clone(patch), { updated_at: new Date().toISOString() });
    this.persistFolders();
    return clone(f);
  }

  async deleteFolder(id: UUID): Promise<void> {
    const f = this.folders.find((x) => x.id === id);
    if (!f) return;
    for (const child of this.folders) if (child.parent_id === id) child.parent_id = f.parent_id;
    for (const d of this.decks) if (d.folder_id === id) d.folder_id = f.parent_id;
    this.folders = this.folders.filter((x) => x.id !== id);
    this.persistFolders();
    this.persistDecks();
  }

  /* ---------------- Decks ---------------- */

  async listDecks(): Promise<Deck[]> {
    return clone([...this.decks].sort((a, b) => a.created_at.localeCompare(b.created_at)));
  }

  async getDeck(id: UUID): Promise<Deck | null> {
    const d = this.decks.find((x) => x.id === id);
    return d ? clone(d) : null;
  }

  async createDeck(input: NewDeckInput): Promise<Deck> {
    this.assertFolder(input.folder_id);
    const now = new Date().toISOString();
    const deck: Deck = {
      id: uuid(),
      user_id: input.user_id ?? null,
      folder_id: input.folder_id ?? null,
      icon: input.icon ?? null,
      deadline: input.deadline ?? null,
      title: input.title.trim() || 'Unbenanntes Deck',
      description: input.description ?? '',
      tags: input.tags ?? [],
      settings: { ...DEFAULT_DECK_SETTINGS, ...input.settings },
      created_at: now,
      updated_at: now,
    };
    this.decks.push(deck);
    this.persistDecks();
    return clone(deck);
  }

  async updateDeck(id: UUID, patch: DeckPatch): Promise<Deck> {
    const d = this.decks.find((x) => x.id === id);
    if (!d) throw new NotFoundError('Deck', id);
    this.assertFolder(patch.folder_id);
    Object.assign(d, clone(patch), { updated_at: new Date().toISOString() });
    this.persistDecks();
    return clone(d);
  }

  async deleteDeck(id: UUID): Promise<void> {
    const cardIds = new Set(this.cards.filter((c) => c.deck_id === id).map((c) => c.id));
    this.decks = this.decks.filter((d) => d.id !== id);
    this.cards = this.cards.filter((c) => c.deck_id !== id);
    this.logs = this.logs.filter((l) => !cardIds.has(l.card_id));
    this.persistDecks();
    this.persistCards();
    this.persistLogs();
  }

  /* ---------------- Karten ---------------- */

  async listCards(deckId?: UUID): Promise<Card[]> {
    const list = deckId ? this.cards.filter((c) => c.deck_id === deckId) : this.cards;
    return clone(list);
  }

  async getCard(id: UUID): Promise<Card | null> {
    const c = this.cards.find((x) => x.id === id);
    return c ? clone(c) : null;
  }

  private buildCard(input: NewCardInput, now: string): Card {
    const deck = this.decks.find((d) => d.id === input.deck_id);
    if (!deck) throw new NotFoundError('Deck', input.deck_id);
    return {
      id: uuid(),
      deck_id: input.deck_id,
      front_blocks: clone(input.front_blocks),
      back_blocks: clone(input.back_blocks),
      tags: input.tags ?? [],
      srs_state: input.srs_state ?? createInitialSrs(deck.settings.startingEase),
      created_at: now,
      updated_at: now,
    };
  }

  async createCard(input: NewCardInput): Promise<Card> {
    const card = this.buildCard(input, new Date().toISOString());
    this.cards.push(card);
    this.persistCards();
    return clone(card);
  }

  async createCards(inputs: NewCardInput[]): Promise<Card[]> {
    const base = Date.now();
    // Minimal versetzte Zeitstempel, damit die Reihenfolge stabil bleibt
    const created = inputs.map((input, i) => this.buildCard(input, new Date(base + i).toISOString()));
    this.cards.push(...created);
    this.persistCards();
    return clone(created);
  }

  async updateCard(id: UUID, patch: CardPatch): Promise<Card> {
    const c = this.cards.find((x) => x.id === id);
    if (!c) throw new NotFoundError('Card', id);
    Object.assign(c, clone(patch), { updated_at: new Date().toISOString() });
    this.persistCards();
    return clone(c);
  }

  async deleteCard(id: UUID): Promise<void> {
    this.cards = this.cards.filter((c) => c.id !== id);
    this.logs = this.logs.filter((l) => l.card_id !== id);
    this.persistCards();
    this.persistLogs();
  }

  /* ---------------- Review-Logs ---------------- */

  async addReviewLog(input: NewReviewLogInput): Promise<ReviewLog> {
    const log: ReviewLog = {
      ...input,
      id: uuid(),
      reviewed_at: input.reviewed_at ?? new Date().toISOString(),
    };
    this.logs.push(log);
    this.persistLogs();
    return clone(log);
  }

  async listReviewLogs(filter: { since?: Date; deckId?: UUID; cardId?: UUID } = {}): Promise<ReviewLog[]> {
    const since = filter.since?.toISOString();
    return clone(
      this.logs.filter(
        (l) =>
          (!since || l.reviewed_at >= since) &&
          (!filter.deckId || l.deck_id === filter.deckId) &&
          (!filter.cardId || l.card_id === filter.cardId),
      ),
    );
  }

  /* ---------------- Meta ---------------- */

  async getMeta<T>(key: string): Promise<T | null> {
    return key in this.meta ? (clone(this.meta[key]) as T) : null;
  }

  async setMeta<T>(key: string, value: T): Promise<void> {
    this.meta[key] = clone(value);
    write(KEYS.meta, this.meta);
  }
}
