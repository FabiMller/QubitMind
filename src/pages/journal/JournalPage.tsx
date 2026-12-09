import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { JournalTile, tileRatio } from '../../components/journal/JournalTile';
import { useRepository } from '../../services/repository/RepositoryProvider';
import { backfillMediaSizes, useJournalEntries } from '../../services/journal/entries';
import type { JournalEntry } from '../../types/models';

/** Spaltenanzahl nach Breite des Rasters */
function columnsFor(width: number) {
  return width < 560 ? 2 : width < 860 ? 3 : width < 1160 ? 4 : 5;
}

/**
 * Pinterest-Raster: Kacheln behalten ihr Seitenverhältnis (Querbild → Querkachel).
 * Geordnet: der Reihe nach (neueste zuerst) jeweils in die gerade kürzeste Spalte –
 * so bleibt die Reihenfolge von links nach rechts, oben nach unten erhalten.
 */
function Masonry({ entries }: { entries: JournalEntry[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(2);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setCols(columnsFor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const columns = useMemo(() => {
    const out: JournalEntry[][] = Array.from({ length: cols }, () => []);
    const heights = new Array<number>(cols).fill(0);
    for (const e of entries) {
      const i = heights.indexOf(Math.min(...heights));
      out[i].push(e);
      // Höhe relativ zur Spaltenbreite + Abstand
      heights[i] += 1 / tileRatio(e) + 0.06;
    }
    return out;
  }, [entries, cols]);

  return (
    <div ref={ref} className="flex items-start gap-3 sm:gap-4">
      {columns.map((col, i) => (
        <div key={i} className="flex min-w-0 flex-1 flex-col gap-3 sm:gap-4">
          {col.map((e) => (
            <JournalTile key={e.id} entry={e} />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * JournalSpace › Übersicht: alle Einträge als Kacheln (Pinterest-Raster), neueste zuerst.
 */
export function JournalPage() {
  useAppBar(undefined);
  const entries = useJournalEntries();
  const { media } = useRepository();
  // Fehlende Bildmaße älterer Einträge nachtragen
  useEffect(() => {
    void backfillMediaSizes(media)
      .catch((err) => console.error('[QubitMind] Journal-Vorbereitung fehlgeschlagen', err));
  }, [media]);
  const sorted = useMemo(() => [...entries].sort((a, b) => b.created_at.localeCompare(a.created_at)), [entries]);

  return (
    <div>
      <header className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="font-journal text-[1.75rem] font-extrabold leading-none tracking-[-0.01em] md:text-[2.25rem]">Journal</h1>
          <p className="mt-1.5 text-[0.875rem] text-muted">
            {entries.length === 0 ? 'Noch keine Einträge' : `${entries.length} ${entries.length === 1 ? 'Eintrag' : 'Einträge'}`}
          </p>
        </div>
        <Link
          to="/journal/new"
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-accent px-4 text-[0.875rem] font-medium text-accent-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:bg-accent/90"
        >
          <Plus size={17} /> Neuer Eintrag
        </Link>
      </header>

      {sorted.length === 0 ? (
        <Link
          to="/journal/new"
          className="block rounded-2xl border border-dashed border-line bg-card/50 px-6 py-14 text-center hover:bg-card"
        >
          <p className="font-journal text-[1.25rem] font-bold">Dein erstes Kapitel</p>
          <p className="mx-auto mt-1.5 max-w-sm font-journal text-[0.875rem] italic text-muted">
            Schreib auf, was dich heute bewegt – mit Fotos und Videos, direkt aufgenommen.
          </p>
        </Link>
      ) : (
        <Masonry entries={sorted} />
      )}
    </div>
  );
}
