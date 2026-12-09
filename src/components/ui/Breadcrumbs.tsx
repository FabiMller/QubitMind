import { Fragment } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import type { Folder } from '../../types/models';

/**
 * Zurück-Pfeil (eine Ebene nach oben) + Pfad: Bibliothek / Ordner / Unterordner …
 *
 * `path` = Ordner oberhalb der aktuellen Seite. Der Pfeil führt standardmäßig
 * zum letzten Ordner im Pfad (bzw. zur Bibliothek); mit `backTo` überschreibbar.
 * Nur Desktop – mobil übernimmt der Zurück-Button der App-Bar.
 */
export function Breadcrumbs({ path, current, backTo }: { path: Folder[]; current?: string; backTo?: string }) {
  const parent = path[path.length - 1];
  const target = backTo ?? (parent ? `/folder/${parent.id}` : '/library');
  const targetLabel = backTo ? 'Zurück' : `Zurück zu ${parent?.name ?? 'Bibliothek'}`;

  return (
    <div className="hidden md:block">
      <Link
        to={target}
        className="mb-1.5 -ml-1 inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted transition-colors hover:bg-ink/[0.06] hover:text-ink"
        aria-label={targetLabel}
        title={targetLabel}
      >
        <ArrowLeft size={16} />
      </Link>
      <nav className="flex flex-wrap items-center gap-1 text-[0.8125rem] text-muted" aria-label="Pfad">
        <Link to="/library" className="rounded px-1 py-0.5 hover:bg-ink/[0.05] hover:text-ink">
          Bibliothek
        </Link>
        {path.map((f) => (
          <Fragment key={f.id}>
            <ChevronRight size={13} className="opacity-50" />
            <Link to={`/folder/${f.id}`} className="rounded px-1 py-0.5 hover:bg-ink/[0.05] hover:text-ink">
              {f.name}
            </Link>
          </Fragment>
        ))}
        {current && (
          <>
            <ChevronRight size={13} className="opacity-50" />
            <span className="px-1 text-ink/80">{current}</span>
          </>
        )}
      </nav>
    </div>
  );
}
