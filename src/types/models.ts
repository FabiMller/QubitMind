/**
 * Domänenmodelle von QubitMind.
 * Feldnamen sind bewusst snake_case, damit sie 1:1 auf PostgreSQL-Spalten
 * (Supabase, Phase 2) abgebildet werden können.
 */

export type UUID = string;
export type ISODateString = string;

export interface DeckSettings {
  newCardsPerDay: number;
  maxReviewsPerDay: number;
  /** Start-Ease-Factor für neue Karten (SM-2 Standard 2.5) */
  startingEase: number;
}

/**
 * Selbst gewähltes Symbol für Ordner und Decks (wie bei Notion):
 * ein Emoji oder ein Icon aus der Icon-Bibliothek (grau dargestellt).
 * `null`/fehlend = Standard-Symbol.
 */
export type IconValue = { type: 'emoji'; value: string } | { type: 'icon'; name: string };

/** Ordner können beliebig tief verschachtelt werden (parent_id → Folder) */
export interface Folder {
  id: UUID;
  user_id: string | null;
  parent_id: UUID | null;
  name: string;
  icon?: IconValue | null;
  /** Mit Stern markiert (Zeitpunkt) – markierte stehen in Listen oben und auf der Karteikarten-Startseite */
  starred_at?: ISODateString | null;
  /** Deadline als Tag (YYYY-MM-DD) – leer = vom Überordner erben; siehe utils/deadline.ts */
  deadline?: string | null;
  created_at: ISODateString;
  updated_at: ISODateString;
}

export interface Deck {
  id: UUID;
  user_id: string | null;
  /** Ordner, in dem das Deck liegt – `null` = oberste Ebene der Bibliothek */
  folder_id: UUID | null;
  title: string;
  icon?: IconValue | null;
  description: string;
  tags: string[];
  settings: DeckSettings;
  /** Mit Stern markiert (Zeitpunkt) */
  starred_at?: ISODateString | null;
  /** Deadline als Tag (YYYY-MM-DD) – leer = vom Ordner erben */
  deadline?: string | null;
  created_at: ISODateString;
  updated_at: ISODateString;
}

export type CardState = 'new' | 'learning' | 'review' | 'relearning';

export interface SrsState {
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  due_date: ISODateString;
  state: CardState;
  lapses: number;
}

export interface PlotFunction {
  expression: string;
  color: string;
  label?: string;
}

export interface PlotConfig {
  functions: PlotFunction[];
  xDomain: [number, number];
  yDomain: [number, number];
  showGrid: boolean;
  showDerivatives?: boolean;
}

export interface TextBlock {
  id: string;
  type: 'text';
  /** Markdown-Grundlagen + $inline$ und $$block$$ LaTeX */
  content: string;
}

export interface ImageBlock {
  id: string;
  type: 'image';
  media_id: string;
  alt?: string;
  caption?: string;
}

export interface PlotBlock {
  id: string;
  type: 'plot';
  config: PlotConfig;
}

/** Manueller Seitenumbruch: alles danach erscheint auf der nächsten Slide der Kartenseite */
export interface BreakBlock {
  id: string;
  type: 'break';
}

export type CardBlock = TextBlock | ImageBlock | PlotBlock | BreakBlock;
export type CardBlockType = CardBlock['type'];

export interface Card {
  id: UUID;
  deck_id: UUID;
  front_blocks: CardBlock[];
  back_blocks: CardBlock[];
  tags: string[];
  srs_state: SrsState;
  /** Eigene Reihenfolge im Deck (per Drag & Drop) – fehlt sie, zählt der Erstellungszeitpunkt; siehe utils/cardOrder.ts */
  position?: number;
  /** Mit Stern markiert (Zeitpunkt) */
  starred_at?: ISODateString | null;
  created_at: ISODateString;
  updated_at: ISODateString;
}

export type Rating = 1 | 2 | 3 | 4;

export interface ReviewLog {
  id: UUID;
  card_id: UUID;
  deck_id: UUID;
  rating: Rating;
  elapsed_ms: number;
  previous_state: CardState;
  previous_interval: number;
  new_interval: number;
  reviewed_at: ISODateString;
}

export type TermSeparatorPreset = 'tab' | 'semicolon' | 'custom';
export type CardSeparatorPreset = 'newline' | 'double-newline' | 'custom';

export interface ImportPreset {
  termSeparator: TermSeparatorPreset;
  customTermSeparator: string;
  cardSeparator: CardSeparatorPreset;
  customCardSeparator: string;
  swapSides: boolean;
  trimWhitespace: boolean;
  skipDuplicates: boolean;
}

/* ---------- Eingabetypen für das Repository ---------- */

export type NewDeckInput = Pick<Deck, 'title'> &
  Partial<Pick<Deck, 'description' | 'tags' | 'settings' | 'user_id' | 'folder_id' | 'icon' | 'deadline'>>;

export type DeckPatch = Partial<Pick<Deck, 'title' | 'description' | 'tags' | 'settings' | 'folder_id' | 'icon' | 'starred_at' | 'deadline'>>;

export type NewFolderInput = Pick<Folder, 'name'> & Partial<Pick<Folder, 'parent_id' | 'user_id' | 'icon' | 'deadline'>>;

export type FolderPatch = Partial<Pick<Folder, 'name' | 'parent_id' | 'icon' | 'starred_at' | 'deadline'>>;

export type NewCardInput = Pick<Card, 'deck_id' | 'front_blocks' | 'back_blocks'> &
  Partial<Pick<Card, 'tags' | 'srs_state'>>;

export type CardPatch = Partial<Pick<Card, 'front_blocks' | 'back_blocks' | 'tags' | 'srs_state' | 'deck_id' | 'position' | 'starred_at'>>;

export type NewReviewLogInput = Omit<ReviewLog, 'id' | 'reviewed_at'> & { reviewed_at?: ISODateString };

export const DEFAULT_DECK_SETTINGS: DeckSettings = {
  newCardsPerDay: 20,
  maxReviewsPerDay: 200,
  startingEase: 2.5,
};

/* ---------- Account (Space-übergreifend) ---------- */

/**
 * Profil des Nutzers. Phase 1: nur lokal gespeichert (Meta-Key `account.profile`).
 * Phase 2: Tabelle `profiles` (id = auth.users.id) in Supabase.
 */
export interface UserProfile {
  display_name: string;
  email: string;
  created_at: ISODateString;
}

/* ---------- TimeBox (Space „TimeBox“) ---------- */

/**
 * Zeitfenster (Time-Boxing): ein Block, in dem eine Aufgabe erledigt wird – kein Termin.
 * start/end als ISO-Zeitpunkte; ein Block liegt immer innerhalb eines Tages.
 */
export interface TimeBlock {
  id: UUID;
  user_id: string | null;
  title: string;
  description: string;
  icon: IconValue | null;
  /** Hex-Farbe aus TIMEBOX_COLORS */
  color: string;
  start: ISODateString;
  end: ISODateString;
  created_at: ISODateString;
  updated_at: ISODateString;
}

export type NewTimeBlockInput = Pick<TimeBlock, 'title' | 'start' | 'end' | 'color'> &
  Partial<Pick<TimeBlock, 'description' | 'icon' | 'user_id'>>;

export type TimeBlockPatch = Partial<Pick<TimeBlock, 'title' | 'description' | 'icon' | 'color' | 'start' | 'end'>>;

/** Aufgabe (TimeBox › Todos), ähnlich Apple Erinnerungen */
export interface Todo {
  id: UUID;
  user_id: string | null;
  title: string;
  /** Notizen (optional, leer = keine) */
  description: string;
  /** Fälligkeitstag als lokales Datum „YYYY-MM-DD“ */
  due_date: string | null;
  /** Uhrzeit „HH:MM“ – nur zusammen mit due_date */
  due_time: string | null;
  tags: string[];
  done: boolean;
  /** Zeitpunkt des Abhakens (für die Sortierung der erledigten) */
  completed_at: ISODateString | null;
  created_at: ISODateString;
  updated_at: ISODateString;
}

export type NewTodoInput = Pick<Todo, 'title'> & Partial<Pick<Todo, 'description' | 'due_date' | 'due_time' | 'tags'>>;

export type TodoPatch = Partial<Pick<Todo, 'title' | 'description' | 'due_date' | 'due_time' | 'tags' | 'done'>>;

/* ---------- MindSpace ---------- */

/** Gespeichertes Gefühl (MindSpace › InnerFeeling); mehrere pro Tag möglich */
export interface MoodEntry {
  id: UUID;
  user_id: string | null;
  /** Slider-Wert, stufenlos 0 (Schlecht) … 4 (Sehr gut) – siehe FEELINGS */
  value: number;
  created_at: ISODateString;
}

/* ---------- JournalSpace ---------- */

/** Bild oder Video eines Journal-Eintrags; die Datei selbst liegt im Media-Storage (IndexedDB) */
export interface JournalMedia {
  /** media_id im IMediaStorage */
  id: string;
  kind: 'image' | 'video';
  mime: string;
  /** Pixelmaße (für das Seitenverhältnis der Kachel) */
  width?: number;
  height?: number;
}

/** Journal-Eintrag: Titel, Text und Medien */
export interface JournalEntry {
  id: UUID;
  user_id: string | null;
  title: string;
  text: string;
  media: JournalMedia[];
  created_at: ISODateString;
  updated_at: ISODateString;
}

export type JournalEntryInput = Pick<JournalEntry, 'title' | 'text' | 'media'>;
