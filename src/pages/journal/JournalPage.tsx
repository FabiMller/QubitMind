import { useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../utils/cn';
import { useHideOnScroll } from '../../hooks/useHideOnScroll';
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
        {/* Desktop: Button im Kopf · Smartphone: schwebender Button unten (siehe unten) */}
        <Link
          to="/journal/new"
          className="hidden h-10 shrink-0 items-center gap-2 rounded-lg bg-accent md:inline-flex px-4 text-[0.875rem] font-medium text-accent-ink shadow-[0_1px_2px_rgba(0,0,0,0.08)] hover:bg-accent/90"
        >
          <Plus size={17} /> Neuer Eintrag
        </Link>
      </header>

      <MobileNewButton />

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
        <div className="pb-24 md:pb-0">
          <Masonry entries={sorted} />
        </div>
      )}
    </div>
  );
}

/** Smartphone: „Neuer Eintrag“ unten mittig über der Tab-Leiste; gleitet beim Runterscrollen nach unten weg, beim Hochscrollen zurück */
function MobileNewButton() {
  const hidden = useHideOnScroll();
  return (
    <Link
      to="/journal/new"
      aria-hidden={hidden}
      tabIndex={hidden ? -1 : undefined}
      className={cn(
        'fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-30 inline-flex h-12 -translate-x-1/2 items-center gap-2 rounded-full bg-accent pl-5 pr-6 text-[0.9375rem] font-semibold text-accent-ink shadow-[0_8px_24px_-6px_rgba(0,0,0,0.55),0_2px_6px_rgba(0,0,0,0.3)] transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] active:scale-[0.97] motion-reduce:transition-none md:hidden',
        hidden && 'translate-y-[calc(100%+6.5rem+env(safe-area-inset-bottom))]',
      )}
    >
      <Plus size={19} strokeWidth={2.4} /> Neuer Eintrag
    </Link>
  );
}
