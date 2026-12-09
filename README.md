# QubitMind

Persönliche Webapp mit mehreren Spaces: StudySpace (Karteikarten mit SM-2, LaTeX, Plots, Bulk-Import),
TimeSpace (TimeBox, Todos, Timer), MindSpace (InnerFeeling, Verlauf) und JournalSpace.
Offline-first (LocalStorage + IndexedDB), Anmeldung und Synchronisierung über Supabase.

```bash
npm install
cp .env.example .env.local   # Supabase-URL und anon key eintragen
npm run dev                  # http://localhost:5173
npm run build                # Typecheck + Produktions-Build (Ausgabe: dist/)
```

## Tastatur

| Taste | Aktion |
| --- | --- |
| `⌘/Ctrl + K` | Schnellsuche (Decks, Karten, Tags) |
| `Space` | Karte umdrehen (`Enter` deckt auf) |
| `1`–`4` | Nochmal · Schwer · Gut · Leicht |
| `E` | Aktuelle Karte bearbeiten |
| `Esc` | Lernsitzung beenden |
| `⌘/Ctrl + Enter` | Karte speichern (`+ Shift`: speichern & nächste) |
| `⌘/Ctrl + V` | Screenshot in den Karten-Editor einfügen |

## Architektur

```
src/
  types/models.ts                    Domänenmodelle (snake_case ⇄ PostgreSQL)
  services/repository/
    IDataRepository.ts               Interface (async)
    LocalStorageRepository.ts        aktive Implementierung
    RepositoryProvider.tsx           DI via Context + useRepoQuery
  services/media/                    IMediaStorage · IndexedDB · SyncedMediaStorage (Bucket „media“)
  services/sync/syncEngine.ts        Cloud-Sync mit Supabase (offline-first, Outbox)
  services/account/session.ts        Anmeldung (Supabase Auth, keine Registrierung)
  utils/sm2.ts                       SM-2 + Intervall-Vorschau
  utils/bulkParser.ts                Trennzeichen-Parser (LaTeX-sicher)
  components/{ui,editor,study,import,layout}
  pages/                             Dashboard · DeckDetail · StudySession · Import · Stats
```

## Smartphone & App

Unter 768 px Breite wird QubitMind zur App-Oberfläche: App-Bar mit Zurück-Button oben, Tab-Leiste unten,
Dialoge als Bottom-Sheets, Safe-Area-Unterstützung (Notch/Home-Indicator). Über das Web-App-Manifest
lässt sich QubitMind auf dem Home-Bildschirm installieren (Anleitung unter Einstellungen – Avatar oben rechts).

## Farben

QubitMind läuft ausschließlich im Dark Theme. Alle Farben stehen als Variablen in
**`src/theme/colors.css`**. Hauptfarbe ändern: `--color-brand` setzen; `--color-on-brand`
ist die Schrift auf Flächen in der Hauptfarbe.

## Import

Bulk-Import gibt es nur im Kontext: im Deck („Importieren“ → Karten landen in diesem Deck)
oder im Ordner (neues Deck in diesem Ordner oder eines seiner Decks).

## Bibliothek

Ordner können beliebig tief verschachtelt werden und Decks enthalten. Verschieben per Drag & Drop
(Seitenleiste oder Kacheln) oder über „Verschieben“. Beim Löschen eines Ordners wandern Inhalte eine Ebene nach oben.

Symbole (wie in Notion): Ordner und Decks bekommen ein Emoji oder ein graues Icon – im Dialog
„Bearbeiten“ oder direkt per Klick auf das Symbol im Seitenkopf. „Entfernen“ stellt das Standardsymbol wieder her.
Auswahl erweitern: `src/components/icons/emojiData.ts` und `iconData.ts`.

## Supabase

1. `supabase/schema.sql` im SQL Editor ausführen (Tabellen, RLS, Storage-Bucket „media“).
2. Authentication → „Allow new users to sign up“ ausschalten; Konten unter Authentication → Users anlegen.
3. `.env.local` nach `.env.example` anlegen (beim Hosting: dieselben Variablen beim Build setzen).

Die App bleibt offline-first: Alle Speicher schreiben lokal, `services/sync/syncEngine.ts` lädt Änderungen
hoch und holt Daten anderer Geräte ab. Neue Datenart → Eintrag in `DATASETS` + Tabellenname in `schema.sql`.
Der anon key ist öffentlich (steckt im Build); geschützt sind die Daten über Row Level Security.
