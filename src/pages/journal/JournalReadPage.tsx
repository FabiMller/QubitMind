import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ChevronLeft, Pencil } from 'lucide-react';
import { useAppBar } from '../../components/layout/AppBarContext';
import { Lightbox } from '../../components/journal/Lightbox';
import { JOURNAL_BODY_CLASS, JOURNAL_TITLE_CLASS, JournalArticle, JournalDateLine, JournalMediaLayout } from '../../components/journal/JournalArticle';
import { useRepository } from '../../services/repository/RepositoryProvider';
import { formatJournalDate, useJournalEntries } from '../../services/journal/entries';

/**
 * JournalSpace › Lese-Ansicht eines Eintrags (/journal/:entryId) im Zeitungs-Look.
 * „Bearbeiten“ führt zum Editor (/journal/:entryId/edit).
 */
export function JournalReadPage() {
  const { entryId } = useParams();
  useAppBar('Eintrag', '/journal');
  const { media } = useRepository();
  const entry = useJournalEntries().find((e) => e.id === entryId);
  /** Index des groß angezeigten Bildes (null = keins) */
  const [viewing, setViewing] = useState<number | null>(null);

  if (!entry) return <Navigate to="/journal" replace />;

  const text = entry.text.trim();
  const edited = entry.updated_at.slice(0, 16) !== entry.created_at.slice(0, 16);

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-5 flex items-center justify-between gap-2">
        <Link to="/journal" className="hidden items-center gap-1 text-[0.875rem] text-muted hover:text-ink md:inline-flex">
          <ChevronLeft size={17} /> Journal
        </Link>
        <Link
          to={`/journal/${entry.id}/edit`}
          className="ml-auto inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3.5 text-[0.8438rem] font-medium text-ink shadow-[0_1px_2px_rgba(0,0,0,0.03)] hover:bg-ink/[0.03]"
        >
          <Pencil size={15} /> Bearbeiten
        </Link>
      </div>

      <JournalArticle>
        <JournalDateLine iso={entry.created_at} />
        {entry.title && <h1 className={JOURNAL_TITLE_CLASS}>{entry.title}</h1>}
        <JournalMediaLayout items={entry.media} media={media} onOpen={setViewing} />
        {text && <div className={JOURNAL_BODY_CLASS}>{text}</div>}
        {edited && <p className="clear-both pt-6 text-right text-[0.8125rem] italic text-muted">Bearbeitet am {formatJournalDate(entry.updated_at)}</p>}
      </JournalArticle>

      <Lightbox items={entry.media} index={viewing} media={media} onIndex={setViewing} onClose={() => setViewing(null)} />
    </div>
  );
}
