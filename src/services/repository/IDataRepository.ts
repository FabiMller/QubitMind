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

/**
 * Abstrakte Datenschicht. Alle Methoden sind asynchron, damit die
 * LocalStorage-Implementierung ohne UI-Änderungen gegen Supabase
 * ausgetauscht werden kann.
 */
export interface IDataRepository {
  readonly kind: 'local' | 'supabase';
  /** Zwischenspeicher neu einlesen (nach dem Abholen aus der Cloud) */
  reload?(): void;

  // Ordner (beliebig verschachtelt)
  listFolders(): Promise<Folder[]>;
  createFolder(input: NewFolderInput): Promise<Folder>;
  /** Umbenennen oder verschieben – wirft bei Zyklen (Ordner in eigenen Unterordner) */
  updateFolder(id: UUID, patch: FolderPatch): Promise<Folder>;
  /** Löscht einen Ordner; Unterordner und Decks wandern in den übergeordneten Ordner */
  deleteFolder(id: UUID): Promise<void>;

  // Decks
  listDecks(): Promise<Deck[]>;
  getDeck(id: UUID): Promise<Deck | null>;
  createDeck(input: NewDeckInput): Promise<Deck>;
  updateDeck(id: UUID, patch: DeckPatch): Promise<Deck>;
  /** Löscht ein Deck inklusive aller Karten und Review-Logs */
  deleteDeck(id: UUID): Promise<void>;

  // Karten
  listCards(deckId?: UUID): Promise<Card[]>;
  getCard(id: UUID): Promise<Card | null>;
  createCard(input: NewCardInput): Promise<Card>;
  createCards(inputs: NewCardInput[]): Promise<Card[]>;
  updateCard(id: UUID, patch: CardPatch): Promise<Card>;
  deleteCard(id: UUID): Promise<void>;

  // Review-Logs
  addReviewLog(input: NewReviewLogInput): Promise<ReviewLog>;
  listReviewLogs(filter?: { since?: Date; deckId?: UUID; cardId?: UUID }): Promise<ReviewLog[]>;

  // Einstellungen / Meta
  getMeta<T>(key: string): Promise<T | null>;
  setMeta<T>(key: string, value: T): Promise<void>;
}

export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} mit ID ${id} wurde nicht gefunden`);
    this.name = 'NotFoundError';
  }
}

export class FolderCycleError extends Error {
  constructor() {
    super('Ein Ordner kann nicht in sich selbst oder einen seiner Unterordner verschoben werden.');
    this.name = 'FolderCycleError';
  }
}
