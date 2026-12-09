import { AlertTriangle, Copy } from 'lucide-react';
import type { ParseError, ParsedCard } from '../../utils/bulkParser';
import { CardSideRenderer } from '../study/CardSideRenderer';
import { cn } from '../../utils/cn';

type Row = { kind: 'card'; card: ParsedCard } | { kind: 'error'; error: ParseError };

export function ImportPreview({
  cards,
  errors,
  skipDuplicates,
  onJumpToLine,
}: {
  cards: ParsedCard[];
  errors: ParseError[];
  skipDuplicates: boolean;
  onJumpToLine: (line: number) => void;
}) {
  const rows: Row[] = [
    ...cards.map((card) => ({ kind: 'card' as const, card })),
    ...errors.map((error) => ({ kind: 'error' as const, error })),
  ].sort((a, b) => (a.kind === 'card' ? a.card.index : a.error.index) - (b.kind === 'card' ? b.card.index : b.error.index));

  if (rows.length === 0) {
    return (
      <div className="flex h-full min-h-[15rem] items-center justify-center rounded-2xl border border-dashed border-line p-6 text-center text-[0.8125rem] text-muted">
        Die erkannten Karten erscheinen hier, während du tippst.
      </div>
    );
  }

  return (
    <ol className="space-y-2">
      {rows.map((row) =>
        row.kind === 'card' ? (
          <li
            key={`c${row.card.index}`}
            className={cn(
              'grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 gap-y-2 rounded-xl sm:grid-cols-[28px_minmax(0,1fr)_minmax(0,1fr)] border border-line bg-card px-4 py-3 text-[0.8438rem]',
              row.card.duplicate && skipDuplicates && 'opacity-45',
            )}
          >
            <span className="pt-0.5 font-mono text-[0.6875rem] tabular-nums text-muted">{row.card.index}</span>
            <div className="min-w-0 break-words [&_.card-content]:text-[0.8438rem]">
              <CardSideRenderer blocks={row.card.frontBlocks} compact plotHeight={150} />
            </div>
            <div className="col-start-2 min-w-0 break-words border-t border-line pt-2 text-ink/80 sm:col-start-3 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0 [&_.card-content]:text-[0.8438rem]">
              <CardSideRenderer blocks={row.card.backBlocks} compact plotHeight={150} />
              {row.card.duplicate && (
                <span className="mt-1 inline-flex items-center gap-1 text-[0.7188rem] text-muted">
                  <Copy size={11} /> Duplikat{skipDuplicates ? ' – wird übersprungen' : ''}
                </span>
              )}
            </div>
          </li>
        ) : (
          <li key={`e${row.error.index}`}>
            <button
              type="button"
              onClick={() => onJumpToLine(row.error.line)}
              className="grid w-full grid-cols-[28px_minmax(0,1fr)] gap-3 rounded-xl border border-danger/40 bg-danger/[0.04] px-3 py-2.5 text-left text-[0.8125rem]"
            >
              <span className="pt-0.5 font-mono text-[0.6875rem] tabular-nums text-danger">{row.error.index}</span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 font-medium text-danger">
                  <AlertTriangle size={13} /> Zeile {row.error.line}: {row.error.reason}
                </span>
                <span className="mt-0.5 block truncate font-mono text-[0.75rem] text-muted">{row.error.raw.replace(/\t/g, '→') || '(leer)'}</span>
              </span>
            </button>
          </li>
        ),
      )}
    </ol>
  );
}
